/**
 * Company grade / designation catalog (hierarchy levels).
 * Separate from System Access roles.
 */
const express = require('express');
const mongoose = require('mongoose');
const Grade = require('../models/Grade');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { cleanText } = require('../utils/validators');
const { ensureCompanyGrades, publicGrade } = require('../utils/companyGrades');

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

function validateGradeName(name) {
  const cleaned = cleanText(name);
  if (!cleaned || cleaned.length > 80) {
    return { error: 'Enter a grade name up to 80 characters' };
  }
  return { value: cleaned };
}

function validateLevel(raw) {
  const level = Number(raw);
  if (!Number.isInteger(level) || level < 1 || level > 99) {
    return { error: 'Enter a grade level from 1 to 99' };
  }
  return { value: level };
}

router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  await ensureCompanyGrades(companyId);
  const grades = await Grade.find({ company: companyId }).sort({ level: 1 });
  return res.json({
    success: true,
    grades: grades.map(publicGrade),
  });
}));

router.post('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  await ensureCompanyGrades(companyId);

  const name = validateGradeName(req.body.name);
  if (name.error) {
    return res.status(400).json({ success: false, message: name.error });
  }

  let levelValue = req.body.level;
  if (levelValue == null || levelValue === '') {
    const highest = await Grade.findOne({ company: companyId }).sort({ level: -1 }).select('level');
    levelValue = (highest?.level || 0) + 1;
  }
  const level = validateLevel(levelValue);
  if (level.error) {
    return res.status(400).json({ success: false, message: level.error });
  }

  const nameTaken = await Grade.findOne({ company: companyId, name: name.value });
  if (nameTaken) {
    return res.status(409).json({ success: false, message: 'That grade name is already in use' });
  }
  const levelTaken = await Grade.findOne({ company: companyId, level: level.value });
  if (levelTaken) {
    return res.status(409).json({ success: false, message: 'That grade level is already in use' });
  }

  try {
    const grade = await Grade.create({
      company: companyId,
      name: name.value,
      level: level.value,
      active: true,
    });
    return res.status(201).json({ success: true, grade: publicGrade(grade) });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ success: false, message: 'That grade name or level is already in use' });
    }
    throw err;
  }
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'That grade could not be found' });
  }

  const grade = await Grade.findOne({ _id: req.params.id, company: companyId });
  if (!grade) {
    return res.status(404).json({ success: false, message: 'That grade could not be found' });
  }

  if (Object.prototype.hasOwnProperty.call(req.body, 'name')) {
    const name = validateGradeName(req.body.name);
    if (name.error) {
      return res.status(400).json({ success: false, message: name.error });
    }
    const nameTaken = await Grade.findOne({
      company: companyId,
      name: name.value,
      _id: { $ne: grade._id },
    });
    if (nameTaken) {
      return res.status(409).json({ success: false, message: 'That grade name is already in use' });
    }
    grade.name = name.value;
  }

  if (Object.prototype.hasOwnProperty.call(req.body, 'level')) {
    const level = validateLevel(req.body.level);
    if (level.error) {
      return res.status(400).json({ success: false, message: level.error });
    }
    const levelTaken = await Grade.findOne({
      company: companyId,
      level: level.value,
      _id: { $ne: grade._id },
    });
    if (levelTaken) {
      return res.status(409).json({ success: false, message: 'That grade level is already in use' });
    }
    grade.level = level.value;
  }

  if (Object.prototype.hasOwnProperty.call(req.body, 'active')) {
    grade.active = Boolean(req.body.active);
  }

  try {
    await grade.save();
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ success: false, message: 'That grade name or level is already in use' });
    }
    throw err;
  }

  return res.json({ success: true, grade: publicGrade(grade) });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'That grade could not be found' });
  }

  const grade = await Grade.findOne({ _id: req.params.id, company: companyId });
  if (!grade) {
    return res.status(404).json({ success: false, message: 'That grade could not be found' });
  }

  await grade.deleteOne();
  return res.json({ success: true });
}));

module.exports = router;
