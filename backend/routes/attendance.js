const express = require('express');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const Department = require('../models/Department');
const OvertimeRequest = require('../models/OvertimeRequest');
const PublicHoliday = require('../models/PublicHoliday');
const TimePunch = require('../models/TimePunch');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { requireDashboardAccess } = require('../utils/moduleAccess');
const { cleanText, isISODate, todayISO } = require('../utils/validators');
const {
  allowedCodes,
  balanceAfterChange,
  balanceError,
  balancesFromCounts,
  buildMonthCells,
  dayKind,
  daysOfMonth,
  defaultCode,
  dayTypeMessage,
  isMonth,
  normalizeCode,
  publicCatalog,
  resolveCell,
  weekendDaysOf,
  normalizeWeekendDays,
} = require('../utils/attendanceCodes');
const { entitlementsFor, policyOf } = require('../utils/leavePolicy');
const { usedAndPendingDays } = require('../utils/leaveUsage');
const { OVL_HOURS_PER_DAY, otHourBalance } = require('../utils/otBalance');
const { punchesForMonth } = require('../utils/punches');
const mongoose = require('mongoose');

const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];

const router = express.Router();
const BALANCE_CODES = ['OW', 'OT', 'PW', 'PT', 'V', 'S', 'M', 'PF', 'E', 'U', 'I', 'Ab', 'OVL'];

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

function publicHoliday(holiday) {
  return {
    id: String(holiday._id),
    date: holiday.date,
    name: holiday.name,
  };
}

async function sheetFor(companyId, month, employees) {
  const company = await Company.findById(companyId);
  const weekendDays = weekendDaysOf(company);
  const days = daysOfMonth(month);
  const holidays = await PublicHoliday.find({
    company: companyId,
    date: { $gte: days[0], $lte: days[days.length - 1] },
  }).sort({ date: 1 });
  const holidayDates = new Set(holidays.map((holiday) => holiday.date));
  const employeeIds = employees.map((employee) => employee._id);
  const records = await Attendance.find({
    employee: { $in: employeeIds },
    date: { $gte: days[0], $lte: days[days.length - 1] },
  });

  const recordsByEmployee = new Map();
  for (const record of records) {
    const key = String(record.employee);
    if (!recordsByEmployee.has(key)) recordsByEmployee.set(key, new Map());
    recordsByEmployee.get(key).set(record.date, record);
  }

  const balanceRows = await Attendance.aggregate([
    { $match: { employee: { $in: employeeIds }, code: { $in: BALANCE_CODES } } },
    { $group: { _id: { employee: '$employee', code: '$code' }, count: { $sum: 1 } } },
  ]);
  const countsByEmployee = new Map();
  for (const row of balanceRows) {
    const key = String(row._id.employee);
    if (!countsByEmployee.has(key)) countsByEmployee.set(key, {});
    countsByEmployee.get(key)[row._id.code] = row.count;
  }

  // OT hour bank per employee (earned from approved worked OT requests)
  const otByEmployee = new Map();
  await Promise.all(employees.map(async (employee) => {
    const balance = await otHourBalance(employee._id);
    otByEmployee.set(String(employee._id), balance);
  }));

  return {
    month,
    weekendDays,
    holidays: holidays.map(publicHoliday),
    codes: publicCatalog(),
    days,
    policy: policyOf(company),
    rows: employees.map((employee) => {
      const key = String(employee._id);
      const built = buildMonthCells(days, recordsByEmployee.get(key) || new Map(), weekendDays, holidayDates);
      const ot = otByEmployee.get(key) || {
        otHoursEarned: 0,
        otHoursUsed: 0,
        otHoursAvailable: 0,
      };
      const entitlements = {
        ...entitlementsFor(employee, company),
        ...ot,
      };
      const department = employee.department && employee.department._id
        ? {
          id: String(employee.department._id),
          name: employee.department.name || '',
        }
        : employee.department
          ? { id: String(employee.department), name: '' }
          : null;
      return {
        employee: {
          id: key,
          name: employee.name,
          email: employee.email,
          jobTitle: employee.jobTitle || '',
          gender: employee.gender || '',
          hireDate: employee.hireDate || null,
          department,
        },
        cells: built.cells,
        totals: built.totals,
        balances: balancesFromCounts(countsByEmployee.get(key) || {}, entitlements),
      };
    }),
  };
}

async function countsFor(employeeId) {
  const rows = await Attendance.aggregate([
    { $match: { employee: employeeId, code: { $in: BALANCE_CODES } } },
    { $group: { _id: '$code', count: { $sum: 1 } } },
  ]);
  const counts = {};
  for (const row of rows) counts[row._id] = row.count;
  return counts;
}

router.get('/me', requireAuth, requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const month = String(req.query.month || '');
  if (!isMonth(month)) {
    return res.status(400).json({ success: false, message: 'Choose a valid month' });
  }

  const sheet = await sheetFor(companyId, month, [req.user]);
  const row = sheet.rows[0];
  const balances = { ...(row?.balances || {}) };

  // Dashboard strip: remaining after used + waiting approval
  const [annualUsage, ptUsage] = await Promise.all([
    usedAndPendingDays(req.user._id, 'V'),
    usedAndPendingDays(req.user._id, 'PT'),
  ]);
  const annualEntitlement = Number(balances.annualEntitlement) || 0;
  const compensatoryAvailable = Number(balances.compensatoryAvailable) || 0;
  balances.annualWaiting = annualUsage.pending;
  balances.annualPendingRemaining = annualEntitlement - annualUsage.committed;
  balances.phWaiting = ptUsage.pending;
  balances.phCreditRemaining = Math.round((compensatoryAvailable - ptUsage.pending) * 100) / 100;
  // Alias for OFF card (display symbol OFF, data from OW)
  balances.offDays = Number(balances.owDays) || 0;

  if (row) row.balances = balances;

  return res.json({
    success: true,
    month: sheet.month,
    weekendDays: sheet.weekendDays,
    holidays: sheet.holidays,
    codes: sheet.codes,
    days: sheet.days,
    policy: sheet.policy,
    row,
  });
}));

const LEAVE_CODES = new Set(['V', 'S', 'U', 'M', 'PF', 'E', 'I', 'PT', 'OT', 'OVL']);
const WORK_CODES = new Set(['P', 'WR', 'W', 'PW', 'OW']);

function addDaysISO(isoDate, delta) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day + delta);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Monday-start week containing isoDate. */
function weekRangeContaining(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  const weekday = date.getDay(); // 0 Sun … 6 Sat
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  const start = addDaysISO(isoDate, offsetToMonday);
  const end = addDaysISO(start, 6);
  return { start, end };
}

function isYear(value) {
  return /^\d{4}$/.test(String(value || '')) && Number(value) >= 2000 && Number(value) <= 2100;
}

function formatWeekLabel(start, end, today) {
  const thisWeek = weekRangeContaining(today);
  if (start === thisWeek.start) return 'This week';
  const lastEnd = addDaysISO(thisWeek.start, -1);
  const lastStart = addDaysISO(lastEnd, -6);
  if (start === lastStart) return 'Last week';
  return `${start} → ${end}`;
}

function resolveDashboardRange(query, today) {
  const period = String(query.period || 'month').trim().toLowerCase();

  if (period === 'week' || period === 'this_week' || period === 'last_week') {
    let start;
    let end;
    if (period === 'last_week') {
      const thisWeek = weekRangeContaining(today);
      end = addDaysISO(thisWeek.start, -1);
      start = addDaysISO(end, -6);
    } else if (period === 'this_week') {
      ({ start, end } = weekRangeContaining(today));
    } else {
      const rawWeek = String(query.week || today).trim();
      const anchor = isISODate(rawWeek) ? rawWeek : today;
      ({ start, end } = weekRangeContaining(anchor));
    }
    if (end > today) end = today;
    return {
      period: 'week',
      start,
      end,
      week: start,
      month: end.slice(0, 7),
      year: end.slice(0, 4),
      label: formatWeekLabel(start, end, today),
    };
  }

  if (period === 'year') {
    let year = String(query.year || today.slice(0, 4));
    if (!isYear(year)) year = today.slice(0, 4);
    const start = `${year}-01-01`;
    const yearEnd = `${year}-12-31`;
    const end = year === today.slice(0, 4) ? today : yearEnd;
    return {
      period: 'year',
      start,
      end,
      year,
      month: end.slice(0, 7),
      label: year,
    };
  }

  // month (default) — also accepts legacy this_month / today
  if (period === 'today') {
    return {
      period: 'month',
      start: today,
      end: today,
      month: today.slice(0, 7),
      year: today.slice(0, 4),
      label: 'Today',
    };
  }

  let month = String(query.month || today.slice(0, 7));
  if (!isMonth(month)) month = today.slice(0, 7);
  const days = daysOfMonth(month);
  const start = days[0];
  const monthEnd = days[days.length - 1];
  const end = month === today.slice(0, 7) ? today : monthEnd;
  const label = month === today.slice(0, 7) ? 'This month' : month;
  return {
    period: 'month',
    start,
    end,
    month,
    year: month.slice(0, 4),
    label,
  };
}

function publicPerson(employee, extra = {}) {
  const department = employee.department && employee.department._id
    ? { id: String(employee.department._id), name: employee.department.name || '' }
    : employee.department
      ? { id: String(employee.department), name: '' }
      : null;
  return {
    id: String(employee._id),
    name: employee.name || '',
    jobTitle: employee.jobTitle || '',
    department,
    ...extra,
  };
}

/**
 * Attendance dashboard — company admin only.
 * Query: period=month|week|year
 *        &month=YYYY-MM&week=YYYY-MM-DD&year=YYYY
 */
router.get('/dashboard', requireAuth, requireDashboardAccess, asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const today = todayISO();
  const range = resolveDashboardRange(req.query, today);
  const asOf = range.end > today ? today : range.end;
  const liveToday = asOf === today;

  const company = await Company.findById(companyId);
  const weekendDays = weekendDaysOf(company);

  let scope = 'company';
  let departments = [];
  let employees;

  if (req.user.role === 'hod') {
    scope = 'department';
    let headed = await Department.find({ company: companyId, head: req.user._id }).select('_id name');
    if (headed.length === 0) {
      const ownDeptId = req.user.department?._id || req.user.department || null;
      if (ownDeptId) {
        const dept = await Department.findOne({ _id: ownDeptId, company: companyId });
        if (dept) {
          dept.head = req.user._id;
          await dept.save();
          headed = [dept];
        }
      }
    }
    departments = headed.map((department) => ({
      id: String(department._id),
      name: department.name || '',
    }));
    const departmentIds = headed.map((department) => department._id);
    employees = await User.find({
      company: companyId,
      role: { $in: STAFF_ROLES },
      department: { $in: departmentIds },
    })
      .select('_id name jobTitle department')
      .populate('department', 'name')
      .sort({ name: 1 });
  } else {
    employees = await User.find({
      company: companyId,
      role: { $in: STAFF_ROLES },
    })
      .select('_id name jobTitle department')
      .populate('department', 'name')
      .sort({ name: 1 });
  }

  const employeeIds = employees.map((employee) => employee._id);
  const employeeById = new Map(employees.map((employee) => [String(employee._id), employee]));
  const employeeCount = employeeIds.length;

  const emptyPeople = {
    onDuty: [],
    onLeave: [],
    notOnLeave: [],
    onVacation: [],
    onSick: [],
    onUnpaid: [],
    onPh: [],
    onOff: [],
    overtime: [],
  };

  if (employeeCount === 0) {
    return res.json({
      success: true,
      scope,
      period: range.period,
      periodLabel: range.label,
      startDate: range.start,
      endDate: range.end,
      asOf,
      month: range.month || asOf.slice(0, 7),
      week: range.week || null,
      year: range.year || asOf.slice(0, 4),
      departments,
      employeeCount: 0,
      live: { onDuty: 0 },
      snapshot: {
        onDuty: 0,
        onLeave: 0,
        notOnLeave: 0,
        onVacation: 0,
        onPh: 0,
        onUnpaid: 0,
        onSick: 0,
        onOff: 0,
        approvedOt: 0,
      },
      periodTotals: {
        workedOtHours: 0,
        workedHours: 0,
        takenVacation: 0,
        takenPh: 0,
        takenSick: 0,
        takenUnpaid: 0,
        approvedOtCount: 0,
      },
      people: emptyPeople,
      // Backward-compatible aliases used by older UI
      today: {
        onDuty: 0,
        onVacation: 0,
        onPh: 0,
        onUnpaid: 0,
        onSick: 0,
        onOff: 0,
        approvedOtToday: 0,
      },
      monthToDate: {
        workedOtHours: 0,
        workedHours: 0,
        takenVacation: 0,
        takenPh: 0,
        takenSick: 0,
        takenUnpaid: 0,
      },
    });
  }

  const [holidaysInRange, asOfAttendance, openPunches, rangeAttendance, otAsOf, otInRange] = await Promise.all([
    PublicHoliday.find({
      company: companyId,
      date: { $gte: range.start, $lte: range.end },
    }).select('date'),
    Attendance.find({
      employee: { $in: employeeIds },
      date: asOf,
    }).select('employee code'),
    liveToday
      ? TimePunch.find({
        employee: { $in: employeeIds },
        date: today,
        clockOut: null,
      }).select('employee')
      : Promise.resolve([]),
    Attendance.find({
      employee: { $in: employeeIds },
      date: { $gte: range.start, $lte: range.end },
    }).select('employee date code hours'),
    OvertimeRequest.find({
      company: companyId,
      employee: { $in: employeeIds },
      date: asOf,
      status: 'approved',
    })
      .select('employee date hours creditedHours workedHours')
      .populate('employee', 'name jobTitle department'),
    OvertimeRequest.find({
      company: companyId,
      employee: { $in: employeeIds },
      date: { $gte: range.start, $lte: range.end },
      status: 'approved',
    })
      .select('employee date hours creditedHours workedHours')
      .populate('employee', 'name jobTitle department'),
  ]);

  const holidayDatesRange = new Set(holidaysInRange.map((holiday) => holiday.date));
  const holidayDatesAsOf = new Set(holidayDatesRange.has(asOf) ? [asOf] : []);
  const attendanceAsOf = new Map(asOfAttendance.map((row) => [String(row.employee), row]));
  const onDutyIds = new Set(openPunches.map((punch) => String(punch.employee)));

  const people = {
    onDuty: [],
    onLeave: [],
    notOnLeave: [],
    onVacation: [],
    onSick: [],
    onUnpaid: [],
    onPh: [],
    onOff: [],
    overtime: [],
  };

  for (const employee of employees) {
    const id = String(employee._id);
    const record = attendanceAsOf.get(id) || null;
    const cell = resolveCell(asOf, record, weekendDays, holidayDatesAsOf);
    const person = publicPerson(employee, { code: cell.code || null });

    if (onDutyIds.has(id)) people.onDuty.push(publicPerson(employee, { code: 'P', status: 'clocked_in' }));

    if (cell.code === 'V') people.onVacation.push(person);
    else if (cell.code === 'S') people.onSick.push(person);
    else if (cell.code === 'U') people.onUnpaid.push(person);
    else if (cell.code === 'PH') people.onPh.push(person);
    else if (cell.code === 'O') people.onOff.push(person);

    if (LEAVE_CODES.has(cell.code)) {
      people.onLeave.push(person);
    } else if (WORK_CODES.has(cell.code) || (!cell.code && cell.kind === 'work')) {
      people.notOnLeave.push(person);
    } else if (onDutyIds.has(id)) {
      people.notOnLeave.push(person);
    }
  }

  for (const row of otInRange) {
    const id = String(row.employee?._id || row.employee);
    const emp = employeeById.get(id) || (row.employee?._id ? row.employee : null);
    if (!emp) continue;
    people.overtime.push(publicPerson(emp, {
      otDate: row.date,
      otHours: Number(row.creditedHours) || Number(row.workedHours) || Number(row.hours) || 0,
    }));
  }

  // Period totals
  let takenVacation = 0;
  let takenSick = 0;
  let takenUnpaid = 0;
  let workedHours = 0;
  const attendanceByEmployeeDate = new Map();
  for (const row of rangeAttendance) {
    attendanceByEmployeeDate.set(`${String(row.employee)}:${row.date}`, row);
    if (row.code === 'V') takenVacation += 1;
    else if (row.code === 'S') takenSick += 1;
    else if (row.code === 'U') takenUnpaid += 1;
    if (row.hours != null && Number.isFinite(Number(row.hours))) {
      workedHours += Number(row.hours);
    }
  }

  let takenPh = 0;
  for (const holidayDate of holidayDatesRange) {
    if (holidayDate < range.start || holidayDate > range.end) continue;
    for (const employee of employees) {
      const record = attendanceByEmployeeDate.get(`${String(employee._id)}:${holidayDate}`) || null;
      const cell = resolveCell(holidayDate, record, weekendDays, holidayDatesRange);
      if (cell.code === 'PH') takenPh += 1;
    }
  }

  const workedOtHours = otInRange.reduce(
    (sum, row) => sum + (Number(row.creditedHours) || 0),
    0,
  );

  const snapshot = {
    onDuty: people.onDuty.length,
    onLeave: people.onLeave.length,
    notOnLeave: people.notOnLeave.length,
    onVacation: people.onVacation.length,
    onPh: people.onPh.length,
    onUnpaid: people.onUnpaid.length,
    onSick: people.onSick.length,
    onOff: people.onOff.length,
    approvedOt: otAsOf.length,
  };

  const periodTotals = {
    workedOtHours: Math.round(workedOtHours * 100) / 100,
    workedHours: Math.round(workedHours * 100) / 100,
    takenVacation,
    takenPh,
    takenSick,
    takenUnpaid,
    approvedOtCount: otInRange.length,
  };

  return res.json({
    success: true,
    scope,
    period: range.period,
    periodLabel: range.label,
    startDate: range.start,
    endDate: range.end,
    asOf,
    month: range.month || asOf.slice(0, 7),
    week: range.week || null,
    year: range.year || asOf.slice(0, 4),
    departments,
    employeeCount,
    live: { onDuty: people.onDuty.length },
    snapshot,
    periodTotals,
    people,
    today: {
      onDuty: snapshot.onDuty,
      onVacation: snapshot.onVacation,
      onPh: snapshot.onPh,
      onUnpaid: snapshot.onUnpaid,
      onSick: snapshot.onSick,
      onOff: snapshot.onOff,
      approvedOtToday: snapshot.approvedOt,
    },
    monthToDate: {
      workedOtHours: periodTotals.workedOtHours,
      workedHours: periodTotals.workedHours,
      takenVacation: periodTotals.takenVacation,
      takenPh: periodTotals.takenPh,
      takenSick: periodTotals.takenSick,
      takenUnpaid: periodTotals.takenUnpaid,
    },
  });
}));

router.use(requireAuth, requireRole('company'));

/** Company: month punch log with date + clock in/out for all (or one) employees. */
router.get('/punches', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const month = String(req.query.month || '');
  if (!isMonth(month)) {
    return res.status(400).json({ success: false, message: 'Choose a valid month' });
  }

  let employeeId = null;
  const rawEmployeeId = String(req.query.employeeId || '').trim();
  if (rawEmployeeId) {
    if (!mongoose.isValidObjectId(rawEmployeeId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid employee' });
    }
    const employee = await User.findOne({
      _id: rawEmployeeId,
      company: companyId,
      role: { $in: ['employee', 'hod', 'hr', 'finance'] },
    });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    employeeId = employee._id;
  }

  const punches = await punchesForMonth(companyId, month, { employeeId });

  // Attach sheet code / day hours for each punch date
  const pairs = punches.map((punch) => ({
    employee: punch.employee?.id,
    date: punch.date,
  }));
  const employeeIds = [...new Set(pairs.map((item) => item.employee).filter(Boolean))];
  const dates = [...new Set(pairs.map((item) => item.date))];
  const attendanceRows = employeeIds.length && dates.length
    ? await Attendance.find({
      employee: { $in: employeeIds },
      date: { $in: dates },
    }).select('employee date code hours')
    : [];
  const byKey = new Map(
    attendanceRows.map((row) => [`${String(row.employee)}:${row.date}`, row]),
  );

  return res.json({
    success: true,
    month,
    punches: punches.map((punch) => {
      const day = byKey.get(`${punch.employee?.id}:${punch.date}`);
      return {
        ...punch,
        code: day?.code || null,
        dayHours: day?.hours == null ? null : Number(day.hours),
      };
    }),
  });
}));

router.get('/sheet', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const month = String(req.query.month || '');
  if (!isMonth(month)) {
    return res.status(400).json({ success: false, message: 'Choose a valid month' });
  }

  const employees = await User.find({ role: 'employee', company: companyId })
    .populate('department', 'name')
    .sort({ name: 1 });
  const sheet = await sheetFor(companyId, month, employees);
  return res.json({ success: true, ...sheet });
}));

router.get('/settings', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;
  const company = await Company.findById(companyId);
  return res.json({ success: true, weekendDays: weekendDaysOf(company) });
}));

router.put('/settings', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const weekend = normalizeWeekendDays(req.body.weekendDays);
  if (weekend.error) {
    return res.status(400).json({ success: false, message: weekend.error });
  }

  await Company.updateOne({ _id: companyId }, { weekendDays: weekend.value });
  return res.json({ success: true, weekendDays: weekend.value });
}));

router.get('/holidays', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const year = String(req.query.year || '');
  if (!/^\d{4}$/.test(year)) {
    return res.status(400).json({ success: false, message: 'Choose a valid year' });
  }

  const holidays = await PublicHoliday.find({
    company: companyId,
    date: { $gte: `${year}-01-01`, $lte: `${year}-12-31` },
  }).sort({ date: 1 });

  return res.json({ success: true, year, holidays: holidays.map(publicHoliday) });
}));

router.post('/holidays', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const date = String(req.body.date || '');
  const name = cleanText(req.body.name);
  if (!isISODate(date)) {
    return res.status(400).json({ success: false, message: 'Choose a valid date' });
  }
  if (!name || name.length > 80) {
    return res.status(400).json({ success: false, message: 'Enter a holiday name up to 80 characters' });
  }

  try {
    const holiday = await PublicHoliday.create({ company: companyId, date, name });
    return res.status(201).json({ success: true, holiday: publicHoliday(holiday) });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ success: false, message: 'That date is already a public holiday' });
    }
    throw err;
  }
}));

router.delete('/holidays/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const holiday = await PublicHoliday.findOneAndDelete({ _id: req.params.id, company: companyId });
  if (!holiday) {
    return res.status(404).json({ success: false, message: 'Holiday not found' });
  }
  return res.json({ success: true });
}));

router.put('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const date = String(req.body.date || '');
  const employeeId = String(req.body.employeeId || '');
  if (!Object.prototype.hasOwnProperty.call(req.body, 'code')) {
    return res.status(400).json({ success: false, message: 'Choose an attendance symbol' });
  }
  if (!isISODate(date)) {
    return res.status(400).json({ success: false, message: 'Choose a valid date' });
  }

  const rawCode = req.body.code;
  let code = rawCode === null || rawCode === '' ? null : normalizeCode(rawCode);
  if (rawCode !== null && rawCode !== '' && !code) {
    return res.status(400).json({ success: false, message: 'Unknown attendance symbol' });
  }

  const employee = await User.findOne({ _id: employeeId, role: 'employee', company: companyId });
  if (!employee) {
    return res.status(404).json({ success: false, message: 'Employee not found' });
  }

  const company = await Company.findById(companyId);
  const weekendDays = weekendDaysOf(company);
  const holiday = await PublicHoliday.findOne({ company: companyId, date });
  const holidayDates = new Set(holiday ? [date] : []);
  const kind = dayKind(date, weekendDays, holidayDates);

  if (code && !allowedCodes(kind).includes(code)) {
    return res.status(400).json({ success: false, message: dayTypeMessage(code) });
  }
  if (code === defaultCode(kind)) code = null;

  const existing = await Attendance.findOne({ employee: employee._id, date });
  const counts = await countsFor(employee._id);
  const policy = policyOf(company);
  const before = balancesFromCounts(counts, { policy }).compensatoryAvailable;
  const after = balanceAfterChange(counts, existing?.code || null, code, policy);
  const balanceMessage = balanceError(existing?.code || null, code, before, after);
  if (balanceMessage) {
    return res.status(400).json({ success: false, message: balanceMessage });
  }

  // OVL spends the OT hour bank (8h per day); refuse when not enough credited OT
  if (code === 'OVL' && existing?.code !== 'OVL') {
    const ot = await otHourBalance(employee._id, {
      excludeAttendanceId: existing?._id || null,
    });
    if (ot.otHoursAvailable < OVL_HOURS_PER_DAY) {
      return res.status(400).json({
        success: false,
        message: `Not enough OT hours for overtime leave (need ${OVL_HOURS_PER_DAY}h, have ${ot.otHoursAvailable}h). Approve and work OT first.`,
      });
    }
  }

  if (!code) {
    if (existing) await Attendance.deleteOne({ _id: existing._id });
  } else {
    await Attendance.findOneAndUpdate(
      { employee: employee._id, date },
      {
        company: companyId,
        employee: employee._id,
        date,
        code,
        markedBy: req.user._id,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }

  const month = date.slice(0, 7);
  const sheet = await sheetFor(companyId, month, [employee]);
  const row = sheet.rows[0];
  return res.json({
    success: true,
    employeeId: String(employee._id),
    date,
    cell: row.cells[date],
    totals: row.totals,
    balances: row.balances,
  });
}));

module.exports = router;
