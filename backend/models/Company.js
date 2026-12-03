const mongoose = require('mongoose');
const { DEFAULT_POLICY } = require('../utils/leavePolicy');

const policySchema = new mongoose.Schema(
  {
    annualLeaveUnder5Years: { type: Number, default: DEFAULT_POLICY.annualLeaveUnder5Years, min: 0 },
    annualLeaveFrom5Years: { type: Number, default: DEFAULT_POLICY.annualLeaveFrom5Years, min: 0 },
    sickLeaveDays: { type: Number, default: DEFAULT_POLICY.sickLeaveDays, min: 0 },
    sickLeaveExtraDays: { type: Number, default: DEFAULT_POLICY.sickLeaveExtraDays, min: 0 },
    maternityLeaveDays: { type: Number, default: DEFAULT_POLICY.maternityLeaveDays, min: 0 },
    paternityLeaveDays: { type: Number, default: DEFAULT_POLICY.paternityLeaveDays, min: 0 },
    overtimeMultiplier: { type: Number, default: DEFAULT_POLICY.overtimeMultiplier, min: 0 },
    overtimeRequiresHodApproval: { type: Boolean, default: DEFAULT_POLICY.overtimeRequiresHodApproval },
    publicHolidayWorkMultiplier: { type: Number, default: DEFAULT_POLICY.publicHolidayWorkMultiplier, min: 0 },
  },
  { _id: false },
);

const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    weekendDays: { type: [Number], default: () => [0, 6] },
    policy: { type: policySchema, default: () => ({ ...DEFAULT_POLICY }) },
  },
  { timestamps: true },
);

module.exports = mongoose.model('Company', companySchema);
