/**
 * Used attendance days + open leave-request days for one leave type.
 */
const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');

const OPEN_LEAVE_STATUSES = ['pending', 'pending_hod', 'pending_hr', 'pending_finance'];

async function usedAndPendingDays(employeeId, type, excludeRequestId = null) {
  const employeeObjectId = mongoose.isValidObjectId(employeeId)
    ? new mongoose.Types.ObjectId(String(employeeId))
    : employeeId;

  const used = await Attendance.countDocuments({
    employee: employeeObjectId,
    code: type,
  });

  const pendingMatch = {
    employee: employeeObjectId,
    type,
    status: { $in: OPEN_LEAVE_STATUSES },
  };
  if (excludeRequestId) pendingMatch._id = { $ne: excludeRequestId };

  const pendingRows = await LeaveRequest.find(pendingMatch).select('dayCount days');
  const pending = pendingRows.reduce((sum, row) => {
    const count = Number(row.dayCount);
    if (Number.isFinite(count) && count > 0) return sum + count;
    return sum + (Array.isArray(row.days) ? row.days.length : 0);
  }, 0);

  return { used, pending, committed: used + pending };
}

module.exports = {
  OPEN_LEAVE_STATUSES,
  usedAndPendingDays,
};
