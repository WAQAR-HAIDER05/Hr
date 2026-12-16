const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Company = require('../models/Company');
const User = require('../models/User');
const { asyncHandler, requireAuth, requireRole } = require('../middleware/auth');
const {
  publicUser,
  validateCompanyName,
  validateCompanyAdminUpdate,
  validatePerson,
} = require('../utils/validators');
const { ensureCompanyRoles } = require('../utils/companyRoles');
const { ensureCompanyGrades } = require('../utils/companyGrades');

const router = express.Router();

router.use(requireAuth, requireRole('super_admin'));

function publicCompany(company, employeeCount = 0) {
  return {
    id: String(company._id),
    name: company.name,
    createdAt: company.createdAt,
    employeeCount,
    admin: company.admin
      ? {
        id: String(company.admin._id || company.admin),
        name: company.admin.name || '',
        email: company.admin.email || '',
      }
      : null,
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const companies = await Company.find().populate('admin', 'name email').sort({ createdAt: -1 });
  const counts = await User.aggregate([
    { $match: { role: 'employee' } },
    { $group: { _id: '$company', count: { $sum: 1 } } },
  ]);
  const countByCompany = new Map(counts.map((row) => [String(row._id), row.count]));

  res.json({
    success: true,
    companies: companies.map((company) => ({
      id: String(company._id),
      name: company.name,
      createdAt: company.createdAt,
      employeeCount: countByCompany.get(String(company._id)) || 0,
      admin: company.admin
        ? {
          id: String(company.admin._id),
          name: company.admin.name,
          email: company.admin.email,
        }
        : null,
    })),
  });
}));

router.post('/', asyncHandler(async (req, res) => {
  const companyName = validateCompanyName(req.body.name);
  if (companyName.error) {
    return res.status(400).json({ success: false, message: companyName.error });
  }

  const person = validatePerson({
    name: req.body.adminName,
    email: req.body.email,
    password: req.body.password,
  });
  if (person.error) {
    return res.status(400).json({ success: false, message: person.error });
  }

  const existing = await User.findOne({ email: person.value.email });
  if (existing) {
    return res.status(409).json({ success: false, message: 'That email is already in use' });
  }

  const passwordHash = await bcrypt.hash(person.value.password, 10);
  let admin = null;
  let company = null;

  try {
    admin = await User.create({
      name: person.value.name,
      email: person.value.email,
      passwordHash,
      role: 'company',
    });
    company = await Company.create({ name: companyName.value, admin: admin._id });
    admin.company = company._id;
    await admin.save();
    await ensureCompanyRoles(company._id);
    await ensureCompanyGrades(company._id);
  } catch (err) {
    if (company) await Company.deleteOne({ _id: company._id });
    if (admin) await User.deleteOne({ _id: admin._id });
    throw err;
  }

  return res.status(201).json({
    success: true,
    company: publicCompany({ ...company.toObject(), admin }, 0),
  });
}));

/** PATCH /api/companies/:id — edit company name and company-admin login details. */
router.patch('/:id', asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Company not found' });
  }

  const company = await Company.findById(req.params.id).populate('admin', 'name email');
  if (!company) {
    return res.status(404).json({ success: false, message: 'Company not found' });
  }

  const companyName = validateCompanyName(req.body.name);
  if (companyName.error) {
    return res.status(400).json({ success: false, message: companyName.error });
  }

  const adminUpdate = validateCompanyAdminUpdate({
    name: req.body.adminName,
    email: req.body.email,
    password: req.body.password,
  });
  if (adminUpdate.error) {
    return res.status(400).json({ success: false, message: adminUpdate.error });
  }

  const admin = await User.findOne({ _id: company.admin?._id || company.admin, role: 'company' });
  if (!admin) {
    return res.status(404).json({ success: false, message: 'Company admin account not found' });
  }

  // Keep emails unique across users
  if (adminUpdate.value.email !== admin.email) {
    const taken = await User.findOne({
      email: adminUpdate.value.email,
      _id: { $ne: admin._id },
    });
    if (taken) {
      return res.status(409).json({ success: false, message: 'That email is already in use' });
    }
  }

  company.name = companyName.value;
  await company.save();

  admin.name = adminUpdate.value.name;
  admin.email = adminUpdate.value.email;
  if (adminUpdate.value.password) {
    admin.passwordHash = await bcrypt.hash(adminUpdate.value.password, 10);
  }
  await admin.save();

  const employeeCount = await User.countDocuments({
    company: company._id,
    role: { $in: ['employee', 'hod', 'hr', 'finance'] },
  });

  return res.json({
    success: true,
    company: publicCompany({ ...company.toObject(), admin }, employeeCount),
  });
}));

module.exports = router;
