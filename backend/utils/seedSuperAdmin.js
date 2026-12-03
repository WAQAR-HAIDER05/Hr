const bcrypt = require('bcryptjs');
const User = require('../models/User');

async function seedSuperAdmin() {
  const existing = await User.findOne({ role: 'super_admin' });
  if (existing) return existing;

  const email = String(process.env.SUPER_ADMIN_EMAIL || 'admin@newhr.local').trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || 'Admin@12345';
  const passwordHash = await bcrypt.hash(password, 10);

  const admin = await User.create({
    name: 'Super Admin',
    email,
    passwordHash,
    role: 'super_admin',
  });

  console.log(`Super admin ready: ${email}`);
  return admin;
}

module.exports = seedSuperAdmin;
