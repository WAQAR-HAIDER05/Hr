/**
 * Leave request with an ordered approval chain (any staff roles).
 * Attachments store original name + relative disk path under uploads/.
 */
const mongoose = require('mongoose');

const attachmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    size: { type: Number, default: 0 },
    type: { type: String, default: '' },
    // Relative to backend/uploads, e.g. leave/{companyId}/{leaveId}/file.pdf
    path: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const chainStepSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: '' },
    roleKind: { type: String, default: 'employee' },
    roleLabel: { type: String, default: 'Approver' },
    step: { type: Number, default: 0 },
  },
  { _id: false },
);

const approvalSchema = new mongoose.Schema(
  {
    // Free-text label (HOD, Manager, HR, …) — not limited to fixed kinds
    role: { type: String, required: true, trim: true },
    step: { type: Number, default: 0 },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decision: { type: String, enum: ['approved', 'rejected', 'returned'], required: true },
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
      // Amra request set: V U S M PF OVL E PT
      enum: ['V', 'U', 'S', 'M', 'PF', 'OVL', 'E', 'PT'],
      required: true,
    },
    startDate: { type: String, required: true },
    endDate: { type: String, required: true },
    days: { type: [String], default: [] }, // working-day ISO dates covered
    dayCount: { type: Number, default: 0 },
    reason: { type: String, default: '', trim: true },
    status: {
      type: String,
      // `pending` = flexible chain; pending_* kept for older requests; returned = sent back to employee
      enum: ['pending', 'pending_hod', 'pending_hr', 'pending_finance', 'approved', 'rejected', 'returned'],
      required: true,
      index: true,
    },
    // Snapshot of approvers at submit time
    chain: { type: [chainStepSchema], default: [] },
    pendingStep: { type: Number, default: 0 },
    pendingApprover: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // True when request would push used leave past entitlement
    exceedsBalance: { type: Boolean, default: false },
    attachments: { type: [attachmentSchema], default: [] },
    approvals: { type: [approvalSchema], default: [] },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    rejectionReason: { type: String, default: '' },
    returnReason: { type: String, default: '' },
    returnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    returnedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

leaveRequestSchema.index({ company: 1, status: 1, createdAt: -1 });
leaveRequestSchema.index({ company: 1, pendingApprover: 1, status: 1 });
leaveRequestSchema.index({ employee: 1, createdAt: -1 });

module.exports = mongoose.model('LeaveRequest', leaveRequestSchema);
