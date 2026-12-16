/**
 * In-app notifications for company admin portal.
 */
const express = require('express');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { todayISO } = require('../utils/validators');
const {
  publicNotification,
  syncCompanyAdminNotifications,
} = require('../utils/inAppNotifications');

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

/** GET /api/notifications — sync due-today reminders, then list inbox. */
router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const sync = await syncCompanyAdminNotifications(companyId);

  const items = await Notification.find({
    company: companyId,
    recipient: req.user._id,
  })
    .sort({ createdAt: -1 })
    .limit(100);

  const unreadCount = await Notification.countDocuments({
    company: companyId,
    recipient: req.user._id,
    readAt: null,
  });

  return res.json({
    success: true,
    asOf: todayISO(),
    sync,
    unreadCount,
    notifications: items.map(publicNotification),
  });
}));

/** GET /api/notifications/unread-count */
router.get('/unread-count', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  await syncCompanyAdminNotifications(companyId);

  const unreadCount = await Notification.countDocuments({
    company: companyId,
    recipient: req.user._id,
    readAt: null,
  });

  return res.json({ success: true, unreadCount });
}));

/** POST /api/notifications/read-all */
router.post('/read-all', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const today = todayISO();
  const result = await Notification.updateMany(
    {
      company: companyId,
      recipient: req.user._id,
      readAt: null,
    },
    { $set: { readAt: today } },
  );

  return res.json({
    success: true,
    updated: result.modifiedCount || 0,
  });
}));

/** POST /api/notifications/:id/read */
router.post('/:id/read', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'Notification not found' });
  }

  const item = await Notification.findOne({
    _id: req.params.id,
    company: companyId,
    recipient: req.user._id,
  });
  if (!item) {
    return res.status(404).json({ success: false, message: 'Notification not found' });
  }

  if (!item.readAt) {
    item.readAt = todayISO();
    await item.save();
  }

  return res.json({ success: true, notification: publicNotification(item) });
}));

module.exports = router;
