/**
 * HR notification schedule (prototype-style preview + video-meeting offsets):
 * - Notice: day 45 and day 80 of fixed 90-day notice
 * - Limited contracts: 45 / 40 / 30 days before end
 * - Expat visa / work permit: 1 month and 15 days before expiry
 *
 * Preview only — no email/SMS is sent yet. Recipients are informational labels.
 */
const { isISODate } = require('./validators');

const NOTICE_PERIOD_DAYS = 90;
const NOTICE_REMINDER_DAYS = [45, 80];
const CONTRACT_REMINDER_DAYS_BEFORE = [45, 40, 30];
const DOC_REMINDER_DAYS_BEFORE = [15];
const DOC_REMINDER_MONTHS_BEFORE = 1;

const RECIPIENTS = {
  notice: 'HR Admin, HR Manager, Department Admin, HOD',
  contract: 'Department Admin, HR Admin, HOD, HR Manager',
  visa: 'HR, HR Manager, PRO',
  workPermit: 'HR, HR Manager, PRO',
};

function addDaysISO(isoDate, delta) {
  if (!isISODate(isoDate)) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day + delta);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function addMonthsISO(isoDate, deltaMonths) {
  if (!isISODate(isoDate)) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1 + deltaMonths, 1);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, last));
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

function daysBetweenISO(fromISO, toISO) {
  if (!isISODate(fromISO) || !isISODate(toISO)) return null;
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  const from = Date.UTC(fy, fm - 1, fd);
  const to = Date.UTC(ty, tm - 1, td);
  return Math.round((to - from) / 86400000);
}

function noticeEndDate(noticeStartDate, noticePeriodDays = NOTICE_PERIOD_DAYS) {
  if (!isISODate(noticeStartDate)) return null;
  const days = Number(noticePeriodDays) > 0 ? Number(noticePeriodDays) : NOTICE_PERIOD_DAYS;
  return addDaysISO(noticeStartDate, days);
}

function isOnNotice(user, today) {
  if (!isISODate(user.noticeStartDate) || !isISODate(today)) return false;
  const end = noticeEndDate(user.noticeStartDate, user.noticePeriodDays || NOTICE_PERIOD_DAYS);
  if (!end) return false;
  return user.noticeStartDate <= today && today <= end;
}

function isLimitedContract(user) {
  const contract = user.contractType
    || (user.employeeType === 'limited' ? 'limited' : 'unlimited');
  return contract === 'limited' && isISODate(user.contractEndDate);
}

function isExpat(user) {
  return user.employeeType === 'expat';
}

function statusFor(dueDate, today) {
  if (!isISODate(dueDate) || !isISODate(today)) return 'upcoming';
  if (dueDate === today) return 'due_today';
  if (dueDate < today) return 'past';
  return 'upcoming';
}

function pushRow(rows, row) {
  rows.push(row);
}

function buildNoticeReminders(user, today, publicPerson) {
  if (!isOnNotice(user, today)) return [];
  const elapsed = daysBetweenISO(user.noticeStartDate, today);
  if (elapsed == null) return [];
  const end = noticeEndDate(user.noticeStartDate, user.noticePeriodDays || NOTICE_PERIOD_DAYS);
  const remaining = daysBetweenISO(today, end);
  return NOTICE_REMINDER_DAYS
    .filter((day) => day === elapsed)
    .map((day) => ({
      id: `${user._id}-notice-${day}`,
      kind: 'notice',
      milestoneDay: day,
      label: `Notice period · day ${day} of ${NOTICE_PERIOD_DAYS}`,
      detail: remaining == null
        ? `Notice ends ${end || '—'}`
        : `${remaining} day${remaining === 1 ? '' : 's'} left · ends ${end}`,
      dueDate: today,
      noticeStartDate: user.noticeStartDate,
      noticeEndDate: end,
      person: publicPerson(user),
    }));
}

function buildContractReminders(user, today, publicPerson) {
  if (!isLimitedContract(user) || !isISODate(today)) return [];
  if (user.resignedAt && user.resignedAt < today) return [];
  const daysUntil = daysBetweenISO(today, user.contractEndDate);
  if (daysUntil == null) return [];
  return CONTRACT_REMINDER_DAYS_BEFORE
    .filter((day) => day === daysUntil)
    .map((day) => ({
      id: `${user._id}-contract-${day}`,
      kind: 'contract',
      milestoneDay: day,
      label: `Contract expiry · ${day} days left`,
      detail: `Limited contract ends ${user.contractEndDate}`,
      dueDate: today,
      contractEndDate: user.contractEndDate,
      person: publicPerson(user),
    }));
}

function buildHrReminders(staff, today, publicPerson) {
  const notice = [];
  const contract = [];
  const onNoticePeople = [];

  for (const user of staff) {
    if (isOnNotice(user, today)) {
      onNoticePeople.push({
        ...publicPerson(user),
        noticeStartDate: user.noticeStartDate,
        noticeEndDate: noticeEndDate(user.noticeStartDate, user.noticePeriodDays || NOTICE_PERIOD_DAYS),
        noticeDay: daysBetweenISO(user.noticeStartDate, today),
      });
    }
    notice.push(...buildNoticeReminders(user, today, publicPerson));
    contract.push(...buildContractReminders(user, today, publicPerson));
  }

  onNoticePeople.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  notice.sort((a, b) => (a.person?.name || '').localeCompare(b.person?.name || ''));
  contract.sort((a, b) => (a.person?.name || '').localeCompare(b.person?.name || ''));

  return {
    noticePeriodDays: NOTICE_PERIOD_DAYS,
    noticeReminderDays: NOTICE_REMINDER_DAYS,
    contractReminderDaysBefore: CONTRACT_REMINDER_DAYS_BEFORE,
    onNotice: {
      count: onNoticePeople.length,
      people: onNoticePeople,
    },
    today: {
      notice,
      contract,
      all: [...notice, ...contract],
      count: notice.length + contract.length,
    },
  };
}

/**
 * Full prototype-style schedule: every reminder fire date for active staff.
 */
function buildNotificationSchedule(staff, today, publicPerson) {
  const rows = [];

  for (const user of staff) {
    if (user.resignedAt && isISODate(user.resignedAt) && user.resignedAt < today) continue;
    const person = publicPerson(user);

    if (isISODate(user.noticeStartDate)) {
      const end = noticeEndDate(user.noticeStartDate, user.noticePeriodDays || NOTICE_PERIOD_DAYS);
      for (const day of NOTICE_REMINDER_DAYS) {
        const dueDate = addDaysISO(user.noticeStartDate, day);
        if (!dueDate) continue;
        pushRow(rows, {
          id: `${user._id}-notice-${day}`,
          kind: 'notice',
          title: 'Notice period',
          milestone: `Day ${day} of ${NOTICE_PERIOD_DAYS}`,
          offsetLabel: `Day ${day}`,
          dueDate,
          status: statusFor(dueDate, today),
          recipients: RECIPIENTS.notice,
          eventDate: end,
          eventLabel: 'Notice ends',
          person,
          actions: [],
        });
      }
    }

    if (isLimitedContract(user)) {
      for (const day of CONTRACT_REMINDER_DAYS_BEFORE) {
        const dueDate = addDaysISO(user.contractEndDate, -day);
        if (!dueDate) continue;
        pushRow(rows, {
          id: `${user._id}-contract-${day}`,
          kind: 'contract',
          title: 'Contract expiry',
          milestone: `${day} days before end`,
          offsetLabel: `${day} days before`,
          dueDate,
          status: statusFor(dueDate, today),
          recipients: RECIPIENTS.contract,
          eventDate: user.contractEndDate,
          eventLabel: 'Contract ends',
          person,
          renewalDecision: user.contractRenewalDecision || '',
          actions: ['contract_renewal'],
        });
      }
    }

    if (isExpat(user) && isISODate(user.visaExpiryDate)) {
      const monthDue = addMonthsISO(user.visaExpiryDate, -DOC_REMINDER_MONTHS_BEFORE);
      if (monthDue) {
        pushRow(rows, {
          id: `${user._id}-visa-1m`,
          kind: 'visa',
          title: 'Visa expiry',
          milestone: '1 month before',
          offsetLabel: '1 month before',
          dueDate: monthDue,
          status: statusFor(monthDue, today),
          recipients: RECIPIENTS.visa,
          eventDate: user.visaExpiryDate,
          eventLabel: 'Visa expires',
          person,
          actions: [],
        });
      }
      for (const day of DOC_REMINDER_DAYS_BEFORE) {
        const dueDate = addDaysISO(user.visaExpiryDate, -day);
        if (!dueDate) continue;
        pushRow(rows, {
          id: `${user._id}-visa-${day}`,
          kind: 'visa',
          title: 'Visa expiry',
          milestone: `${day} days before`,
          offsetLabel: `${day} days before`,
          dueDate,
          status: statusFor(dueDate, today),
          recipients: RECIPIENTS.visa,
          eventDate: user.visaExpiryDate,
          eventLabel: 'Visa expires',
          person,
          actions: [],
        });
      }
    }

    if (isExpat(user) && isISODate(user.workPermitExpiryDate)) {
      const monthDue = addMonthsISO(user.workPermitExpiryDate, -DOC_REMINDER_MONTHS_BEFORE);
      if (monthDue) {
        pushRow(rows, {
          id: `${user._id}-permit-1m`,
          kind: 'workPermit',
          title: 'Work permit expiry',
          milestone: '1 month before',
          offsetLabel: '1 month before',
          dueDate: monthDue,
          status: statusFor(monthDue, today),
          recipients: RECIPIENTS.workPermit,
          eventDate: user.workPermitExpiryDate,
          eventLabel: 'Work permit expires',
          person,
          actions: [],
        });
      }
      for (const day of DOC_REMINDER_DAYS_BEFORE) {
        const dueDate = addDaysISO(user.workPermitExpiryDate, -day);
        if (!dueDate) continue;
        pushRow(rows, {
          id: `${user._id}-permit-${day}`,
          kind: 'workPermit',
          title: 'Work permit expiry',
          milestone: `${day} days before`,
          offsetLabel: `${day} days before`,
          dueDate,
          status: statusFor(dueDate, today),
          recipients: RECIPIENTS.workPermit,
          eventDate: user.workPermitExpiryDate,
          eventLabel: 'Work permit expires',
          person,
          actions: [],
        });
      }
    }
  }

  rows.sort((a, b) => {
    if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
    return (a.person?.name || '').localeCompare(b.person?.name || '');
  });

  const counts = {
    all: rows.length,
    upcoming: rows.filter((row) => row.status === 'upcoming').length,
    due_today: rows.filter((row) => row.status === 'due_today').length,
    past: rows.filter((row) => row.status === 'past').length,
  };

  return {
    asOf: today,
    rules: {
      noticePeriodDays: NOTICE_PERIOD_DAYS,
      noticeReminderDays: NOTICE_REMINDER_DAYS,
      contractReminderDaysBefore: CONTRACT_REMINDER_DAYS_BEFORE,
      visaWorkPermit: ['1 month before', '15 days before'],
    },
    recipients: RECIPIENTS,
    counts,
    items: rows,
  };
}

module.exports = {
  NOTICE_PERIOD_DAYS,
  NOTICE_REMINDER_DAYS,
  CONTRACT_REMINDER_DAYS_BEFORE,
  addDaysISO,
  daysBetweenISO,
  noticeEndDate,
  isOnNotice,
  buildHrReminders,
  buildNotificationSchedule,
};
