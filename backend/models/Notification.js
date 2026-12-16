/**
 * In-app notifications (company admin portal).
 * Email delivery is deferred.
 */
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Unique per recipient + reminder fire (prevents duplicate daily sends)
    dedupeKey: { type: String, required: true },
    kind: {
      type: String,
      enum: ['notice', 'contract', 'visa', 'workPermit', 'other'],
      default: 'other',
    },
    title: { type: String, required: true, trim: true },
    body: { type: String, default: '', trim: true },
    dueDate: { type: String, default: null },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    employeeName: { type: String, default: '', trim: true },
    link: { type: String, default: '/company/notifications', trim: true },
    readAt: { type: String, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ recipient: 1, createdAt: -1 });
notificationSchema.index({ company: 1, recipient: 1, dedupeKey: 1 }, { unique: true });

module.exports = mongoose.model('Notification', notificationSchema);
