const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { asyncHandler, requireAuth } = require('../middleware/auth');
const { cleanText, publicUser } = require('../utils/validators');

const router = express.Router();

router.post('/login', asyncHandler(async (req, res) => {
  const email = cleanText(req.body.email).toLowerCase();
  const password = String(req.body.password ?? '');

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Email and password are required' });
  }

  const user = await User.findOne({ email })
    .select('+passwordHash')
    .populate('company', 'name')
    .populate('department', 'name')
    .populate('customRole', 'name kind active');
  const matches = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!user || !matches) {
    return res.status(401).json({ success: false, message: 'Email or password is incorrect' });
  }

  const token = jwt.sign(
    { sub: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' },
  );

  return res.json({ success: true, token, user: publicUser(user) });
}));

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

module.exports = router;
