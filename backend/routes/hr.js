/**
 * HR people dashboard (Dec 9 meeting): headcount, types, gender, disability,
 * nationality, resigned, probation, birthdays, anniversaries.
 */
const express = require('express');
const Department = require('../models/Department');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth } = require('../middleware/auth');
const { requireDashboardAccess } = require('../utils/moduleAccess');
const { isISODate, todayISO } = require('../utils/validators');
const { buildHrReminders, buildNotificationSchedule } = require('../utils/hrReminders');

const router = express.Router();
const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];

const EMPLOYEE_TYPE_LABELS = {
  employee: 'Employee',
  expat: 'Expat',
  trainee: 'Trainee',
  part_time: 'Part time',
  // legacy labels (pre contractType split)
  unlimited: 'Employee',
  limited: 'Employee',
};

router.use(requireAuth, requireDashboardAccess);

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

function addDaysISO(isoDate, delta) {
  if (!isISODate(isoDate)) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day + delta);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function monthDay(isoDate) {
  if (!isISODate(isoDate)) return null;
  return isoDate.slice(5); // MM-DD
}

function probationEndOf(user) {
  if (isISODate(user.probationEndDate)) return user.probationEndDate;
  if (isISODate(user.hireDate)) return addDaysISO(user.hireDate, 90);
  return null;
}

function publicPerson(user) {
  return {
    id: String(user._id),
    name: user.name,
    jobTitle: user.jobTitle || '',
    department: user.department && user.department._id
      ? { id: String(user.department._id), name: user.department.name || '' }
      : null,
    employeeType: user.employeeType || 'unlimited',
    employeeTypeLabel: EMPLOYEE_TYPE_LABELS[user.employeeType || 'employee'] || 'Employee',
    gender: user.gender || '',
    nationality: user.nationality || '',
    hasDisability: Boolean(user.hasDisability),
    disabilityType: user.disabilityType || '',
    hireDate: user.hireDate || null,
    dateOfBirth: user.dateOfBirth || null,
    resignedAt: user.resignedAt || null,
    probationEndDate: probationEndOf(user),
    contractType: user.contractType
      || (user.employeeType === 'limited' ? 'limited' : 'unlimited'),
    contractEndDate: user.contractEndDate || null,
    noticeStartDate: user.noticeStartDate || null,
    contractRenewalDecision: user.contractRenewalDecision || '',
  };
}

/**
 * GET /api/hr/dashboard
 * People KPIs for company (or HOD-headed departments).
 */
router.get('/dashboard', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const today = todayISO();
  const todayMd = monthDay(today);

  let scope = 'company';
  let departmentsMeta = [];
  const staffFilter = {
    company: companyId,
    role: { $in: STAFF_ROLES },
  };

  if (req.user.role === 'hod') {
    scope = 'department';
    let headed = await Department.find({ company: companyId, head: req.user._id }).select('_id name');
    if (headed.length === 0) {
      const ownDeptId = req.user.department?._id || req.user.department || null;
      if (ownDeptId) {
        const dept = await Department.findOne({ _id: ownDeptId, company: companyId });
        if (dept) {
          dept.head = req.user._id;
          await dept.save();
          headed = [dept];
        }
      }
    }
    departmentsMeta = headed.map((department) => ({
      id: String(department._id),
      name: department.name || '',
    }));
    staffFilter.department = { $in: headed.map((department) => department._id) };
  }

  const staff = await User.find(staffFilter)
    .select('name jobTitle department gender hireDate employeeType contractType contractEndDate nationality hasDisability disabilityType dateOfBirth resignedAt probationEndDate noticeStartDate noticePeriodDays visaExpiryDate workPermitExpiryDate contractRenewalDecision')
    .populate('department', 'name')
    .sort({ name: 1 });

  const active = staff.filter((user) => !user.resignedAt);
  const resigned = staff.filter((user) => Boolean(user.resignedAt));

  // Type counts (active only) — employeeType separate from contractType
  const byType = {
    employee: 0,
    unlimited: 0,
    limited: 0,
    expat: 0,
    trainee: 0,
    part_time: 0,
  };
  for (const user of active) {
    let type = user.employeeType || 'employee';
    if (type === 'unlimited' || type === 'limited') type = 'employee';
    if (Object.prototype.hasOwnProperty.call(byType, type)) byType[type] += 1;
    else byType.employee += 1;

    const contract = user.contractType
      || (user.employeeType === 'limited' ? 'limited' : 'unlimited');
    if (contract === 'limited') byType.limited += 1;
    else byType.unlimited += 1;
  }

  // Headcount per department (active)
  const byDepartmentMap = new Map();
  for (const user of active) {
    const id = user.department?._id ? String(user.department._id) : 'none';
    const name = user.department?.name || 'No department';
    if (!byDepartmentMap.has(id)) {
      byDepartmentMap.set(id, { id, name, count: 0 });
    }
    byDepartmentMap.get(id).count += 1;
  }
  const byDepartment = [...byDepartmentMap.values()].sort((a, b) => a.name.localeCompare(b.name));

  // Gender among active, excluding trainees
  const genderPool = active.filter((user) => (user.employeeType || 'employee') !== 'trainee');
  let male = 0;
  let female = 0;
  let unstated = 0;
  for (const user of genderPool) {
    if (user.gender === 'male') male += 1;
    else if (user.gender === 'female') female += 1;
    else unstated += 1;
  }
  const genderTotal = genderPool.length;
  const gender = {
    male,
    female,
    unstated,
    total: genderTotal,
    maleRatio: genderTotal ? Math.round((male / genderTotal) * 1000) / 10 : 0,
    femaleRatio: genderTotal ? Math.round((female / genderTotal) * 1000) / 10 : 0,
  };

  // Disability (active)
  const withDisability = active.filter((user) => user.hasDisability);
  const disability = {
    count: withDisability.length,
    ratio: active.length ? Math.round((withDisability.length / active.length) * 1000) / 10 : 0,
    people: withDisability.map(publicPerson),
  };

  // Nationality (active)
  const byNationalityMap = new Map();
  for (const user of active) {
    const key = (user.nationality || '').trim() || 'Unspecified';
    byNationalityMap.set(key, (byNationalityMap.get(key) || 0) + 1);
  }
  const byNationality = [...byNationalityMap.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  // Probation (active, end date in future or today)
  const inProbation = [];
  const completingProbationToday = [];
  for (const user of active) {
    const end = probationEndOf(user);
    if (!end) continue;
    if (end > today) inProbation.push(publicPerson(user));
    if (end === today) completingProbationToday.push(publicPerson(user));
  }

  // Birthdays & anniversaries today (active)
  const birthdaysToday = [];
  const anniversariesToday = [];
  for (const user of active) {
    if (todayMd && monthDay(user.dateOfBirth) === todayMd) {
      birthdaysToday.push(publicPerson(user));
    }
    if (todayMd && monthDay(user.hireDate) === todayMd) {
      // Skip first day of employment as "anniversary"
      if (user.hireDate !== today) anniversariesToday.push(publicPerson(user));
    }
  }

  // Notice period + limited-contract expiry reminders (dashboard warnings)
  const reminders = buildHrReminders(staff, today, publicPerson);

  return res.json({
    success: true,
    asOf: today,
    scope,
    departments: departmentsMeta,
    totals: {
      employees: active.length,
      resigned: resigned.length,
      allRecords: staff.length,
    },
    byType: {
      unlimited: byType.unlimited,
      limited: byType.limited,
      employees: byType.employee,
      expat: byType.expat,
      trainee: byType.trainee,
      part_time: byType.part_time,
      labels: EMPLOYEE_TYPE_LABELS,
    },
    byDepartment,
    gender,
    disability,
    byNationality,
    probation: {
      count: inProbation.length,
      people: inProbation,
      completingToday: completingProbationToday,
    },
    celebrations: {
      birthdaysToday,
      anniversariesToday,
    },
    reminders,
    resignedPeople: resigned.map(publicPerson),
  });
}));

/**
 * GET /api/hr/notifications
 * Prototype-style reminder schedule preview (notice, contract, visa, work permit).
 */
router.get('/notifications', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const today = todayISO();
  let scope = 'company';
  const staffFilter = {
    company: companyId,
    role: { $in: STAFF_ROLES },
  };

  if (req.user.role === 'hod') {
    scope = 'department';
    let headed = await Department.find({ company: companyId, head: req.user._id }).select('_id name');
    if (headed.length === 0) {
      const ownDeptId = req.user.department?._id || req.user.department || null;
      if (ownDeptId) {
        const dept = await Department.findOne({ _id: ownDeptId, company: companyId });
        if (dept) {
          dept.head = req.user._id;
          await dept.save();
          headed = [dept];
        }
      }
    }
    staffFilter.department = { $in: headed.map((department) => department._id) };
  }

  const staff = await User.find(staffFilter)
    .select('name jobTitle department employeeType contractType contractEndDate resignedAt noticeStartDate noticePeriodDays visaExpiryDate workPermitExpiryDate contractRenewalDecision')
    .populate('department', 'name')
    .sort({ name: 1 });

  const schedule = buildNotificationSchedule(staff, today, publicPerson);
  return res.json({
    success: true,
    scope,
    ...schedule,
  });
}));

/**
 * POST /api/hr/notifications/contract-renewal
 * Record Yes/No renewal feedback for a limited-contract reminder (prototype).
 */
router.post('/notifications/contract-renewal', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const employeeId = String(req.body.employeeId || '').trim();
  const decision = String(req.body.decision || '').trim().toLowerCase();
  if (!['yes', 'no'].includes(decision)) {
    return res.status(400).json({ success: false, message: 'Choose Yes or No for contract renewal' });
  }
  if (!employeeId) {
    return res.status(400).json({ success: false, message: 'Employee is required' });
  }

  const employee = await User.findOne({
    _id: employeeId,
    company: companyId,
    role: { $in: STAFF_ROLES },
  });
  if (!employee) {
    return res.status(404).json({ success: false, message: 'Employee not found' });
  }

  employee.contractRenewalDecision = decision;
  employee.contractRenewalDecidedAt = todayISO();
  await employee.save();

  return res.json({
    success: true,
    employeeId: String(employee._id),
    contractRenewalDecision: employee.contractRenewalDecision,
    contractRenewalDecidedAt: employee.contractRenewalDecidedAt,
  });
}));

module.exports = router;
