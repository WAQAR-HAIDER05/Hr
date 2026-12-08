/**
 * Attendance & leave reports.
 * Access: company (management) · hr · hod (authorized departments only).
 * Financial fields are company/management only.
 */
const express = require('express');
const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const Department = require('../models/Department');
const TimePunch = require('../models/TimePunch');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth } = require('../middleware/auth');
const { requireReportsAccess } = require('../utils/moduleAccess');
const { isISODate, todayISO } = require('../utils/validators');
const { daysOfMonth, isMonth, publicCatalog } = require('../utils/attendanceCodes');
const LeaveRequest = require('../models/LeaveRequest');
const OvertimeRequest = require('../models/OvertimeRequest');
const { entitlementsFor, policyOf } = require('../utils/leavePolicy');
const { OPEN_LEAVE_STATUSES } = require('../utils/leaveUsage');
const { OVL_HOURS_PER_DAY } = require('../utils/otBalance');
const { hoursBetween } = require('../utils/punches');
const { hodScope } = require('../utils/hodScope');
const {
  leaveFinancialValue,
  overtimeFinancialValue,
  hourlyRateOf,
  dailyRateOf,
  financialPolicyMeta,
  canViewFinancial,
} = require('../utils/financialCost');

const LEAVE_TYPE_LABELS = {
  V: 'Annual leave',
  U: 'Unpaid leave',
  S: 'Sick leave',
  M: 'Maternity',
  PF: 'Paternity',
  OVL: 'Overtime leave',
  E: 'Emergency leave',
  PT: 'Public Taken',
};

const VACATION_KINDS = new Set([
  'balance',
  'balance-approved',
  'taken',
  'current',
  'approved',
  'pending',
]);

const router = express.Router();
const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];

/** Codes available in the vacation/day-type filter (OW shown as OFF in UI). */
const REPORT_TYPES = [
  { code: 'V', label: 'Annual leave' },
  { code: 'PH', label: 'Public holiday (PH)' },
  { code: 'OW', label: 'OFF · Off work day (OW)' },
  { code: 'PW', label: 'PW · Paid / holiday work' },
  { code: 'U', label: 'Unpaid leave' },
  { code: 'S', label: 'Sick leave' },
  { code: 'M', label: 'Maternity' },
  { code: 'PF', label: 'Paternity' },
  { code: 'E', label: 'Emergency leave' },
  { code: 'OT', label: 'Compensatory off (OT)' },
  { code: 'PT', label: 'Public Taken (PT)' },
  { code: 'OVL', label: 'Overtime leave (OVL)' },
];

const REPORT_TYPE_CODES = new Set(REPORT_TYPES.map((item) => item.code));
const CATALOG_LABEL = new Map(publicCatalog().map((item) => [item.code, item.label]));

router.use(requireAuth, requireReportsAccess);

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

/**
 * Resolve department/employee scope for the caller.
 * HOD is locked to headed departments; company/HR see whole company (optional filters).
 * Financial report fields: management (company) and HR only.
 */
async function resolveReportAccess(req, res, companyId) {
  const requestedDeptIds = parseIdList(req.query.departmentIds).map(String);
  const requestedEmployeeIds = parseIdList(req.query.employeeIds).map(String);
  const includeFinancial = canViewFinancial(req.user.role);
  let allowedDepartmentIds = null;
  let scope = 'whole_company';

  if (req.user.role === 'hod') {
    const scoped = await hodScope(companyId, req.user._id);
    allowedDepartmentIds = scoped.departmentIds.map((id) => String(id));
    scope = 'authorized_departments';
    if (!allowedDepartmentIds.length) {
      res.status(403).json({
        success: false,
        message: 'No authorized departments for this account',
      });
      return null;
    }
  }

  let departmentIds = requestedDeptIds;
  let emptyScope = false;
  if (allowedDepartmentIds) {
    if (departmentIds.length) {
      departmentIds = departmentIds.filter((id) => allowedDepartmentIds.includes(id));
      if (!departmentIds.length) emptyScope = true;
    } else {
      departmentIds = [...allowedDepartmentIds];
    }
  }

  return {
    departmentIds,
    employeeIds: requestedEmployeeIds,
    allowedDepartmentIds,
    includeFinancial,
    scope,
    role: req.user.role,
    emptyScope,
  };
}

function applyStaffScope(staffFilter, access) {
  if (access.emptyScope) {
    staffFilter._id = { $in: [] };
    return staffFilter;
  }
  if (access.departmentIds.length) {
    staffFilter.department = { $in: access.departmentIds };
  }
  if (access.employeeIds.length) {
    staffFilter._id = { $in: access.employeeIds };
  }
  return staffFilter;
}

function parseIdList(raw) {
  if (raw == null || raw === '') return [];
  const parts = Array.isArray(raw)
    ? raw
    : String(raw).split(',').map((part) => part.trim()).filter(Boolean);
  return parts.filter((id) => mongoose.isValidObjectId(id));
}

function parseTypeList(raw) {
  if (raw == null || raw === '') return [...REPORT_TYPE_CODES];
  const parts = Array.isArray(raw)
    ? raw
    : String(raw).split(',').map((part) => part.trim().toUpperCase()).filter(Boolean);
  const codes = parts.filter((code) => REPORT_TYPE_CODES.has(code));
  return codes.length ? codes : [...REPORT_TYPE_CODES];
}

function addDaysISO(isoDate, delta) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day + delta);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function weekRangeContaining(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = date.getDay();
  const offset = weekday === 0 ? -6 : 1 - weekday;
  date.setDate(date.getDate() + offset);
  const start = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { start, end: addDaysISO(start, 6) };
}

function resolveReportRange(query, today) {
  const period = String(query.period || 'month').trim().toLowerCase();

  if (period === 'today') {
    return { period: 'today', start: today, end: today, label: 'Today' };
  }

  if (period === 'week' || period === 'this_week') {
    let { start, end } = weekRangeContaining(today);
    if (end > today) end = today;
    return { period: 'week', start, end, label: 'This week' };
  }

  if (period === 'year' || period === 'this_year') {
    const year = today.slice(0, 4);
    return { period: 'year', start: `${year}-01-01`, end: today, label: 'This year' };
  }

  if (period === 'custom') {
    const from = String(query.from || '').trim();
    const to = String(query.to || '').trim();
    if (!isISODate(from) || !isISODate(to)) {
      return { error: 'Choose a valid custom start and end date' };
    }
    if (from > to) {
      return { error: 'End date must be on or after the start date' };
    }
    const end = to > today ? today : to;
    return { period: 'custom', start: from, end, label: `${from} → ${end}` };
  }

  // month / this_month (default)
  const month = isMonth(String(query.month || ''))
    ? String(query.month)
    : today.slice(0, 7);
  const days = daysOfMonth(month);
  const start = days[0];
  const monthEnd = days[days.length - 1];
  const end = month === today.slice(0, 7) ? today : monthEnd;
  return {
    period: 'month',
    start,
    end,
    month,
    label: month === today.slice(0, 7) ? 'This month' : month,
  };
}

function publicEmployee(user, includeFinancial = false) {
  const department = user.department && user.department._id
    ? { id: String(user.department._id), name: user.department.name || '' }
    : null;
  const payload = {
    id: String(user._id),
    name: user.name || '',
    email: user.email || '',
    jobTitle: user.jobTitle || '',
    role: user.role || '',
    department,
  };
  if (includeFinancial) {
    payload.dailyLeaveCost = dailyRateOf(user);
  }
  return payload;
}

function leaveStatusLabel(status) {
  if (status === 'approved') return 'Approved';
  if (status === 'rejected') return 'Rejected';
  if (status === 'returned') return 'Sent back';
  if (String(status || '').startsWith('pending')) return 'Pending approval';
  return status || 'Unknown';
}

function dayCountOf(request) {
  const count = Number(request.dayCount);
  if (Number.isFinite(count) && count > 0) return count;
  return Array.isArray(request.days) ? request.days.length : 0;
}

function rangesOverlap(startA, endA, startB, endB) {
  return startA <= endB && endA >= startB;
}

function upcomingApprovedDays(request, today) {
  if (request.status !== 'approved') return 0;
  const days = Array.isArray(request.days) ? request.days : [];
  if (days.length) {
    return days.filter((date) => date >= today).length;
  }
  if (request.endDate && request.endDate < today) return 0;
  if (request.startDate && request.startDate >= today) return dayCountOf(request);
  // Ongoing approved leave: count remaining calendar span roughly via dayCount if end >= today
  if (request.endDate && request.endDate >= today) return dayCountOf(request);
  return 0;
}

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

function formatClock(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/** Filter options for the reports page (scoped by role). */
router.get('/filters', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const departmentQuery = { company: companyId };
  if (access.allowedDepartmentIds) {
    departmentQuery._id = { $in: access.allowedDepartmentIds };
  }

  const staffFilter = applyStaffScope(
    { company: companyId, role: { $in: STAFF_ROLES } },
    { departmentIds: access.allowedDepartmentIds || [], employeeIds: [] },
  );

  const selectFields = access.includeFinancial
    ? 'name email jobTitle role department gender hireDate dailyLeaveCost'
    : 'name email jobTitle role department gender hireDate';

  const [company, departments, employees] = await Promise.all([
    Company.findById(companyId).select('name policy'),
    Department.find(departmentQuery).select('name').sort({ name: 1 }),
    User.find(staffFilter)
      .select(selectFields)
      .populate('department', 'name')
      .sort({ name: 1 }),
  ]);

  const policy = policyOf(company);

  return res.json({
    success: true,
    company: {
      id: String(companyId),
      name: company?.name || req.user.company?.name || 'Whole company',
      scope: access.scope,
    },
    access: {
      role: access.role,
      scope: access.scope,
      canViewFinancial: access.includeFinancial,
      lockedDepartments: Boolean(access.allowedDepartmentIds),
    },
    financialPolicy: access.includeFinancial ? financialPolicyMeta(policy) : null,
    departments: departments.map((department) => ({
      id: String(department._id),
      name: department.name || '',
    })),
    employees: employees.map((user) => publicEmployee(user, access.includeFinancial)),
    types: REPORT_TYPES,
    standardWorkingHours: policy.standardWorkingHours,
    vacationKinds: [
      { value: 'balance', label: 'A · Vacation balance up-to-date' },
      { value: 'balance-approved', label: 'B · Balance with approved vacations' },
      { value: 'taken', label: 'C · Vacations taken in period' },
      { value: 'current', label: 'D · Currently on vacation' },
      { value: 'approved', label: 'E · Approved vacations' },
      { value: 'pending', label: 'F · Pending vacations' },
    ],
  });
}));

/** Attendance / leave day marks matching combined filters. */
router.get('/attendance-leave', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const { departmentIds, employeeIds } = access;
  const types = parseTypeList(req.query.types);

  const staffFilter = applyStaffScope(
    { company: companyId, role: { $in: STAFF_ROLES } },
    access,
  );

  const staff = await User.find(staffFilter)
    .select('name email jobTitle role department')
    .populate('department', 'name')
    .sort({ name: 1 });

  const staffIds = staff.map((user) => user._id);
  const staffById = new Map(staff.map((user) => [String(user._id), user]));

  if (!staffIds.length) {
    return res.json({
      success: true,
      range: {
        period: range.period,
        startDate: range.start,
        endDate: range.end,
        label: range.label,
      },
      filters: {
        company: access.scope,
        departmentIds,
        employeeIds,
        types,
      },
      rows: [],
      totalsByCode: {},
      rowCount: 0,
    });
  }

  const records = await Attendance.find({
    employee: { $in: staffIds },
    date: { $gte: range.start, $lte: range.end },
    code: { $in: types },
  })
    .select('employee date code')
    .sort({ date: -1, employee: 1 });

  const totalsByCode = {};
  const rows = [];
  for (const record of records) {
    const employee = staffById.get(String(record.employee));
    if (!employee) continue;
    const code = record.code;
    totalsByCode[code] = (totalsByCode[code] || 0) + 1;
    rows.push({
      id: String(record._id),
      date: record.date,
      code,
      codeLabel: CATALOG_LABEL.get(code) || code,
      employee: {
        id: String(employee._id),
        name: employee.name || '',
        email: employee.email || '',
        jobTitle: employee.jobTitle || '',
      },
      department: employee.department && employee.department._id
        ? { id: String(employee.department._id), name: employee.department.name || '' }
        : null,
    });
  }

  return res.json({
    success: true,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    filters: {
      company: access.scope,
      departmentIds,
      employeeIds,
      types,
    },
    rows,
    totalsByCode,
    rowCount: rows.length,
  });
}));

/**
 * Individual employee attendance report from clock punches.
 * Uses company standardWorkingHours (default 9) for OT vs short hours.
 */
router.get('/employee-attendance', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const employeeId = String(req.query.employeeId || '').trim();
  if (!mongoose.isValidObjectId(employeeId)) {
    return res.status(400).json({ success: false, message: 'Choose an employee' });
  }

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const [company, employee] = await Promise.all([
    Company.findById(companyId).select('policy name'),
    User.findOne({
      _id: employeeId,
      company: companyId,
      role: { $in: STAFF_ROLES },
    })
      .select('name email jobTitle role department')
      .populate('department', 'name'),
  ]);

  if (!employee) {
    return res.status(404).json({ success: false, message: 'Employee not found in this company' });
  }

  if (access.allowedDepartmentIds) {
    const deptId = String(employee.department?._id || employee.department || '');
    if (!access.allowedDepartmentIds.includes(deptId)) {
      return res.status(403).json({
        success: false,
        message: 'Employee is outside your authorized departments',
      });
    }
  }

  const policy = policyOf(company);
  const standardHours = Number(policy.standardWorkingHours) || 9;

  const punches = await TimePunch.find({
    company: companyId,
    employee: employee._id,
    date: { $gte: range.start, $lte: range.end },
  }).sort({ date: 1, clockIn: 1 });

  const person = publicEmployee(employee, access.includeFinancial);
  let totalWorkedHours = 0;
  let totalOvertimeHours = 0;
  let totalShortHours = 0;
  let completeDays = 0;
  let openDays = 0;

  const rows = punches.map((punch) => {
    const workedHours = punch.clockOut ? hoursBetween(punch.clockIn, punch.clockOut) : null;
    let variation = null;
    let overtimeHours = null;
    let shortHours = null;

    if (workedHours != null) {
      variation = round2(workedHours - standardHours);
      overtimeHours = round2(Math.max(0, variation));
      shortHours = round2(Math.max(0, -variation));
      totalWorkedHours += workedHours;
      totalOvertimeHours += overtimeHours;
      totalShortHours += shortHours;
      completeDays += 1;
    } else {
      openDays += 1;
    }

    return {
      id: String(punch._id),
      employeeId: person.id,
      employeeName: person.name,
      department: person.department,
      date: punch.date,
      signIn: formatClock(punch.clockIn),
      signOut: formatClock(punch.clockOut),
      workedHours,
      variation,
      overtimeHours,
      shortHours,
      incomplete: !punch.clockOut,
    };
  });

  return res.json({
    success: true,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    employee: person,
    standardWorkingHours: standardHours,
    rows,
    summary: {
      daysWithPunches: rows.length,
      completeDays,
      openDays,
      totalWorkedHours: round2(totalWorkedHours),
      totalOvertimeHours: round2(totalOvertimeHours),
      totalShortHours: round2(totalShortHours),
      hoursAboveStandard: round2(totalOvertimeHours),
      hoursBelowStandard: round2(totalShortHours),
    },
  });
}));

/**
 * Vacation & leave reports (A–F).
 * kind=balance|balance-approved|taken|current|approved|pending
 */
router.get('/vacations', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const kind = String(req.query.kind || 'balance').trim().toLowerCase();
  if (!VACATION_KINDS.has(kind)) {
    return res.status(400).json({ success: false, message: 'Choose a valid vacation report kind' });
  }

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope(
    { company: companyId, role: { $in: STAFF_ROLES } },
    access,
  );

  const staffSelect = access.includeFinancial
    ? 'name email jobTitle role department gender hireDate dailyLeaveCost'
    : 'name email jobTitle role department gender hireDate';

  const [company, staff] = await Promise.all([
    Company.findById(companyId),
    User.find(staffFilter)
      .select(staffSelect)
      .populate('department', 'name')
      .sort({ name: 1 }),
  ]);

  const staffIds = staff.map((user) => user._id);
  const emptyPayload = {
    success: true,
    kind,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    rows: [],
    rowCount: 0,
  };

  if (!staffIds.length) {
    return res.json(emptyPayload);
  }

  // ---- A / B: per-employee annual (V) balances ----
  if (kind === 'balance' || kind === 'balance-approved') {
    const [leaveRows, takenAgg] = await Promise.all([
      LeaveRequest.find({
        company: companyId,
        employee: { $in: staffIds },
        type: 'V',
        status: { $in: [...OPEN_LEAVE_STATUSES, 'approved'] },
      }).select('employee status dayCount days startDate endDate'),
      Attendance.aggregate([
        { $match: { employee: { $in: staffIds }, code: 'V' } },
        { $group: { _id: '$employee', count: { $sum: 1 } } },
      ]),
    ]);

    const takenByEmployee = new Map(takenAgg.map((row) => [String(row._id), row.count]));
    const pendingByEmployee = new Map();
    const upcomingByEmployee = new Map();
    const approvedDaysByEmployee = new Map();

    for (const request of leaveRows) {
      const key = String(request.employee);
      const days = dayCountOf(request);
      if (OPEN_LEAVE_STATUSES.includes(request.status)) {
        pendingByEmployee.set(key, (pendingByEmployee.get(key) || 0) + days);
      }
      if (request.status === 'approved') {
        approvedDaysByEmployee.set(key, (approvedDaysByEmployee.get(key) || 0) + days);
        const upcoming = upcomingApprovedDays(request, today);
        if (upcoming) {
          upcomingByEmployee.set(key, (upcomingByEmployee.get(key) || 0) + upcoming);
        }
      }
    }

    const rows = staff.map((user) => {
      const key = String(user._id);
      const entitlements = entitlementsFor(user, company);
      const entitlement = entitlements.annualEntitlement || 0;
      const band = entitlements.annualBand || 'under5';
      const taken = takenByEmployee.get(key) || 0;
      const pending = pendingByEmployee.get(key) || 0;
      const approvedUpcoming = upcomingByEmployee.get(key) || 0;
      const approvedVacationDays = approvedDaysByEmployee.get(key) || 0;
      const remaining = entitlement - taken - pending - approvedUpcoming;
      const dailyCost = dailyRateOf(user);
      const person = publicEmployee(user, access.includeFinancial);

      const base = {
        id: key,
        employeeName: person.name,
        employeeId: person.id,
        department: person.department,
        entitlement,
        entitlementBand: band === 'from5' ? 21 : 14,
        annualBand: band,
        leaveAccumulated: entitlement,
        remainingBalance: remaining,
      };

      if (kind === 'balance-approved') {
        Object.assign(base, {
          approvedVacationDays,
          pendingVacationDays: pending,
        });
      } else {
        Object.assign(base, {
          leaveTaken: taken,
          approvedUpcomingLeave: approvedUpcoming,
          pendingLeaveRequests: pending,
        });
      }

      if (access.includeFinancial) {
        base.financialValue = leaveFinancialValue(Math.max(0, remaining), dailyCost);
        base.dailyLeaveCost = dailyCost;
        base.rateBasis = 'dailyLeaveCost';
      }

      return base;
    });

    return res.json({
      ...emptyPayload,
      financialPolicy: access.includeFinancial ? financialPolicyMeta(policyOf(company)) : null,
      rows,
      rowCount: rows.length,
    });
  }

  // ---- C / D / E / F: leave request rows ----
  const requestFilter = {
    company: companyId,
    employee: { $in: staffIds },
  };

  if (kind === 'pending') {
    requestFilter.status = { $in: OPEN_LEAVE_STATUSES };
  } else if (kind === 'approved' || kind === 'current') {
    requestFilter.status = 'approved';
  } else if (kind === 'taken') {
    // Any request overlapping the period (show status column)
    requestFilter.startDate = { $lte: range.end };
    requestFilter.endDate = { $gte: range.start };
  }

  let requests = await LeaveRequest.find(requestFilter)
    .populate({
      path: 'employee',
      select: access.includeFinancial
        ? 'name email jobTitle department dailyLeaveCost'
        : 'name email jobTitle department',
      populate: { path: 'department', select: 'name' },
    })
    .sort({ startDate: -1, createdAt: -1 });

  if (kind === 'approved') {
    requests = requests.filter((request) => rangesOverlap(
      request.startDate,
      request.endDate,
      range.start,
      range.end,
    ));
  }

  if (kind === 'current') {
    requests = requests.filter((request) => request.startDate <= today && request.endDate >= today);
  }

  const staffById = new Map(staff.map((user) => [String(user._id), user]));

  const rows = requests.map((request) => {
    const employeeDoc = request.employee?._id
      ? request.employee
      : staffById.get(String(request.employee));
    const person = employeeDoc
      ? publicEmployee(employeeDoc, access.includeFinancial)
      : {
        id: String(request.employee),
        name: 'Unknown',
        department: null,
      };
    const days = dayCountOf(request);
    const row = {
      id: String(request._id),
      employeeName: person.name,
      employeeId: person.id,
      department: person.department,
      vacationType: request.type,
      vacationTypeLabel: LEAVE_TYPE_LABELS[request.type] || request.type,
      startDate: request.startDate,
      endDate: request.endDate,
      returnDate: request.endDate,
      dayCount: days,
      status: request.status,
      statusLabel: leaveStatusLabel(request.status),
      submittedAt: request.createdAt || null,
    };
    if (access.includeFinancial) {
      const dailyCost = dailyRateOf(person.dailyLeaveCost ?? employeeDoc?.dailyLeaveCost);
      row.financialValue = leaveFinancialValue(days, dailyCost);
      row.dailyLeaveCost = dailyCost;
      row.rateBasis = 'dailyLeaveCost';
    }
    return row;
  });

  return res.json({
    ...emptyPayload,
    financialPolicy: access.includeFinancial ? financialPolicyMeta(policyOf(company)) : null,
    rows,
    rowCount: rows.length,
  });
}));

/**
 * Overtime report: lifetime OT bank + period accumulation, usage (OVL), remaining, financial value.
 * Hourly cost = dailyLeaveCost / standardWorkingHours (company policy day length).
 */
router.get('/overtime', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope(
    { company: companyId, role: { $in: STAFF_ROLES } },
    access,
  );

  const staffSelect = access.includeFinancial
    ? 'name email jobTitle role department dailyLeaveCost'
    : 'name email jobTitle role department';

  const [company, staff] = await Promise.all([
    Company.findById(companyId).select('policy name'),
    User.find(staffFilter)
      .select(staffSelect)
      .populate('department', 'name')
      .sort({ name: 1 }),
  ]);

  const policy = policyOf(company);
  const standardHours = Number(policy.standardWorkingHours) || 9;
  const staffIds = staff.map((user) => user._id);

  if (!staffIds.length) {
    return res.json({
      success: true,
      range: {
        period: range.period,
        startDate: range.start,
        endDate: range.end,
        label: range.label,
      },
      standardWorkingHours: standardHours,
      ovlHoursPerDay: OVL_HOURS_PER_DAY,
      rows: [],
      rowCount: 0,
    });
  }

  const [earnedLifetime, earnedPeriod, usedLifetime, usedPeriod] = await Promise.all([
    OvertimeRequest.aggregate([
      {
        $match: {
          company: companyId,
          employee: { $in: staffIds },
          status: 'approved',
          creditedHours: { $gt: 0 },
        },
      },
      { $group: { _id: '$employee', total: { $sum: '$creditedHours' } } },
    ]),
    OvertimeRequest.aggregate([
      {
        $match: {
          company: companyId,
          employee: { $in: staffIds },
          status: 'approved',
          date: { $gte: range.start, $lte: range.end },
          creditedHours: { $gt: 0 },
        },
      },
      { $group: { _id: '$employee', total: { $sum: '$creditedHours' } } },
    ]),
    Attendance.aggregate([
      { $match: { employee: { $in: staffIds }, code: 'OVL' } },
      { $group: { _id: '$employee', count: { $sum: 1 } } },
    ]),
    Attendance.aggregate([
      {
        $match: {
          employee: { $in: staffIds },
          code: 'OVL',
          date: { $gte: range.start, $lte: range.end },
        },
      },
      { $group: { _id: '$employee', count: { $sum: 1 } } },
    ]),
  ]);

  const earnedLifeMap = new Map(earnedLifetime.map((row) => [String(row._id), round2(row.total || 0)]));
  const earnedPeriodMap = new Map(earnedPeriod.map((row) => [String(row._id), round2(row.total || 0)]));
  const usedLifeMap = new Map(usedLifetime.map((row) => [String(row._id), round2((row.count || 0) * OVL_HOURS_PER_DAY)]));
  const usedPeriodMap = new Map(usedPeriod.map((row) => [String(row._id), round2((row.count || 0) * OVL_HOURS_PER_DAY)]));

  const rows = staff.map((user) => {
    const key = String(user._id);
    const person = publicEmployee(user, access.includeFinancial);
    const totalOvertimeHours = earnedLifeMap.get(key) || 0;
    const overtimeInPeriod = earnedPeriodMap.get(key) || 0;
    const overtimeUsed = usedLifeMap.get(key) || 0;
    const overtimeUsedInPeriod = usedPeriodMap.get(key) || 0;
    const remainingBalance = round2(totalOvertimeHours - overtimeUsed);

    const row = {
      id: key,
      employeeName: person.name,
      employeeId: person.id,
      department: person.department,
      totalOvertimeHours,
      overtimeInPeriod,
      overtimeUsed,
      overtimeUsedInPeriod,
      remainingBalance,
    };

    if (access.includeFinancial) {
      const dailyCost = dailyRateOf(user);
      const hourlyCost = hourlyRateOf(dailyCost, standardHours);
      row.financialValue = overtimeFinancialValue(Math.max(0, remainingBalance), dailyCost, standardHours);
      row.periodFinancialValue = overtimeFinancialValue(overtimeInPeriod, dailyCost, standardHours);
      row.dailyLeaveCost = dailyCost;
      row.hourlyLeaveCost = hourlyCost;
      row.rateBasis = 'dailyLeaveCost';
    }

    return row;
  });

  return res.json({
    success: true,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    standardWorkingHours: standardHours,
    ovlHoursPerDay: OVL_HOURS_PER_DAY,
    financialPolicy: access.includeFinancial ? financialPolicyMeta(policy) : null,
    rows,
    rowCount: rows.length,
  });
}));

/**
 * Whole-company summary KPIs for the top of the reports page.
 * Department/employee filters apply. Period applies to vacation-day and OT period totals;
 * present / absent / on-vacation use today.
 */
router.get('/summary', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope(
    { company: companyId, role: { $in: STAFF_ROLES } },
    access,
  );

  const [company, staff] = await Promise.all([
    Company.findById(companyId),
    User.find(staffFilter)
      .select('name gender hireDate department')
      .populate('department', 'name')
      .sort({ name: 1 }),
  ]);

  const staffIds = staff.map((user) => user._id);
  const totalEmployees = staffIds.length;

  if (!totalEmployees) {
    return res.json({
      success: true,
      range: {
        period: range.period,
        startDate: range.start,
        endDate: range.end,
        label: range.label,
      },
      asOf: today,
      summary: {
        totalEmployees: 0,
        presentToday: 0,
        absentToday: 0,
        onVacationToday: 0,
        approvedVacationDays: 0,
        pendingVacationDays: 0,
        totalAnnualEntitlement: 0,
        totalAccumulatedOvertime: 0,
        overtimeInPeriod: 0,
        outstandingVacationBalance: 0,
      },
    });
  }

  const [
    todayAttendance,
    openPunches,
    vacationRequests,
    takenAgg,
    earnedLifetime,
    earnedPeriod,
  ] = await Promise.all([
    Attendance.find({
      employee: { $in: staffIds },
      date: today,
      code: { $in: ['P', 'Ab', 'V'] },
    }).select('employee code'),
    TimePunch.find({
      employee: { $in: staffIds },
      date: today,
      clockOut: null,
    }).select('employee'),
    LeaveRequest.find({
      company: companyId,
      employee: { $in: staffIds },
      type: 'V',
      status: { $in: [...OPEN_LEAVE_STATUSES, 'approved'] },
    }).select('employee status dayCount days startDate endDate'),
    Attendance.aggregate([
      { $match: { employee: { $in: staffIds }, code: 'V' } },
      { $group: { _id: '$employee', count: { $sum: 1 } } },
    ]),
    OvertimeRequest.aggregate([
      {
        $match: {
          company: companyId,
          employee: { $in: staffIds },
          status: 'approved',
          creditedHours: { $gt: 0 },
        },
      },
      { $group: { _id: null, total: { $sum: '$creditedHours' } } },
    ]),
    OvertimeRequest.aggregate([
      {
        $match: {
          company: companyId,
          employee: { $in: staffIds },
          status: 'approved',
          date: { $gte: range.start, $lte: range.end },
          creditedHours: { $gt: 0 },
        },
      },
      { $group: { _id: null, total: { $sum: '$creditedHours' } } },
    ]),
  ]);

  const presentIds = new Set();
  const absentIds = new Set();
  for (const row of todayAttendance) {
    const id = String(row.employee);
    if (row.code === 'P') presentIds.add(id);
    if (row.code === 'Ab') absentIds.add(id);
  }
  for (const punch of openPunches) {
    presentIds.add(String(punch.employee));
  }

  const onVacationIds = new Set();
  let approvedVacationDays = 0;
  let pendingVacationDays = 0;
  const pendingByEmployee = new Map();
  const upcomingByEmployee = new Map();

  for (const request of vacationRequests) {
    const key = String(request.employee);
    const days = dayCountOf(request);
    if (OPEN_LEAVE_STATUSES.includes(request.status)) {
      pendingVacationDays += days;
      pendingByEmployee.set(key, (pendingByEmployee.get(key) || 0) + days);
    }
    if (request.status === 'approved') {
      // Approved days overlapping selected period
      if (rangesOverlap(request.startDate, request.endDate, range.start, range.end)) {
        if (Array.isArray(request.days) && request.days.length) {
          approvedVacationDays += request.days.filter(
            (date) => date >= range.start && date <= range.end,
          ).length;
        } else {
          approvedVacationDays += days;
        }
      }
      if (request.startDate <= today && request.endDate >= today) {
        onVacationIds.add(key);
      }
      const upcoming = upcomingApprovedDays(request, today);
      if (upcoming) {
        upcomingByEmployee.set(key, (upcomingByEmployee.get(key) || 0) + upcoming);
      }
    }
  }

  const takenByEmployee = new Map(takenAgg.map((row) => [String(row._id), row.count]));

  let totalAnnualEntitlement = 0;
  let outstandingVacationBalance = 0;
  for (const user of staff) {
    const entitlements = entitlementsFor(user, company);
    const entitlement = entitlements.annualEntitlement || 0;
    totalAnnualEntitlement += entitlement;
    const key = String(user._id);
    const taken = takenByEmployee.get(key) || 0;
    const pending = pendingByEmployee.get(key) || 0;
    const upcoming = upcomingByEmployee.get(key) || 0;
    outstandingVacationBalance += entitlement - taken - pending - upcoming;
  }

  return res.json({
    success: true,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    asOf: today,
    summary: {
      totalEmployees,
      presentToday: presentIds.size,
      absentToday: absentIds.size,
      onVacationToday: onVacationIds.size,
      approvedVacationDays,
      pendingVacationDays,
      totalAnnualEntitlement,
      totalAccumulatedOvertime: round2(earnedLifetime[0]?.total || 0),
      overtimeInPeriod: round2(earnedPeriod[0]?.total || 0),
      outstandingVacationBalance,
    },
  });
}));

module.exports = router;
