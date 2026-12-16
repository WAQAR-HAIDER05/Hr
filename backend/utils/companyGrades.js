const Grade = require('../models/Grade');

/** Default 8-tier hierarchy from Dec 9 / client video. */
const DEFAULT_GRADES = [
  { level: 1, name: 'Staff' },
  { level: 2, name: 'Team Leader' },
  { level: 3, name: 'Supervisor' },
  { level: 4, name: 'Assistant Manager' },
  { level: 5, name: 'Manager' },
  { level: 6, name: 'Head of Department' },
  { level: 7, name: 'Executive Committee Member' },
  { level: 8, name: 'General Manager' },
];

function publicGrade(grade) {
  if (!grade) return null;
  return {
    id: String(grade._id),
    name: grade.name,
    level: grade.level,
    active: grade.active !== false,
  };
}

/** Seed default grades for a company when none exist (idempotent). */
async function ensureCompanyGrades(companyId) {
  const existing = await Grade.find({ company: companyId });
  if (existing.length > 0) {
    return { grades: existing, created: [] };
  }

  const created = [];
  for (const preset of DEFAULT_GRADES) {
    const grade = await Grade.create({
      company: companyId,
      name: preset.name,
      level: preset.level,
      active: true,
    });
    created.push(grade);
  }

  return { grades: created, created };
}

module.exports = {
  DEFAULT_GRADES,
  publicGrade,
  ensureCompanyGrades,
};
