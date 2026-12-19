/**
 * Frontend mirror of backend/utils/incomeTax.js (authoritative source).
 * Active policy: 2026-12 (December 18, 2026 client meeting).
 */

export const TAX_POLICY_2026_12 = {
  key: '2026-12',
  taxYear: '2026-12',
  label: 'December 2026 client policy (max 20%)',
  approvalStatus: 'preview',
  productionDeductionsEnabled: false,
  personalExemption: 9000,
  spouseExemptionAmount: 9000,
  individualExpenseLimit: 1000,
  supporterExpenseLimit: 2000,
  bracketSize: 5000,
}

export const TAX_YEAR_OPTIONS = [
  { value: '2026-12', label: 'December 2026 client policy (max 20%)' },
]

export const TAXPAYER_STATUS_OPTIONS = [
  { value: 'individual', label: 'Individual' },
  { value: 'supporter', label: 'Supporter' },
]

export const TAX_MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1),
  label: `${index + 1} month${index === 0 ? '' : 's'}`,
}))

function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100
}

function toCents(value) {
  return Math.round((Number(value) || 0) * 100)
}

function fromCents(cents) {
  return round2(cents / 100)
}

function money(value) {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) return 0
  return round2(n)
}

function rateForBracket(bracketNumber) {
  if (bracketNumber === 1) return 0.05
  if (bracketNumber === 2) return 0.10
  if (bracketNumber === 3) return 0.15
  return 0.20
}

function progressiveTaxDynamic(taxableIncome, bracketSize = 5000) {
  let remainingCents = toCents(Math.max(0, taxableIncome))
  const sizeCents = toCents(bracketSize)
  const rows = []
  let totalTaxCents = 0
  let bracketNumber = 1

  while (remainingCents > 0) {
    const amountCents = Math.min(remainingCents, sizeCents)
    const rate = rateForBracket(bracketNumber)
    const taxCents = Math.round(amountCents * rate)
    const remainingAfterCents = remainingCents - amountCents
    rows.push({
      bracketNumber,
      label: `Bracket ${bracketNumber}`,
      taxableAmount: fromCents(amountCents),
      rate,
      ratePercent: round2(rate * 100),
      taxAmount: fromCents(taxCents),
      remainingIncome: fromCents(remainingAfterCents),
    })
    totalTaxCents += taxCents
    remainingCents = remainingAfterCents
    bracketNumber += 1
  }

  return {
    totalTax: fromCents(totalTaxCents),
    brackets: rows,
    bracketCount: rows.length,
  }
}

export function calculateIncomeTaxPreview(input = {}) {
  const policy = TAX_POLICY_2026_12
  const taxpayerStatus = String(input.taxpayerStatus || '').toLowerCase()
  if (taxpayerStatus !== 'individual' && taxpayerStatus !== 'supporter') {
    return { error: 'Select taxpayer status: Individual or Supporter' }
  }

  let months = Number(input.months)
  if (!Number.isInteger(months) || months < 1 || months > 12) {
    return { error: 'Calculation period must be from 1 to 12 months' }
  }

  const basicMonthly = money(input.basicMonthlySalary)
  const transport = money(input.transportationAllowance)
  const housing = money(input.housingAllowance)
  const mobile = money(input.mobileAllowance)
  const education = money(input.educationAllowance)
  const otherAllowances = money(input.otherFixedAllowances)
  const additionalEarnings = money(input.additionalEarnings)

  const totalFixedAllowances = round2(transport + housing + mobile + education + otherAllowances)
  const totalFixedMonthlyIncome = round2(basicMonthly + totalFixedAllowances)
  const grossIncome = round2((totalFixedMonthlyIncome * months) + additionalEarnings)

  const claimExtra = String(input.claimAdditionalExemptions || '').toLowerCase() === 'yes'
  const eligibleExpenseAmount = money(input.eligibleExpenseAmount)
  const expenseLimit = taxpayerStatus === 'supporter'
    ? policy.supporterExpenseLimit
    : policy.individualExpenseLimit
  const appliedExpenseExemption = claimExtra
    ? Math.min(eligibleExpenseAmount, expenseLimit)
    : 0

  let spouseExemption = 0
  let spouseWorkingStatus = ''
  if (taxpayerStatus === 'supporter') {
    const status = String(input.spouseWorkingStatus || input.spouseEmployed || '').toLowerCase()
    if (status !== 'yes' && status !== 'no') {
      return {
        error: 'Set spouse working status on Family Information (Working / Not Working) before calculating tax for a Supporter.',
      }
    }
    spouseWorkingStatus = status
    spouseExemption = status === 'no' ? policy.spouseExemptionAmount : 0
  }

  const personalExemption = policy.personalExemption
  const totalExemptions = round2(personalExemption + spouseExemption + appliedExpenseExemption)
  const taxableIncome = Math.max(0, round2(grossIncome - totalExemptions))
  const { totalTax, brackets, bracketCount } = progressiveTaxDynamic(taxableIncome, policy.bracketSize)
  const estimatedMonthlyTax = months > 0 ? round2(totalTax / months) : 0

  return {
    value: {
      mode: 'preview',
      productionDeductionsEnabled: false,
      policy,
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
        spouseWorkingStatus,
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
      },
    },
  }
}
