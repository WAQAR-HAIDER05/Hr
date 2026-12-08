/**
 * Report financial cost helpers.
 * Rate basis: employee dailyLeaveCost (company-set daily salary rate).
 * Hourly rate = dailyLeaveCost / company standardWorkingHours.
 * Leave value = days × daily rate.
 * OT bank value = credited OT hours remaining × hourly rate
 *   (credited hours already apply company overtimeMultiplier when earned).
 */

function round2(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function dailyRateOf(userOrCost) {
  if (userOrCost && typeof userOrCost === 'object') {
    return Math.max(0, Number(userOrCost.dailyLeaveCost) || 0);
  }
  return Math.max(0, Number(userOrCost) || 0);
}

function hourlyRateOf(dailyLeaveCost, standardWorkingHours = 9) {
  const daily = dailyRateOf(dailyLeaveCost);
  const hours = Number(standardWorkingHours) || 0;
  if (hours <= 0) return 0;
  return round2(daily / hours);
}

/** Monetary value of leave days (balances, requests, taken). */
function leaveFinancialValue(days, dailyLeaveCost) {
  return round2(Math.max(0, Number(days) || 0) * dailyRateOf(dailyLeaveCost));
}

/** Monetary value of OT hour bank / period credits. */
function overtimeFinancialValue(hours, dailyLeaveCost, standardWorkingHours = 9) {
  return round2(Math.max(0, Number(hours) || 0) * hourlyRateOf(dailyLeaveCost, standardWorkingHours));
}

function financialPolicyMeta(policy = {}) {
  const standardWorkingHours = Number(policy.standardWorkingHours) || 9;
  const overtimeMultiplier = Number(policy.overtimeMultiplier) || 1;
  return {
    rateBasis: 'dailyLeaveCost',
    standardWorkingHours,
    overtimeMultiplier,
    leaveFormula: 'days × employee dailyLeaveCost',
    overtimeFormula: 'OT hours × (dailyLeaveCost ÷ standardWorkingHours)',
    note: 'OT credited hours already include the company overtime multiplier when earned.',
  };
}

/** HR and company (management) may view financial report fields. */
function canViewFinancial(role) {
  return role === 'company' || role === 'hr';
}

module.exports = {
  round2,
  dailyRateOf,
  hourlyRateOf,
  leaveFinancialValue,
  overtimeFinancialValue,
  financialPolicyMeta,
  canViewFinancial,
};
