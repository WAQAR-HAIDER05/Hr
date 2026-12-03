/**
 * OT hour bank: earned from approved worked OT × policy multiplier; spent by OVL day marks.
 * One OVL attendance day consumes OVL_HOURS_PER_DAY from the bank.
 */
const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const OvertimeRequest = require('../models/OvertimeRequest');

/** Hours deducted from the OT bank for each OVL day on the sheet. */
const OVL_HOURS_PER_DAY = 8;

function round2(value) {
  return Math.round(value * 100) / 100;
}

function asObjectId(value) {
  if (value instanceof mongoose.Types.ObjectId) return value;
  return new mongoose.Types.ObjectId(String(value));
}

/** Sum credited OT hours for an employee (from approved requests that were worked). */
async function earnedOtHours(employeeId) {
  const rows = await OvertimeRequest.aggregate([
    {
      $match: {
        employee: asObjectId(employeeId),
        status: 'approved',
        creditedHours: { $gt: 0 },
      },
    },
    { $group: { _id: null, total: { $sum: '$creditedHours' } } },
  ]);
  return round2(rows[0]?.total || 0);
}

/** Count OVL days; optionally ignore one attendance id when re-marking the same cell. */
async function usedOtHours(employeeId, { excludeAttendanceId = null } = {}) {
  const match = { employee: asObjectId(employeeId), code: 'OVL' };
  if (excludeAttendanceId) match._id = { $ne: excludeAttendanceId };
  const count = await Attendance.countDocuments(match);
  return round2(count * OVL_HOURS_PER_DAY);
}

/** Available OT hours = earned − used by OVL. */
async function otHourBalance(employeeId, options = {}) {
  const earned = await earnedOtHours(employeeId);
  const used = await usedOtHours(employeeId, options);
  return {
    otHoursEarned: earned,
    otHoursUsed: used,
    otHoursAvailable: round2(earned - used),
    ovlHoursPerDay: OVL_HOURS_PER_DAY,
  };
}

/**
 * After clock-out, credit OT bank for an approved request on that date.
 * Credits min(workedHours, plannedHours) × overtimeMultiplier (updates if hours grow).
 */
async function creditOtFromWork(employeeId, date, workedHours, overtimeMultiplier) {
  const request = await OvertimeRequest.findOne({
    employee: employeeId,
    date,
    status: 'approved',
  });
  if (!request) return null;

  const eligible = Math.min(Number(workedHours) || 0, Number(request.hours) || 0);
  if (eligible <= 0) return request;

  const multiplier = Number(overtimeMultiplier);
  const credit = round2(eligible * (Number.isFinite(multiplier) ? multiplier : 1.25));
  request.workedHours = round2(Number(workedHours) || 0);
  // Never reduce credit if they already earned more from an earlier longer session
  if (credit > (request.creditedHours || 0)) {
    request.creditedHours = credit;
  }
  await request.save();
  return request;
}

module.exports = {
  OVL_HOURS_PER_DAY,
  round2,
  earnedOtHours,
  usedOtHours,
  otHourBalance,
  creditOtFromWork,
};
