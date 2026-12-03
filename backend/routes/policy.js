const express = require('express');
const Company = require('../models/Company');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { normalizePolicy, policyOf } = require('../utils/leavePolicy');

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

router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const company = await Company.findById(companyId);
  if (!company) {
    return res.status(404).json({ success: false, message: 'Company not found' });
  }

  return res.json({ success: true, policy: policyOf(company) });
}));

router.put('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const normalized = normalizePolicy(req.body);
  if (normalized.error) {
    return res.status(400).json({ success: false, message: normalized.error });
  }

  const company = await Company.findByIdAndUpdate(
    companyId,
    { policy: normalized.value },
    { new: true },
  );
  if (!company) {
    return res.status(404).json({ success: false, message: 'Company not found' });
  }

  return res.json({ success: true, policy: policyOf(company) });
}));

module.exports = router;
