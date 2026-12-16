/**
 * Sync due-today HR reminders into in-app notifications for company admins.
 * Channel lock: in-app only on admin portal (no email yet).
 */
const Notification = require('../models/Notification');
const User = require('../models/User');
const { todayISO } = require('./validators');
const { buildNotificationSchedule } = require('./hrReminders');

const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];

function publicPerson(user) {
  return {
    id: String(user._id),
    name: user.name,
    jobTitle: user.jobTitle || '',
    department: user.department && user.department._id
      ? { id: String(user.department._id), name: user.department.name || '' }
      : null,
  };
}

function bodyFor(item) {
  const bits = [
    item.milestone,
    item.eventLabel && item.eventDate ? `${item.eventLabel}: ${item.eventDate}` : null,
    item.recipients ? `Recipients (planned): ${item.recipients}` : null,
  ].filter(Boolean);
  return bits.join(' · ');
}

/**
 * Create missing in-app notifications for company-role users for reminders due today.
 */
async function syncCompanyAdminNotifications(companyId) {
  const today = todayISO();

  const staff = await User.find({
    company: companyId,
    role: { $in: STAFF_ROLES },
  })
    .select('name jobTitle department employeeType contractType contractEndDate resignedAt noticeStartDate noticePeriodDays visaExpiryDate workPermitExpiryDate contractRenewalDecision')
    .populate('department', 'name')
    .sort({ name: 1 });

  const schedule = buildNotificationSchedule(staff, today, publicPerson);
  const dueToday = (schedule.items || []).filter((item) => item.status === 'due_today');

  const admins = await User.find({ company: companyId, role: 'company' }).select('_id');
  if (!admins.length || !dueToday.length) {
    return { created: 0, dueToday: dueToday.length, admins: admins.length, asOf: today };
  }

  let created = 0;
  for (const admin of admins) {
    for (const item of dueToday) {
      const dedupeKey = `${item.id}:${item.dueDate}`;
      try {
        await Notification.create({
          company: companyId,
          recipient: admin._id,
          dedupeKey,
          kind: item.kind || 'other',
          title: `${item.person?.name || 'Employee'} · ${item.title}`,
          body: bodyFor(item),
          dueDate: item.dueDate,
          employee: item.person?.id || null,
          employeeName: item.person?.name || '',
          link: '/company/notifications',
          readAt: null,
        });
        created += 1;
      } catch (err) {
        if (err?.code !== 11000) throw err;
      }
    }
  }

  return {
    created,
    dueToday: dueToday.length,
    admins: admins.length,
    asOf: today,
  };
}

function publicNotification(doc) {
  return {
    id: String(doc._id),
    kind: doc.kind,
    title: doc.title,
    body: doc.body || '',
    dueDate: doc.dueDate || null,
    employeeId: doc.employee ? String(doc.employee) : null,
    employeeName: doc.employeeName || '',
    link: doc.link || '/company/notifications',
    read: Boolean(doc.readAt),
    readAt: doc.readAt || null,
    createdAt: doc.createdAt || null,
  };
}

module.exports = {
  syncCompanyAdminNotifications,
  publicNotification,
};
