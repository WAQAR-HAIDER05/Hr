const mongoose = require('mongoose');

/**
 * Company-defined staff role.
 * `kind` drives leave/OT routing; `name` is what admins create and edit.
 */
const ROLE_KINDS = ['employee', 'hod', 'hr', 'finance'];

const roleSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    // System behaviour for approvals / navigation
    kind: {
      type: String,
      enum: ROLE_KINDS,
      required: true,
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

roleSchema.index({ company: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Role', roleSchema);
module.exports.ROLE_KINDS = ROLE_KINDS;
