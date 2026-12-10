/**
 * Employee time clock + month punch history.
 * Company admins read company-wide punches from /api/attendance/punches.
 */
const express = require('express');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const PublicHoliday = require('../models/PublicHoliday');
const TimePunch = require('../models/TimePunch');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { dayKind, isMonth, weekendDaysOf } = require('../utils/attendanceCodes');
const { policyOf } = require('../utils/leavePolicy');
const { creditOtFromWork } = require('../utils/otBalance');
const { hoursBetween, publicPunch, punchesForMonth } = require('../utils/punches');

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

function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

async function punchesForDay(employeeId, date) {
  return TimePunch.find({ employee: employeeId, date }).sort({ clockIn: 1 });
}

async function totalHoursForDay(employeeId, date) {
  const punches = await punchesForDay(employeeId, date);
  let total = 0;
  for (const punch of punches) {
    if (punch.clockOut) total += hoursBetween(punch.clockIn, punch.clockOut);
  }
  return Math.round(total * 100) / 100;
}

async function syncAttendanceHours(companyId, employeeId, date, markedBy) {
  const hours = await totalHoursForDay(employeeId, date);
  const existing = await Attendance.findOne({ employee: employeeId, date });
  if (existing) {
    existing.hours = hours;
    await existing.save();
    return existing;
  }
  if (hours <= 0) return null;
  return Attendance.create({
    company: companyId,
    employee: employeeId,
    date,
    code: 'P',
    hours,
    markedBy,
  });
}

async function todayPayload(employeeId, date) {
  const punches = await punchesForDay(employeeId, date);
  // Prefer today's open punch; otherwise surface any leftover open punch (prior day)
  // so the UI stays in sync with clock-in's global uniqueness check.
  let open = punches.find((punch) => !punch.clockOut) || null;
  if (!open) {
    open = await TimePunch.findOne({ employee: employeeId, clockOut: null });
  }
  const completed = punches.filter((punch) => punch.clockOut).map(publicPunch);
  const closedHours = completed.reduce((sum, punch) => sum + (punch.hours || 0), 0);
  const openPublic = open ? publicPunch(open) : null;
  // If the open punch is from another day, prepend it so the list reflects reality
  const punchList = punches.map(publicPunch);
  if (openPublic && openPublic.date !== date && !punchList.some((p) => p.id === openPublic.id)) {
    punchList.unshift(openPublic);
  }
  return {
    date,
    open: openPublic,
    punches: punchList,
    completed,
    hours: Math.round(closedHours * 100) / 100,
  };
}

/** Employee: month punch history with date + clock in/out times. */
router.get('/history', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const month = String(req.query.month || '');
  if (!isMonth(month)) {
    return res.status(400).json({ success: false, message: 'Choose a valid month' });
  }

  const punches = await punchesForMonth(companyId, month, { employeeId: req.user._id });

  // Attach attendance code for each punch date on this employee's sheet
  const dates = [...new Set(punches.map((punch) => punch.date))];
  const attendanceRows = dates.length
    ? await Attendance.find({ employee: req.user._id, date: { $in: dates } }).select('date code hours')
    : [];
  const byDate = new Map(attendanceRows.map((row) => [row.date, row]));

  return res.json({
    success: true,
    month,
    punches: punches.map((punch) => {
      const day = byDate.get(punch.date);
      return {
        ...punch,
        code: day?.code || null,
        dayHours: day?.hours == null ? null : Number(day.hours),
      };
    }),
  });
}));

router.get('/today', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const date = todayISO();
  const payload = await todayPayload(req.user._id, date);
  return res.json({ success: true, ...payload });
}));

router.post('/clock-in', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const date = todayISO();
  const open = await TimePunch.findOne({ employee: req.user._id, clockOut: null });
  if (open) {
    return res.status(400).json({ success: false, message: 'You are already clocked in. Clock out first.' });
  }

  const company = await Company.findById(companyId);
  const weekendDays = weekendDaysOf(company);
  const holiday = await PublicHoliday.findOne({ company: companyId, date });
  const holidayDates = new Set(holiday ? [date] : []);
  const kind = dayKind(date, weekendDays, holidayDates);

  const existing = await Attendance.findOne({ employee: req.user._id, date });
  const leaveCodes = new Set(['V', 'S', 'M', 'PF', 'U', 'E', 'I', 'Ab', 'OT', 'OVL', 'PH', 'PT', 'O']);
  if (existing && leaveCodes.has(existing.code)) {
    return res.status(400).json({
      success: false,
      message: `Today is marked ${existing.code}. Clear that mark before clocking in.`,
    });
  }

  if (kind !== 'work' && !existing) {
    return res.status(400).json({
      success: false,
      message: kind === 'off' ? 'Today is a weekly off.' : 'Today is a public holiday.',
    });
  }

  let punch;
  try {
    punch = await TimePunch.create({
      company: companyId,
      employee: req.user._id,
      date,
      clockIn: new Date(),
      clockOut: null,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(400).json({ success: false, message: 'You are already clocked in. Clock out first.' });
    }
    throw err;
  }

  if (!existing) {
    await Attendance.create({
      company: companyId,
      employee: req.user._id,
      date,
      code: 'P',
      hours: null,
      markedBy: req.user._id,
    });
  }

  const payload = await todayPayload(req.user._id, date);
  return res.status(201).json({ success: true, punch: publicPunch(punch), ...payload });
}));

router.post('/clock-out', requireRole('employee'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const open = await TimePunch.findOne({ employee: req.user._id, clockOut: null });
  if (!open) {
    return res.status(400).json({ success: false, message: 'You are not clocked in.' });
  }

  open.clockOut = new Date();
  await open.save();

  await syncAttendanceHours(companyId, req.user._id, open.date, req.user._id);

  // If HOD approved OT for this date, credit min(worked, planned) × policy multiplier
  const workedHours = await totalHoursForDay(req.user._id, open.date);
  const company = await Company.findById(companyId);
  const policy = policyOf(company);
  await creditOtFromWork(req.user._id, open.date, workedHours, policy.overtimeMultiplier);

  // Always return calendar-today payload so the card matches after closing a prior-day open punch
  const payload = await todayPayload(req.user._id, todayISO());
  return res.json({ success: true, punch: publicPunch(open), ...payload });
}));

module.exports = router;
