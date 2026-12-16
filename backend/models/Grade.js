const mongoose = require('mongoose');

/**
 * Company job designation / hierarchy level (separate from System Access roles).
 * `level` is the numeric grade (1 = Staff … 8 = General Manager by default).
 */
const gradeSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    level: { type: Number, required: true, min: 1, max: 99 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

gradeSchema.index({ company: 1, name: 1 }, { unique: true });
gradeSchema.index({ company: 1, level: 1 }, { unique: true });

module.exports = mongoose.model('Grade', gradeSchema);
