/**
 * Income tax preview API — calculation only (no payroll withholding).
 */
const express = require('express');
const { asyncHandler, requireAuth, requireRole } = require('../middleware/auth');
const { calculateIncomeTax, listTaxPolicies, getTaxPolicy } = require('../utils/incomeTax');

const router = express.Router();

router.use(requireAuth, requireRole('company'));

router.get('/policies', asyncHandler(async (_req, res) => {
  return res.json({
    success: true,
    policies: listTaxPolicies(),
    activePreviewPolicy: getTaxPolicy('2026-12').key,
    productionDeductionsEnabled: false,
  });
}));

router.post('/preview', asyncHandler(async (req, res) => {
  const result = calculateIncomeTax(req.body || {});
  if (result.error) {
    return res.status(400).json({ success: false, message: result.error });
  }
  return res.json({
    success: true,
    calculation: result.value,
    productionDeductionsEnabled: false,
  });
}));

module.exports = router;
