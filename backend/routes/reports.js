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
const PublicHoliday = require('../models/PublicHoliday');
const TimePunch = require('../models/TimePunch');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth } = require('../middleware/auth');
const { requireReportsAccess } = require('../utils/moduleAccess');
const { isISODate, todayISO } = require('../utils/validators');
const {
  daysOfMonth,
  isMonth,
  normalizeCode,
  publicCatalog,
  resolveCell,
  weekendDaysOf,
} = require('../utils/attendanceCodes');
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
  OW: 'Worked off day',
  OT: 'Compensatory off',
  U: 'Unpaid Leave',
  V: 'Annual Leave',
  PH: 'Public holiday leave',
  PW: 'Worked holiday',
  S: 'Sick Leave',
  M: 'Maternity',
  PF: 'Paternity',
  W: 'Workshop',
  OVL: 'Overtime Leave',
  E: 'Emergency Leave',
  PT: 'Public Taken',
};

/**
 * Leave types shown on balance reports A/B (Excel-style grid).
 * Entitlement types → remaining/entitlement (e.g. 13/14); others → used count; N/A → —.
 * Column order matches the balance sheet layout.
 */
const BALANCE_LEAVE_TYPES = [
  { code: 'V', label: 'Annual leave', entitlementKey: 'annualEntitlement' },
  { code: 'S', label: 'Sick leave', entitlementKey: 'sickEntitlement' },
  { code: 'M', label: 'Maternity leave', entitlementKey: 'maternityEntitlement' },
  { code: 'PF', label: 'Paternity leave', entitlementKey: 'paternityEntitlement' },
  { code: 'U', label: 'Unpaid leave', entitlementKey: null },
  { code: 'E', label: 'Emergency leave', entitlementKey: null },
  { code: 'OVL', label: 'Overtime leave', entitlementKey: null },
  { code: 'PH', label: 'Public holiday', entitlementKey: null },
  { code: 'OW', label: 'Worked off day', entitlementKey: null },
  { code: 'OT', label: 'Compensatory off', entitlementKey: null },
  { code: 'PW', label: 'Worked holiday', entitlementKey: null },
  { code: 'W', label: 'Workshop', entitlementKey: null },
];
const BALANCE_LEAVE_CODES = BALANCE_LEAVE_TYPES.map((item) => item.code);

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

/** Codes available in the Vacation Type filter. */
const REPORT_TYPES = [
  { code: 'OW', label: 'OW · Worked off day' },
  { code: 'OT', label: 'OT · Compensatory off (take OW later)' },
  { code: 'U', label: 'U · Unpaid leave' },
  { code: 'V', label: 'V · Annual leave' },
  { code: 'PH', label: 'PH · Public holiday leave' },
  { code: 'PW', label: 'PW · Worked public holiday' },
  { code: 'S', label: 'S · Sick leave' },
  { code: 'M', label: 'M · Maternity' },
  { code: 'PF', label: 'PF · Paternity' },
  { code: 'W', label: 'W · Workshop / business' },
  { code: 'OVL', label: 'OVL · Overtime leave' },
  { code: 'E', label: 'E · Emergency leave' },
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

function countDataRows(rows) {
  return rows.filter((row) => !row.isTotal && !row.isCompanyTotal).length;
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

  if (period === 'yesterday') {
    const day = addDaysISO(today, -1);
    return { period: 'yesterday', start: day, end: day, label: 'Yesterday' };
  }

  if (period === 'last7' || period === 'last_7_days') {
    return {
      period: 'last7',
      start: addDaysISO(today, -6),
      end: today,
      label: 'Last 7 days',
    };
  }

  if (period === 'last30' || period === 'last_30_days') {
    return {
      period: 'last30',
      start: addDaysISO(today, -29),
      end: today,
      label: 'Last 30 days',
    };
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

  // Snapshot date for current-balance / currently-on-leave reports
  if (period === 'as_of' || period === 'asof') {
    const asOf = String(query.asOf || query.from || today).trim();
    if (!isISODate(asOf)) {
      return { error: 'Choose a valid as-of date' };
    }
    const end = asOf > today ? today : asOf;
    return {
      period: 'as_of',
      start: end,
      end,
      asOf: end,
      label: `As of ${end}`,
    };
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
  if (String(status || '').startsWith('pending')) return 'Pending';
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

/** Count leave days that fall inside [start, end] (ISO dates). */
function daysInPeriod(request, start, end) {
  const days = Array.isArray(request.days) ? request.days : [];
  if (days.length) {
    return days.filter((date) => date >= start && date <= end).length;
  }
  if (!request.startDate || !request.endDate) return 0;
  if (!rangesOverlap(request.startDate, request.endDate, start, end)) return 0;
  const from = request.startDate > start ? request.startDate : start;
  const to = request.endDate < end ? request.endDate : end;
  if (from > to) return 0;
  // Inclusive calendar-day span for requests without an explicit days[] list
  const startMs = Date.parse(`${from}T00:00:00Z`);
  const endMs = Date.parse(`${to}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return dayCountOf(request);
  return Math.floor((endMs - startMs) / 86400000) + 1;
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
    attendanceKinds: [
      {
        value: 'sheet-details',
        label: '1 · Attendance Sheet details',
        description: 'Original attendance matrix: day marks (P, V, Ab, …), working hours, and avg. day — unchanged.',
        ready: true,
      },
      {
        value: 'fte',
        label: '2 · FTE',
        description: 'Full-time equivalent (9h = 1 day). FTE = Working Hours ÷ Full FTE 1. Use Per Employee, Per Department, or Per Company. Example: 189 / 270 = 70%.',
        ready: true,
      },
      {
        value: 'missing-punch',
        label: '3 · Pending Punch',
        description: 'Only dates with a missing punch. Shows Pending Missing in, Missing out, or Missing in -Out.',
        ready: true,
      },
      {
        value: 'extra-hours',
        label: '4 · Extra Hours Report',
        description: 'Approved extra/OT hours by day. Only dates with extra hours are shown; Working Hours is the row total.',
        ready: true,
      },
      {
        value: 'attendance-summary',
        label: '5 · Attendance Summary',
        description: 'Per employee: Present, Off, leave/code counts, OV Hours, and Working Hours for the period.',
        ready: true,
      },
    ],
    vacationKinds: [
      {
        value: 'balance',
        label: 'A · Vacation balance within period',
        description: 'Leave entitlement, days used inside the selected start–end dates, and remaining balance for each employee (period usage, not a transaction list).',
      },
      {
        value: 'balance-approved',
        label: 'B · Balance with approved vacations',
        description: 'Current leave balances as of a single date, also subtracting approved upcoming leave booked after that date.',
      },
      {
        value: 'taken',
        label: 'C · Vacations taken in period',
        description: 'Leave requests that overlap the selected date range (Today shows only leave covering today).',
      },
      {
        value: 'current',
        label: 'D · Currently on vacation',
        description: 'Employees whose approved leave covers the as-of date (who are on leave that day).',
      },
      {
        value: 'approved',
        label: 'E · Approved vacations',
        description: 'Approved leave requests that overlap the selected date range.',
      },
      {
        value: 'pending',
        label: 'F · Pending vacations',
        description: 'Leave requests still awaiting approval that overlap the selected date range.',
      },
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
 * Attendance report from clock punches.
 * Accepts departmentIds / employeeIds (and legacy single employeeId).
 * Uses company standardWorkingHours (default 9) for OT vs short hours.
 */
router.get('/employee-attendance', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  // Legacy single-employee param merges into employeeIds scope.
  const legacyEmployeeId = String(req.query.employeeId || '').trim();
  if (legacyEmployeeId && mongoose.isValidObjectId(legacyEmployeeId) && !req.query.employeeIds) {
    req.query.employeeIds = legacyEmployeeId;
  }

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const [company, employees] = await Promise.all([
    Company.findById(companyId).select('policy name'),
    User.find(staffFilter)
      .select('name email jobTitle role department')
      .populate('department', 'name')
      .sort({ name: 1 }),
  ]);

  const policy = policyOf(company);
  const standardHours = Number(policy.standardWorkingHours) || 9;
  const employeeIds = employees.map((employee) => employee._id);

  const punches = employeeIds.length
    ? await TimePunch.find({
      company: companyId,
      employee: { $in: employeeIds },
      date: { $gte: range.start, $lte: range.end },
    }).sort({ date: 1, clockIn: 1 })
    : [];

  const peopleById = new Map(
    employees.map((employee) => [String(employee._id), publicEmployee(employee, access.includeFinancial)]),
  );

  let totalWorkedHours = 0;
  let totalOvertimeHours = 0;
  let totalShortHours = 0;
  let completeDays = 0;
  let openDays = 0;

  const rows = punches.map((punch) => {
    const person = peopleById.get(String(punch.employee)) || {
      id: String(punch.employee),
      name: '—',
      department: null,
    };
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
      employee: person,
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

  const singleEmployee = employees.length === 1
    ? publicEmployee(employees[0], access.includeFinancial)
    : null;

  return res.json({
    success: true,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    employee: singleEmployee,
    employees: employees.map((employee) => publicEmployee(employee, access.includeFinancial)),
    standardWorkingHours: standardHours,
    rows,
    summary: {
      employeeCount: employees.length,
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

function enumerateDatesISO(start, end) {
  const dates = [];
  let cursor = start;
  while (cursor <= end) {
    dates.push(cursor);
    cursor = addDaysISO(cursor, 1);
  }
  return dates;
}

function shortDateLabel(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const monthLabel = date.toLocaleDateString('en-GB', { month: 'short' });
  return `${day}-${monthLabel}`;
}

function matrixCellFromCode(code, holidayName = null) {
  if (!code) return null;
  const normalized = normalizeCode(code) || code;
  if (normalized === 'OW' || normalized === 'O') {
    return { kind: 'code', code: normalized, display: 'OFF', tone: 'off' };
  }
  if (normalized === 'V') {
    return { kind: 'code', code: 'V', display: 'V', tone: 'vacation' };
  }
  if (normalized === 'PH') {
    return {
      kind: 'code',
      code: 'PH',
      display: 'PH',
      tone: 'holiday',
      holidayName: holidayName || null,
    };
  }
  // Catalog uses Ab; older auto-marks used AB — same absent style either way
  if (normalized === 'Ab' || String(code).toUpperCase() === 'AB') {
    return { kind: 'code', code: 'Ab', display: 'Ab', tone: 'absent' };
  }
  return { kind: 'code', code: normalized, display: normalized, tone: 'mark' };
}

/**
 * Attendance matrix report: employees × days (hours / OFF / V / codes).
 */
router.get('/attendance-matrix', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const [company, employees, holidays] = await Promise.all([
    Company.findById(companyId).select('policy name weekendDays'),
    User.find(staffFilter)
      .select('name email jobTitle role department hireDate createdAt')
      .populate('department', 'name')
      .sort({ name: 1 }),
    PublicHoliday.find({
      company: companyId,
      date: { $gte: range.start, $lte: range.end },
    })
      .select('date name')
      .sort({ date: 1 }),
  ]);

  const policy = policyOf(company);
  const weekendDays = weekendDaysOf(company);
  const standardHours = Number(policy.standardWorkingHours) || 9;
  const dates = enumerateDatesISO(range.start, range.end);
  const employeeIds = employees.map((employee) => employee._id);
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const holidayNameByDate = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));

  const [marks, punches] = employeeIds.length
    ? await Promise.all([
      Attendance.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date code hours'),
      TimePunch.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date clockIn clockOut'),
    ])
    : [[], []];

  const markByKey = new Map();
  for (const mark of marks) {
    markByKey.set(`${String(mark.employee)}:${mark.date}`, mark);
  }

  const hoursByKey = new Map();
  const punchedDays = new Set();
  for (const punch of punches) {
    const key = `${String(punch.employee)}:${punch.date}`;
    punchedDays.add(key);
    if (!punch.clockOut) continue;
    const hours = hoursBetween(punch.clockIn, punch.clockOut);
    if (hours == null) continue;
    hoursByKey.set(key, round2((hoursByKey.get(key) || 0) + hours));
  }

  function registrationDateForEmployee(employee) {
    // AB starts from account registration (createdAt), then hire date as fallback
    if (employee.createdAt) {
      const created = new Date(employee.createdAt);
      if (!Number.isNaN(created.getTime())) {
        const m = String(created.getMonth() + 1).padStart(2, '0');
        const d = String(created.getDate()).padStart(2, '0');
        return `${created.getFullYear()}-${m}-${d}`;
      }
    }
    if (employee.hireDate && isISODate(employee.hireDate)) return employee.hireDate;
    return null;
  }

  const rows = employees.map((employee, index) => {
    const person = publicEmployee(employee, access.includeFinancial);
    const startDate = registrationDateForEmployee(employee);
    const cells = {};
    let workingHours = 0;
    let hourDays = 0;

    for (const date of dates) {
      const key = `${String(employee._id)}:${date}`;
      const mark = markByKey.get(key) || null;
      const resolved = resolveCell(date, mark, weekendDays, holidayDates);
      const holidayName = holidayNameByDate.get(date) || null;
      const punchHours = hoursByKey.get(key);
      const afterRegistration = !startDate || date >= startDate;

      // Keep dummy/historical marks, punches, offs, holidays visible for the whole period.
      // Only AB is limited to dates on/after the employee registered.
      if (mark?.code === 'P') {
        const presentHours = punchHours != null
          ? punchHours
          : (mark.hours != null ? round2(Number(mark.hours)) : standardHours);
        cells[date] = {
          kind: 'hours',
          value: presentHours,
          display: punchHours != null || mark.hours != null ? String(presentHours) : 'P',
          code: 'P',
        };
        workingHours += presentHours;
        hourDays += 1;
        continue;
      }

      if (mark?.code) {
        cells[date] = matrixCellFromCode(mark.code, holidayName);
        continue;
      }
      if (punchHours != null) {
        cells[date] = { kind: 'hours', value: punchHours, display: String(punchHours) };
        workingHours += punchHours;
        hourDays += 1;
        continue;
      }
      if (punchedDays.has(key)) {
        // Clocked in but not closed yet — present, hours pending
        cells[date] = { kind: 'hours', value: null, display: '…' };
        continue;
      }
      if (resolved.code) {
        cells[date] = matrixCellFromCode(resolved.code, holidayName);
      } else if (afterRegistration && resolved.kind === 'work' && date <= today) {
        // Absent only after the employee account was registered
        cells[date] = matrixCellFromCode('Ab');
      } else {
        cells[date] = { kind: 'empty', display: '' };
      }
    }

    return {
      id: person.id,
      employeeId: person.id,
      empCode: `EMP-${String(index + 1).padStart(3, '0')}`,
      employeeName: person.name,
      department: person.department,
      startDate,
      cells,
      workingHours: round2(workingHours),
      avgDay: hourDays ? round2(workingHours / hourDays) : 0,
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
    dates,
    dateLabels: dates.map(shortDateLabel),
    holidays: holidays.map((holiday) => ({
      date: holiday.date,
      name: holiday.name,
      label: shortDateLabel(holiday.date),
    })),
    standardWorkingHours: standardHours,
    rows,
    rowCount: rows.length,
  });
}));

function formatClockHM(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: false });
}

function formatWorkedHM(hours) {
  const totalMin = Math.round(Number(hours) * 60);
  if (!Number.isFinite(totalMin) || totalMin <= 0) return '';
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

/**
 * FTE reports (Excel layout):
 * - fte-employee: Name | Working Hours | Full FTE 1 | FTE %
 * - fte-department: same columns, aggregated by department
 * Full FTE 1 = calendar days in period × standardWorkingHours (default 9). Example: 189/270 = 70%.
 */
router.get('/fte', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const kind = String(req.query.kind || 'fte-employee').trim().toLowerCase();
  if (!['fte-employee', 'fte-department', 'fte-company'].includes(kind)) {
    return res.status(400).json({
      success: false,
      message: 'This attendance report type is not available yet',
    });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const [company, employees] = await Promise.all([
    Company.findById(companyId).select('policy name'),
    User.find(staffFilter)
      .select('name email jobTitle role department')
      .populate('department', 'name')
      .sort({ name: 1 }),
  ]);

  const policy = policyOf(company);
  const standardHours = Number(policy.standardWorkingHours) || 9;
  const dates = enumerateDatesISO(range.start, range.end);
  const dayCount = dates.length;
  const fullFte1 = round2(dayCount * standardHours);
  const employeeIds = employees.map((employee) => employee._id);

  const punches = employeeIds.length
    ? await TimePunch.find({
      company: companyId,
      employee: { $in: employeeIds },
      date: { $gte: range.start, $lte: range.end },
    }).select('employee date clockIn clockOut')
    : [];

  const workedByEmployee = new Map();
  for (const punch of punches) {
    if (!punch.clockOut) continue;
    const hours = hoursBetween(punch.clockIn, punch.clockOut);
    if (!Number.isFinite(hours) || hours <= 0) continue;
    const key = String(punch.employee);
    workedByEmployee.set(key, round2((workedByEmployee.get(key) || 0) + hours));
  }

  let rows;
  let companyFte = null;

  if (kind === 'fte-department' || kind === 'fte-company') {
    const byDept = new Map();
    for (const employee of employees) {
      const person = publicEmployee(employee, access.includeFinancial);
      const deptId = person.department?.id || 'none';
      const deptName = person.department?.name || 'No department';
      if (!byDept.has(deptId)) {
        byDept.set(deptId, {
          id: deptId,
          name: deptName,
          employeeCount: 0,
          workedHours: 0,
        });
      }
      const bucket = byDept.get(deptId);
      bucket.employeeCount += 1;
      bucket.workedHours = round2(
        bucket.workedHours + (workedByEmployee.get(String(employee._id)) || 0),
      );
    }

    rows = [...byDept.values()].map((bucket) => {
      // Full FTE 1 for a department = one full-time load × headcount
      const expectedHours = round2(fullFte1 * bucket.employeeCount);
      const fteRatio = expectedHours > 0 ? bucket.workedHours / expectedHours : 0;
      const ftePercent = round2(fteRatio * 100);
      return {
        id: bucket.id,
        name: bucket.name,
        employeeCount: bucket.employeeCount,
        workedHours: bucket.workedHours,
        fullFte1: expectedHours,
        expectedHours,
        fteRatio: round2(fteRatio),
        ftePercent,
        fteLabel: `${Math.round(ftePercent)}%`,
      };
    });

    rows.sort((a, b) => String(a.name).localeCompare(String(b.name)));

    // Department + Company: footer total from filtered rows (same FTE formula)
    const totalWorked = round2(rows.reduce((sum, row) => sum + Number(row.workedHours || 0), 0));
    const totalFullFte = round2(rows.reduce((sum, row) => sum + Number(row.fullFte1 || 0), 0));
    const totalPercent = totalFullFte > 0 ? round2((totalWorked / totalFullFte) * 100) : 0;
    const totalLabel = kind === 'fte-company' ? 'Company FTE' : 'Total';
    companyFte = {
      label: totalLabel,
      workedHours: totalWorked,
      fullFte1: totalFullFte,
      ftePercent: totalPercent,
      fteLabel: `${Math.round(totalPercent)}%`,
    };
    rows.push({
      id: '__fte_total__',
      name: totalLabel,
      employeeCount: employees.length,
      workedHours: totalWorked,
      fullFte1: totalFullFte,
      expectedHours: totalFullFte,
      fteRatio: totalFullFte > 0 ? round2(totalWorked / totalFullFte) : 0,
      ftePercent: totalPercent,
      fteLabel: `${Math.round(totalPercent)}%`,
      isCompanyTotal: true,
      isTotal: true,
    });
  } else {
    rows = employees.map((employee) => {
      const person = publicEmployee(employee, access.includeFinancial);
      const workedHours = workedByEmployee.get(String(employee._id)) || 0;
      const fteRatio = fullFte1 > 0 ? workedHours / fullFte1 : 0;
      const ftePercent = round2(fteRatio * 100);
      return {
        id: person.id,
        name: person.name,
        employeeId: person.id,
        department: person.department,
        workedHours,
        fullFte1,
        expectedHours: fullFte1,
        fteRatio: round2(fteRatio),
        ftePercent,
        fteLabel: `${Math.round(ftePercent)}%`,
      };
    });

    rows.sort((a, b) => {
      const deptA = a.department?.name || '';
      const deptB = b.department?.name || '';
      if (deptA !== deptB) return deptA.localeCompare(deptB);
      return String(a.name).localeCompare(String(b.name));
    });

    if (rows.length) {
      const totalWorked = round2(rows.reduce((sum, row) => sum + Number(row.workedHours || 0), 0));
      const totalFullFte = round2(rows.reduce((sum, row) => sum + Number(row.fullFte1 || 0), 0));
      const totalPercent = totalFullFte > 0 ? round2((totalWorked / totalFullFte) * 100) : 0;
      rows.push({
        id: '__fte_total__',
        name: 'Total',
        workedHours: totalWorked,
        fullFte1: totalFullFte,
        expectedHours: totalFullFte,
        fteRatio: totalFullFte > 0 ? round2(totalWorked / totalFullFte) : 0,
        ftePercent: totalPercent,
        fteLabel: `${Math.round(totalPercent)}%`,
        isCompanyTotal: true,
        isTotal: true,
      });
    }

  }

  const dataRowCount = countDataRows(rows);

  return res.json({
    success: true,
    kind,
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    standardWorkingHours: standardHours,
    fullFte1,
    dayCount,
    companyFte,
    rows,
    rowCount: dataRowCount,
  });
}));

const SKIP_MISSING_PUNCH_CODES = new Set([
  'O', 'OW', 'PH', 'V', 'S', 'M', 'PF', 'U', 'E', 'OVL', 'OT', 'PT', 'W', 'I', 'Ab', 'AB',
]);

/**
 * Pending Punch / Missing Punch:
 * Employee × date matrix, but ONLY dates that have at least one missing punch.
 * Labels: Pending Missing out | Pending Missing in | Pending Missing in -Out
 */
router.get('/missing-punch', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const [company, employees, holidays] = await Promise.all([
    Company.findById(companyId).select('policy name weekendDays'),
    User.find(staffFilter)
      .select('name email jobTitle role department hireDate createdAt')
      .populate('department', 'name')
      .sort({ name: 1 }),
    PublicHoliday.find({
      company: companyId,
      date: { $gte: range.start, $lte: range.end },
    }).select('date name'),
  ]);

  const weekendDays = weekendDaysOf(company);
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const dates = enumerateDatesISO(range.start, range.end);
  const employeeIds = employees.map((employee) => employee._id);

  const [marks, punches] = employeeIds.length
    ? await Promise.all([
      Attendance.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date code'),
      TimePunch.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date clockIn clockOut').sort({ clockIn: 1 }),
    ])
    : [[], []];

  const markByKey = new Map();
  for (const mark of marks) {
    markByKey.set(`${String(mark.employee)}:${mark.date}`, mark);
  }

  const punchesByKey = new Map();
  for (const punch of punches) {
    const key = `${String(punch.employee)}:${punch.date}`;
    if (!punchesByKey.has(key)) punchesByKey.set(key, []);
    punchesByKey.get(key).push(punch);
  }

  function registrationDateForEmployee(employee) {
    if (employee.createdAt) {
      const created = new Date(employee.createdAt);
      if (!Number.isNaN(created.getTime())) {
        const m = String(created.getMonth() + 1).padStart(2, '0');
        const d = String(created.getDate()).padStart(2, '0');
        return `${created.getFullYear()}-${m}-${d}`;
      }
    }
    if (employee.hireDate && isISODate(employee.hireDate)) return employee.hireDate;
    return null;
  }

  function missingLabelForDay(mark, dayPunches) {
    const code = normalizeCode(mark?.code) || mark?.code || null;
    if (code && SKIP_MISSING_PUNCH_CODES.has(code)) return null;

    const list = dayPunches || [];
    if (!list.length) {
      // Marked present without punches → missing in only; empty work day → missing both
      if (code === 'P') return 'Pending Missing in';
      return 'Pending Missing in -Out';
    }

    const hasOpen = list.some((punch) => !punch.clockOut);
    if (hasOpen) return 'Pending Missing out';
    return null;
  }

  const dateHasMissing = new Set();
  const draftRows = [];

  for (const employee of employees) {
    const person = publicEmployee(employee, access.includeFinancial);
    const startDate = registrationDateForEmployee(employee);
    const cells = {};
    let missingCount = 0;

    for (const date of dates) {
      if (date > today) continue;
      if (startDate && date < startDate) continue;

      const resolved = resolveCell(date, null, weekendDays, holidayDates);
      // Only evaluate expected work days (skip default OFF / PH calendar days)
      if (resolved.kind !== 'work') continue;

      const key = `${String(employee._id)}:${date}`;
      const mark = markByKey.get(key) || null;
      const dayPunches = punchesByKey.get(key) || [];
      const label = missingLabelForDay(mark, dayPunches);
      if (!label) continue;

      cells[date] = { label, display: label };
      dateHasMissing.add(date);
      missingCount += 1;
    }

    if (!missingCount) continue;

    draftRows.push({
      id: person.id,
      employeeId: person.id,
      name: person.name,
      department: person.department,
      cells,
      missingCount,
    });
  }

  const missingDates = dates.filter((date) => dateHasMissing.has(date));
  const rows = draftRows.map((row) => {
    const trimmed = {};
    for (const date of missingDates) {
      if (row.cells[date]) trimmed[date] = row.cells[date];
    }
    return { ...row, cells: trimmed };
  });

  if (rows.length) {
    const totalMissing = rows.reduce((sum, row) => sum + Number(row.missingCount || 0), 0);
    rows.push({
      id: '__missing_punch_total__',
      name: 'Total',
      department: null,
      cells: {},
      missingCount: totalMissing,
      isTotal: true,
      isCompanyTotal: true,
    });
  }

  const deptNames = [...new Set(
    rows
      .filter((row) => !row.isTotal)
      .map((row) => row.department?.name)
      .filter(Boolean),
  )];

  return res.json({
    success: true,
    kind: 'missing-punch',
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    departmentLabel: deptNames.length === 1
      ? `${deptNames[0]} Department`
      : (deptNames.length ? 'Selected departments' : 'All departments'),
    dates: missingDates,
    dateLabels: missingDates.map(shortDateLabel),
    rows,
    rowCount: countDataRows(rows),
  });
}));

/** Excel Attendance Summary columns (code day-counts + hours). */
const ATTENDANCE_SUMMARY_COUNT_CODES = [
  'Present', 'Off', 'OW', 'OT', 'U', 'V', 'PH', 'PW', 'PT', 'S', 'M', 'PF', 'W', 'OVL', 'E', 'WR',
];

/**
 * Extra Hours Report: employee × date matrix of approved OT hours.
 * Only dates that have extra hours appear as columns; Working Hours = row sum.
 */
router.get('/extra-hours', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const employees = await User.find(staffFilter)
    .select('name email jobTitle role department')
    .populate('department', 'name')
    .sort({ name: 1 });

  const employeeIds = employees.map((employee) => employee._id);

  const otRows = employeeIds.length
    ? await OvertimeRequest.find({
      company: companyId,
      employee: { $in: employeeIds },
      status: 'approved',
      date: { $gte: range.start, $lte: range.end },
    }).select('employee date hours creditedHours workedHours')
    : [];

  const hoursByKey = new Map();
  const dateHasExtra = new Set();

  for (const row of otRows) {
    const hours = Number(row.creditedHours) || Number(row.workedHours) || Number(row.hours) || 0;
    if (!hours) continue;
    const key = `${String(row.employee)}:${row.date}`;
    hoursByKey.set(key, round2((hoursByKey.get(key) || 0) + hours));
    dateHasExtra.add(row.date);
  }

  const dates = enumerateDatesISO(range.start, range.end)
    .filter((date) => dateHasExtra.has(date));

  const rows = [];
  for (const employee of employees) {
    const person = publicEmployee(employee, access.includeFinancial);
    const cells = {};
    let workingHours = 0;

    for (const date of dates) {
      const key = `${String(employee._id)}:${date}`;
      const hours = hoursByKey.get(key);
      if (hours == null) continue;
      cells[date] = {
        hours,
        display: Number.isInteger(hours) ? String(hours) : hours.toFixed(1),
      };
      workingHours = round2(workingHours + hours);
    }

    if (!workingHours) continue;

    rows.push({
      id: person.id,
      name: person.name,
      department: person.department,
      cells,
      workingHours,
    });
  }

  rows.sort((a, b) => {
    const deptA = a.department?.name || '';
    const deptB = b.department?.name || '';
    if (deptA !== deptB) return deptA.localeCompare(deptB);
    return String(a.name).localeCompare(String(b.name));
  });

  if (rows.length) {
    const totalCells = {};
    let totalWorking = 0;
    for (const date of dates) {
      let daySum = 0;
      for (const row of rows) {
        const hours = Number(row.cells?.[date]?.hours || 0);
        if (hours) daySum = round2(daySum + hours);
      }
      if (daySum) {
        totalCells[date] = {
          hours: daySum,
          display: Number.isInteger(daySum) ? String(daySum) : daySum.toFixed(1),
        };
      }
    }
    for (const row of rows) totalWorking = round2(totalWorking + Number(row.workingHours || 0));
    rows.push({
      id: '__extra_hours_total__',
      name: 'Total',
      cells: totalCells,
      workingHours: totalWorking,
      isTotal: true,
      isCompanyTotal: true,
    });
  }

  return res.json({
    success: true,
    kind: 'extra-hours',
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    dates,
    dateLabels: dates.map(shortDateLabel),
    rows,
    rowCount: countDataRows(rows),
  });
}));

/**
 * Attendance Summary: per employee counts of Present/Off/leave codes + OV Hours + Working Hours.
 */
router.get('/attendance-summary', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const [company, employees, holidays] = await Promise.all([
    Company.findById(companyId).select('policy name weekendDays'),
    User.find(staffFilter)
      .select('name email jobTitle role department hireDate createdAt')
      .populate('department', 'name')
      .sort({ name: 1 }),
    PublicHoliday.find({
      company: companyId,
      date: { $gte: range.start, $lte: range.end },
    }).select('date'),
  ]);

  const weekendDays = weekendDaysOf(company);
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const dates = enumerateDatesISO(range.start, range.end);
  const employeeIds = employees.map((employee) => employee._id);

  const [marks, punches, otRows] = employeeIds.length
    ? await Promise.all([
      Attendance.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date code'),
      TimePunch.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date clockIn clockOut'),
      OvertimeRequest.find({
        company: companyId,
        employee: { $in: employeeIds },
        status: 'approved',
        date: { $gte: range.start, $lte: range.end },
      }).select('employee creditedHours workedHours hours'),
    ])
    : [[], [], []];

  const markByKey = new Map();
  for (const mark of marks) {
    markByKey.set(`${String(mark.employee)}:${mark.date}`, mark);
  }

  const workedByEmployee = new Map();
  for (const punch of punches) {
    if (!punch.clockOut) continue;
    const hours = hoursBetween(punch.clockIn, punch.clockOut);
    if (!Number.isFinite(hours) || hours <= 0) continue;
    const key = String(punch.employee);
    workedByEmployee.set(key, round2((workedByEmployee.get(key) || 0) + hours));
  }

  const ovHoursByEmployee = new Map();
  for (const row of otRows) {
    const hours = Number(row.creditedHours) || Number(row.workedHours) || Number(row.hours) || 0;
    if (!hours) continue;
    const key = String(row.employee);
    ovHoursByEmployee.set(key, round2((ovHoursByEmployee.get(key) || 0) + hours));
  }

  function registrationDateForEmployee(employee) {
    if (employee.createdAt) {
      const created = new Date(employee.createdAt);
      if (!Number.isNaN(created.getTime())) {
        const m = String(created.getMonth() + 1).padStart(2, '0');
        const d = String(created.getDate()).padStart(2, '0');
        return `${created.getFullYear()}-${m}-${d}`;
      }
    }
    if (employee.hireDate && isISODate(employee.hireDate)) return employee.hireDate;
    return null;
  }

  const punchedDaysByEmployee = new Map();
  for (const punch of punches) {
    if (!punch.clockOut) continue;
    const key = `${String(punch.employee)}:${punch.date}`;
    punchedDaysByEmployee.set(key, true);
  }

  function summaryBucket(markCode, resolved, hasPunch) {
    const code = normalizeCode(markCode) || markCode || normalizeCode(resolved?.code) || resolved?.code || null;
    if (code === 'O' || (!markCode && resolved?.kind === 'off')) return 'Off';
    if (code === 'PH' || (!markCode && resolved?.kind === 'holiday')) return 'PH';
    if (code && code !== 'P' && ATTENDANCE_SUMMARY_COUNT_CODES.includes(code)) return code;
    if (code === 'P' || hasPunch) return 'Present';
    return null;
  }

  const rows = employees.map((employee) => {
    const person = publicEmployee(employee, access.includeFinancial);
    const startDate = registrationDateForEmployee(employee);
    const counts = Object.fromEntries(ATTENDANCE_SUMMARY_COUNT_CODES.map((code) => [code, 0]));

    for (const date of dates) {
      if (startDate && date < startDate) continue;
      if (date > today) continue;
      const key = `${String(employee._id)}:${date}`;
      const mark = markByKey.get(key) || null;
      const resolved = resolveCell(date, mark, weekendDays, holidayDates);
      const hasPunch = punchedDaysByEmployee.has(key);
      const bucket = summaryBucket(mark?.code, resolved, hasPunch);
      if (bucket && Object.prototype.hasOwnProperty.call(counts, bucket)) {
        counts[bucket] += 1;
      }
    }

    return {
      id: person.id,
      name: person.name,
      department: person.department,
      section: person.jobTitle || '—',
      ...counts,
      ovHours: ovHoursByEmployee.get(String(employee._id)) || 0,
      workingHours: workedByEmployee.get(String(employee._id)) || 0,
    };
  });

  rows.sort((a, b) => {
    const deptA = a.department?.name || '';
    const deptB = b.department?.name || '';
    if (deptA !== deptB) return deptA.localeCompare(deptB);
    return String(a.name).localeCompare(String(b.name));
  });

  if (rows.length) {
    const totals = Object.fromEntries(ATTENDANCE_SUMMARY_COUNT_CODES.map((code) => [code, 0]));
    let ovHours = 0;
    let workingHours = 0;
    for (const row of rows) {
      for (const code of ATTENDANCE_SUMMARY_COUNT_CODES) {
        totals[code] += Number(row[code] || 0);
      }
      ovHours = round2(ovHours + Number(row.ovHours || 0));
      workingHours = round2(workingHours + Number(row.workingHours || 0));
    }
    rows.push({
      id: '__attendance_summary_total__',
      name: 'Total',
      department: null,
      section: '',
      ...totals,
      ovHours,
      workingHours,
      isTotal: true,
      isCompanyTotal: true,
    });
  }

  return res.json({
    success: true,
    kind: 'attendance-summary',
    range: {
      period: range.period,
      startDate: range.start,
      endDate: range.end,
      label: range.label,
    },
    columns: [
      ...ATTENDANCE_SUMMARY_COUNT_CODES,
      'ovHours',
      'workingHours',
    ],
    rows,
    rowCount: countDataRows(rows),
  });
}));

/**
 * Attendance sheet: employee × day with Sign In / Sign Out / Worked Hours.
 */
router.get('/attendance-sheet', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const access = await resolveReportAccess(req, res, companyId);
  if (!access) return undefined;

  const today = todayISO();
  const range = resolveReportRange(req.query, today);
  if (range.error) {
    return res.status(400).json({ success: false, message: range.error });
  }

  const staffFilter = applyStaffScope({
    company: companyId,
    role: { $in: STAFF_ROLES },
  }, access);

  const [company, employees, holidays] = await Promise.all([
    Company.findById(companyId).select('policy name weekendDays'),
    User.find(staffFilter)
      .select('name email jobTitle role department hireDate createdAt')
      .populate('department', 'name')
      .sort({ name: 1 }),
    PublicHoliday.find({
      company: companyId,
      date: { $gte: range.start, $lte: range.end },
    })
      .select('date name')
      .sort({ date: 1 }),
  ]);

  const policy = policyOf(company);
  const weekendDays = weekendDaysOf(company);
  const standardHours = Number(policy.standardWorkingHours) || 9;
  const dates = enumerateDatesISO(range.start, range.end);
  const employeeIds = employees.map((employee) => employee._id);
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const holidayNameByDate = new Map(holidays.map((holiday) => [holiday.date, holiday.name]));

  const [marks, punches] = employeeIds.length
    ? await Promise.all([
      Attendance.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date code hours'),
      TimePunch.find({
        company: companyId,
        employee: { $in: employeeIds },
        date: { $gte: range.start, $lte: range.end },
      }).select('employee date clockIn clockOut').sort({ clockIn: 1 }),
    ])
    : [[], []];

  const markByKey = new Map();
  for (const mark of marks) {
    markByKey.set(`${String(mark.employee)}:${mark.date}`, mark);
  }

  const punchesByKey = new Map();
  for (const punch of punches) {
    const key = `${String(punch.employee)}:${punch.date}`;
    if (!punchesByKey.has(key)) punchesByKey.set(key, []);
    punchesByKey.get(key).push(punch);
  }

  function registrationDateForEmployee(employee) {
    if (employee.createdAt) {
      const created = new Date(employee.createdAt);
      if (!Number.isNaN(created.getTime())) {
        const m = String(created.getMonth() + 1).padStart(2, '0');
        const d = String(created.getDate()).padStart(2, '0');
        return `${created.getFullYear()}-${m}-${d}`;
      }
    }
    if (employee.hireDate && isISODate(employee.hireDate)) return employee.hireDate;
    return null;
  }

  const rows = employees.map((employee, index) => {
    const person = publicEmployee(employee, access.includeFinancial);
    const startDate = registrationDateForEmployee(employee);
    const cells = {};

    for (const date of dates) {
      const key = `${String(employee._id)}:${date}`;
      const mark = markByKey.get(key) || null;
      const resolved = resolveCell(date, mark, weekendDays, holidayDates);
      const dayPunches = punchesByKey.get(key) || [];
      const afterRegistration = !startDate || date >= startDate;
      const holidayName = holidayNameByDate.get(date) || null;

      let signIn = '';
      let signOut = '';
      let worked = '';
      let tone = null;

      if (dayPunches.length) {
        const first = dayPunches[0];
        const last = dayPunches[dayPunches.length - 1];
        signIn = formatClockHM(first.clockIn);
        signOut = formatClockHM(last.clockOut);
        let total = 0;
        for (const punch of dayPunches) {
          if (punch.clockOut) total += hoursBetween(punch.clockIn, punch.clockOut);
        }
        // Numeric hours only from real punches — never invent 9:00 without sign-in/out
        worked = total > 0 ? formatWorkedHM(total) : (last.clockOut ? '' : '…');
      } else if (mark?.code === 'P') {
        worked = 'P';
        tone = 'present';
      } else if (mark?.code === 'OW' || mark?.code === 'O' || resolved.code === 'O' || resolved.code === 'OW') {
        worked = 'OFF';
        tone = 'off';
      } else if (mark?.code === 'PH' || resolved.code === 'PH') {
        worked = 'PH';
        tone = 'holiday';
      } else if (mark?.code === 'V') {
        worked = 'V';
        tone = 'vacation';
      } else if (
        normalizeCode(mark?.code) === 'Ab'
        || String(mark?.code || '').toUpperCase() === 'AB'
      ) {
        worked = 'Ab';
        tone = 'absent';
      } else if (mark?.code) {
        // Other leave / marks: S, M, PF, U, E, OVL, PT, …
        worked = normalizeCode(mark.code) || mark.code;
        tone = 'mark';
      } else if (afterRegistration && resolved.kind === 'work' && date <= today) {
        worked = 'Ab';
        tone = 'absent';
      }

      cells[date] = {
        signIn,
        signOut,
        worked,
        tone,
        holidayName,
      };
    }

    return {
      id: person.id,
      employeeId: person.id,
      empCode: `EMP-${String(index + 1).padStart(3, '0')}`,
      employeeName: person.name,
      department: person.department,
      startDate,
      cells,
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
    dates,
    dateLabels: dates.map(shortDateLabel),
    holidays: holidays.map((holiday) => ({
      date: holiday.date,
      name: holiday.name,
      label: shortDateLabel(holiday.date),
    })),
    standardWorkingHours: standardHours,
    rows,
    rowCount: rows.length,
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

  // ---- A: balance within Start–End period · B: balances as of a snapshot date ----
  if (kind === 'balance' || kind === 'balance-approved') {
    const periodMode = kind === 'balance';
    // A: prefer explicit from/to so End Date can be year-end (not capped to today)
    let start = null;
    let end = range.asOf || range.end || today;
    if (periodMode) {
      const fromQ = String(req.query.from || '').trim();
      const toQ = String(req.query.to || '').trim();
      if (isISODate(fromQ) && isISODate(toQ) && fromQ <= toQ) {
        start = fromQ;
        end = toQ;
      } else {
        start = range.start || today;
        end = range.end || today;
      }
    }
    const asOf = end;

    let selectedTypes = BALANCE_LEAVE_TYPES;
    if (req.query.types != null && String(req.query.types).trim() !== '') {
      const wanted = new Set(
        parseTypeList(req.query.types).filter((code) => BALANCE_LEAVE_CODES.includes(code)),
      );
      if (wanted.size) {
        selectedTypes = BALANCE_LEAVE_TYPES.filter((item) => wanted.has(item.code));
      }
    }
    const selectedCodes = selectedTypes.map((item) => item.code);
    const entitlementCodes = new Set(
      selectedTypes.filter((item) => item.entitlementKey).map((item) => item.code),
    );
    // Entitlement columns (S/V/M/PF): closing balance as of End Date → remaining/entitlement
    // Usage-only columns (U/E/OVL/…): days marked inside Start–End → integer used count
    const closingCodes = selectedCodes.filter((code) => entitlementCodes.has(code));
    const periodCodes = selectedCodes.filter((code) => !entitlementCodes.has(code));

    const attendanceQueries = [];
    if (closingCodes.length) {
      attendanceQueries.push(
        Attendance.aggregate([
          {
            $match: {
              employee: { $in: staffIds },
              code: { $in: closingCodes },
              date: { $lte: asOf },
            },
          },
          { $group: { _id: { employee: '$employee', code: '$code' }, count: { $sum: 1 } } },
        ]),
      );
    } else {
      attendanceQueries.push(Promise.resolve([]));
    }
    if (periodMode && periodCodes.length) {
      attendanceQueries.push(
        Attendance.aggregate([
          {
            $match: {
              employee: { $in: staffIds },
              code: { $in: periodCodes },
              date: { $gte: start, $lte: end },
            },
          },
          { $group: { _id: { employee: '$employee', code: '$code' }, count: { $sum: 1 } } },
        ]),
      );
    } else if (!periodMode && periodCodes.length) {
      attendanceQueries.push(
        Attendance.aggregate([
          {
            $match: {
              employee: { $in: staffIds },
              code: { $in: periodCodes },
              date: { $lte: asOf },
            },
          },
          { $group: { _id: { employee: '$employee', code: '$code' }, count: { $sum: 1 } } },
        ]),
      );
    } else {
      attendanceQueries.push(Promise.resolve([]));
    }

    const [leaveRows, closingAgg, periodAgg] = await Promise.all([
      LeaveRequest.find({
        company: companyId,
        employee: { $in: staffIds },
        type: { $in: selectedCodes },
        status: { $in: [...OPEN_LEAVE_STATUSES, 'approved'] },
      }).select('employee type status dayCount days startDate endDate'),
      attendanceQueries[0],
      attendanceQueries[1],
    ]);

    const takenByEmployeeCode = new Map();
    for (const row of [...closingAgg, ...periodAgg]) {
      const key = `${String(row._id.employee)}:${row._id.code}`;
      takenByEmployeeCode.set(key, row.count);
    }

    const pendingByEmployeeCode = new Map();
    const upcomingByEmployeeCode = new Map();

    for (const request of leaveRows) {
      const type = request.type;
      const key = `${String(request.employee)}:${type}`;
      if (OPEN_LEAVE_STATUSES.includes(request.status)) {
        let pendingDays;
        if (entitlementCodes.has(type)) {
          // Closing balance: count open pending that started on/before end
          pendingDays = (!request.startDate || request.startDate <= asOf)
            ? dayCountOf(request)
            : 0;
        } else if (periodMode) {
          pendingDays = daysInPeriod(request, start, end);
        } else {
          pendingDays = dayCountOf(request);
        }
        if (pendingDays) {
          pendingByEmployeeCode.set(key, (pendingByEmployeeCode.get(key) || 0) + pendingDays);
        }
      }
      if (request.status === 'approved' && kind === 'balance-approved') {
        const upcoming = upcomingApprovedDays(request, asOf);
        if (upcoming) {
          upcomingByEmployeeCode.set(key, (upcomingByEmployeeCode.get(key) || 0) + upcoming);
        }
      }
    }

    function leaveCell(employeeId, code, entitlement) {
      const key = `${employeeId}:${code}`;
      const taken = takenByEmployeeCode.get(key) || 0;
      const pending = pendingByEmployeeCode.get(key) || 0;
      // B only: subtract approved leave booked after asOf
      const upcoming = kind === 'balance-approved'
        ? (upcomingByEmployeeCode.get(key) || 0)
        : 0;
      if (entitlement == null) {
        const used = taken + pending;
        return { remaining: null, entitlement: null, used, display: String(used) };
      }
      const remaining = entitlement - taken - pending - upcoming;
      return {
        remaining,
        entitlement,
        used: taken,
        // remaining / entitlement (e.g. 13/14) — same layout as the balance sheet
        display: `${remaining}/${entitlement}`,
      };
    }

    const leaveTypes = selectedTypes.map((item) => ({ code: item.code, label: item.label }));

    const rows = staff.map((user) => {
      const key = String(user._id);
      const entitlements = entitlementsFor(user, company);
      const person = publicEmployee(user, access.includeFinancial);
      const leaves = {};
      for (const item of selectedTypes) {
        const entitlement = item.entitlementKey
          ? Number(entitlements[item.entitlementKey] || 0)
          : null;
        if (item.entitlementKey && entitlement <= 0) {
          leaves[item.code] = '—';
          continue;
        }
        leaves[item.code] = leaveCell(key, item.code, entitlement).display;
      }

      return {
        id: key,
        employeeName: person.name,
        employeeId: person.id,
        leaves,
      };
    });

    return res.json({
      ...emptyPayload,
      range: {
        ...emptyPayload.range,
        ...(periodMode ? { startDate: start, endDate: end } : { asOf }),
        label: periodMode ? `${start} → ${end}` : `As of ${asOf}`,
      },
      leaveTypes,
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
    // Overlap selected range (Today = leave covering today only)
    requestFilter.startDate = { $lte: range.end };
    requestFilter.endDate = { $gte: range.start };
  } else if (kind === 'approved') {
    requestFilter.status = 'approved';
    requestFilter.startDate = { $lte: range.end };
    requestFilter.endDate = { $gte: range.start };
  } else if (kind === 'current') {
    // Snapshot: approved leave covering as-of day (date filter applied after fetch)
    requestFilter.status = 'approved';
  } else if (kind === 'taken') {
    // Any request overlapping the period (show status column)
    requestFilter.startDate = { $lte: range.end };
    requestFilter.endDate = { $gte: range.start };
  }

  if (req.query.types != null && String(req.query.types).trim() !== '') {
    const leaveTypeFilter = parseTypeList(req.query.types)
      .filter((code) => Object.prototype.hasOwnProperty.call(LEAVE_TYPE_LABELS, code));
    if (leaveTypeFilter.length) {
      requestFilter.type = { $in: leaveTypeFilter };
    }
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

  if (kind === 'approved' || kind === 'pending') {
    requests = requests.filter((request) => rangesOverlap(
      request.startDate,
      request.endDate,
      range.start,
      range.end,
    ));
  }

  if (kind === 'current') {
    const asOf = range.asOf || range.end || today;
    requests = requests.filter((request) => request.startDate <= asOf && request.endDate >= asOf);
  }

  const staffById = new Map(staff.map((user) => [String(user._id), user]));

  // Per-employee annual leave balances for C–F cells (not approved/pending status).
  const [balanceLeaveRows, balanceTakenAgg] = await Promise.all([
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
  const takenByEmployee = new Map(balanceTakenAgg.map((row) => [String(row._id), row.count]));
  const pendingByEmployee = new Map();
  const upcomingByEmployee = new Map();
  for (const request of balanceLeaveRows) {
    const key = String(request.employee);
    const days = dayCountOf(request);
    if (OPEN_LEAVE_STATUSES.includes(request.status)) {
      pendingByEmployee.set(key, (pendingByEmployee.get(key) || 0) + days);
    }
    if (request.status === 'approved') {
      const upcoming = upcomingApprovedDays(request, today);
      if (upcoming) {
        upcomingByEmployee.set(key, (upcomingByEmployee.get(key) || 0) + upcoming);
      }
    }
  }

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
    const balanceUser = staffById.get(String(person.id)) || employeeDoc;
    const entitlements = balanceUser ? entitlementsFor(balanceUser, company) : { annualEntitlement: 0 };
    const entitlement = entitlements.annualEntitlement || 0;
    const taken = takenByEmployee.get(String(person.id)) || 0;
    const pending = pendingByEmployee.get(String(person.id)) || 0;
    const approvedUpcoming = upcomingByEmployee.get(String(person.id)) || 0;
    const remainingBalance = entitlement - taken - pending - approvedUpcoming;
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
      entitlement,
      leaveTaken: taken,
      remainingBalance,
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
