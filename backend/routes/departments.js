const express = require('express');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { validateDepartmentName, validateSectionName } = require('../utils/validators');

const router = express.Router();

router.use(requireAuth, requireRole('company'));

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

/** Section choices for Add User: real sections, or department name when none configured. */
function sectionOptionsFor(department) {
  const sections = Array.isArray(department.sections)
    ? department.sections.map((name) => String(name || '').trim()).filter(Boolean)
    : [];
  if (sections.length) return sections;
  return department.name ? [department.name] : [];
}

/** Public department payload; includes HOD user id when set. */
function publicDepartment(department) {
  const sections = Array.isArray(department.sections)
    ? department.sections.map((name) => String(name || '').trim()).filter(Boolean)
    : [];
  return {
    id: String(department._id),
    name: department.name,
    sections,
    sectionOptions: sectionOptionsFor(department),
    headId: department.head ? String(department.head) : null,
  };
}

async function findOwnedDepartment(companyId, id) {
  if (!mongoose.isValidObjectId(id)) return null;
  return Department.findOne({ _id: id, company: companyId });
}

router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const departments = await Department.find({ company: companyId }).sort({ name: 1 });
  res.json({
    success: true,
    departments: departments.map(publicDepartment),
  });
}));

router.post('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const name = validateDepartmentName(req.body.name);
  if (name.error) {
    return res.status(400).json({ success: false, message: name.error });
  }

  const existing = await Department.findOne({ company: companyId, name: name.value });
  if (existing) {
    return res.status(409).json({ success: false, message: 'That department name is already in use' });
  }

  try {
    const department = await Department.create({ company: companyId, name: name.value });
    return res.status(201).json({ success: true, department: publicDepartment(department) });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ success: false, message: 'That department name is already in use' });
    }
    throw err;
  }
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const name = validateDepartmentName(req.body.name);
  if (name.error) {
    return res.status(400).json({ success: false, message: name.error });
  }

  const department = await findOwnedDepartment(companyId, req.params.id);
  if (!department) {
    return res.status(404).json({ success: false, message: 'That department could not be found' });
  }

  const existing = await Department.findOne({
    company: companyId,
    name: name.value,
    _id: { $ne: department._id },
  });
  if (existing) {
    return res.status(409).json({ success: false, message: 'That department name is already in use' });
  }

  department.name = name.value;
  try {
    await department.save();
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ success: false, message: 'That department name is already in use' });
    }
    throw err;
  }

  return res.json({ success: true, department: publicDepartment(department) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const department = await findOwnedDepartment(companyId, req.params.id);
  if (!department) {
    return res.status(404).json({ success: false, message: 'That department could not be found' });
  }

  await User.updateMany(
    { company: companyId, department: department._id },
    { $set: { department: null } },
  );
  await department.deleteOne();
  return res.json({ success: true });
}));

/** Add a section under a department. */
router.post('/:id/sections', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const name = validateSectionName(req.body.name);
  if (name.error) {
    return res.status(400).json({ success: false, message: name.error });
  }

  const department = await findOwnedDepartment(companyId, req.params.id);
  if (!department) {
    return res.status(404).json({ success: false, message: 'That department could not be found' });
  }

  const sections = Array.isArray(department.sections) ? [...department.sections] : [];
  const exists = sections.some((item) => item.toLowerCase() === name.value.toLowerCase());
  if (exists) {
    return res.status(409).json({ success: false, message: 'That section name is already in use' });
  }

  sections.push(name.value);
  department.sections = sections;
  await department.save();
  return res.status(201).json({ success: true, department: publicDepartment(department) });
}));

/** Remove a section by exact name. */
router.delete('/:id/sections/:sectionName', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  const department = await findOwnedDepartment(companyId, req.params.id);
  if (!department) {
    return res.status(404).json({ success: false, message: 'That department could not be found' });
  }

  const target = decodeURIComponent(req.params.sectionName || '').trim();
  if (!target) {
    return res.status(400).json({ success: false, message: 'Section name is required' });
  }

  const before = Array.isArray(department.sections) ? department.sections.length : 0;
  department.sections = (department.sections || []).filter(
    (item) => String(item).toLowerCase() !== target.toLowerCase(),
  );
  if (department.sections.length === before) {
    return res.status(404).json({ success: false, message: 'That section could not be found' });
  }

  await department.save();
  return res.json({ success: true, department: publicDepartment(department) });
}));

module.exports = router;
