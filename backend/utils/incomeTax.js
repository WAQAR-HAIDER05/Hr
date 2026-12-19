/**
 * Income tax calculation service.
 *
 * Policies:
 * - 2020-2021: original workbook reference (kept for history; not the active client UI policy)
 * - 2026-12: December 18, 2026 client meeting policy (active preview)
 *
 * Production payroll withholding remains disabled until compliance approval.
 */

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function toCents(value) {
  return Math.round((Number(value) || 0) * 100);
}

function fromCents(cents) {
  return round2(cents / 100);
}

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return round2(n);
}

const TAX_POLICIES = {
  '2020-2021': {
    key: '2020-2021',
    taxYear: '2020-2021',
    label: '2020–2021 workbook reference (historical)',
    lawReference: 'Amended Income Tax Law No. 38 of 2018',
    effectiveDate: '2020-01-01',
    approvalStatus: 'historical',
    productionDeductionsEnabled: false,
    personalExemption: 9000,
    spouseExemptionAmount: 9000,
    individualExpenseLimit: 1000,
    supporterExpenseLimit: 2000,
    bracketMode: 'statutory-2020',
    notes: ['Historical workbook policy retained for reference only.'],
  },
  '2026-12': {
    key: '2026-12',
    taxYear: '2026-12',
    label: 'December 2026 client policy (max 20%)',
    lawReference: 'Client meeting 18 Dec 2026',
    effectiveDate: '2026-12-18',
    approvalStatus: 'preview',
    productionDeductionsEnabled: false,
    personalExemption: 9000,
    spouseExemptionAmount: 9000,
    individualExpenseLimit: 1000,
    supporterExpenseLimit: 2000,
    bracketMode: 'dynamic-5k-cap20',
    bracketSize: 5000,
    notes: [
      'Spouse exemption applies only for Supporter when spouse working status is Not Working.',
      'Children exemptions removed from this policy.',
      'Every 5,000 JOD after the third bracket is taxed at 20% (no 25%/30%).',
      'Payroll withholding remains disabled until approved.',
    ],
  },
};

const DEFAULT_POLICY_KEY = '2026-12';

function listTaxPolicies() {
  return Object.values(TAX_POLICIES).map((policy) => ({
    key: policy.key,
    taxYear: policy.taxYear,
    label: policy.label,
    approvalStatus: policy.approvalStatus,
    productionDeductionsEnabled: policy.productionDeductionsEnabled,
    effectiveDate: policy.effectiveDate,
  }));
}

function getTaxPolicy(key = DEFAULT_POLICY_KEY) {
  return TAX_POLICIES[key] || TAX_POLICIES[DEFAULT_POLICY_KEY];
}

function rateForBracket(bracketNumber) {
  if (bracketNumber === 1) return 0.05;
  if (bracketNumber === 2) return 0.10;
  if (bracketNumber === 3) return 0.15;
  return 0.20;
}

/**
 * Dynamic progressive tax: sequential 5,000 JOD bands.
 * Rates: 5%, 10%, 15%, then 20% for every later band.
 * Uses cent-integer arithmetic. Omits empty brackets.
 */
function progressiveTaxDynamic(taxableIncome, bracketSize = 5000) {
  let remainingCents = toCents(Math.max(0, taxableIncome));
  const sizeCents = toCents(bracketSize);
  const rows = [];
  let totalTaxCents = 0;
  let bracketNumber = 1;

  while (remainingCents > 0) {
    const amountCents = Math.min(remainingCents, sizeCents);
    const rate = rateForBracket(bracketNumber);
    const taxCents = Math.round(amountCents * rate);
    const remainingAfterCents = remainingCents - amountCents;

    rows.push({
      bracketNumber,
      label: `Bracket ${bracketNumber}`,
      taxableAmount: fromCents(amountCents),
      rate,
      ratePercent: round2(rate * 100),
      taxAmount: fromCents(taxCents),
      remainingIncome: fromCents(remainingAfterCents),
    });

    totalTaxCents += taxCents;
    remainingCents = remainingAfterCents;
    bracketNumber += 1;
  }

  return {
    totalTax: fromCents(totalTaxCents),
    brackets: rows,
    bracketCount: rows.length,
  };
}

/** Legacy fixed statutory bands (historical 2020–2021 workbook-corrected style). */
function progressiveTaxStatutory2020(taxableIncome) {
  const bands = [
    { lower: 0, upper: 5000, rate: 0.05, label: 'First 5,000' },
    { lower: 5000, upper: 10000, rate: 0.10, label: 'Next 5,000' },
    { lower: 10000, upper: 15000, rate: 0.15, label: 'Next 5,000' },
    { lower: 15000, upper: 20000, rate: 0.20, label: 'Next 5,000' },
    { lower: 20000, upper: 1000000, rate: 0.25, label: 'Above 20,000 up to 1,000,000' },
    { lower: 1000000, upper: Infinity, rate: 0.30, label: 'Above 1,000,000' },
  ];
  const taxableCents = toCents(Math.max(0, taxableIncome));
  const rows = [];
  let totalCents = 0;
  let bracketNumber = 1;
  for (const band of bands) {
    const lowerCents = toCents(band.lower);
    const upperCents = Number.isFinite(band.upper) ? toCents(band.upper) : Number.POSITIVE_INFINITY;
    const sliceCents = Math.max(0, Math.min(taxableCents, upperCents) - lowerCents);
    if (sliceCents <= 0) continue;
    const taxCents = Math.round(sliceCents * band.rate);
    totalCents += taxCents;
    rows.push({
      bracketNumber,
      label: band.label,
      taxableAmount: fromCents(sliceCents),
      rate: band.rate,
      ratePercent: round2(band.rate * 100),
      taxAmount: fromCents(taxCents),
      remainingIncome: fromCents(Math.max(0, taxableCents - upperCents)),
    });
    bracketNumber += 1;
  }
  return {
    totalTax: fromCents(totalCents),
    brackets: rows,
    bracketCount: rows.length,
  };
}

function progressiveTax(taxableIncome, policy) {
  if (policy.bracketMode === 'statutory-2020') {
    return progressiveTaxStatutory2020(taxableIncome);
  }
  return progressiveTaxDynamic(taxableIncome, policy.bracketSize || 5000);
}

/**
 * Spouse exemption for Supporter only.
 * Uses Family Information spouseEmployed: yes | no.
 * Missing status is not treated as Not Working.
 */
function resolveSpouseExemption(taxpayerStatus, spouseWorkingStatus, policy) {
  if (taxpayerStatus !== 'supporter') {
    return { spouseExemption: 0, spouseWorkingStatus: '' };
  }
  const status = String(spouseWorkingStatus || '').toLowerCase();
  if (status !== 'yes' && status !== 'no') {
    return {
      error: 'Set spouse working status on Family Information (Working / Not Working) before calculating tax for a Supporter.',
    };
  }
  return {
    spouseExemption: status === 'no' ? policy.spouseExemptionAmount : 0,
    spouseWorkingStatus: status,
  };
}

/**
 * Authoritative income tax calculation.
 */
function calculateIncomeTax(input = {}) {
  const policyKey = input.taxYearKey || input.taxYear || DEFAULT_POLICY_KEY;
  const policy = getTaxPolicy(policyKey);
  const taxpayerStatus = String(input.taxpayerStatus || '').toLowerCase();
  if (taxpayerStatus !== 'individual' && taxpayerStatus !== 'supporter') {
    return { error: 'Select taxpayer status: Individual or Supporter' };
  }

  let months = Number(input.months);
  if (!Number.isInteger(months) || months < 1 || months > 12) {
    return { error: 'Calculation period must be an integer from 1 to 12' };
  }

  const basicMonthly = money(input.basicMonthlySalary);
  const transport = money(input.transportationAllowance);
  const housing = money(input.housingAllowance);
  const mobile = money(input.mobileAllowance);
  const education = money(input.educationAllowance);
  const otherAllowances = money(input.otherFixedAllowances);
  const additionalEarnings = money(input.additionalEarnings);

  const totalFixedAllowances = round2(transport + housing + mobile + education + otherAllowances);
  const totalFixedMonthlyIncome = round2(basicMonthly + totalFixedAllowances);
  const grossIncome = round2((totalFixedMonthlyIncome * months) + additionalEarnings);

  const claimExtra = String(input.claimAdditionalExemptions || '').toLowerCase() === 'yes';
  const eligibleExpenseAmount = money(input.eligibleExpenseAmount);
  const expenseLimit = taxpayerStatus === 'supporter'
    ? policy.supporterExpenseLimit
    : policy.individualExpenseLimit;
  const appliedExpenseExemption = claimExtra
    ? Math.min(eligibleExpenseAmount, expenseLimit)
    : 0;

  const spouseResult = resolveSpouseExemption(
    taxpayerStatus,
    input.spouseWorkingStatus ?? input.spouseEmployed,
    policy,
  );
  if (spouseResult.error) return spouseResult;

  const personalExemption = policy.personalExemption;
  const spouseExemption = spouseResult.spouseExemption;

  const totalExemptions = round2(
    personalExemption + spouseExemption + appliedExpenseExemption,
  );
  const taxableIncome = Math.max(0, round2(grossIncome - totalExemptions));
  const { totalTax, brackets, bracketCount } = progressiveTax(taxableIncome, policy);
  const estimatedMonthlyTax = months > 0 ? round2(totalTax / months) : 0;

  return {
    value: {
      mode: 'preview',
      productionDeductionsEnabled: false,
      policy: {
        key: policy.key,
        taxYear: policy.taxYear,
        label: policy.label,
        approvalStatus: policy.approvalStatus,
        lawReference: policy.lawReference,
        notes: policy.notes,
        bracketMode: policy.bracketMode,
      },
      taxpayerStatus,
      months,
      income: {
        basicMonthlySalary: basicMonthly,
        transportationAllowance: transport,
        housingAllowance: housing,
        mobileAllowance: mobile,
        educationAllowance: education,
        otherFixedAllowances: otherAllowances,
        totalFixedAllowances,
        totalFixedMonthlyIncome,
        additionalEarnings,
        grossIncome,
      },
      exemptions: {
        personalExemption,
        spouseExemption,
        spouseWorkingStatus: spouseResult.spouseWorkingStatus || '',
        claimAdditionalExemptions: claimExtra,
        eligibleExpenseAmount,
        expenseLimit,
        appliedExpenseExemption,
        totalExemptions,
      },
      taxableIncome,
      bracketCount,
      totalIncomeTaxDue: totalTax,
      estimatedMonthlyTax,
      bracketBreakdown: brackets,
      flags: {
        partialYearExemptions: months < 12,
        childrenExemptionRemoved: true,
        awaitingClientApproval: policy.approvalStatus !== 'approved',
      },
    },
  };
}

module.exports = {
  TAX_POLICIES,
  DEFAULT_POLICY_KEY,
  listTaxPolicies,
  getTaxPolicy,
  calculateIncomeTax,
  progressiveTaxDynamic,
  progressiveTax,
  rateForBracket,
  round2,
};
