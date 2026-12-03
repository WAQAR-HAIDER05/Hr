const mongoose = require('mongoose');
const { CODE_VALUES } = require('../utils/attendanceCodes');

const attendanceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: String, required: true },
    code: { type: String, enum: CODE_VALUES, required: true },
    hours: { type: Number, default: null },
    // Set when a fully approved leave writes this day
    leaveRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'LeaveRequest', default: null },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
attendanceSchema.index({ company: 1, date: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
