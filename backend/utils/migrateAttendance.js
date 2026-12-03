const Attendance = require('../models/Attendance');

async function migrateAttendanceCodes() {
  const collection = Attendance.collection;
  const present = await collection.updateMany(
    { status: { $in: ['present', 'late'] } },
    { $set: { code: 'P' }, $unset: { status: '' } },
  );
  const absent = await collection.updateMany(
    { status: 'absent' },
    { $set: { code: 'U' }, $unset: { status: '' } },
  );
  const changed = (present.modifiedCount || 0) + (absent.modifiedCount || 0);
  if (changed > 0) {
    console.log(`Attendance codes migrated: ${changed}`);
  }
}

module.exports = migrateAttendanceCodes;
