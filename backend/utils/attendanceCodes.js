const CATALOG = [
  {
    code: 'P',
    label: 'Present',
    description: 'Present or on duty. Working hours will show here once the punch machine is connected.',
    kind: 'work',
  },
  {
    code: 'O',
    label: 'Off day',
    description: 'Weekly off day. Filled in automatically.',
    kind: 'off',
  },
  {
    code: 'OW',
    label: 'Worked off day',
    description: 'Employee worked during an off day (earns compensatory credit).',
    kind: 'off',
  },
  {
    code: 'OT',
    label: 'Compensatory off',
    description: 'Employee takes the OW day later as compensatory off.',
    kind: 'work',
  },
  {
    code: 'U',
    label: 'Unpaid leave',
    description: 'Unpaid leave.',
    kind: 'work',
  },
  {
    code: 'V',
    label: 'Annual leave',
    description: 'Annual leave.',
    kind: 'work',
  },
  {
    code: 'PH',
    label: 'Public holiday leave',
    description: 'Employee takes leave during a public holiday.',
    kind: 'holiday',
  },
  {
    code: 'PW',
    label: 'Worked holiday',
    description: 'Employee worked during a public holiday.',
    kind: 'holiday',
  },
  {
    code: 'PT',
    label: 'Public Taken',
    description: 'Takes public-holiday credit earned from a worked holiday (PW).',
    kind: 'work',
  },
  {
    code: 'S',
    label: 'Sick leave',
    description: 'Sick leave day.',
    kind: 'work',
  },
  {
    code: 'M',
    label: 'Maternity',
    description: 'Mother is on maternity leave.',
    kind: 'work',
  },
  {
    code: 'PF',
    label: 'Paternity',
    description: 'Paternity days given for the father.',
    kind: 'work',
  },
  {
    code: 'W',
    label: 'Workshop',
    description: 'Employee is in a workshop or out of the company for business purposes.',
    kind: 'work',
  },
  {
    code: 'OVL',
    label: 'Overtime leave',
    description: 'Employee consumes overtime hours (OT bank).',
    kind: 'work',
  },
  {
    code: 'E',
    label: 'Emergency leave',
    description: 'Emergency leave given to the employee; not deducted from vacation balance.',
    kind: 'work',
  },
  {
    // Client leave symbol: work injury / occupational injury day
    code: 'I',
    label: 'Work injury',
    description: 'Work injury leave. Not taken from annual or sick leave.',
    kind: 'work',
  },
  {
    // Client symbol: Absence (Ab)
    code: 'Ab',
    label: 'Absence',
    description: 'Absent without approved leave. Not taken from annual leave.',
    kind: 'work',
  },
  {
    code: 'WR',
    label: 'Work remotely',
    description: 'Working remotely.',
    kind: 'work',
  },
];

const CODE_VALUES = CATALOG.map((item) => item.code);
const CODE_SET = new Set(CODE_VALUES);
const CODE_BY_UPPER = new Map(CODE_VALUES.map((code) => [code.toUpperCase(), code]));
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const DEFAULT_WEEKEND = [0, 6];

function publicCatalog() {
  return CATALOG.map((item) => ({ ...item }));
}

function isCode(value) {
  return CODE_SET.has(value) || CODE_BY_UPPER.has(String(value || '').toUpperCase());
}

/** Normalize a symbol to the catalog form (keeps mixed-case codes like Ab). */
function normalizeCode(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  if (CODE_SET.has(raw)) return raw;
  return CODE_BY_UPPER.get(raw.toUpperCase()) || null;
}

function codeInfo(code) {
  const normalized = normalizeCode(code) || code;
  return CATALOG.find((item) => item.code === normalized) || null;
}

function isMonth(value) {
  if (!MONTH_PATTERN.test(value)) return false;
  const month = Number(value.slice(5));
  return month >= 1 && month <= 12;
}

function daysOfMonth(month) {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5));
  const count = new Date(year, monthNumber, 0).getDate();
  const days = [];
  for (let day = 1; day <= count; day += 1) {
    days.push(`${month}-${String(day).padStart(2, '0')}`);
  }
  return days;
}

function weekdayOf(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
}

function weekendDaysOf(company) {
  const days = company && Array.isArray(company.weekendDays) ? company.weekendDays : null;
  if (!days) return [...DEFAULT_WEEKEND];
  return [...days].sort((a, b) => a - b);
}

function normalizeWeekendDays(value) {
  if (!Array.isArray(value)) {
    return { error: 'Choose the weekly off days' };
  }
  const days = [...new Set(value.map((day) => Number(day)))];
  if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
    return { error: 'Weekly off days must be Sunday through Saturday' };
  }
  days.sort((a, b) => a - b);
  return { value: days };
}

function dayKind(isoDate, weekendDays, holidayDates) {
  if (weekendDays.includes(weekdayOf(isoDate))) return 'off';
  if (holidayDates.has(isoDate)) return 'holiday';
  return 'work';
}

function allowedCodes(kind) {
  return CATALOG.filter((item) => item.kind === kind).map((item) => item.code);
}

function defaultCode(kind) {
  if (kind === 'off') return 'O';
  if (kind === 'holiday') return 'PH';
  return null;
}

function dayTypeMessage(code) {
  const item = codeInfo(code);
  const name = item ? `${item.label} (${code})` : code;
  if (item?.kind === 'off') return `${name} can only be marked on a weekly off.`;
  if (item?.kind === 'holiday') return `${name} can only be marked on a public holiday.`;
  return `${name} can only be marked on a working day.`;
}

function resolveCell(isoDate, record, weekendDays, holidayDates) {
  const kind = dayKind(isoDate, weekendDays, holidayDates);
  if (record) {
    return {
      code: record.code,
      source: 'marked',
      id: String(record._id),
      kind,
      hours: record.hours == null ? null : Number(record.hours),
    };
  }
  const code = defaultCode(kind);
  if (code) return { code, source: 'default', kind, hours: null };
  return { code: null, source: 'empty', kind, hours: null };
}

function buildMonthCells(days, recordsByDate, weekendDays, holidayDates) {
  const cells = {};
  const totals = {};
  for (const date of days) {
    const cell = resolveCell(date, recordsByDate.get(date) || null, weekendDays, holidayDates);
    cells[date] = cell;
    if (cell.code) totals[cell.code] = (totals[cell.code] || 0) + 1;
  }
  return { cells, totals };
}

const {
  balancesFromCounts: balancesFromCountsWithPolicy,
  defaultPolicy,
} = require('./leavePolicy');

function balancesFromCounts(counts, entitlements) {
  return balancesFromCountsWithPolicy(counts, entitlements || {
    annualEntitlement: 0,
    sickEntitlement: 0,
    maternityEntitlement: 0,
    paternityEntitlement: 0,
    policy: defaultPolicy(),
  });
}

function balanceAfterChange(counts, previousCode, nextCode, policy) {
  const next = { ...counts };
  if (previousCode) next[previousCode] = (next[previousCode] || 0) - 1;
  if (nextCode) next[nextCode] = (next[nextCode] || 0) + 1;
  return balancesFromCounts(next, { policy: policy || defaultPolicy() }).compensatoryAvailable;
}

function balanceError(previousCode, nextCode, before, after) {
  if (after >= before || after >= 0) return null;
  if (nextCode === 'OT') {
    return 'No off-day work is left to take. Mark OW on an off day first.';
  }
  if (nextCode === 'PT') {
    return 'No public-holiday work credit is left to take. Mark PW on a public holiday first.';
  }
  if (previousCode === 'OW') {
    return 'This off-day credit is already used by a compensatory day.';
  }
  if (previousCode === 'PW') {
    return 'This public-holiday credit is already used by a Public Taken day.';
  }
  return 'That change would use more compensatory days than the employee has earned.';
}

module.exports = {
  CODE_VALUES,
  DEFAULT_WEEKEND,
  publicCatalog,
  isCode,
  normalizeCode,
  codeInfo,
  isMonth,
  daysOfMonth,
  weekdayOf,
  weekendDaysOf,
  normalizeWeekendDays,
  dayKind,
  allowedCodes,
  defaultCode,
  dayTypeMessage,
  resolveCell,
  buildMonthCells,
  balancesFromCounts,
  balanceAfterChange,
  balanceError,
};
