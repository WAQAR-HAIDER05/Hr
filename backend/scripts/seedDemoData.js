/**
 * Idempotent demo seed for local testing (Northwind Studio).
 * Usage: node scripts/seedDemoData.js
 * All demo passwords: Demo@12345
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const Company = require('../models/Company');
const Department = require('../models/Department');
const User = require('../models/User');
const Role = require('../models/Role');
const Attendance = require('../models/Attendance');
const TimePunch = require('../models/TimePunch');
const LeaveRequest = require('../models/LeaveRequest');
const OvertimeRequest = require('../models/OvertimeRequest');
const { ensureCompanyRoles } = require('../utils/companyRoles');
const { DEFAULT_POLICY } = require('../utils/leavePolicy');

const DEMO_PASSWORD = 'Demo@12345';
const COMPANY_NAME = 'Northwind Studio';

function isoDaysAgo(days) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function atLocal(isoDate, hour, minute = 0) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute, 0, 0);
}

async function upsertUser({
  name,
  email,
  role,
  companyId,
  departmentId,
  customRoleId,
  jobTitle,
  gender,
  hireDate,
  dailyLeaveCost,
  passwordHash,
}) {
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    existing.name = name;
    existing.role = role;
    existing.company = companyId;
    existing.department = departmentId || null;
    existing.customRole = customRoleId || null;
    existing.jobTitle = jobTitle || '';
    existing.gender = gender || '';
    existing.hireDate = hireDate || null;
    existing.dailyLeaveCost = dailyLeaveCost || 0;
    existing.passwordHash = passwordHash;
    await existing.save();
    return existing;
  }

  return User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    company: companyId,
    department: departmentId || null,
    customRole: customRoleId || null,
    jobTitle: jobTitle || '',
    gender: gender || '',
    hireDate: hireDate || null,
    dailyLeaveCost: dailyLeaveCost || 0,
  });
}

async function ensureRole(companyId, name, kind) {
  let role = await Role.findOne({ company: companyId, name });
  if (!role) {
    role = await Role.create({ company: companyId, name, kind, active: true });
  } else if (role.kind !== kind) {
    role.kind = kind;
    role.active = true;
    await role.save();
  }
  return role;
}

async function main() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/newhr';
  await mongoose.connect(uri);
  console.log('Connected:', uri);

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Company admin first (needed for company.admin)
  let nora = await User.findOne({ email: 'nora@northwind.test' });
  if (!nora) {
    nora = await User.create({
      name: 'Nora Admin',
      email: 'nora@northwind.test',
      passwordHash,
      role: 'company',
      gender: 'female',
      hireDate: '2018-03-01',
      jobTitle: 'Company administrator',
    });
  } else {
    nora.name = 'Nora Admin';
    nora.role = 'company';
    nora.passwordHash = passwordHash;
    nora.gender = 'female';
    nora.hireDate = nora.hireDate || '2018-03-01';
    nora.jobTitle = 'Company administrator';
    await nora.save();
  }

  let company = await Company.findOne({ name: COMPANY_NAME });
  if (!company) {
    company = await Company.create({
      name: COMPANY_NAME,
      admin: nora._id,
      weekendDays: [0, 6],
      policy: { ...DEFAULT_POLICY, standardWorkingHours: 9 },
    });
  } else {
    company.admin = nora._id;
    company.policy = { ...(company.policy?.toObject?.() || company.policy || {}), ...DEFAULT_POLICY, standardWorkingHours: 9 };
    await company.save();
  }

  nora.company = company._id;
  await nora.save();

  await ensureCompanyRoles(company._id);
  const roleEmployee = await ensureRole(company._id, 'Employee', 'employee');
  const roleHod = await ensureRole(company._id, 'HOD', 'hod');
  const roleHr = await ensureRole(company._id, 'HR manager', 'hr');
  const roleFinance = await ensureRole(company._id, 'Finance manager', 'finance');
  const roleManager = await ensureRole(company._id, 'Manager', 'employee');

  async function ensureDept(name) {
    let dept = await Department.findOne({ company: company._id, name });
    if (!dept) dept = await Department.create({ company: company._id, name });
    return dept;
  }

  const engineering = await ensureDept('Engineering');
  const operations = await ensureDept('Operations');
  const people = await ensureDept('People');

  const leo = await upsertUser({
    name: 'Leo Park',
    email: 'leo@northwind.test',
    role: 'hod',
    companyId: company._id,
    departmentId: engineering._id,
    customRoleId: roleHod._id,
    jobTitle: 'Engineering HOD',
    gender: 'male',
    hireDate: '2017-06-15',
    dailyLeaveCost: 180,
    passwordHash,
  });

  const mia = await upsertUser({
    name: 'Mia Chen',
    email: 'mia@northwind.test',
    role: 'hod',
    companyId: company._id,
    departmentId: operations._id,
    customRoleId: roleHod._id,
    jobTitle: 'Operations HOD',
    gender: 'female',
    hireDate: '2019-01-10',
    dailyLeaveCost: 160,
    passwordHash,
  });

  engineering.head = leo._id;
  await engineering.save();
  operations.head = mia._id;
  await operations.save();

  const hana = await upsertUser({
    name: 'Hana Ruiz',
    email: 'hana@northwind.test',
    role: 'hr',
    companyId: company._id,
    departmentId: people._id,
    customRoleId: roleHr._id,
    jobTitle: 'HR manager',
    gender: 'female',
    hireDate: '2020-04-01',
    dailyLeaveCost: 150,
    passwordHash,
  });

  // Dedicated HR login for testing financial report columns
  await upsertUser({
    name: 'Financial Reports Tester',
    email: 'financial.test@northwind.test',
    role: 'hr',
    companyId: company._id,
    departmentId: people._id,
    customRoleId: roleHr._id,
    jobTitle: 'HR reports (financial test)',
    gender: 'female',
    hireDate: '2021-01-15',
    dailyLeaveCost: 155,
    passwordHash,
  });

  const finn = await upsertUser({
    name: 'Finn Okonkwo',
    email: 'finn@northwind.test',
    role: 'finance',
    companyId: company._id,
    departmentId: people._id,
    customRoleId: roleFinance._id,
    jobTitle: 'Finance manager',
    gender: 'male',
    hireDate: '2019-09-01',
    dailyLeaveCost: 170,
    passwordHash,
  });

  // Round daily rates so financial report checks are easy:
  // leave value = days × dailyLeaveCost
  // OT hourly = dailyLeaveCost ÷ 9 (standard day)
  const ada = await upsertUser({
    name: 'Ada Employee',
    email: 'ada@northwind.test',
    role: 'employee',
    companyId: company._id,
    departmentId: engineering._id,
    customRoleId: roleEmployee._id,
    jobTitle: 'Software engineer',
    gender: 'female',
    hireDate: '2022-02-14',
    dailyLeaveCost: 100,
    passwordHash,
  });

  const sam = await upsertUser({
    name: 'Sam Torres',
    email: 'sam@northwind.test',
    role: 'employee',
    companyId: company._id,
    departmentId: engineering._id,
    customRoleId: roleEmployee._id,
    jobTitle: 'QA engineer',
    gender: 'male',
    hireDate: '2021-08-20',
    dailyLeaveCost: 150,
    passwordHash,
  });

  const ria = await upsertUser({
    name: 'Ria Patel',
    email: 'ria@northwind.test',
    role: 'employee',
    companyId: company._id,
    departmentId: operations._id,
    customRoleId: roleManager._id,
    jobTitle: 'Operations manager',
    gender: 'female',
    hireDate: '2016-11-05',
    dailyLeaveCost: 200,
    passwordHash,
  });

  // Approval chains
  ada.leaveApprovalChain = [{ user: leo._id }, { user: hana._id }, { user: finn._id }];
  ada.leaveApprovers = { hod: leo._id, hr: hana._id, finance: finn._id };
  await ada.save();

  sam.leaveApprovalChain = [{ user: leo._id }, { user: hana._id }, { user: finn._id }];
  sam.leaveApprovers = { hod: leo._id, hr: hana._id, finance: finn._id };
  await sam.save();

  ria.leaveApprovalChain = [{ user: mia._id }, { user: hana._id }, { user: finn._id }];
  ria.leaveApprovers = { hod: mia._id, hr: hana._id, finance: finn._id };
  await ria.save();

  // Clear prior demo attendance/punches/leaves/OT for these staff (safe re-seed)
  const staffIds = [ada._id, sam._id, ria._id, leo._id, mia._id];
  await Promise.all([
    Attendance.deleteMany({ company: company._id, employee: { $in: staffIds } }),
    TimePunch.deleteMany({ company: company._id, employee: { $in: staffIds } }),
    LeaveRequest.deleteMany({ company: company._id, employee: { $in: staffIds } }),
    OvertimeRequest.deleteMany({ company: company._id, employee: { $in: staffIds } }),
  ]);

  const today = isoDaysAgo(0);
  const yesterday = isoDaysAgo(1);
  const twoDaysAgo = isoDaysAgo(2);
  const threeDaysAgo = isoDaysAgo(3);
  const nextWeekStart = isoDaysAgo(-5);
  const nextWeekEnd = isoDaysAgo(-7);

  // Attendance marks (include several vacation days so leave balances / financial values are non-zero)
  const attendanceRows = [
    { employee: ada._id, date: today, code: 'P' },
    { employee: sam._id, date: today, code: 'P' },
    { employee: ria._id, date: today, code: 'Ab' },
    { employee: leo._id, date: today, code: 'P' },
    { employee: ada._id, date: yesterday, code: 'P' },
    { employee: sam._id, date: yesterday, code: 'V' },
    { employee: ria._id, date: yesterday, code: 'V' },
    { employee: ada._id, date: twoDaysAgo, code: 'V' },
    { employee: sam._id, date: twoDaysAgo, code: 'P' },
    { employee: ria._id, date: twoDaysAgo, code: 'V' },
    { employee: ada._id, date: threeDaysAgo, code: 'S' },
    { employee: ria._id, date: threeDaysAgo, code: 'V' },
    { employee: sam._id, date: isoDaysAgo(5), code: 'V' },
    { employee: ada._id, date: isoDaysAgo(6), code: 'V' },
  ];

  await Attendance.insertMany(attendanceRows.map((row) => ({
    company: company._id,
    employee: row.employee,
    date: row.date,
    code: row.code,
    hours: row.code === 'P' ? 9 : null,
    markedBy: nora._id,
  })));

  // Time punches (complete days + one open today for Ada)
  await TimePunch.insertMany([
    {
      company: company._id,
      employee: ada._id,
      date: yesterday,
      clockIn: atLocal(yesterday, 9, 0),
      clockOut: atLocal(yesterday, 18, 15),
    },
    {
      company: company._id,
      employee: ada._id,
      date: twoDaysAgo,
      clockIn: atLocal(twoDaysAgo, 9, 5),
      clockOut: atLocal(twoDaysAgo, 17, 50),
    },
    {
      company: company._id,
      employee: sam._id,
      date: twoDaysAgo,
      clockIn: atLocal(twoDaysAgo, 8, 55),
      clockOut: atLocal(twoDaysAgo, 19, 10),
    },
    {
      company: company._id,
      employee: ada._id,
      date: today,
      clockIn: atLocal(today, 9, 2),
      clockOut: null,
    },
  ]);

  // Leaves with clear day counts for financial testing (value = dayCount × dailyLeaveCost)
  await LeaveRequest.create({
    company: company._id,
    employee: sam._id,
    department: engineering._id,
    type: 'V',
    startDate: yesterday,
    endDate: yesterday,
    days: [yesterday],
    dayCount: 1,
    reason: 'Personal day · financial demo (1 × 150 = 150)',
    status: 'approved',
    chain: [
      { user: leo._id, name: 'Leo Park', roleKind: 'hod', roleLabel: 'HOD', step: 0 },
      { user: hana._id, name: 'Hana Ruiz', roleKind: 'hr', roleLabel: 'HR', step: 1 },
      { user: finn._id, name: 'Finn Okonkwo', roleKind: 'finance', roleLabel: 'Finance', step: 2 },
    ],
    pendingStep: 3,
    pendingApprover: null,
    approvals: [
      { role: 'HOD', step: 0, user: leo._id, decision: 'approved', note: 'OK', at: new Date() },
      { role: 'HR', step: 1, user: hana._id, decision: 'approved', note: '', at: new Date() },
      { role: 'Finance', step: 2, user: finn._id, decision: 'approved', note: '', at: new Date() },
    ],
  });

  await LeaveRequest.create({
    company: company._id,
    employee: ria._id,
    department: operations._id,
    type: 'V',
    startDate: threeDaysAgo,
    endDate: yesterday,
    days: [threeDaysAgo, twoDaysAgo, yesterday],
    dayCount: 3,
    reason: 'Ops leave · financial demo (3 × 200 = 600)',
    status: 'approved',
    chain: [
      { user: mia._id, name: 'Mia Chen', roleKind: 'hod', roleLabel: 'HOD', step: 0 },
      { user: hana._id, name: 'Hana Ruiz', roleKind: 'hr', roleLabel: 'HR', step: 1 },
      { user: finn._id, name: 'Finn Okonkwo', roleKind: 'finance', roleLabel: 'Finance', step: 2 },
    ],
    pendingStep: 3,
    pendingApprover: null,
    approvals: [
      { role: 'HOD', step: 0, user: mia._id, decision: 'approved', note: '', at: new Date() },
      { role: 'HR', step: 1, user: hana._id, decision: 'approved', note: '', at: new Date() },
      { role: 'Finance', step: 2, user: finn._id, decision: 'approved', note: '', at: new Date() },
    ],
  });

  await LeaveRequest.create({
    company: company._id,
    employee: ada._id,
    department: engineering._id,
    type: 'V',
    startDate: nextWeekStart,
    endDate: nextWeekEnd,
    days: [nextWeekStart, isoDaysAgo(-6), nextWeekEnd].filter((d, i, arr) => arr.indexOf(d) === i),
    dayCount: 3,
    reason: 'Family trip · pending financial demo (3 × 100 = 300)',
    status: 'pending',
    chain: [
      { user: leo._id, name: 'Leo Park', roleKind: 'hod', roleLabel: 'HOD', step: 0 },
      { user: hana._id, name: 'Hana Ruiz', roleKind: 'hr', roleLabel: 'HR', step: 1 },
      { user: finn._id, name: 'Finn Okonkwo', roleKind: 'finance', roleLabel: 'Finance', step: 2 },
    ],
    pendingStep: 0,
    pendingApprover: leo._id,
    approvals: [],
  });

  await LeaveRequest.create({
    company: company._id,
    employee: ada._id,
    department: engineering._id,
    type: 'S',
    startDate: threeDaysAgo,
    endDate: threeDaysAgo,
    days: [threeDaysAgo],
    dayCount: 1,
    reason: 'Flu',
    status: 'approved',
    chain: [
      { user: leo._id, name: 'Leo Park', roleKind: 'hod', roleLabel: 'HOD', step: 0 },
      { user: hana._id, name: 'Hana Ruiz', roleKind: 'hr', roleLabel: 'HR', step: 1 },
    ],
    pendingStep: 2,
    pendingApprover: null,
    approvals: [
      { role: 'HOD', step: 0, user: leo._id, decision: 'approved', note: '', at: new Date() },
      { role: 'HR', step: 1, user: hana._id, decision: 'approved', note: '', at: new Date() },
    ],
  });

  // Overtime bank samples — round credited hours for easy financial checks
  // Ada 18h × (100/9) ≈ 200.00 | Sam 9h × (150/9) = 150.00 | Ria 27h × (200/9) = 600.00
  await OvertimeRequest.insertMany([
    {
      company: company._id,
      employee: ada._id,
      department: engineering._id,
      date: twoDaysAgo,
      hours: 8,
      reason: 'Release support · financial demo OT',
      status: 'approved',
      approvals: [{ role: 'hod', user: leo._id, decision: 'approved', note: 'Granted', at: new Date() }],
      workedHours: 8,
      creditedHours: 10,
    },
    {
      company: company._id,
      employee: ada._id,
      department: engineering._id,
      date: isoDaysAgo(8),
      hours: 6,
      reason: 'Sprint catch-up · financial demo OT',
      status: 'approved',
      approvals: [{ role: 'hod', user: leo._id, decision: 'approved', note: '', at: new Date() }],
      workedHours: 6,
      creditedHours: 8,
    },
    {
      company: company._id,
      employee: sam._id,
      department: engineering._id,
      date: isoDaysAgo(4),
      hours: 7,
      reason: 'Client demo prep · financial demo OT',
      status: 'approved',
      approvals: [{ role: 'hod', user: leo._id, decision: 'approved', note: '', at: new Date() }],
      workedHours: 7,
      creditedHours: 9,
    },
    {
      company: company._id,
      employee: ria._id,
      department: operations._id,
      date: isoDaysAgo(3),
      hours: 20,
      reason: 'Quarter close · financial demo OT',
      status: 'approved',
      approvals: [{ role: 'hod', user: mia._id, decision: 'approved', note: '', at: new Date() }],
      workedHours: 20,
      creditedHours: 27,
    },
  ]);

  const users = await User.find({ company: company._id }).select('email role name dailyLeaveCost').sort({ role: 1, email: 1 });
  console.log(`\nSeeded ${COMPANY_NAME} (${users.length} users). Password for all: ${DEMO_PASSWORD}\n`);
  for (const user of users) {
    console.log(`  ${user.role.padEnd(10)} ${user.email.padEnd(28)} ${user.name} · daily ${user.dailyLeaveCost || 0}`);
  }
  console.log('\nFinancial test login: financial.test@northwind.test / Demo@12345 (HR)');
  console.log('Also management: nora@northwind.test / Demo@12345');
  console.log('Expected checks (standard day 9h):');
  console.log('  Ada daily 100 · OT bank 18h · OT value ≈ 200.00 · pending leave 3d = 300');
  console.log('  Sam daily 150 · OT bank 9h · OT value = 150.00 · approved leave 1d = 150');
  console.log('  Ria daily 200 · OT bank 27h · OT value = 600.00 · approved leave 3d = 600');
  console.log('\nAlso: admin@newhr.local / Admin@12345 (super admin)');

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  try { await mongoose.disconnect(); } catch { /* ignore */ }
  process.exit(1);
});
