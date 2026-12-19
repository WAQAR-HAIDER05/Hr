/**
 * Company Team API — register and edit employees.
 * Optional roleId on create/edit (defaults to Employee). Leave approvers are an ordered list.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const Role = require('../models/Role');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const Grade = require('../models/Grade');
const { cleanText, isISODate, publicUser, validatePerson, validatePersonUpdate } = require('../utils/validators');
const { ensureCompanyGrades } = require('../utils/companyGrades');
const { applyExtendedProfile, readExtendedProfile } = require('../utils/employeeExtendedProfile');
const {
  DOC_SLOTS,
  absoluteEmployeeDocPath,
  deleteEmployeeDocFile,
  employeeDocUpload,
  emptyDocSlot,
  normalizeDocSlot,
  saveEmployeeDocFile,
} = require('../utils/employeeDocUploads');
const {
  KIND_META,
  defaultEmployeeRole,
  ensureCompanyRoles,
  publicRole,
  sortByKindHierarchy,
} = require('../utils/companyRoles');
const {
  assertLeaveApprovalChain,
  publicApproverCandidates,
  publicLeaveApproverPeople,
  resolveLeaveApprovers,
} = require('../utils/leaveApprovers');

const router = express.Router();

const TEAM_ROLES = ['employee', 'hod', 'hr', 'finance'];
const COMPANY_UNIQUE_KINDS = KIND_META
  .filter((item) => item.unique === 'company')
  .map((item) => item.value);

router.use(requireAuth, requireRole('company'));

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

/** Resolve optional departmentId for this company (or null / error response). */
async function resolveDepartment(companyId, departmentIdRaw, res) {
  const departmentId = String(departmentIdRaw ?? '').trim();
  if (!departmentId) return { department: null };

  if (!mongoose.isValidObjectId(departmentId)) {
    res.status(400).json({ success: false, message: 'Choose a department from the list' });
    return { error: true };
  }
  const department = await Department.findOne({ _id: departmentId, company: companyId });
  if (!department) {
    res.status(400).json({ success: false, message: 'Choose a department from the list' });
    return { error: true };
  }
  return { department };
}

async function enrichEmployee(employee, companyId) {
  const resolved = await resolveLeaveApprovers(employee, companyId);
  const base = publicUser(employee);
  return {
    ...base,
    leaveApprovalChain: resolved.ids,
    leaveApproverPeople: publicLeaveApproverPeople(resolved),
    leaveApproverConfigured: resolved.configured,
  };
}

function chainBodyOf(req) {
  if (Array.isArray(req.body.leaveApprovalChain)) return req.body.leaveApprovalChain;
  // Accept older leaveApprovers object during transition
  if (req.body.leaveApprovers && typeof req.body.leaveApprovers === 'object') {
    const legacy = req.body.leaveApprovers;
    return ['hod', 'hr', 'finance'].map((stage) => legacy[stage]).filter(Boolean);
  }
  return null;
}

function buildDisplayName(parts) {
  return [parts.firstName, parts.secondName, parts.thirdName, parts.familyName]
    .map((part) => cleanText(part))
    .filter(Boolean)
    .join(' ');
}

function readNameProfile(body = {}) {
  const firstName = cleanText(body.firstName);
  const secondName = cleanText(body.secondName);
  const thirdName = cleanText(body.thirdName);
  const familyName = cleanText(body.familyName);
  const arabicFirstName = cleanText(body.arabicFirstName);
  const arabicSecondName = cleanText(body.arabicSecondName);
  const arabicThirdName = cleanText(body.arabicThirdName);
  const arabicFamilyName = cleanText(body.arabicFamilyName);
  const placeOfBirth = cleanText(body.placeOfBirth);
  const nationality = cleanText(body.nationality);

  if (!firstName) {
    return { error: 'Enter the employee first name' };
  }
  if (!placeOfBirth) {
    return { error: 'Enter place of birth' };
  }
  if (!nationality) {
    return { error: 'Select a nationality' };
  }

  const displayName = buildDisplayName({
    firstName,
    secondName,
    thirdName,
    familyName,
  }) || firstName;

  return {
    value: {
      firstName,
      secondName,
      thirdName,
      familyName,
      arabicFirstName,
      arabicSecondName,
      arabicThirdName,
      arabicFamilyName,
      placeOfBirth,
      nationality,
      displayName,
    },
  };
}

async function allocateEmployeeCode(companyId) {
  const users = await User.find({
    company: companyId,
    role: { $in: TEAM_ROLES },
    employeeCode: { $regex: /^EMP-\d+$/i },
  }).select('employeeCode');

  let max = 0;
  for (const user of users) {
    const n = Number(String(user.employeeCode).replace(/^EMP-/i, ''));
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `EMP-${String(max + 1).padStart(4, '0')}`;
}

function applyNameProfile(employee, profile) {
  employee.firstName = profile.firstName;
  employee.secondName = profile.secondName;
  employee.thirdName = profile.thirdName;
  employee.familyName = profile.familyName;
  employee.arabicFirstName = profile.arabicFirstName;
  employee.arabicSecondName = profile.arabicSecondName;
  employee.arabicThirdName = profile.arabicThirdName;
  employee.arabicFamilyName = profile.arabicFamilyName;
  employee.placeOfBirth = profile.placeOfBirth;
  employee.nationality = profile.nationality;
  employee.name = profile.displayName;
}

const EMPLOYEE_TYPES = new Set(['employee', 'expat', 'trainee', 'part_time']);
const CONTRACT_TYPES = new Set(['unlimited', 'limited']);

function readEmploymentProfile(body = {}) {
  let employeeType = cleanText(body.employeeType).toLowerCase() || 'employee';
  if (employeeType === 'unlimited' || employeeType === 'limited') employeeType = 'employee';
  if (!EMPLOYEE_TYPES.has(employeeType)) {
    return { error: 'Choose a valid employee type' };
  }

  const contractType = cleanText(body.contractType).toLowerCase() || 'unlimited';
  if (!CONTRACT_TYPES.has(contractType)) {
    return { error: 'Choose unlimited or limited contract' };
  }

  const section = cleanText(body.section);
  const contractStartDate = body.contractStartDate ? String(body.contractStartDate).trim() : null;
  const contractEndDate = body.contractEndDate ? String(body.contractEndDate).trim() : null;

  if (contractStartDate && !isISODate(contractStartDate)) {
    return { error: 'Enter a valid contract start date' };
  }
  if (contractType === 'limited') {
    if (!contractEndDate || !isISODate(contractEndDate)) {
      return { error: 'Limited contracts need a valid end date' };
    }
    if (contractStartDate && contractEndDate < contractStartDate) {
      return { error: 'Contract end date must be on or after the start date' };
    }
  }

  let noticeStartDate = null;
  if (Object.prototype.hasOwnProperty.call(body, 'noticeStartDate')) {
    const raw = body.noticeStartDate ? String(body.noticeStartDate).trim() : '';
    if (raw) {
      if (!isISODate(raw)) {
        return { error: 'Enter a valid notice start date' };
      }
      noticeStartDate = raw;
    }
  }

  return {
    value: {
      employeeType,
      contractType,
      section,
      gradeId: String(body.gradeId ?? '').trim(),
      contractStartDate: contractStartDate || null,
      contractEndDate: contractType === 'limited' ? contractEndDate : null,
      noticePeriodDays: 90,
      noticeStartDate,
      hasNoticeStartDate: Object.prototype.hasOwnProperty.call(body, 'noticeStartDate'),
    },
  };
}

function readFamilyProfile(body = {}) {
  const maritalStatus = cleanText(body.maritalStatus).toLowerCase();
  if (maritalStatus && maritalStatus !== 'single' && maritalStatus !== 'married') {
    return { error: 'Choose Single or Married' };
  }

  const spouseFirstName = cleanText(body.spouseFirstName);
  const spouseMiddleName = cleanText(body.spouseMiddleName);
  const spouseFamilyName = cleanText(body.spouseFamilyName);
  const spouseArabicFirstName = cleanText(body.spouseArabicFirstName);
  const spouseArabicMiddleName = cleanText(body.spouseArabicMiddleName);
  const spouseArabicFamilyName = cleanText(body.spouseArabicFamilyName);
  const spouseEmployed = cleanText(body.spouseEmployed).toLowerCase();
  let spouseGender = cleanText(body.spouseGender).toLowerCase();
  let spouseRelationship = cleanText(body.spouseRelationship).toLowerCase();
  const spouseNationalId = cleanText(body.spouseNationalId);
  const spouseSocialSecurityNumber = cleanText(body.spouseSocialSecurityNumber);
  const spouseTaxNumber = cleanText(body.spouseTaxNumber);
  const legacySpouseName = cleanText(body.spouseName);
  const spouseName = [spouseFirstName, spouseMiddleName, spouseFamilyName].filter(Boolean).join(' ')
    || legacySpouseName;

  if (spouseGender && spouseGender !== 'male' && spouseGender !== 'female') {
    return { error: 'Choose Male or Female for spouse gender' };
  }
  if (spouseRelationship && spouseRelationship !== 'husband' && spouseRelationship !== 'wife') {
    return { error: 'Choose Husband or Wife for spouse relationship' };
  }
  if (spouseGender === 'male') spouseRelationship = 'husband';
  else if (spouseGender === 'female') spouseRelationship = 'wife';
  else if (spouseRelationship === 'husband') spouseGender = 'male';
  else if (spouseRelationship === 'wife') spouseGender = 'female';

  const spouseDobRaw = body.spouseDateOfBirth;
  let spouseDateOfBirth = null;
  if (spouseDobRaw != null && String(spouseDobRaw).trim() !== '') {
    const value = String(spouseDobRaw).trim();
    if (!isISODate(value)) {
      return { error: 'Enter a valid spouse date of birth' };
    }
    const today = new Date();
    const dob = new Date(`${value}T00:00:00`);
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (Number.isNaN(dob.getTime()) || dob.getTime() > startToday.getTime()) {
      return { error: 'Spouse date of birth cannot be in the future' };
    }
    spouseDateOfBirth = value;
  }

  const dependents = [];
  if (Array.isArray(body.dependents)) {
    for (const item of body.dependents) {
      if (typeof item === 'string') {
        const name = cleanText(item);
        if (name) dependents.push({ name, gender: '', dateOfBirth: null, relationship: '' });
        continue;
      }
      if (!item || typeof item !== 'object') continue;
      const name = cleanText(item.name);
      if (!name) continue;
      const gender = cleanText(item.gender).toLowerCase();
      if (gender && gender !== 'male' && gender !== 'female') {
        return { error: 'Choose Male or Female for each dependent' };
      }
      const relationship = cleanText(item.relationship).toLowerCase();
      const allowedRelationships = new Set([
        'son', 'daughter', 'father', 'mother', 'other',
      ]);
      if (relationship && !allowedRelationships.has(relationship)) {
        return { error: 'Choose a valid relationship type for each dependent' };
      }
      let dateOfBirth = null;
      if (item.dateOfBirth != null && String(item.dateOfBirth).trim() !== '') {
        const value = String(item.dateOfBirth).trim();
        if (!isISODate(value)) {
          return { error: 'Enter a valid dependent date of birth' };
        }
        const today = new Date();
        const dob = new Date(`${value}T00:00:00`);
        const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
        if (Number.isNaN(dob.getTime()) || dob.getTime() > startToday.getTime()) {
          return { error: 'Dependent date of birth cannot be in the future' };
        }
        dateOfBirth = value;
      }
      dependents.push({
        name,
        gender: gender === 'male' || gender === 'female' ? gender : '',
        dateOfBirth,
        relationship: relationship === 'son' || relationship === 'daughter' ? relationship : '',
      });
    }
  }

  if (maritalStatus === 'married' && !spouseFirstName && !spouseName) {
    return { error: 'Enter the spouse first name' };
  }
  if (spouseEmployed && spouseEmployed !== 'yes' && spouseEmployed !== 'no') {
    return { error: 'Choose Working or Not Working for spouse working status' };
  }

  if (maritalStatus !== 'married') {
    return {
      value: {
        maritalStatus: maritalStatus || '',
        spouseName: '',
        spouseFirstName: '',
        spouseMiddleName: '',
        spouseFamilyName: '',
        spouseArabicFirstName: '',
        spouseArabicMiddleName: '',
        spouseArabicFamilyName: '',
        spouseEmployed: '',
        spouseGender: '',
        spouseRelationship: '',
        spouseDateOfBirth: null,
        spouseNationalId: '',
        spouseSocialSecurityNumber: '',
        spouseTaxNumber: '',
        dependents: [],
      },
    };
  }

  return {
    value: {
      maritalStatus,
      spouseName,
      spouseFirstName: spouseFirstName || spouseName.split(/\s+/)[0] || '',
      spouseMiddleName,
      spouseFamilyName,
      spouseArabicFirstName,
      spouseArabicMiddleName,
      spouseArabicFamilyName,
      spouseEmployed: spouseEmployed === 'yes' || spouseEmployed === 'no' ? spouseEmployed : '',
      spouseGender: spouseGender === 'male' || spouseGender === 'female' ? spouseGender : '',
      spouseRelationship: spouseRelationship === 'husband' || spouseRelationship === 'wife'
        ? spouseRelationship
        : '',
      spouseDateOfBirth,
      spouseNationalId,
      spouseSocialSecurityNumber,
      spouseTaxNumber,
      dependents,
    },
  };
}

async function resolveGrade(companyId, gradeIdRaw, res) {
  const gradeId = String(gradeIdRaw ?? '').trim();
  if (!gradeId) return { grade: null };

  if (!mongoose.isValidObjectId(gradeId)) {
    res.status(400).json({ success: false, message: 'Choose a grade from the list' });
    return { error: true };
  }
  const grade = await Grade.findOne({ _id: gradeId, company: companyId, active: true });
  if (!grade) {
    res.status(400).json({ success: false, message: 'Choose a grade from the list' });
    return { error: true };
  }
  return { grade };
}

/** Resolve roleId for create/edit; defaults to Employee. Enforces unique HR/Finance and HOD dept. */
async function resolveStaffRole(companyId, roleIdRaw, department, { excludeUserId = null } = {}) {
  await ensureCompanyRoles(companyId);

  let customRole = null;
  const roleId = String(roleIdRaw ?? '').trim();
  if (roleId) {
    if (!mongoose.isValidObjectId(roleId)) {
      return { error: 'Choose a role from the list' };
    }
    customRole = await Role.findOne({ _id: roleId, company: companyId, active: true });
    if (!customRole) return { error: 'Choose a role from the list' };
  } else {
    customRole = await defaultEmployeeRole(companyId);
  }
  if (!customRole) return { error: 'No roles available. Create one under Roles first.' };

  const kind = customRole.kind;
  const kindMeta = KIND_META.find((item) => item.value === kind);
  if (kindMeta?.requiresDepartment && !department) {
    return { error: 'Assign a department for this role' };
  }

  if (COMPANY_UNIQUE_KINDS.includes(kind)) {
    const query = { company: companyId, role: kind };
    if (excludeUserId) query._id = { $ne: excludeUserId };
    const existing = await User.findOne(query).select('name');
    if (existing) {
      return { error: `${customRole.name} is already filled by ${existing.name}. Demote them first.` };
    }
  }

  return { customRole, kind };
}

async function syncDepartmentHead(companyId, userId, kind, department) {
  await Department.updateMany(
    { company: companyId, head: userId },
    { $set: { head: null } },
  );
  if (kind === 'hod' && department) {
    const previousHeadId = department.head ? String(department.head) : null;
    if (previousHeadId && previousHeadId !== String(userId)) {
      const previous = await User.findOne({
        _id: previousHeadId,
        company: companyId,
        role: 'hod',
      });
      if (previous) {
        const employeeRole = await defaultEmployeeRole(companyId);
        previous.role = 'employee';
        previous.customRole = employeeRole ? employeeRole._id : null;
        await previous.save();
      }
    }
    department.head = userId;
    await department.save();
  }
}

router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  await ensureCompanyRoles(companyId);

  // Include promoted staff so Team edit stays available after role changes
  await ensureCompanyGrades(companyId);

  const employees = await User.find({ company: companyId, role: { $in: TEAM_ROLES } })
    .populate('department', 'name sections')
    .populate('customRole', 'name kind active')
    .populate('grade', 'name level active')
    .sort({ name: 1 });

  const roles = (await Role.find({ company: companyId, active: true })).sort(sortByKindHierarchy);
  const GradeModel = Grade;
  const grades = await GradeModel.find({ company: companyId, active: true }).sort({ level: 1 });

  const catalog = await resolveLeaveApprovers({}, companyId);
  const enriched = [];
  for (const employee of employees) {
    enriched.push(await enrichEmployee(employee, companyId));
  }

  res.json({
    success: true,
    employees: enriched,
    roles: roles.map(publicRole),
    grades: grades.map((grade) => ({
      id: String(grade._id),
      name: grade.name,
      level: grade.level,
      active: grade.active !== false,
    })),
    leaveApproverCandidates: publicApproverCandidates(catalog),
  });
}));

/** Preview next auto Employee ID for Add User. */
router.get('/next-code', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;
  const employeeCode = await allocateEmployeeCode(companyId);
  return res.json({ success: true, employeeCode });
}));

router.post('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const profile = readNameProfile(req.body);
  if (profile.error) {
    return res.status(400).json({ success: false, message: profile.error });
  }
  const employment = readEmploymentProfile(req.body);
  if (employment.error) {
    return res.status(400).json({ success: false, message: employment.error });
  }
  const family = readFamilyProfile(req.body);
  if (family.error) {
    return res.status(400).json({ success: false, message: family.error });
  }
  const extended = readExtendedProfile(req.body, {
    employeeType: employment.value.employeeType,
    maritalStatus: family.value.maritalStatus,
  });
  if (extended.error) {
    return res.status(400).json({ success: false, message: extended.error });
  }

  const person = validatePerson({
    name: profile.value.displayName,
    email: req.body.email,
    password: req.body.password,
    jobTitle: req.body.jobTitle,
    gender: req.body.gender,
    hireDate: req.body.hireDate,
    dailyLeaveCost: req.body.dailyLeaveCost,
  });
  if (person.error) {
    return res.status(400).json({ success: false, message: person.error });
  }

  const resolved = await resolveDepartment(companyId, req.body.departmentId, res);
  if (resolved.error) return undefined;
  const { department } = resolved;

  const gradeResolved = await resolveGrade(companyId, employment.value.gradeId, res);
  if (gradeResolved.error) return undefined;
  const { grade } = gradeResolved;

  if (department) {
    const options = Array.isArray(department.sections) && department.sections.length
      ? department.sections
      : [department.name];
    if (!employment.value.section || !options.includes(employment.value.section)) {
      return res.status(400).json({
        success: false,
        message: 'Select a section for this department',
      });
    }
  }

  const existing = await User.findOne({ email: person.value.email });
  if (existing) {
    return res.status(409).json({ success: false, message: 'That email is already in use' });
  }

  // Leave approvers remain in the data model / leave workflows, but are optional
  // on the employee profile UI (field is hidden per latest meeting).
  const incoming = chainBodyOf(req);
  let leaveApprovalChain = [];
  if (Array.isArray(incoming) && incoming.filter(Boolean).length > 0) {
    const approvers = await assertLeaveApprovalChain(companyId, incoming);
    if (approvers.error) {
      return res.status(400).json({ success: false, message: approvers.error });
    }
    leaveApprovalChain = approvers.value;
  }

  const roleResolved = await resolveStaffRole(companyId, req.body.roleId, department);
  if (roleResolved.error) {
    return res.status(400).json({ success: false, message: roleResolved.error });
  }
  const { customRole, kind } = roleResolved;

  const passwordHash = await bcrypt.hash(person.value.password, 10);
  const employeeCode = await allocateEmployeeCode(companyId);
  const employee = await User.create({
    name: person.value.name,
    email: person.value.email,
    passwordHash,
    role: kind,
    customRole: customRole._id,
    company: companyId,
    department: department ? department._id : null,
    jobTitle: person.value.jobTitle,
    gender: person.value.gender,
    hireDate: person.value.hireDate,
    dailyLeaveCost: person.value.dailyLeaveCost,
    employeeCode,
    firstName: profile.value.firstName,
    secondName: profile.value.secondName,
    thirdName: profile.value.thirdName,
    familyName: profile.value.familyName,
    arabicFirstName: profile.value.arabicFirstName,
    arabicSecondName: profile.value.arabicSecondName,
    arabicThirdName: profile.value.arabicThirdName,
    arabicFamilyName: profile.value.arabicFamilyName,
    placeOfBirth: profile.value.placeOfBirth,
    nationality: profile.value.nationality,
    section: employment.value.section,
    grade: grade ? grade._id : null,
    employeeType: employment.value.employeeType,
    contractType: employment.value.contractType,
    contractStartDate: employment.value.contractStartDate,
    contractEndDate: employment.value.contractEndDate,
    noticePeriodDays: employment.value.noticePeriodDays,
    noticeStartDate: employment.value.hasNoticeStartDate
      ? employment.value.noticeStartDate
      : null,
    maritalStatus: family.value.maritalStatus,
    spouseName: family.value.spouseName,
    spouseFirstName: family.value.spouseFirstName,
    spouseMiddleName: family.value.spouseMiddleName,
    spouseFamilyName: family.value.spouseFamilyName,
    spouseArabicFirstName: family.value.spouseArabicFirstName,
    spouseArabicMiddleName: family.value.spouseArabicMiddleName,
    spouseArabicFamilyName: family.value.spouseArabicFamilyName,
    spouseEmployed: family.value.spouseEmployed,
    spouseGender: family.value.spouseGender,
    spouseRelationship: family.value.spouseRelationship,
    spouseDateOfBirth: family.value.spouseDateOfBirth,
    spouseNationalId: family.value.spouseNationalId,
    spouseSocialSecurityNumber: family.value.spouseSocialSecurityNumber,
    spouseTaxNumber: family.value.spouseTaxNumber,
    dependents: family.value.dependents,
    ...extended.value,
    leaveApprovalChain,
    leaveApprovers: { hod: null, hr: null, finance: null },
  });
  if (department) employee.department = department;
  employee.customRole = customRole;
  if (grade) employee.grade = grade;

  await syncDepartmentHead(companyId, employee._id, kind, department);

  const created = await User.findById(employee._id)
    .populate('department', 'name sections')
    .populate('customRole', 'name kind active')
    .populate('grade', 'name level active');

  return res.status(201).json({
    success: true,
    employee: await enrichEmployee(created, companyId),
  });
}));

/** PATCH /api/employees/:id — edit staff profile; password optional. */
router.patch('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Employee not found' });
  }

  const employee = await User.findOne({
    _id: req.params.id,
    company: companyId,
    role: { $in: TEAM_ROLES },
  }).populate('department', 'name');

  if (!employee) {
    return res.status(404).json({ success: false, message: 'Employee not found' });
  }

  const profile = readNameProfile(req.body);
  if (profile.error) {
    return res.status(400).json({ success: false, message: profile.error });
  }
  const employment = readEmploymentProfile(req.body);
  if (employment.error) {
    return res.status(400).json({ success: false, message: employment.error });
  }
  const family = readFamilyProfile(req.body);
  if (family.error) {
    return res.status(400).json({ success: false, message: family.error });
  }
  const extended = readExtendedProfile(req.body, {
    employeeType: employment.value.employeeType,
    maritalStatus: family.value.maritalStatus,
  });
  if (extended.error) {
    return res.status(400).json({ success: false, message: extended.error });
  }

  const person = validatePersonUpdate({
    name: profile.value.displayName,
    email: req.body.email,
    password: req.body.password,
    jobTitle: req.body.jobTitle,
    gender: req.body.gender,
    hireDate: req.body.hireDate,
    dailyLeaveCost: req.body.dailyLeaveCost,
  });
  if (person.error) {
    return res.status(400).json({ success: false, message: person.error });
  }

  const resolved = await resolveDepartment(companyId, req.body.departmentId, res);
  if (resolved.error) return undefined;
  const { department } = resolved;

  const gradeResolved = await resolveGrade(companyId, employment.value.gradeId, res);
  if (gradeResolved.error) return undefined;
  const { grade } = gradeResolved;

  if (department) {
    const options = Array.isArray(department.sections) && department.sections.length
      ? department.sections
      : [department.name];
    if (!employment.value.section || !options.includes(employment.value.section)) {
      return res.status(400).json({
        success: false,
        message: 'Select a section for this department',
      });
    }
  }

  const roleIdIncoming = Object.prototype.hasOwnProperty.call(req.body, 'roleId')
    ? req.body.roleId
    : (employee.customRole?._id || employee.customRole || null);
  const roleResolved = await resolveStaffRole(companyId, roleIdIncoming, department, {
    excludeUserId: employee._id,
  });
  if (roleResolved.error) {
    return res.status(400).json({ success: false, message: roleResolved.error });
  }
  const { customRole, kind } = roleResolved;

  if (person.value.email !== employee.email) {
    const taken = await User.findOne({
      email: person.value.email,
      _id: { $ne: employee._id },
    });
    if (taken) {
      return res.status(409).json({ success: false, message: 'That email is already in use' });
    }
  }

  // Preserve existing leave-approver chains when omitted; allow empty when UI hides the field.
  const incoming = chainBodyOf(req);
  if (incoming != null) {
    const filtered = incoming.filter(Boolean);
    if (filtered.length === 0) {
      employee.leaveApprovalChain = [];
      employee.leaveApprovers = { hod: null, hr: null, finance: null };
    } else {
      const approvers = await assertLeaveApprovalChain(companyId, filtered, {
        excludeUserId: employee._id,
      });
      if (approvers.error) {
        return res.status(400).json({ success: false, message: approvers.error });
      }
      employee.leaveApprovalChain = approvers.value;
      employee.leaveApprovers = { hod: null, hr: null, finance: null };
    }
  }

  applyNameProfile(employee, profile.value);
  if (!employee.employeeCode) {
    employee.employeeCode = await allocateEmployeeCode(companyId);
  }
  employee.email = person.value.email;
  employee.jobTitle = person.value.jobTitle;
  employee.gender = person.value.gender;
  employee.hireDate = person.value.hireDate;
  employee.dailyLeaveCost = person.value.dailyLeaveCost;
  employee.department = department ? department._id : null;
  employee.section = department ? employment.value.section : '';
  employee.grade = grade ? grade._id : null;
  employee.employeeType = employment.value.employeeType;
  employee.contractType = employment.value.contractType;
  employee.contractStartDate = employment.value.contractStartDate;
  employee.contractEndDate = employment.value.contractEndDate;
  employee.noticePeriodDays = employment.value.noticePeriodDays;
  if (employment.value.hasNoticeStartDate) {
    employee.noticeStartDate = employment.value.noticeStartDate;
  }
  employee.maritalStatus = family.value.maritalStatus;
  employee.spouseName = family.value.spouseName;
  employee.spouseFirstName = family.value.spouseFirstName;
  employee.spouseMiddleName = family.value.spouseMiddleName;
  employee.spouseFamilyName = family.value.spouseFamilyName;
  employee.spouseArabicFirstName = family.value.spouseArabicFirstName;
  employee.spouseArabicMiddleName = family.value.spouseArabicMiddleName;
  employee.spouseArabicFamilyName = family.value.spouseArabicFamilyName;
  employee.spouseEmployed = family.value.spouseEmployed;
  employee.spouseGender = family.value.spouseGender;
  employee.spouseRelationship = family.value.spouseRelationship;
  employee.spouseDateOfBirth = family.value.spouseDateOfBirth;
  employee.spouseNationalId = family.value.spouseNationalId;
  employee.spouseSocialSecurityNumber = family.value.spouseSocialSecurityNumber;
  employee.spouseTaxNumber = family.value.spouseTaxNumber;
  employee.dependents = family.value.dependents;
  applyExtendedProfile(employee, extended.value);
  employee.role = kind;
  employee.customRole = customRole._id;
  if (person.value.password) {
    employee.passwordHash = await bcrypt.hash(person.value.password, 10);
  }
  await employee.save();

  await syncDepartmentHead(companyId, employee._id, kind, department);

  const refreshed = await User.findById(employee._id)
    .populate('department', 'name sections')
    .populate('customRole', 'name kind active')
    .populate('grade', 'name level active');
  return res.json({
    success: true,
    employee: await enrichEmployee(refreshed, companyId),
  });
}));

async function findCompanyEmployee(companyId, id, res) {
  if (!mongoose.isValidObjectId(id)) {
    res.status(404).json({ success: false, message: 'Employee not found' });
    return null;
  }
  const employee = await User.findOne({
    _id: id,
    company: companyId,
    role: { $in: TEAM_ROLES },
  });
  if (!employee) {
    res.status(404).json({ success: false, message: 'Employee not found' });
    return null;
  }
  return employee;
}

function assertDocSlot(slot, employee, res) {
  if (!DOC_SLOTS.includes(slot)) {
    res.status(400).json({ success: false, message: 'Unknown document type' });
    return false;
  }
  if ((slot === 'visa' || slot === 'workPermit') && employee.employeeType !== 'expat') {
    res.status(400).json({ success: false, message: 'Visa / work permit are only for Expat employees' });
    return false;
  }
  return true;
}

/** POST /api/employees/:id/documents/:slot — upload one employee document (PDF/image). */
router.post('/:id/documents/:slot', employeeDocUpload.single('file'), asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const employee = await findCompanyEmployee(companyId, req.params.id, res);
  if (!employee) return undefined;

  const slot = String(req.params.slot || '').trim();
  if (!assertDocSlot(slot, employee, res)) return undefined;

  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Choose a file to upload' });
  }

  let saved;
  try {
    saved = saveEmployeeDocFile({
      companyId,
      employeeId: employee._id,
      slot,
      file: req.file,
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || 'Could not save document' });
  }

  if (!employee.documents) employee.documents = {};
  deleteEmployeeDocFile(employee.documents[slot]);
  employee.documents[slot] = saved;
  employee.markModified('documents');
  await employee.save();

  const refreshed = await User.findById(employee._id)
    .populate('department', 'name sections')
    .populate('customRole', 'name kind active')
    .populate('grade', 'name level active');
  return res.json({
    success: true,
    employee: await enrichEmployee(refreshed, companyId),
    document: publicUser(refreshed).documents?.[slot] || null,
  });
}));

/** GET /api/employees/:id/documents/:slot — view/download one employee document. */
router.get('/:id/documents/:slot', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const employee = await findCompanyEmployee(companyId, req.params.id, res);
  if (!employee) return undefined;

  const slot = String(req.params.slot || '').trim();
  if (!DOC_SLOTS.includes(slot)) {
    return res.status(400).json({ success: false, message: 'Unknown document type' });
  }

  const doc = normalizeDocSlot(employee.documents?.[slot]);
  if (!doc.path) {
    return res.status(404).json({ success: false, message: 'Document not found' });
  }

  let absolute;
  try {
    absolute = absoluteEmployeeDocPath(doc.path);
  } catch {
    return res.status(404).json({ success: false, message: 'Document not found' });
  }
  if (!fs.existsSync(absolute)) {
    return res.status(404).json({ success: false, message: 'Document file is missing on the server' });
  }

  res.setHeader('Content-Type', doc.type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${path.basename(doc.name || 'file')}"`);
  return res.sendFile(absolute);
}));

/** DELETE /api/employees/:id/documents/:slot — remove one employee document. */
router.delete('/:id/documents/:slot', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const employee = await findCompanyEmployee(companyId, req.params.id, res);
  if (!employee) return undefined;

  const slot = String(req.params.slot || '').trim();
  if (!DOC_SLOTS.includes(slot)) {
    return res.status(400).json({ success: false, message: 'Unknown document type' });
  }

  if (!employee.documents) employee.documents = {};
  deleteEmployeeDocFile(employee.documents[slot]);
  employee.documents[slot] = emptyDocSlot();
  employee.markModified('documents');
  await employee.save();

  const refreshed = await User.findById(employee._id)
    .populate('department', 'name sections')
    .populate('customRole', 'name kind active')
    .populate('grade', 'name level active');
  return res.json({
    success: true,
    employee: await enrichEmployee(refreshed, companyId),
  });
}));

module.exports = router;
