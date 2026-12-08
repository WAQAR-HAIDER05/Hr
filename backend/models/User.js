const mongoose = require('mongoose');

/**
 * App user account.
 * Roles used for leave approvals later:
 * - employee: day-to-day staff (clock in, request leave)
 * - hod: department head (first leave/OT approval)
 * - hr: HR manager (second approval)
 * - finance: finance manager (final approval)
 * - company: company admin (team, policy, user management)
 * - super_admin: platform admin (register companies)
 */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['super_admin', 'company', 'employee', 'hod', 'hr', 'finance'],
      required: true,
    },
    // Company-created role definition (name shown in UI); `role` stays the system kind
    customRole: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: null },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    jobTitle: { type: String, trim: true, default: '' },
    // Used by leave policy (maternity / paternity) — required on create/update
    gender: {
      type: String,
      enum: ['female', 'male', ''],
      default: '',
      required: true,
    },
    // Used by leave policy (14 vs 21 annual days by years of service)
    hireDate: { type: String, default: null },
    // Optional daily cost used for leave-balance financial value in reports
    dailyLeaveCost: { type: Number, default: 0, min: 0 },
    // Company-admin grants (extras beyond role defaults)
    canAccessDashboard: { type: Boolean, default: false },
    canAccessReports: { type: Boolean, default: false },
    // Ordered leave approvers (any staff: Manager, HOD, HR, …). Empty = not configured yet.
    leaveApprovalChain: {
      type: [
        {
          user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        },
      ],
      default: [],
    },
    // Legacy fixed stages — still read when leaveApprovalChain is empty
    leaveApprovers: {
      hod: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      hr: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      finance: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model('User', userSchema);
