/**
 * Leave requests: employee submit → HOD → HR → finance.
 * Final finance approval writes attendance codes for each working day.
 * Medical attachments are dummy metadata only (no file upload to disk/S3).
 */
const express = require('express');
const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const Department = require('../models/Department');
const LeaveRequest = require('../models/LeaveRequest');
const PublicHoliday = require('../models/PublicHoliday');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, isISODate } = require('../utils/validators');
const { balancesFromCounts, dayKind, weekendDaysOf } = require('../utils/attendanceCodes');
const { entitlementsFor } = require('../utils/leavePolicy');
const { otHourBalance } = require('../utils/otBalance');

const router = express.Router();

const LEAVE_TYPES = {
  V: { label: 'Annual leave', balanceKey: 'annual' },
  S: { label: 'Sick leave', balanceKey: 'sick' },
  M: { label: 'Maternity', balanceKey: 'maternity' },
  PF: { label: 'Paternity', balanceKey: 'paternity' },
  U: { label: 'Unpaid leave', balanceKey: null },
  E: { label: 'Emergency leave', balanceKey: null },
  // Client symbol: work injury — tracked on sheet, no entitlement balance
  I: { label: 'Work injury', balanceKey: null },
};

// Codes counted into the leave-balance box on every approval level
const BALANCE_CODES = ['OW', 'OT', 'PW', 'V', 'S', 'M', 'PF', 'E', 'I', 'Ab', 'OVL'];

const OPEN_STATUSES = ['pending_hod', 'pending_hr', 'pending_finance'];

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

function eachDateInclusive(startDate, endDate) {
  const dates = [];
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  while (cursor <= end) {
    const month = String(cursor.getMonth() + 1).padStart(2, '0');
    const day = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${cursor.getFullYear()}-${month}-${day}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

async function workingDaysInRange(companyId, startDate, endDate) {
  const company = await Company.findById(companyId);
  const weekendDays = weekendDaysOf(company);
  const holidays = await PublicHoliday.find({
    company: companyId,
    date: { $gte: startDate, $lte: endDate },
  });
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  return eachDateInclusive(startDate, endDate).filter(
    (date) => dayKind(date, weekendDays, holidayDates) === 'work',
  );
}

async function usedAndPendingDays(employeeId, type, excludeRequestId = null) {
  const usedRows = await Attendance.aggregate([
    { $match: { employee: employeeId, code: type } },
    { $group: { _id: null, count: { $sum: 1 } } },
  ]);
  const used = usedRows[0]?.count || 0;

  const pendingMatch = {
    employee: employeeId,
    type,
    status: { $in: OPEN_STATUSES },
  };
  if (excludeRequestId) pendingMatch._id = { $ne: excludeRequestId };

  const pendingRows = await LeaveRequest.aggregate([
    { $match: pendingMatch },
    { $group: { _id: null, count: { $sum: '$dayCount' } } },
  ]);
  const pending = pendingRows[0]?.count || 0;
  return { used, pending, committed: used + pending };
}

function remainingForType(entitlements, type, committed) {
  if (type === 'V') return entitlements.annualEntitlement - committed;
  if (type === 'S') return entitlements.sickEntitlement - committed;
  if (type === 'M') return entitlements.maternityEntitlement - committed;
  if (type === 'PF') return entitlements.paternityEntitlement - committed;
  return null;
}

function publicLeave(request, employeeDoc = null, balances = null) {
  const employee = employeeDoc || request.employee;
  return {
    id: String(request._id),
    type: request.type,
    typeLabel: LEAVE_TYPES[request.type]?.label || request.type,
    startDate: request.startDate,
    endDate: request.endDate,
    days: request.days,
    dayCount: request.dayCount,
    reason: request.reason || '',
    status: request.status,
    exceedsBalance: Boolean(request.exceedsBalance),
    // Full category balances for HOD / HR / finance dashboards
    balances: balances || null,
    attachments: request.attachments || [],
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
    rejectionReason: request.rejectionReason || '',
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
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
  };
}

const leaveListPopulate = [
  {
    path: 'employee',
    select: 'name email jobTitle department gender hireDate',
    populate: { path: 'department', select: 'name' },
  },
  { path: 'approvals.user', select: 'name email role' },
];

/** Attendance code counts used for leave / compensatory balances. */
async function countsForEmployee(employeeId) {
  const rows = await Attendance.aggregate([
    { $match: { employee: employeeId, code: { $in: BALANCE_CODES } } },
    { $group: { _id: '$code', count: { $sum: 1 } } },
  ]);
  const counts = {};
  for (const row of rows) counts[row._id] = row.count;
  return counts;
}

/** Build balances for one employee (cached per list response). */
async function balancesForEmployee(employee, company) {
  if (!employee?._id) return null;
  const entitlements = entitlementsFor(employee, company);
  const ot = await otHourBalance(employee._id);
  const counts = await countsForEmployee(employee._id);
  return balancesFromCounts(counts, { ...entitlements, ...ot });
}

/** Map leave rows to publicLeave payloads with balances attached. */
async function publicLeaveList(rows, companyId) {
  const company = await Company.findById(companyId);
  const cache = new Map();
  const out = [];
  for (const row of rows) {
    const employee = row.employee;
    const key = employee?._id ? String(employee._id) : '';
    let balances = null;
    if (key) {
      if (!cache.has(key)) {
        cache.set(key, await balancesForEmployee(employee, company));
      }
      balances = cache.get(key);
    }
    out.push(publicLeave(row, employee, balances));
  }
  return out;
}

function normalizeAttachments(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return null;
  return raw.slice(0, 5).map((item) => ({
    name: cleanText(item?.name).slice(0, 120) || 'file',
    size: Math.max(0, Number(item?.size) || 0),
    type: cleanText(item?.type).slice(0, 80),
  }));
}

/** Write approved leave days onto the attendance sheet. */
async function applyLeaveToSheet(request, actorId) {
  for (const date of request.days) {
    await Attendance.findOneAndUpdate(
      { employee: request.employee, date },
      {
        company: request.company,
        employee: request.employee,
        date,
        code: request.type,
        leaveRequest: request._id,
        markedBy: actorId,
        hours: null,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }
}

router.use(requireAuth);

/** Catalog of leave types for the request form. */
/**
 * Leave types for the request form, filtered by the signed-in user's gender.
 * Male → no maternity; female → no paternity; gender unset → both shown.
 * Also returns annual under-5 / 5+ band from hire date.
 */
router.get('/types', requireRole('employee', 'hod', 'hr', 'finance', 'company'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const company = await Company.findById(companyId);
  const entitlements = entitlementsFor(req.user, company);
  const gender = String(req.user.gender || '').toLowerCase();

  const types = Object.entries(LEAVE_TYPES)
    .filter(([code]) => {
      if (code === 'M' && gender === 'male') return false;
      if (code === 'PF' && gender === 'female') return false;
      return true;
    })
    .map(([code, meta]) => {
      let entitlementDays = null;
      if (code === 'V') entitlementDays = entitlements.annualEntitlement;
      if (code === 'S') entitlementDays = entitlements.sickEntitlement;
      if (code === 'M') entitlementDays = entitlements.maternityEntitlement;
      if (code === 'PF') entitlementDays = entitlements.paternityEntitlement;
      return {
        code,
        label: meta.label,
        needsMedical: code === 'S',
        genderOnly: code === 'M' ? 'female' : code === 'PF' ? 'male' : null,
        entitlementDays,
      };
    });

  return res.json({
    success: true,
    types,
    profile: {
      gender: entitlements.gender || '',
      genderSet: entitlements.genderSet,
      hireDate: req.user.hireDate || null,
      yearsOfService: entitlements.yearsOfService,
      annualBand: entitlements.annualBand,
      annualEntitlement: entitlements.annualEntitlement,
      annualLeaveUnder5Years: entitlements.policy.annualLeaveUnder5Years,
      annualLeaveFrom5Years: entitlements.policy.annualLeaveFrom5Years,
    },
  });
}));

/** Employee: list my leave requests. */
router.get('/mine', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const rows = await LeaveRequest.find({ company: companyId, employee: req.user._id })
    .populate(leaveListPopulate)
    .sort({ createdAt: -1 })
    .limit(100);
  return res.json({ success: true, requests: await publicLeaveList(rows, companyId) });
}));

/**
 * Leave history for portal roles.
 * - HOD: decided requests for their departments / staff
 * - HR / finance / company: company-wide decided requests
 */
router.get('/history', requireRole('hod', 'hr', 'finance', 'company'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const filter = {
    company: companyId,
    status: { $in: ['approved', 'rejected', 'pending_hr', 'pending_finance'] },
  };

  // HOD history: requests they acted on, or requests from their departments that left the HOD queue
  if (req.user.role === 'hod') {
    const departments = await Department.find({ company: companyId, head: req.user._id }).select('_id');
    const departmentIds = departments.map((department) => department._id);
    const staffIds = await User.find({
      company: companyId,
      department: { $in: departmentIds },
    }).distinct('_id');

    delete filter.status;
    filter.$or = [
      { 'approvals.user': req.user._id },
      {
        status: { $in: ['approved', 'rejected', 'pending_hr', 'pending_finance'] },
        $or: [
          { department: { $in: departmentIds } },
          { employee: { $in: staffIds } },
        ],
      },
    ];
  }

  const rows = await LeaveRequest.find(filter)
    .populate(leaveListPopulate)
    .sort({ updatedAt: -1 })
    .limit(200);

  return res.json({
    success: true,
    requests: await publicLeaveList(rows, companyId),
  });
}));

/** Approver queues: HOD (own departments), HR/finance (company-wide at their stage). */
router.get('/queue', requireRole('hod', 'hr', 'finance'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const filter = { company: companyId };
  if (req.user.role === 'hod') {
    // Departments this user currently heads
    let departments = await Department.find({ company: companyId, head: req.user._id }).select('_id');
    // Heal missing head when HOD has a department but was never set as Department.head
    if (departments.length === 0) {
      const ownDeptId = req.user.department?._id || req.user.department || null;
      if (ownDeptId) {
        const dept = await Department.findOne({ _id: ownDeptId, company: companyId });
        if (dept) {
          dept.head = req.user._id;
          await dept.save();
          departments = [dept];
        }
      }
    }
    const departmentIds = departments.map((department) => department._id || department);

    // Staff currently in those departments (covers leave filed before HOD was assigned,
    // or when request.department was null at submit time)
    const staffIds = await User.find({
      company: companyId,
      department: { $in: departmentIds },
      role: { $in: ['employee', 'hod', 'hr', 'finance'] },
    }).distinct('_id');

    // Backfill department on orphaned pending requests for this HOD's staff
    for (const departmentId of departmentIds) {
      const empIds = await User.find({
        company: companyId,
        department: departmentId,
      }).distinct('_id');
      if (empIds.length === 0) continue;
      await LeaveRequest.updateMany(
        {
          company: companyId,
          status: 'pending_hod',
          employee: { $in: empIds },
          $or: [{ department: null }, { department: { $exists: false } }],
        },
        { $set: { department: departmentId } },
      );
    }

    filter.status = 'pending_hod';
    filter.$or = [
      { department: { $in: departmentIds } },
      { employee: { $in: staffIds } },
    ];
  } else if (req.user.role === 'hr') {
    filter.status = 'pending_hr';
  } else {
    filter.status = 'pending_finance';
  }

  const rows = await LeaveRequest.find(filter)
    .populate(leaveListPopulate)
    .sort({ createdAt: 1 })
    .limit(200);

  return res.json({
    success: true,
    status: filter.status,
    requests: await publicLeaveList(rows, companyId),
  });
}));

/** Employee: create leave request (attachments = dummy metadata only). */
router.post('/', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const type = String(req.body.type || '').trim().toUpperCase();
  if (!LEAVE_TYPES[type]) {
    return res.status(400).json({ success: false, message: 'Choose a leave type' });
  }

  const startDate = String(req.body.startDate || '');
  const endDate = String(req.body.endDate || '');
  if (!isISODate(startDate) || !isISODate(endDate)) {
    return res.status(400).json({ success: false, message: 'Choose valid start and end dates' });
  }
  if (startDate > endDate) {
    return res.status(400).json({ success: false, message: 'End date must be on or after the start date' });
  }

  const reason = cleanText(req.body.reason);
  if (reason.length > 500) {
    return res.status(400).json({ success: false, message: 'Reason must be 500 characters or fewer' });
  }

  const attachments = normalizeAttachments(req.body.attachments);
  if (attachments === null) {
    return res.status(400).json({ success: false, message: 'Attachments must be a list of file details' });
  }
  if (type === 'S' && attachments.length === 0) {
    return res.status(400).json({ success: false, message: 'Attach a medical report for sick leave (file stays on your device; only the name is saved)' });
  }

  // Gender set on profile: enforce; if unset, allow both maternity and paternity
  const gender = String(req.user.gender || '').toLowerCase();
  if (type === 'M' && gender === 'male') {
    return res.status(400).json({ success: false, message: 'Maternity leave is only for female employees' });
  }
  if (type === 'PF' && gender === 'female') {
    return res.status(400).json({ success: false, message: 'Paternity leave is only for male employees' });
  }

  const days = await workingDaysInRange(companyId, startDate, endDate);
  if (days.length === 0) {
    return res.status(400).json({ success: false, message: 'That range has no working days' });
  }

  const company = await Company.findById(companyId);
  const entitlements = entitlementsFor(req.user, company);
  const balanceKey = LEAVE_TYPES[type].balanceKey;
  let exceedsBalance = false;
  if (balanceKey) {
    const { committed } = await usedAndPendingDays(req.user._id, type);
    const remaining = remainingForType(entitlements, type, committed);
    if (remaining != null && days.length > remaining) exceedsBalance = true;
  }

  // Department is required so the request can reach the correct HOD queue
  const departmentId = req.user.department?._id || req.user.department || null;
  if (!departmentId) {
    return res.status(400).json({
      success: false,
      message: 'Ask your company admin to assign you to a department before requesting leave',
    });
  }

  const request = await LeaveRequest.create({
    company: companyId,
    employee: req.user._id,
    department: departmentId,
    type,
    startDate,
    endDate,
    days,
    dayCount: days.length,
    reason,
    status: 'pending_hod',
    exceedsBalance,
    attachments,
  });

  return res.status(201).json({ success: true, request: publicLeave(request, req.user) });
}));

/** Approver: approve or reject a leave request. */
router.post('/:id/decision', requireRole('hod', 'hr', 'finance'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }

  const decision = String(req.body.decision || '').trim().toLowerCase();
  if (decision !== 'approved' && decision !== 'rejected') {
    return res.status(400).json({ success: false, message: 'Choose approved or rejected' });
  }
  const note = cleanText(req.body.note).slice(0, 300);

  const request = await LeaveRequest.findOne({ _id: req.params.id, company: companyId })
    .populate(leaveListPopulate);
  if (!request) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }

  const role = req.user.role;
  const expectedStatus = role === 'hod' ? 'pending_hod' : role === 'hr' ? 'pending_hr' : 'pending_finance';
  if (request.status !== expectedStatus) {
    return res.status(400).json({ success: false, message: 'This request is not waiting for your approval' });
  }

  if (role === 'hod') {
    // Same rule as the queue: HOD may act if they head the request department
    // OR they head the employee's current department (covers late HOD assignment)
    const heads = await Department.find({ company: companyId, head: req.user._id }).select('_id');
    const allowed = new Set(heads.map((department) => String(department._id)));
    const requestDeptId = request.department ? String(request.department) : '';
    const employeeDeptId = request.employee?.department
      ? String(request.employee.department._id || request.employee.department)
      : '';

    const ownsRequestDept = requestDeptId && allowed.has(requestDeptId);
    const ownsEmployeeDept = employeeDeptId && allowed.has(employeeDeptId);

    if (!ownsRequestDept && !ownsEmployeeDept) {
      return res.status(403).json({ success: false, message: 'This request is not in your department' });
    }

    // Keep request.department in sync so later filters stay correct
    if (!request.department && employeeDeptId && allowed.has(employeeDeptId)) {
      request.department = request.employee.department._id || request.employee.department;
    }
  }

  request.approvals.push({
    role,
    user: req.user._id,
    decision,
    note,
    at: new Date(),
  });

  if (decision === 'rejected') {
    request.status = 'rejected';
    request.rejectedBy = req.user._id;
    request.rejectionReason = note || 'Rejected';
    await request.save();
    return res.json({ success: true, request: publicLeave(request) });
  }

  // Advance along the chain; finance finalizes onto the sheet
  if (role === 'hod') request.status = 'pending_hr';
  else if (role === 'hr') request.status = 'pending_finance';
  else {
    request.status = 'approved';
    await applyLeaveToSheet(request, req.user._id);
  }

  await request.save();
  return res.json({ success: true, request: publicLeave(request) });
}));

module.exports = router;
