/**
 * Backfill HR people-profile defaults for existing staff users.
 * Safe to run on every boot (idempotent updates only).
 */
const User = require('../models/User');
const { isISODate } = require('./validators');

const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];

function addDaysISO(isoDate, delta) {
  if (!isISODate(isoDate)) return null;
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(year, month - 1, day + delta);
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Assign EMP-0001… to staff who never got an employee code. */
async function backfillEmployeeCodes() {
  const companyIds = await User.distinct('company', {
    role: { $in: STAFF_ROLES },
    company: { $ne: null },
  });

  let filled = 0;
  for (const companyId of companyIds) {
    if (!companyId) continue;

    const coded = await User.find({
      company: companyId,
      role: { $in: STAFF_ROLES },
      employeeCode: { $regex: /^EMP-\d+$/i },
    }).select('employeeCode');

    let max = 0;
    for (const user of coded) {
      const n = Number(String(user.employeeCode).replace(/^EMP-/i, ''));
      if (Number.isFinite(n) && n > max) max = n;
    }

    const missing = await User.find({
      company: companyId,
      role: { $in: STAFF_ROLES },
      $or: [
        { employeeCode: { $exists: false } },
        { employeeCode: null },
        { employeeCode: '' },
      ],
    })
      .select('_id')
      .sort({ createdAt: 1 });

    for (const user of missing) {
      max += 1;
      const employeeCode = `EMP-${String(max).padStart(4, '0')}`;
      await User.updateOne({ _id: user._id }, { $set: { employeeCode } });
      filled += 1;
    }
  }

  return filled;
}

async function migrateHrProfile() {
  const staffFilter = {
    role: { $in: STAFF_ROLES },
  };

  // Split old combined employeeType into employeeType + contractType
  const legacyUnlimited = await User.updateMany(
    { ...staffFilter, employeeType: 'unlimited' },
    { $set: { employeeType: 'employee', contractType: 'unlimited' } },
  );
  const legacyLimited = await User.updateMany(
    { ...staffFilter, employeeType: 'limited' },
    { $set: { employeeType: 'employee', contractType: 'limited' } },
  );

  const missingType = await User.updateMany(
    {
      ...staffFilter,
      $or: [
        { employeeType: { $exists: false } },
        { employeeType: null },
        { employeeType: '' },
      ],
    },
    { $set: { employeeType: 'employee' } },
  );

  const missingContract = await User.updateMany(
    {
      ...staffFilter,
      $or: [
        { contractType: { $exists: false } },
        { contractType: null },
        { contractType: '' },
      ],
    },
    { $set: { contractType: 'unlimited' } },
  );

  const missingNotice = await User.updateMany(
    {
      ...staffFilter,
      $or: [
        { noticePeriodDays: { $exists: false } },
        { noticePeriodDays: null },
      ],
    },
    { $set: { noticePeriodDays: 90 } },
  );

  // Set probation end = hireDate + 90 days when hire date exists and probation is empty
  const needsProbation = await User.find({
    ...staffFilter,
    hireDate: { $type: 'string', $ne: '' },
    $or: [{ probationEndDate: null }, { probationEndDate: { $exists: false } }, { probationEndDate: '' }],
  }).select('_id hireDate');

  let probationFilled = 0;
  for (const user of needsProbation) {
    const end = addDaysISO(user.hireDate, 90);
    if (!end) continue;
    await User.updateOne({ _id: user._id }, { $set: { probationEndDate: end } });
    probationFilled += 1;
  }

  const codesFilled = await backfillEmployeeCodes();

  // Convert legacy string dependents → { name, gender, dateOfBirth, relationship }
  const withDependents = await User.find({
    ...staffFilter,
    dependents: { $elemMatch: { $type: 'string' } },
  }).select('_id dependents');

  let dependentsNormalized = 0;
  for (const user of withDependents) {
    const next = (user.dependents || []).map((item) => {
      if (typeof item === 'string') {
        const name = String(item || '').trim();
        return name
          ? { name, gender: '', dateOfBirth: null, relationship: '' }
          : null;
      }
      if (!item || typeof item !== 'object') return null;
      const name = String(item.name || '').trim();
      if (!name) return null;
      return {
        name,
        gender: item.gender === 'male' || item.gender === 'female' ? item.gender : '',
        dateOfBirth: item.dateOfBirth || null,
        relationship: [
          'son', 'daughter', 'father', 'mother', 'other',
        ].includes(item.relationship)
          ? item.relationship
          : '',
      };
    }).filter(Boolean);
    await User.updateOne({ _id: user._id }, { $set: { dependents: next } });
    dependentsNormalized += 1;
  }

  const changed = (legacyUnlimited.modifiedCount || 0)
    + (legacyLimited.modifiedCount || 0)
    + (missingType.modifiedCount || 0)
    + (missingContract.modifiedCount || 0)
    + (missingNotice.modifiedCount || 0)
    + probationFilled
    + codesFilled
    + dependentsNormalized;

  if (changed) {
    console.log(
      `HR profile migrate: typeSplit=${(legacyUnlimited.modifiedCount || 0) + (legacyLimited.modifiedCount || 0)}, employeeType=${missingType.modifiedCount || 0}, contractType=${missingContract.modifiedCount || 0}, notice=${missingNotice.modifiedCount || 0}, probationEndDate=${probationFilled}, employeeCode=${codesFilled}, dependents=${dependentsNormalized}`,
    );
  }
}

module.exports = migrateHrProfile;
