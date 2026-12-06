/**
 * Leave requests with an ordered approval chain (any staff roles).
 * Final step writes attendance codes for each working day.
 * Sick-leave medical documents are saved under uploads/leave/.
 */
const fs = require('fs');
const path = require('path');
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
const { OVL_HOURS_PER_DAY, otHourBalance } = require('../utils/otBalance');
const { approvalChainForEmployee } = require('../utils/leaveApprovers');
const {
  absoluteLeavePath,
  deleteLeaveFiles,
  leaveUpload,
  saveLeaveFiles,
} = require('../utils/leaveUploads');

const router = express.Router();

/** Amra leave-request set (employee form + dashboard). */
const LEAVE_TYPES = {
  V: { label: 'Annual leave', balanceKey: 'annual' },
  U: { label: 'Unpaid leave', balanceKey: null },
  S: { label: 'Sick leave', balanceKey: 'sick' },
  M: { label: 'Maternity', balanceKey: 'maternity' },
  PF: { label: 'Paternity', balanceKey: 'paternity' },
  OVL: { label: 'Overtime leave', balanceKey: 'ovl' },
  E: { label: 'Emergency leave', balanceKey: null },
  PT: { label: 'Public Taken', balanceKey: 'pt' },
};

/** Labels for older stored types still visible in history. */
const LEGACY_TYPE_LABELS = {
  I: 'Work injury',
};

// Codes counted into the leave-balance box on every approval level
const BALANCE_CODES = ['OW', 'OT', 'PW', 'PT', 'V', 'S', 'M', 'PF', 'E', 'U', 'I', 'Ab', 'OVL'];

const OPEN_STATUSES = ['pending', 'pending_hod', 'pending_hr', 'pending_finance'];
const LEGACY_STATUS_BY_ROLE = {
  hod: 'pending_hod',
  hr: 'pending_hr',
  finance: 'pending_finance',
};

function statusLabelFor(request) {
  if (request.status === 'approved') return 'Approved';
  if (request.status === 'rejected') return 'Rejected';
  if (request.status === 'returned') return 'Sent back · needs your update';
  const step = request.chain?.[request.pendingStep || 0];
  if (step?.roleLabel || step?.name) {
    const who = step.roleLabel || 'Approver';
    return step.name ? `Waiting for ${who} · ${step.name}` : `Waiting for ${who}`;
  }
  if (request.status === 'pending_hod') return 'Waiting for HOD';
  if (request.status === 'pending_hr') return 'Waiting for HR';
  if (request.status === 'pending_finance') return 'Waiting for finance';
  return 'Pending approval';
}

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
  // Use find() (not aggregate) so Mongoose casts employee id reliably
  const employeeObjectId = mongoose.isValidObjectId(employeeId)
    ? new mongoose.Types.ObjectId(String(employeeId))
    : employeeId;

  const used = await Attendance.countDocuments({
    employee: employeeObjectId,
    code: type,
  });

  const pendingMatch = {
    employee: employeeObjectId,
    type,
    status: { $in: OPEN_STATUSES },
  };
  if (excludeRequestId) pendingMatch._id = { $ne: excludeRequestId };

  const pendingRows = await LeaveRequest.find(pendingMatch).select('dayCount days');
  const pending = pendingRows.reduce((sum, row) => {
    const count = Number(row.dayCount);
    if (Number.isFinite(count) && count > 0) return sum + count;
    return sum + (Array.isArray(row.days) ? row.days.length : 0);
  }, 0);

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
  const chain = (request.chain || []).map((step) => ({
    userId: String(step.user?._id || step.user),
    name: step.name || '',
    roleLabel: step.roleLabel || '',
    roleKind: step.roleKind || '',
    step: step.step ?? 0,
  }));
  return {
    id: String(request._id),
    type: request.type,
    typeLabel: LEAVE_TYPES[request.type]?.label || LEGACY_TYPE_LABELS[request.type] || request.type,
    startDate: request.startDate,
    endDate: request.endDate,
    days: request.days,
    dayCount: request.dayCount,
    reason: request.reason || '',
    status: request.status,
    statusLabel: statusLabelFor(request),
    pendingStep: request.pendingStep || 0,
    pendingApproverId: request.pendingApprover
      ? String(request.pendingApprover._id || request.pendingApprover)
      : null,
    chain,
    exceedsBalance: Boolean(request.exceedsBalance),
    balances: balances || null,
    attachments: (request.attachments || []).map((item, index) => ({
      name: item.name || 'file',
      size: item.size || 0,
      type: item.type || '',
      url: `/api/leaves/${String(request._id)}/files/${index}`,
    })),
    approvals: (request.approvals || []).map((item) => {
      const actor = item.user && item.user._id ? item.user : null;
      return {
        role: item.role,
        step: item.step ?? null,
        userId: String(actor?._id || item.user),
        userName: actor?.name || '',
        decision: item.decision,
        note: item.note || '',
        at: item.at,
      };
    }),
    rejectionReason: request.rejectionReason || '',
    returnReason: request.returnReason || '',
    returnedAt: request.returnedAt || null,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    employee: employee && employee._id
      ? {
        id: String(employee._id),
        name: employee.name || '',
        email: employee.email || '',
        jobTitle: employee.jobTitle || '',
        department: employee.department
          ? {
            id: String(employee.department._id || employee.department),
            name: employee.department.name || '',
          }
          : null,
      }
      : {
        id: String(request.employee?._id || request.employee || ''),
        name: '',
        email: '',
        jobTitle: '',
        department: null,
      },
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

/** True when the signed-in user may download this leave's attachments. */
async function canAccessLeaveFiles(req, request) {
  const companyId = companyIdOf(req.user);
  if (!companyId || String(request.company) !== String(companyId)) return false;

  const userId = String(req.user._id);
  const employeeId = String(request.employee?._id || request.employee);
  if (employeeId === userId) return true;
  if (req.user.role === 'company' || req.user.role === 'hr' || req.user.role === 'finance') return true;

  const inChain = (request.chain || []).some((step) => String(step.user?._id || step.user) === userId);
  if (inChain) return true;
  const inApprovals = (request.approvals || []).some((step) => String(step.user?._id || step.user) === userId);
  if (inApprovals) return true;

  if (req.user.role === 'hod') {
    const heads = await Department.find({ company: companyId, head: req.user._id }).select('_id');
    const allowed = new Set(heads.map((department) => String(department._id)));
    const requestDeptId = request.department ? String(request.department) : '';
    const employeeDeptId = request.employee?.department
      ? String(request.employee.department._id || request.employee.department)
      : '';
    if ((requestDeptId && allowed.has(requestDeptId)) || (employeeDeptId && allowed.has(employeeDeptId))) {
      return true;
    }
  }

  return false;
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

  // Only real leave request codes — never Ph (public holiday) or OD (off day)
  const types = [];
  for (const [code, meta] of Object.entries(LEAVE_TYPES)) {
    if (code === 'Ph' || code === 'OD' || code === 'PH') continue;
    if (code === 'M' && gender === 'male') continue;
    if (code === 'PF' && gender === 'female') continue;

    let entitlementDays = null;
    if (code === 'V') entitlementDays = entitlements.annualEntitlement;
    if (code === 'S') entitlementDays = entitlements.sickEntitlement;
    if (code === 'M') entitlementDays = entitlements.maternityEntitlement;
    if (code === 'PF') entitlementDays = entitlements.paternityEntitlement;

    let usedDays = null;
    let waitingDays = null;
    let remainingDays = null;
    if (entitlementDays != null) {
      const usage = await usedAndPendingDays(req.user._id, code);
      usedDays = usage.used;
      waitingDays = usage.pending;
      remainingDays = remainingForType(entitlements, code, usage.committed);
    }

    if (code === 'OVL') {
      const ot = await otHourBalance(req.user._id);
      const usage = await usedAndPendingDays(req.user._id, 'OVL');
      usedDays = usage.used;
      waitingDays = usage.pending;
      entitlementDays = Math.floor((ot.otHoursAvailable + (usage.used * OVL_HOURS_PER_DAY)) / OVL_HOURS_PER_DAY);
      remainingDays = Math.floor(ot.otHoursAvailable / OVL_HOURS_PER_DAY);
    }

    if (code === 'PT') {
      const ot = await otHourBalance(req.user._id);
      const counts = await countsForEmployee(req.user._id);
      const balances = balancesFromCounts(counts, { ...entitlements, ...ot });
      const usage = await usedAndPendingDays(req.user._id, 'PT');
      usedDays = usage.used;
      waitingDays = usage.pending;
      entitlementDays = Math.max(0, (balances.compensatoryAvailable || 0) + usage.committed);
      remainingDays = Math.max(0, (balances.compensatoryAvailable || 0) - usage.pending);
    }

    types.push({
      code,
      label: meta.label,
      needsMedical: code === 'S',
      genderOnly: code === 'M' ? 'female' : code === 'PF' ? 'male' : null,
      entitlementDays,
      usedDays,
      waitingDays,
      remainingDays,
    });
  }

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
router.get('/history', requireRole('employee', 'hod', 'hr', 'finance', 'company'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  // Anyone who acted, or still waiting later in a chain they already passed
  const filter = {
    company: companyId,
    $or: [
      { 'approvals.user': req.user._id },
      { 'chain.user': req.user._id, status: { $in: [...OPEN_STATUSES, 'approved', 'rejected', 'returned'] } },
    ],
  };

  if (req.user.role === 'company') {
    delete filter.$or;
    filter.status = { $in: [...OPEN_STATUSES, 'approved', 'rejected', 'returned'] };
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

/**
 * Approver queue: requests where this user is the current pendingApprover,
 * plus legacy HOD/HR/finance status queues for older requests without a chain.
 */
router.get('/queue', requireRole('employee', 'hod', 'hr', 'finance'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const filter = {
    company: companyId,
    status: { $in: OPEN_STATUSES },
    $or: [
      { pendingApprover: req.user._id },
    ],
  };

  // Legacy requests (no chain / no pendingApprover) still route by role status
  const legacyStatus = LEGACY_STATUS_BY_ROLE[req.user.role];
  if (legacyStatus) {
    if (req.user.role === 'hod') {
      let departments = await Department.find({ company: companyId, head: req.user._id }).select('_id');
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
      filter.$or.push({
        status: legacyStatus,
        $or: [{ chain: { $size: 0 } }, { chain: { $exists: false } }],
        department: { $in: departmentIds },
      });
    } else {
      filter.$or.push({
        status: legacyStatus,
        $or: [{ chain: { $size: 0 } }, { chain: { $exists: false } }],
      });
    }
  }

  const rows = await LeaveRequest.find(filter)
    .populate(leaveListPopulate)
    .sort({ createdAt: 1 })
    .limit(200);

  return res.json({
    success: true,
    requests: await publicLeaveList(rows, companyId),
  });
}));

/** Employee: create leave request (multipart: fields + optional files). */
router.post('/', requireRole('employee'), leaveUpload.array('files', 5), asyncHandler(async (req, res) => {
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

  const uploaded = type === 'S' ? (req.files || []) : [];
  if (type === 'S' && uploaded.length === 0) {
    return res.status(400).json({ success: false, message: 'Attach a medical report for sick leave' });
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
  if (balanceKey === 'annual' || balanceKey === 'sick' || balanceKey === 'maternity' || balanceKey === 'paternity') {
    const { committed } = await usedAndPendingDays(req.user._id, type);
    const remaining = remainingForType(entitlements, type, committed);
    if (remaining != null && days.length > remaining) exceedsBalance = true;
  }
  if (type === 'OVL') {
    const ot = await otHourBalance(req.user._id);
    const need = days.length * OVL_HOURS_PER_DAY;
    if (ot.otHoursAvailable < need) {
      return res.status(400).json({
        success: false,
        message: `Not enough OT hours for overtime leave (need ${need}h, have ${ot.otHoursAvailable}h)`,
      });
    }
  }
  if (type === 'PT') {
    const ot = await otHourBalance(req.user._id);
    const counts = await countsForEmployee(req.user._id);
    const balances = balancesFromCounts(counts, { ...entitlements, ...ot });
    const { pending } = await usedAndPendingDays(req.user._id, 'PT');
    const available = (balances.compensatoryAvailable || 0) - pending;
    if (days.length > available) {
      return res.status(400).json({
        success: false,
        message: `Not enough public-holiday / compensatory credit (need ${days.length}, have ${Math.max(0, available)})`,
      });
    }
  }

  const departmentId = req.user.department?._id || req.user.department || null;
  const chain = await approvalChainForEmployee(req.user, companyId);
  if (!chain.snapshot.length) {
    return res.status(400).json({
      success: false,
      message: 'Ask your company admin to set who approves your leave',
    });
  }

  const first = chain.snapshot[0];
  const leaveId = new mongoose.Types.ObjectId();
  let attachments = [];
  try {
    attachments = saveLeaveFiles({ companyId, leaveId, files: uploaded });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Could not save attachments' });
  }

  const request = await LeaveRequest.create({
    _id: leaveId,
    company: companyId,
    employee: req.user._id,
    department: departmentId,
    type,
    startDate,
    endDate,
    days,
    dayCount: days.length,
    reason,
    status: 'pending',
    chain: chain.snapshot,
    pendingStep: 0,
    pendingApprover: first.user,
    exceedsBalance,
    attachments,
  });

  return res.status(201).json({ success: true, request: publicLeave(request, req.user) });
}));

/** Approver: approve, reject, or send back a leave request. */
router.post('/:id/decision', requireRole('employee', 'hod', 'hr', 'finance'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }

  const decision = String(req.body.decision || '').trim().toLowerCase();
  if (decision !== 'approved' && decision !== 'rejected' && decision !== 'returned') {
    return res.status(400).json({ success: false, message: 'Choose approved, rejected, or returned' });
  }
  const note = cleanText(req.body.note).slice(0, 300);
  if (decision === 'returned' && !note) {
    return res.status(400).json({
      success: false,
      message: 'Add a comment explaining what the employee should fix or attach',
    });
  }

  const request = await LeaveRequest.findOne({ _id: req.params.id, company: companyId })
    .populate(leaveListPopulate);
  if (!request) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }

  if (!OPEN_STATUSES.includes(request.status)) {
    return res.status(400).json({ success: false, message: 'This request is not waiting for approval' });
  }

  const hasChain = Array.isArray(request.chain) && request.chain.length > 0;
  let stepMeta = null;

  if (hasChain) {
    const stepIndex = request.pendingStep || 0;
    stepMeta = request.chain[stepIndex];
    if (!stepMeta || String(stepMeta.user) !== String(req.user._id)) {
      // Also allow match via pendingApprover
      if (!request.pendingApprover || String(request.pendingApprover) !== String(req.user._id)) {
        return res.status(403).json({
          success: false,
          message: 'This request is waiting for a different approver',
        });
      }
      stepMeta = stepMeta || {
        roleLabel: req.user.customRole?.name || req.user.role || 'Approver',
        step: stepIndex,
      };
    }
  } else {
    // Legacy role-based requests
    const expectedStatus = LEGACY_STATUS_BY_ROLE[req.user.role];
    if (!expectedStatus || request.status !== expectedStatus) {
      return res.status(400).json({ success: false, message: 'This request is not waiting for your approval' });
    }
    if (req.user.role === 'hod') {
      const heads = await Department.find({ company: companyId, head: req.user._id }).select('_id');
      const allowed = new Set(heads.map((department) => String(department._id)));
      const requestDeptId = request.department ? String(request.department) : '';
      const employeeDeptId = request.employee?.department
        ? String(request.employee.department._id || request.employee.department)
        : '';
      if (!(requestDeptId && allowed.has(requestDeptId)) && !(employeeDeptId && allowed.has(employeeDeptId))) {
        return res.status(403).json({ success: false, message: 'This request is not in your department' });
      }
    }
    stepMeta = {
      roleLabel: req.user.role === 'hod' ? 'HOD' : req.user.role === 'hr' ? 'HR' : 'Finance',
      step: 0,
    };
  }

  const stepIndex = hasChain ? (request.pendingStep || 0) : 0;

  request.approvals.push({
    role: stepMeta.roleLabel || req.user.role || 'Approver',
    step: stepMeta.step ?? stepIndex,
    user: req.user._id,
    decision,
    note,
    at: new Date(),
  });

  if (decision === 'returned') {
    request.status = 'returned';
    request.returnReason = note;
    request.returnedBy = req.user._id;
    request.returnedAt = new Date();
    // Keep pendingStep so resubmit returns to the same approver
    request.pendingApprover = null;
    await request.save();
    return res.json({ success: true, request: publicLeave(request) });
  }

  if (decision === 'rejected') {
    request.status = 'rejected';
    request.rejectedBy = req.user._id;
    request.rejectionReason = note || 'Rejected';
    request.pendingApprover = null;
    await request.save();
    return res.json({ success: true, request: publicLeave(request) });
  }

  // Clear any previous return markers when approving onward
  request.returnReason = '';
  request.returnedBy = null;
  request.returnedAt = null;

  if (hasChain) {
    const nextStep = (request.pendingStep || 0) + 1;
    if (nextStep >= request.chain.length) {
      request.status = 'approved';
      request.pendingApprover = null;
      await applyLeaveToSheet(request, req.user._id);
    } else {
      request.status = 'pending';
      request.pendingStep = nextStep;
      request.pendingApprover = request.chain[nextStep].user;
    }
  } else {
    // Legacy advance: hod → hr → finance → approved
    if (req.user.role === 'hod') request.status = 'pending_hr';
    else if (req.user.role === 'hr') request.status = 'pending_finance';
    else {
      request.status = 'approved';
      await applyLeaveToSheet(request, req.user._id);
    }
  }

  await request.save();
  return res.json({ success: true, request: publicLeave(request) });
}));

/** Download a stored leave attachment (employee, approvers, company staff). */
router.get('/:id/files/:index', requireRole('employee', 'hod', 'hr', 'finance', 'company'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }

  const request = await LeaveRequest.findOne({ _id: req.params.id, company: companyId })
    .populate({ path: 'employee', select: 'department', populate: { path: 'department', select: '_id' } });

  if (!request) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }
  if (!(await canAccessLeaveFiles(req, request))) {
    return res.status(403).json({ success: false, message: 'You do not have access to this file' });
  }

  const index = Number(req.params.index);
  const attachment = request.attachments?.[index];
  if (!attachment?.path) {
    return res.status(404).json({ success: false, message: 'Attachment not found' });
  }

  let absolute;
  try {
    absolute = absoluteLeavePath(attachment.path);
  } catch {
    return res.status(404).json({ success: false, message: 'Attachment not found' });
  }
  if (!fs.existsSync(absolute)) {
    return res.status(404).json({ success: false, message: 'Attachment file is missing on the server' });
  }

  res.setHeader('Content-Type', attachment.type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${path.basename(attachment.name || 'file')}"`);
  return res.sendFile(absolute);
}));

/** Employee: resubmit a returned leave request (same approver step). */
router.post('/:id/resubmit', requireRole('employee'), leaveUpload.array('files', 5), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }

  const request = await LeaveRequest.findOne({
    _id: req.params.id,
    company: companyId,
    employee: req.user._id,
  }).populate(leaveListPopulate);

  if (!request) {
    return res.status(404).json({ success: false, message: 'Leave request not found' });
  }
  if (request.status !== 'returned') {
    return res.status(400).json({ success: false, message: 'Only sent-back requests can be resubmitted' });
  }

  const startDate = String(req.body.startDate || request.startDate);
  const endDate = String(req.body.endDate || request.endDate);
  if (!isISODate(startDate) || !isISODate(endDate)) {
    return res.status(400).json({ success: false, message: 'Choose valid start and end dates' });
  }
  if (startDate > endDate) {
    return res.status(400).json({ success: false, message: 'End date must be on or after the start date' });
  }

  const reason = cleanText(req.body.reason ?? request.reason);
  if (reason.length > 500) {
    return res.status(400).json({ success: false, message: 'Reason must be 500 characters or fewer' });
  }

  let attachments = request.type === 'S' ? (request.attachments || []) : [];
  if (request.type === 'S') {
    const uploaded = req.files || [];
    if (uploaded.length) {
      let saved = [];
      try {
        saved = saveLeaveFiles({ companyId, leaveId: request._id, files: uploaded });
      } catch (err) {
        return res.status(400).json({ success: false, message: err.message || 'Could not save attachments' });
      }
      deleteLeaveFiles(attachments);
      attachments = saved;
    }
    if (attachments.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Attach a medical report for sick leave',
      });
    }
  } else if ((req.files || []).length) {
    // Ignore uploads for non-sick leave
    attachments = [];
  }

  const days = await workingDaysInRange(companyId, startDate, endDate);
  if (days.length === 0) {
    return res.status(400).json({ success: false, message: 'That range has no working days' });
  }

  const company = await Company.findById(companyId);
  const entitlements = entitlementsFor(req.user, company);
  const type = request.type;
  let exceedsBalance = false;
  const balanceKey = LEAVE_TYPES[type]?.balanceKey;
  if (balanceKey === 'annual' || balanceKey === 'sick' || balanceKey === 'maternity' || balanceKey === 'paternity') {
    const { committed } = await usedAndPendingDays(req.user._id, type, request._id);
    const remaining = remainingForType(entitlements, type, committed);
    if (remaining != null && days.length > remaining) exceedsBalance = true;
  }
  if (type === 'OVL') {
    const ot = await otHourBalance(req.user._id);
    const need = days.length * OVL_HOURS_PER_DAY;
    if (ot.otHoursAvailable < need) {
      return res.status(400).json({
        success: false,
        message: `Not enough OT hours for overtime leave (need ${need}h, have ${ot.otHoursAvailable}h)`,
      });
    }
  }
  if (type === 'PT') {
    const ot = await otHourBalance(req.user._id);
    const counts = await countsForEmployee(req.user._id);
    const balances = balancesFromCounts(counts, { ...entitlements, ...ot });
    const { pending } = await usedAndPendingDays(req.user._id, 'PT', request._id);
    const available = (balances.compensatoryAvailable || 0) - pending;
    if (days.length > available) {
      return res.status(400).json({
        success: false,
        message: `Not enough public-holiday / compensatory credit (need ${days.length}, have ${Math.max(0, available)})`,
      });
    }
  }

  const stepIndex = request.pendingStep || 0;
  const step = request.chain?.[stepIndex];
  if (!step?.user) {
    return res.status(400).json({ success: false, message: 'This request has no approver to return to' });
  }

  request.startDate = startDate;
  request.endDate = endDate;
  request.days = days;
  request.dayCount = days.length;
  request.reason = reason;
  request.attachments = attachments;
  request.exceedsBalance = exceedsBalance;
  request.status = 'pending';
  request.pendingApprover = step.user;
  request.returnReason = '';
  // Keep returnedBy/returnedAt for trail; new approvals continue after resubmit

  await request.save();
  await request.populate(leaveListPopulate);
  return res.json({ success: true, request: publicLeave(request, req.user) });
}));

module.exports = router;
