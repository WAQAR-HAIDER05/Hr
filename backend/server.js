require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const seedSuperAdmin = require('./utils/seedSuperAdmin');
const migrateAttendanceCodes = require('./utils/migrateAttendance');
const authRoutes = require('./routes/auth');
const companyRoutes = require('./routes/companies');
const employeeRoutes = require('./routes/employees');
const departmentRoutes = require('./routes/departments');
const attendanceRoutes = require('./routes/attendance');
const timeclockRoutes = require('./routes/timeclock');
const policyRoutes = require('./routes/policy');
// Company admin: assign company-created roles
const usersRoutes = require('./routes/users');
// Company admin: create / edit / delete named roles
const rolesRoutes = require('./routes/roles');
const gradesRoutes = require('./routes/grades');
// Leave requests: employee → HOD → HR → finance (attachments saved under uploads/)
const leaveRoutes = require('./routes/leaves');
// Overtime requests: employee → HOD (or auto-approve); credit from clocked hours later
const overtimeRoutes = require('./routes/overtime');
const hrRoutes = require('./routes/hr');
const migrateHrProfile = require('./utils/migrateHrProfile');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL, credentials: true }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'New HR API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/companies', companyRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/timeclock', timeclockRoutes);
app.use('/api/company/policy', policyRoutes);
app.use('/api/users', usersRoutes); // User management (role assignment)
app.use('/api/roles', rolesRoutes); // Company role catalog
app.use('/api/grades', gradesRoutes); // Job designation / hierarchy grades
app.use('/api/leaves', leaveRoutes);
app.use('/api/overtime', overtimeRoutes);
app.use('/api/reports', require('./routes/reports'));
app.use('/api/hr', hrRoutes);
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/income-tax', require('./routes/incomeTax'));


app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.code === 11000) {
    return res.status(409).json({ success: false, message: 'That email is already in use' });
  }
  if (err && err.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'That record could not be found' });
  }
  if (err && err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'Each file must be 8 MB or smaller' });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({ success: false, message: 'You can attach up to 5 files' });
    }
    return res.status(400).json({ success: false, message: err.message || 'Upload failed' });
  }
  if (err && /Only PDF or image files are allowed/i.test(err.message || '')) {
    return res.status(400).json({ success: false, message: err.message });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Something went wrong' });
});

const PORT = process.env.PORT || 5055;

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing from the environment');
  process.exit(1);
}

connectDB()
  .then(async () => {
    await seedSuperAdmin();
    await migrateAttendanceCodes();
    await migrateHrProfile();
    const server = app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    server.on('error', (err) => {
      console.error(`Failed to listen on port ${PORT}: ${err.message}`);
      process.exit(1);
    });
  })
  .catch((err) => {
    console.error(`MongoDB connection failed: ${err.message}`);
    process.exit(1);
  });
