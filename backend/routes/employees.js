/**
 * Company Team API — register and edit employees.
 * Optional roleId on create/edit (defaults to Employee). Leave approvers are an ordered list.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const Role = require('../models/Role');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { publicUser, validatePerson, validatePersonUpdate } = require('../utils/validators');
const {
  KIND_META,
  defaultEmployeeRole,
  ensureCompanyRoles,
  publicRole,
  sortByKindHierarchy,
} = require('../utils/companyRoles');
const {
  assertLeaveApprovalChain,
  hasConfiguredChain,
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
  const employees = await User.find({ company: companyId, role: { $in: TEAM_ROLES } })
    .populate('department', 'name')
    .populate('customRole', 'name kind active')
    .sort({ name: 1 });

  const roles = (await Role.find({ company: companyId, active: true })).sort(sortByKindHierarchy);

  const catalog = await resolveLeaveApprovers({}, companyId);
  const enriched = [];
  for (const employee of employees) {
    enriched.push(await enrichEmployee(employee, companyId));
  }

  res.json({
    success: true,
    employees: enriched,
    roles: roles.map(publicRole),
    leaveApproverCandidates: publicApproverCandidates(catalog),
  });
}));

router.post('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const person = validatePerson({
    name: req.body.name,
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

  const existing = await User.findOne({ email: person.value.email });
  if (existing) {
    return res.status(409).json({ success: false, message: 'That email is already in use' });
  }

  const incoming = chainBodyOf(req);
  if (incoming == null) {
    return res.status(400).json({ success: false, message: 'Add at least one leave approver' });
  }
  const approvers = await assertLeaveApprovalChain(companyId, incoming);
  if (approvers.error) {
    return res.status(400).json({ success: false, message: approvers.error });
  }

  const roleResolved = await resolveStaffRole(companyId, req.body.roleId, department);
  if (roleResolved.error) {
    return res.status(400).json({ success: false, message: roleResolved.error });
  }
  const { customRole, kind } = roleResolved;

  const passwordHash = await bcrypt.hash(person.value.password, 10);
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
    leaveApprovalChain: approvers.value,
    leaveApprovers: { hod: null, hr: null, finance: null },
  });
  if (department) employee.department = department;
  employee.customRole = customRole;

  await syncDepartmentHead(companyId, employee._id, kind, department);

  return res.status(201).json({
    success: true,
    employee: await enrichEmployee(employee, companyId),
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

  const person = validatePersonUpdate({
    name: req.body.name,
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

  const incoming = chainBodyOf(req);
  if (incoming == null && !hasConfiguredChain(employee)) {
    return res.status(400).json({ success: false, message: 'Add at least one leave approver' });
  }
  if (incoming != null) {
    const approvers = await assertLeaveApprovalChain(companyId, incoming, {
      excludeUserId: employee._id,
    });
    if (approvers.error) {
      return res.status(400).json({ success: false, message: approvers.error });
    }
    employee.leaveApprovalChain = approvers.value;
    employee.leaveApprovers = { hod: null, hr: null, finance: null };
  }

  employee.name = person.value.name;
  employee.email = person.value.email;
  employee.jobTitle = person.value.jobTitle;
  employee.gender = person.value.gender;
  employee.hireDate = person.value.hireDate;
  employee.dailyLeaveCost = person.value.dailyLeaveCost;
  employee.department = department ? department._id : null;
  employee.role = kind;
  employee.customRole = customRole._id;
  if (person.value.password) {
    employee.passwordHash = await bcrypt.hash(person.value.password, 10);
  }
  await employee.save();

  await syncDepartmentHead(companyId, employee._id, kind, department);

  const refreshed = await User.findById(employee._id)
    .populate('department', 'name')
    .populate('customRole', 'name kind active');
  return res.json({
    success: true,
    employee: await enrichEmployee(refreshed, companyId),
  });
}));

module.exports = router;
