const express = require('express');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const PublicHoliday = require('../models/PublicHoliday');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { cleanText, isISODate } = require('../utils/validators');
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
  weekendDaysOf,
  normalizeWeekendDays,
} = require('../utils/attendanceCodes');
const { entitlementsFor, policyOf } = require('../utils/leavePolicy');
const { OVL_HOURS_PER_DAY, otHourBalance } = require('../utils/otBalance');
const { punchesForMonth } = require('../utils/punches');
const mongoose = require('mongoose');

const router = express.Router();
const BALANCE_CODES = ['OW', 'OT', 'PW', 'V', 'S', 'M', 'PF', 'E', 'I', 'Ab', 'OVL'];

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
