/**
 * Company Team API — register and edit employees.
 * New accounts are always role=employee; promote them on User management.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { publicUser, validatePerson, validatePersonUpdate } = require('../utils/validators');

const router = express.Router();

// Team page lists day-to-day staff; role changes live on User management
const TEAM_ROLES = ['employee', 'hod', 'hr', 'finance'];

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

router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  // Include promoted staff so Team edit stays available after role changes
  const employees = await User.find({ company: companyId, role: { $in: TEAM_ROLES } })
    .populate('department', 'name')
    .sort({ name: 1 });
  res.json({
    success: true,
    employees: employees.map((employee) => publicUser(employee)),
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

  const passwordHash = await bcrypt.hash(person.value.password, 10);
  const employee = await User.create({
    name: person.value.name,
    email: person.value.email,
    passwordHash,
    role: 'employee',
    company: companyId,
    department: department ? department._id : null,
    jobTitle: person.value.jobTitle,
    gender: person.value.gender,
    hireDate: person.value.hireDate,
  });
  if (department) employee.department = department;

  return res.status(201).json({ success: true, employee: publicUser(employee) });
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
  });
  if (person.error) {
    return res.status(400).json({ success: false, message: person.error });
  }

  const resolved = await resolveDepartment(companyId, req.body.departmentId, res);
  if (resolved.error) return undefined;
  const { department } = resolved;

  // HOD must keep a department so leave queues still route
  if (employee.role === 'hod' && !department) {
    return res.status(400).json({ success: false, message: 'HOD must stay assigned to a department' });
  }

  if (person.value.email !== employee.email) {
    const taken = await User.findOne({
      email: person.value.email,
      _id: { $ne: employee._id },
    });
    if (taken) {
      return res.status(409).json({ success: false, message: 'That email is already in use' });
    }
  }

  employee.name = person.value.name;
  employee.email = person.value.email;
  employee.jobTitle = person.value.jobTitle;
  employee.gender = person.value.gender;
  employee.hireDate = person.value.hireDate;
  employee.department = department ? department._id : null;
  if (person.value.password) {
    employee.passwordHash = await bcrypt.hash(person.value.password, 10);
  }
  await employee.save();

  // Keep Department.head in sync when HOD moves departments
  if (employee.role === 'hod') {
    await Department.updateMany(
      { company: companyId, head: employee._id },
      { $set: { head: null } },
    );
    if (department) {
      department.head = employee._id;
      await department.save();
    }
  }

  const refreshed = await User.findById(employee._id).populate('department', 'name');
  return res.json({ success: true, employee: publicUser(refreshed) });
}));

module.exports = router;
