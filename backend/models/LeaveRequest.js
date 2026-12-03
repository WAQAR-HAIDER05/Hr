/**
 * Leave request flowing employee → HOD → HR → finance.
 * Attachments are dummy metadata only (name/size/type) — no server file storage.
 */
const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    size: { type: Number, default: 0 },
    type: { type: String, default: '' },
  },
  { _id: false },
);

const approvalSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['hod', 'hr', 'finance'], required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: ['approved', 'rejected'], required: true },
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const leaveRequestSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    // Attendance code this leave writes on final approval
    type: {
      type: String,
      // I = work injury (client leave symbol; does not consume annual/sick balance)
      enum: ['V', 'S', 'M', 'PF', 'U', 'E', 'I'],
      required: true,
    },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    days: { type: [String], default: [] }, // working-day ISO dates covered
    dayCount: { type: Number, default: 0 },
    reason: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['pending_hod', 'pending_hr', 'pending_finance', 'approved', 'rejected'],
      required: true,
      index: true,
    },
    // True when request would push used leave past entitlement
    exceedsBalance: { type: Boolean, default: false },
    attachments: { type: [attachmentSchema], default: [] },
    approvals: { type: [approvalSchema], default: [] },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectionReason: { type: String, default: '' },
  },
  { timestamps: true },
);

leaveRequestSchema.index({ company: 1, status: 1, createdAt: -1 });
leaveRequestSchema.index({ employee: 1, createdAt: -1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
