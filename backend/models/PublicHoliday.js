const mongoose = require('mongoose');

const publicHolidaySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    date: { type: String, required: true },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

publicHolidaySchema.index({ company: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('PublicHoliday', publicHolidaySchema);
