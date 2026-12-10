/**
 * Company admin role catalog.
 * Admins create roles by name only (HOD, Manager, …). Leave/OT routing is inferred from the name.
 */
const express = require('express');
const mongoose = require('mongoose');
const Role = require('../models/Role');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { cleanText } = require('../utils/validators');
const {
  backfillUserCustomRoles,
  ensureCompanyRoles,
  inferKindFromName,
  publicRole,
  sortByKindHierarchy,
} = require('../utils/companyRoles');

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

function validateRoleName(name) {
  const cleaned = cleanText(name);
  if (!cleaned || cleaned.length > 80) {
    return { error: 'Enter a role name up to 80 characters' };
  }
  return { value: cleaned };
}

/** GET /api/roles — list company roles. */
router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  await ensureCompanyRoles(companyId);
  await backfillUserCustomRoles(companyId);

  const roles = (await Role.find({ company: companyId })).sort(sortByKindHierarchy);
  const counts = await User.aggregate([
    { $match: { company: companyId, customRole: { $ne: null } } },
    { $group: { _id: '$customRole', count: { $sum: 1 } } },
  ]);
  const countByRole = new Map(counts.map((row) => [String(row._id), row.count]));

  return res.json({
    success: true,
    roles: roles.map((role) => ({
      ...publicRole(role),
      userCount: countByRole.get(String(role._id)) || 0,
    })),
  });
}));

/** POST /api/roles — create a named company role. */
router.post('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const nameResult = validateRoleName(req.body.name);
  if (nameResult.error) {
    return res.status(400).json({ success: false, message: nameResult.error });
  }

  const duplicate = await Role.findOne({
    company: companyId,
    name: new RegExp(`^${nameResult.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
  });
  if (duplicate) {
    return res.status(409).json({ success: false, message: 'A role with that name already exists' });
  }

  const role = await Role.create({
    company: companyId,
    name: nameResult.value,
    kind: inferKindFromName(nameResult.value),
    active: true,
  });

  return res.status(201).json({ success: true, role: { ...publicRole(role), userCount: 0 } });
}));

/** PATCH /api/roles/:id — rename or activate/deactivate. */
router.patch('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Role not found' });
  }

  const role = await Role.findOne({ _id: req.params.id, company: companyId });
  if (!role) {
    return res.status(404).json({ success: false, message: 'Role not found' });
  }

  if (req.body.name !== undefined) {
    const nameResult = validateRoleName(req.body.name);
    if (nameResult.error) {
      return res.status(400).json({ success: false, message: nameResult.error });
    }
    const duplicate = await Role.findOne({
      company: companyId,
      _id: { $ne: role._id },
      name: new RegExp(`^${nameResult.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    });
    if (duplicate) {
      return res.status(409).json({ success: false, message: 'A role with that name already exists' });
    }
    role.name = nameResult.value;
    const nextKind = inferKindFromName(nameResult.value);
    if (nextKind !== role.kind) {
      role.kind = nextKind;
      await User.updateMany(
        { company: companyId, customRole: role._id },
        { $set: { role: nextKind } },
      );
    }
  }

  if (req.body.active !== undefined) {
    role.active = Boolean(req.body.active);
  }

  await role.save();
  const userCount = await User.countDocuments({ company: companyId, customRole: role._id });

  return res.json({ success: true, role: { ...publicRole(role), userCount } });
}));

/** DELETE /api/roles/:id — remove unused roles only. */
router.delete('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Role not found' });
  }

  const role = await Role.findOne({ _id: req.params.id, company: companyId });
  if (!role) {
    return res.status(404).json({ success: false, message: 'Role not found' });
  }

  const userCount = await User.countDocuments({ company: companyId, customRole: role._id });
  if (userCount > 0) {
    return res.status(400).json({
      success: false,
      message: 'Reassign everyone on this role before deleting it',
    });
  }

  const remaining = await Role.countDocuments({
    company: companyId,
    _id: { $ne: role._id },
    active: true,
  });
  if (remaining === 0) {
    return res.status(400).json({
      success: false,
      message: 'Keep at least one active role',
    });
  }

  await Role.deleteOne({ _id: role._id });
  return res.json({ success: true });
}));

module.exports = router;
