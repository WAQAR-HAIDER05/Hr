const mongoose = require('mongoose');

/**
 * Company department.
 * `head` points at the HOD user for that department (set from User management).
 */
const departmentSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    // Sub-units under this department (empty = section dropdown falls back to department name)
    sections: { type: [{ type: String, trim: true }], default: [] },
    // User id of the department HOD (role should be `hod`)
    head: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collation: { locale: 'en', strength: 2 },
  },
);

departmentSchema.index({ company: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Department', departmentSchema);
