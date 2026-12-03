const mongoose = require('mongoose');

const timePunchSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true },
    clockIn: { type: Date, required: true },
    clockOut: { type: Date, default: null },
  },
  { timestamps: true },
);

timePunchSchema.index({ employee: 1, date: 1 });
timePunchSchema.index(
  { employee: 1 },
  { unique: true, partialFilterExpression: { clockOut: null } },
);

module.exports = mongoose.model('TimePunch', timePunchSchema);
