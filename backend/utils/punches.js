/**
 * Shared helpers for clock punch records (employee + company portals).
 */
const TimePunch = require('../models/TimePunch');

function hoursBetween(clockIn, clockOut) {
  if (!clockIn || !clockOut) return 0;
  const ms = new Date(clockOut).getTime() - new Date(clockIn).getTime();
  if (ms <= 0) return 0;
  return Math.round((ms / 3600000) * 100) / 100;
}

function publicPunch(punch, employeeDoc = null) {
  const employee = employeeDoc || punch.employee;
  const department = employee?.department && employee.department._id
    ? {
      id: String(employee.department._id),
      name: employee.department.name || '',
    }
    : employee?.department
      ? { id: String(employee.department), name: '' }
      : null;
  return {
    id: String(punch._id),
    date: punch.date,
    clockIn: punch.clockIn,
    clockOut: punch.clockOut,
    hours: punch.clockOut ? hoursBetween(punch.clockIn, punch.clockOut) : null,
    employee: employee && employee._id
      ? {
        id: String(employee._id),
        name: employee.name || '',
        email: employee.email || '',
        jobTitle: employee.jobTitle || '',
        department,
      }
      : punch.employee
        ? { id: String(punch.employee) }
        : null,
  };
}

/** Load punches for a company in YYYY-MM, optional employee filter. */
async function punchesForMonth(companyId, month, { employeeId = null } = {}) {
  const start = `${month}-01`;
  const endDay = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const end = `${month}-${String(endDay).padStart(2, '0')}`;

  const filter = {
    company: companyId,
    date: { $gte: start, $lte: end },
  };
  if (employeeId) filter.employee = employeeId;

  const rows = await TimePunch.find(filter)
    .populate({
      path: 'employee',
      select: 'name email jobTitle department',
      populate: { path: 'department', select: 'name' },
    })
    .sort({ date: -1, clockIn: -1 });

  return rows.map((row) => publicPunch(row));
}

module.exports = {
  hoursBetween,
  publicPunch,
  punchesForMonth,
};
