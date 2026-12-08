const { isISODate } = require('./validators');

const DEFAULT_POLICY = {
  annualLeaveUnder5Years: 14,
  annualLeaveFrom5Years: 21,
  sickLeaveDays: 14,
  sickLeaveExtraDays: 14,
  maternityLeaveDays: 70,
  paternityLeaveDays: 2,
  overtimeMultiplier: 1.25,
  overtimeRequiresHodApproval: true,
  publicHolidayWorkMultiplier: 1.5,
  // Reference day length for attendance reports (OT vs short hours)
  standardWorkingHours: 9,
};

function defaultPolicy() {
  return { ...DEFAULT_POLICY };
}

function asNumber(value, fallback) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function policyOf(company) {
  const stored = company && company.policy && typeof company.policy === 'object' ? company.policy : {};
  return {
    annualLeaveUnder5Years: asNumber(stored.annualLeaveUnder5Years, DEFAULT_POLICY.annualLeaveUnder5Years),
    annualLeaveFrom5Years: asNumber(stored.annualLeaveFrom5Years, DEFAULT_POLICY.annualLeaveFrom5Years),
    sickLeaveDays: asNumber(stored.sickLeaveDays, DEFAULT_POLICY.sickLeaveDays),
    sickLeaveExtraDays: asNumber(stored.sickLeaveExtraDays, DEFAULT_POLICY.sickLeaveExtraDays),
    maternityLeaveDays: asNumber(stored.maternityLeaveDays, DEFAULT_POLICY.maternityLeaveDays),
    paternityLeaveDays: asNumber(stored.paternityLeaveDays, DEFAULT_POLICY.paternityLeaveDays),
    overtimeMultiplier: asNumber(stored.overtimeMultiplier, DEFAULT_POLICY.overtimeMultiplier),
    overtimeRequiresHodApproval: stored.overtimeRequiresHodApproval == null
      ? DEFAULT_POLICY.overtimeRequiresHodApproval
      : Boolean(stored.overtimeRequiresHodApproval),
    publicHolidayWorkMultiplier: asNumber(stored.publicHolidayWorkMultiplier, DEFAULT_POLICY.publicHolidayWorkMultiplier),
    standardWorkingHours: asNumber(stored.standardWorkingHours, DEFAULT_POLICY.standardWorkingHours),
  };
}

function yearsOfService(hireDate, asOf = new Date()) {
  if (!hireDate || !isISODate(String(hireDate))) return 0;
  const [year, month, day] = String(hireDate).split('-').map(Number);
  const start = new Date(year, month - 1, day);
  if (Number.isNaN(start.getTime()) || start > asOf) return 0;

  let years = asOf.getFullYear() - start.getFullYear();
  const beforeAnniversary =
    asOf.getMonth() < start.getMonth()
    || (asOf.getMonth() === start.getMonth() && asOf.getDate() < start.getDate());
  if (beforeAnniversary) years -= 1;
  return Math.max(0, years);
}

function entitlementsFor(employee, company) {
  const policy = policyOf(company);
  const years = yearsOfService(employee?.hireDate);
  const gender = String(employee?.gender || '').toLowerCase();
  const genderSet = gender === 'female' || gender === 'male';
  // Annual band: under 5 years vs 5+ years of service (hire date)
  const annualBand = years >= 5 ? 'from5' : 'under5';
  const annualEntitlement = annualBand === 'from5'
    ? policy.annualLeaveFrom5Years
    : policy.annualLeaveUnder5Years;
  // Employee-facing sick balance uses base days only (extra kept in policy for later use)
  const sickEntitlement = policy.sickLeaveDays;
  // Gender rules: female → maternity, male → paternity, unset → both available
  const maternityEntitlement = (!genderSet || gender === 'female') ? policy.maternityLeaveDays : 0;
  const paternityEntitlement = (!genderSet || gender === 'male') ? policy.paternityLeaveDays : 0;

  return {
    annualEntitlement,
    sickEntitlement,
    maternityEntitlement,
    paternityEntitlement,
    yearsOfService: years,
    annualBand,
    gender: genderSet ? gender : '',
    genderSet,
    policy,
  };
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function balancesFromCounts(counts, entitlements) {
  const policy = entitlements?.policy || defaultPolicy();
  const ow = counts.OW || 0;
  const pw = counts.PW || 0;
  const ot = counts.OT || 0;
  const pt = counts.PT || 0;
  const annualUsed = counts.V || 0;
  const sickUsed = counts.S || 0;
  const maternityUsed = counts.M || 0;
  const paternityUsed = counts.PF || 0;
  const emergencyUsed = counts.E || 0;
  const unpaidUsed = counts.U || 0;
  const publicTakenUsed = counts.PT || 0;
  const workInjuryUsed = counts.I || 0;
  const absenceUsed = counts.Ab || 0;
  const overtimeLeaveDays = counts.OVL || 0;

  const annualEntitlement = entitlements?.annualEntitlement ?? 0;
  const sickEntitlement = entitlements?.sickEntitlement ?? 0;
  const maternityEntitlement = entitlements?.maternityEntitlement ?? 0;
  const paternityEntitlement = entitlements?.paternityEntitlement ?? 0;

  // Optional OT hour bank (from OvertimeRequest credits) merged in by attendance sheet
  const otHoursEarned = entitlements?.otHoursEarned ?? 0;
  const otHoursUsed = entitlements?.otHoursUsed ?? round2(overtimeLeaveDays * 8);
  const otHoursAvailable = entitlements?.otHoursAvailable
    ?? round2(otHoursEarned - otHoursUsed);

  const compensatoryAvailable = round2(ow + (pw * policy.publicHolidayWorkMultiplier) - ot - pt);

  return {
    annualEntitlement,
    annualUsed,
    annualRemaining: annualEntitlement - annualUsed,
    annualBand: entitlements?.annualBand || (entitlements?.yearsOfService >= 5 ? 'from5' : 'under5'),
    yearsOfService: entitlements?.yearsOfService ?? 0,
    gender: entitlements?.gender || '',
    genderSet: Boolean(entitlements?.genderSet),
    sickEntitlement,
    sickUsed,
    sickRemaining: sickEntitlement - sickUsed,
    maternityEntitlement,
    maternityUsed,
    maternityRemaining: maternityEntitlement - maternityUsed,
    paternityEntitlement,
    paternityUsed,
    paternityRemaining: paternityEntitlement - paternityUsed,
    // Employee dashboard strip: OFF ← OW, PW ← PW
    owDays: ow,
    pwDays: pw,
    compensatoryAvailable,
    emergencyUsed,
    unpaidUsed,
    publicTakenUsed,
    workInjuryUsed,
    absenceUsed,
    overtimeLeaveDays,
    otHoursEarned,
    otHoursUsed,
    otHoursAvailable,
    annualLeaveUsed: annualUsed,
    policySnapshot: {
      overtimeMultiplier: policy.overtimeMultiplier,
      publicHolidayWorkMultiplier: policy.publicHolidayWorkMultiplier,
      overtimeRequiresHodApproval: policy.overtimeRequiresHodApproval,
      annualLeaveUnder5Years: policy.annualLeaveUnder5Years,
      annualLeaveFrom5Years: policy.annualLeaveFrom5Years,
    },
  };
}

function normalizePolicy(body) {
  const source = body && typeof body === 'object' ? body : {};
  const fields = [
    'annualLeaveUnder5Years',
    'annualLeaveFrom5Years',
    'sickLeaveDays',
    'sickLeaveExtraDays',
    'maternityLeaveDays',
    'paternityLeaveDays',
    'overtimeMultiplier',
    'publicHolidayWorkMultiplier',
  ];

  const value = {};
  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(source, field)) {
      return { error: `Missing ${field}` };
    }
    const number = Number(source[field]);
    if (!Number.isFinite(number) || number < 0) {
      return { error: `${field} must be a number that is 0 or greater` };
    }
    value[field] = field.includes('Multiplier') ? round2(number) : Math.floor(number);
  }

  if (!Object.prototype.hasOwnProperty.call(source, 'overtimeRequiresHodApproval')) {
    return { error: 'Missing overtimeRequiresHodApproval' };
  }
  value.overtimeRequiresHodApproval = Boolean(source.overtimeRequiresHodApproval);

  if (!Object.prototype.hasOwnProperty.call(source, 'standardWorkingHours')) {
    return { error: 'Missing standardWorkingHours' };
  }
  const standardHours = Number(source.standardWorkingHours);
  if (!Number.isFinite(standardHours) || standardHours <= 0) {
    return { error: 'standardWorkingHours must be a number greater than 0' };
  }
  value.standardWorkingHours = round2(standardHours);

  return { value };
}

module.exports = {
  DEFAULT_POLICY,
  defaultPolicy,
  policyOf,
  yearsOfService,
  entitlementsFor,
  balancesFromCounts,
  normalizePolicy,
};
