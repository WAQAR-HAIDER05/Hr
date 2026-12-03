/**
 * Overtime prior-approval request: employee → HOD (or auto-approve when policy gate is off).
 * Approval authorizes OT work; hour credit is applied later from actual clocked time × multiplier.
 */
const mongoose = require('mongoose');

const approvalSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['hod'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: ['approved', 'rejected'], required: true },
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const overtimeRequestSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    // Calendar day the employee wants to work overtime
    date: { type: String, required: true },
    // Planned OT hours requested (cap for later credit)
    hours: { type: Number, required: true, min: 0.25 },
    reason: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['pending_hod', 'approved', 'rejected'],
      required: true,
      index: true,
    },
    approvals: { type: [approvalSchema], default: [] },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectionReason: { type: String, default: '' },
    // Filled after clock-out when approved OT was worked
    workedHours: { type: Number, default: 0 },
    // Actual hours credited to OT bank: min(worked, planned) × overtimeMultiplier
    creditedHours: { type: Number, default: 0 },
  },
  { timestamps: true },
);

overtimeRequestSchema.index({ company: 1, status: 1, createdAt: -1 });
overtimeRequestSchema.index({ employee: 1, date: 1 });
overtimeRequestSchema.index({ employee: 1, createdAt: -1 });

module.exports = mongoose.model('OvertimeRequest', overtimeRequestSchema);
