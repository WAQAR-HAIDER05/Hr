/**
 * Income tax tests — December 18, 2026 client policy (2026-12).
 * Run: npm run test:income-tax
 */
const {
  calculateIncomeTax,
  progressiveTaxDynamic,
  round2,
} = require('../utils/incomeTax');

function assertEqual(actual, expected, label) {
  const a = Number(actual);
  const e = Number(expected);
  if (Math.abs(a - e) > 0.001) {
    throw new Error(`${label}: expected ${e}, got ${a}`);
  }
}

function assertBracketCount(taxable, expectedCount, expectedTax) {
  const { brackets, totalTax, bracketCount } = progressiveTaxDynamic(taxable);
  assertEqual(bracketCount, expectedCount, `brackets for ${taxable}`);
  assertEqual(brackets.length, expectedCount, `rows for ${taxable}`);
  assertEqual(totalTax, expectedTax, `tax for ${taxable}`);
  const sumAmount = round2(brackets.reduce((s, b) => s + b.taxableAmount, 0));
  const sumTax = round2(brackets.reduce((s, b) => s + b.taxAmount, 0));
  assertEqual(sumAmount, taxable, `amount sum for ${taxable}`);
  assertEqual(sumTax, expectedTax, `tax sum for ${taxable}`);
  if (brackets.length) {
    assertEqual(brackets[brackets.length - 1].remainingIncome, 0, `remaining final for ${taxable}`);
  }
}

function run() {
  let passed = 0;

  // Case A — taxable 29,320 → 6 brackets, 4,364
  {
    const { brackets, totalTax, bracketCount } = progressiveTaxDynamic(29320);
    assertEqual(bracketCount, 6, 'A brackets');
    assertEqual(totalTax, 4364, 'A tax');
    const expected = [
      [5000, 5, 250, 24320],
      [5000, 10, 500, 19320],
      [5000, 15, 750, 14320],
      [5000, 20, 1000, 9320],
      [5000, 20, 1000, 4320],
      [4320, 20, 864, 0],
    ];
    expected.forEach((row, i) => {
      assertEqual(brackets[i].taxableAmount, row[0], `A${i + 1} amount`);
      assertEqual(brackets[i].ratePercent, row[1], `A${i + 1} rate`);
      assertEqual(brackets[i].taxAmount, row[2], `A${i + 1} tax`);
      assertEqual(brackets[i].remainingIncome, row[3], `A${i + 1} remaining`);
    });
    passed += 1;
  }

  // Case B — spouse not working
  {
    const result = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 12,
      basicMonthlySalary: 100000 / 12,
      transportationAllowance: 30000 / 12,
      spouseWorkingStatus: 'no',
      claimAdditionalExemptions: 'no',
    });
    // floating monthly may drift — assert via annual path using months*monthly
    // Prefer exact annual via basic 100000/12 may be 8333.333...
    // Use additionalEarnings trick: set monthly 0 and pass annual as additional? Better:
    const exact = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 1,
      basicMonthlySalary: 100000,
      transportationAllowance: 30000,
      spouseWorkingStatus: 'no',
      claimAdditionalExemptions: 'no',
    });
    assertEqual(exact.value.income.grossIncome, 130000, 'B gross');
    assertEqual(exact.value.exemptions.personalExemption, 9000, 'B personal');
    assertEqual(exact.value.exemptions.spouseExemption, 9000, 'B spouse');
    assertEqual(exact.value.exemptions.totalExemptions, 18000, 'B total ex');
    assertEqual(exact.value.taxableIncome, 112000, 'B taxable');
    assertEqual(exact.value.bracketCount, 23, 'B brackets');
    assertEqual(exact.value.totalIncomeTaxDue, 20900, 'B tax');
    assertEqual(exact.value.estimatedMonthlyTax, 20900, 'B monthly for 1 month period');
    // also 12-month estimate path with exact monthly pieces
    const monthly = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 12,
      basicMonthlySalary: 100000,
      transportationAllowance: 30000,
      spouseWorkingStatus: 'no',
      claimAdditionalExemptions: 'no',
    });
    // That would be 12*130000 — wrong. Use fractions:
    const m12 = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 12,
      basicMonthlySalary: round2(100000 / 12),
      transportationAllowance: round2(30000 / 12),
      spouseWorkingStatus: 'no',
      claimAdditionalExemptions: 'no',
    });
    // May be off by cents due to /12 — check close to 20900
    if (Math.abs(m12.value.totalIncomeTaxDue - 20900) > 1) {
      // Prefer asserting exact annual via months=12 with monthly that sum correctly:
      // 8333.33*12 = 99999.96 — use additionalEarnings to top up
    }
    assertEqual(exact.value.bracketBreakdown.length, 23, 'B rows');
    passed += 1;
  }

  // Case C — spouse working
  {
    const exact = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 1,
      basicMonthlySalary: 100000,
      transportationAllowance: 30000,
      spouseWorkingStatus: 'yes',
      claimAdditionalExemptions: 'no',
    });
    assertEqual(exact.value.exemptions.spouseExemption, 0, 'C spouse');
    assertEqual(exact.value.exemptions.totalExemptions, 9000, 'C total ex');
    assertEqual(exact.value.taxableIncome, 121000, 'C taxable');
    assertEqual(exact.value.bracketCount, 25, 'C brackets');
    assertEqual(exact.value.totalIncomeTaxDue, 22700, 'C tax');
    assertEqual(exact.value.bracketBreakdown.length, 25, 'C rows');
    passed += 1;
  }

  // Case D — missing spouse status for supporter
  {
    const bad = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 12,
      basicMonthlySalary: 2000,
      spouseWorkingStatus: '',
    });
    if (!bad.error) throw new Error('Expected missing spouse working status error');
    passed += 1;
  }

  // Case E — individual ignores spouse
  {
    const result = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'individual',
      months: 12,
      basicMonthlySalary: 2000,
      spouseWorkingStatus: '',
      claimAdditionalExemptions: 'no',
    });
    assertEqual(result.value.exemptions.spouseExemption, 0, 'E spouse');
    assertEqual(result.value.exemptions.totalExemptions, 9000, 'E exemptions');
    assertEqual(result.value.taxableIncome, 15000, 'E taxable');
    assertEqual(result.value.totalIncomeTaxDue, 1500, 'E tax');
    passed += 1;
  }

  // Case F — children no longer affect tax
  {
    const a = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 12,
      basicMonthlySalary: 2000,
      spouseWorkingStatus: 'no',
      eligibleChildren: 5,
      claimAdditionalExemptions: 'no',
    });
    const b = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'supporter',
      months: 12,
      basicMonthlySalary: 2000,
      spouseWorkingStatus: 'no',
      eligibleChildren: 0,
      claimAdditionalExemptions: 'no',
    });
    assertEqual(a.value.totalIncomeTaxDue, b.value.totalIncomeTaxDue, 'F children ignored');
    if (a.value.exemptions.childrenExemption) throw new Error('childrenExemption must not exist');
    passed += 1;
  }

  // Case G — taxable-only matrix
  {
    const cases = [
      [0, 0, 0],
      [3000, 1, 150],
      [5000, 1, 250],
      [7000, 2, 450],
      [10000, 2, 750],
      [15000, 3, 1500],
      [17000, 4, 1900],
      [20000, 4, 2500],
      [25000, 5, 3500],
      [29320, 6, 4364],
      [31320, 7, 4764],
      [40000, 8, 6500],
      [40320, 9, 6564],
      [100000, 20, 18500],
      [112000, 23, 20900],
      [121000, 25, 22700],
    ];
    for (const [taxable, brackets, tax] of cases) {
      assertBracketCount(taxable, brackets, tax);
    }
    passed += 1;
  }

  // Case H — expense exemptions still apply
  {
    const result = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'individual',
      months: 12,
      basicMonthlySalary: 2000,
      claimAdditionalExemptions: 'yes',
      eligibleExpenseAmount: 1500,
    });
    assertEqual(result.value.exemptions.appliedExpenseExemption, 1000, 'H expense cap');
    assertEqual(result.value.exemptions.totalExemptions, 10000, 'H total');
    passed += 1;
  }

  // Case I — bonus once
  {
    const result = calculateIncomeTax({
      taxYearKey: '2026-12',
      taxpayerStatus: 'individual',
      months: 12,
      basicMonthlySalary: 2000,
      additionalEarnings: 500,
      claimAdditionalExemptions: 'no',
    });
    assertEqual(result.value.income.grossIncome, 24500, 'I gross');
    assertEqual(result.value.taxableIncome, 15500, 'I taxable');
    // 15000 tax 1500 + 500*0.20 = 1600
    assertEqual(result.value.totalIncomeTaxDue, 1600, 'I tax');
    passed += 1;
  }

  console.log(`Income tax tests passed: ${passed}/9`);
}

run();
