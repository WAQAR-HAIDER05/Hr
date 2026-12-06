const jwt = require('jsonwebtoken');
const User = require('../models/User');

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    return res.status(401).json({ success: false, message: 'Sign in required' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub)
      .populate('company', 'name')
      .populate('department', 'name')
      .populate('customRole', 'name kind active');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Sign in required' });
    }
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ success: false, message: 'Sign in required' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'You do not have access to this' });
    }
    return next();
  };
}

function companyIdOf(user) {
  if (!user.company) return null;
  return user.company._id || user.company;
}

module.exports = { asyncHandler, requireAuth, requireRole, companyIdOf };
