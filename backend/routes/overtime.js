/**
 * Overtime: HOD grants approved OT for department staff.
 * Employees can only view their own OT history / balance (no self-request).
 * Credit still comes from clocked hours later.
 */
const express = require('express');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const OvertimeRequest = require('../models/OvertimeRequest');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, isISODate } = require('../utils/validators');
const { otHourBalance } = require('../utils/otBalance');
const { chainIdsFromUser, employeeIdsWithApprover } = require('../utils/leaveApprovers');

const router = express.Router();

router.use(requireAuth);

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

const listPopulate = [
  { path: 'employee', select: 'name email jobTitle department', populate: { path: 'department', select: 'name' } },
  { path: 'approvals.user', select: 'name' },
];

function publicOt(request, employeeDoc = null) {
  const employee = employeeDoc || request.employee;
  return {
    id: String(request._id),
    date: request.date,
    hours: request.hours,
    reason: request.reason || '',
    status: request.status,
    workedHours: request.workedHours || 0,
    creditedHours: request.creditedHours || 0,
    rejectionReason: request.rejectionReason || '',
    approvals: (request.approvals || []).map((item) => {
      const actor = item.user && item.user._id ? item.user : null;
      return {
        role: item.role,
        userId: String(actor?._id || item.user),
        userName: actor?.name || '',
        decision: item.decision,
        note: item.note || '',
        at: item.at,
      };
    }),
    employee: employee && employee._id
      ? {
        id: String(employee._id),
        name: employee.name,
        email: employee.email,
        jobTitle: employee.jobTitle || '',
        department: employee.department
          ? {
            id: String(employee.department._id || employee.department),
            name: employee.department.name || '',
          }
          : null,
      }
      : { id: String(request.employee) },
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  };
}

/**
 * Departments this HOD heads + staff ids (same routing idea as leave).
 * If role=hod but Department.head was never set, heal from the HOD's own department.
 */
async function hodScope(companyId, hodUserId) {
  let departments = await Department.find({ company: companyId, head: hodUserId }).select('_id');

  // Heal missing head link so OT (and leave) queues are not empty for a valid HOD
  if (departments.length === 0) {
    const hod = await User.findById(hodUserId).select('department');
    const ownDeptId = hod?.department?._id || hod?.department || null;
    if (ownDeptId) {
      const dept = await Department.findOne({ _id: ownDeptId, company: companyId });
      if (dept) {
        dept.head = hodUserId;
        await dept.save();
        departments = [dept];
      }
    }
  }

  const departmentIds = departments.map((department) => department._id || department);
  const staffIds = await User.find({
    company: companyId,
    department: { $in: departmentIds },
    role: { $in: ['employee', 'hod', 'hr', 'finance'] },
  }).distinct('_id');
  return { departmentIds, staffIds };
}

/** GET /api/overtime/balance — employee's OT hour bank. */
router.get('/balance', requireRole('employee', 'company'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  let employeeId = req.user._id;
  if (req.user.role === 'company') {
    const raw = String(req.query.employeeId || '');
    if (!mongoose.isValidObjectId(raw)) {
      return res.status(400).json({ success: false, message: 'Choose an employee' });
    }
    const employee = await User.findOne({ _id: raw, company: companyId, role: 'employee' });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    employeeId = employee._id;
  }

  const balance = await otHourBalance(employeeId);
  return res.json({ success: true, ...balance });
}));

/** Employee: list my OT requests. */
router.get('/mine', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const rows = await OvertimeRequest.find({ company: companyId, employee: req.user._id })
    .populate(listPopulate)
    .sort({ createdAt: -1 })
    .limit(100);
  return res.json({ success: true, requests: rows.map((row) => publicOt(row)) });
}));

/** HOD: OT history for their departments. */
router.get('/history', requireRole('hod'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const { departmentIds, staffIds } = await hodScope(companyId, req.user._id);
  const rows = await OvertimeRequest.find({
    company: companyId,
    $or: [
      { 'approvals.user': req.user._id },
      {
        status: { $in: ['approved', 'rejected'] },
        $or: [
          { department: { $in: departmentIds } },
          { employee: { $in: staffIds } },
        ],
      },
    ],
  })
    .populate(listPopulate)
    .sort({ updatedAt: -1 })
    .limit(200);

  return res.json({ success: true, requests: rows.map((row) => publicOt(row)) });
}));

/** HOD: pending OT queue (first leave approver when set, else department headship). */
router.get('/queue', requireRole('hod'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const { departmentIds, staffIds } = await hodScope(companyId, req.user._id);
  const namedIds = await employeeIdsWithApprover(companyId, req.user._id);

  // People who named this user first in their leave chain, or legacy unset dept staff
  const firstApproverStaff = [];
  const staffDocs = await User.find({
    company: companyId,
    _id: { $in: [...staffIds, ...namedIds] },
  }).select('_id leaveApprovalChain leaveApprovers');
  for (const doc of staffDocs) {
    const chain = chainIdsFromUser(doc);
    if (chain.length === 0) {
      if (staffIds.some((id) => String(id) === String(doc._id))) firstApproverStaff.push(doc._id);
      continue;
    }
    if (chain[0] === String(req.user._id)) firstApproverStaff.push(doc._id);
  }

  // Backfill department on orphaned pending OT for this HOD's staff
  for (const departmentId of departmentIds) {
    const empIds = await User.find({ company: companyId, department: departmentId }).distinct('_id');
    if (empIds.length === 0) continue;
    await OvertimeRequest.updateMany(
      {
        company: companyId,
        status: 'pending_hod',
        employee: { $in: empIds },
        $or: [{ department: null }, { department: { $exists: false } }],
      },
      { $set: { department: departmentId } },
    );
  }

  const rows = await OvertimeRequest.find({
    company: companyId,
    status: 'pending_hod',
    employee: { $in: firstApproverStaff },
  })
    .populate(listPopulate)
    .sort({ createdAt: 1 })
    .limit(200);

  return res.json({ success: true, requests: rows.map((row) => publicOt(row)) });
}));

/** HOD: staff in scope (for grant-OT picker). */
router.get('/staff', requireRole('hod'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const { staffIds } = await hodScope(companyId, req.user._id);
  const staff = await User.find({
    _id: { $in: staffIds },
    company: companyId,
    role: { $in: ['employee', 'hod', 'hr', 'finance'] },
  })
    .select('name email jobTitle department')
    .populate('department', 'name')
    .sort({ name: 1 });

  return res.json({
    success: true,
    staff: staff.map((person) => ({
      id: String(person._id),
      name: person.name,
      email: person.email || '',
      jobTitle: person.jobTitle || '',
      department: person.department
        ? { id: String(person.department._id), name: person.department.name || '' }
        : null,
    })),
  });
}));

/** HOD: grant approved OT for a department employee. */
router.post('/', requireRole('hod'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const employeeId = String(req.body.employeeId || '').trim();
  if (!mongoose.isValidObjectId(employeeId)) {
    return res.status(400).json({ success: false, message: 'Choose an employee' });
  }

  const date = String(req.body.date || '');
  if (!isISODate(date)) {
    return res.status(400).json({ success: false, message: 'Choose a valid date' });
  }

  const hours = Number(req.body.hours);
  if (!Number.isFinite(hours) || hours < 0.25 || hours > 24) {
    return res.status(400).json({ success: false, message: 'Enter planned overtime hours between 0.25 and 24' });
  }

  const reason = cleanText(req.body.reason);
  if (reason.length > 500) {
    return res.status(400).json({ success: false, message: 'Reason must be 500 characters or fewer' });
  }

  const { staffIds } = await hodScope(companyId, req.user._id);
  const allowed = new Set(staffIds.map((id) => String(id)));
  if (!allowed.has(employeeId)) {
    return res.status(403).json({ success: false, message: 'That employee is not in your department' });
  }

  const employee = await User.findOne({
    _id: employeeId,
    company: companyId,
    role: { $in: ['employee', 'hod', 'hr', 'finance'] },
  }).select('name email jobTitle department');
  if (!employee) {
    return res.status(404).json({ success: false, message: 'Employee not found' });
  }

  const departmentId = employee.department?._id || employee.department || null;
  if (!departmentId) {
    return res.status(400).json({
      success: false,
      message: 'Assign this employee to a department before granting overtime',
    });
  }

  const existing = await OvertimeRequest.findOne({
    employee: employee._id,
    date,
    status: { $in: ['pending_hod', 'approved'] },
  });
  if (existing) {
    return res.status(409).json({
      success: false,
      message: 'This employee already has overtime for that date',
    });
  }

  const request = await OvertimeRequest.create({
    company: companyId,
    employee: employee._id,
    department: departmentId,
    date,
    hours: Math.round(hours * 100) / 100,
    reason,
    status: 'approved',
    approvals: [{
      role: 'hod',
      user: req.user._id,
      decision: 'approved',
      note: reason ? `Granted by HOD: ${reason}` : 'Granted by HOD',
      at: new Date(),
    }],
  });

  await request.populate(listPopulate);

  return res.status(201).json({
    success: true,
    request: publicOt(request),
    autoApproved: true,
  });
}));

/** HOD: approve or reject OT. */
router.post('/:id/decision', requireRole('hod'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Overtime request not found' });
  }

  const decision = String(req.body.decision || '').trim().toLowerCase();
  if (decision !== 'approved' && decision !== 'rejected') {
    return res.status(400).json({ success: false, message: 'Choose approved or rejected' });
  }
  const note = cleanText(req.body.note).slice(0, 300);

  const request = await OvertimeRequest.findOne({ _id: req.params.id, company: companyId })
    .populate(listPopulate);
  if (!request) {
    return res.status(404).json({ success: false, message: 'Overtime request not found' });
  }
  if (request.status !== 'pending_hod') {
    return res.status(400).json({ success: false, message: 'This request is not waiting for HOD approval' });
  }

  const employeeDoc = await User.findById(request.employee?._id || request.employee)
    .select('leaveApprovers leaveApprovalChain department');
  const chain = chainIdsFromUser(employeeDoc || {});
  const firstApproverId = chain[0] || null;

  if (firstApproverId) {
    if (firstApproverId !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'This request is assigned to a different approver',
      });
    }
  } else {
    const { departmentIds } = await hodScope(companyId, req.user._id);
    const allowed = new Set(departmentIds.map((id) => String(id)));
    const requestDeptId = request.department ? String(request.department._id || request.department) : '';
    const employeeDeptId = request.employee?.department
      ? String(request.employee.department._id || request.employee.department)
      : '';

    if (!(requestDeptId && allowed.has(requestDeptId)) && !(employeeDeptId && allowed.has(employeeDeptId))) {
      return res.status(403).json({ success: false, message: 'This request is not in your department' });
    }

    if (!request.department && employeeDeptId && allowed.has(employeeDeptId)) {
      request.department = request.employee.department._id || request.employee.department;
    }
  }

  request.approvals.push({
    role: 'hod',
    user: req.user._id,
    decision,
    note,
    at: new Date(),
  });

  if (decision === 'rejected') {
    request.status = 'rejected';
    request.rejectedBy = req.user._id;
    request.rejectionReason = note || 'Rejected';
  } else {
    request.status = 'approved';
  }

  await request.save();
  return res.json({ success: true, request: publicOt(request) });
}));

module.exports = router;
