const Role = require('../models/Role');
const User = require('../models/User');

/**
 * System Access roles from client meeting.
 * `kind` drives leave/OT routing until the permission matrix is configured.
 * HR Admin + HR Manager both map to `hr` (company still allows one active hr user today).
 */
const DEFAULT_ROLES = [
  { name: 'Employee', kind: 'employee' },
  { name: 'Department Admin', kind: 'employee' },
  { name: 'Head of Department', kind: 'hod' },
  { name: 'HR Admin', kind: 'hr' },
  { name: 'HR Manager', kind: 'hr' },
  { name: 'Pay Master', kind: 'employee' },
  { name: 'Finance Manager', kind: 'finance' },
  { name: 'PRO Access', kind: 'employee' },
];

const KIND_META = [
  {
    value: 'employee',
    label: 'Staff',
    unique: null,
    requiresDepartment: false,
  },
  {
    value: 'hod',
    label: 'Department head',
    unique: 'department',
    requiresDepartment: true,
  },
  {
    value: 'hr',
    label: 'HR approver',
    unique: 'company',
    requiresDepartment: false,
  },
  {
    value: 'finance',
    label: 'Finance approver',
    unique: 'company',
    requiresDepartment: false,
  },
];

/** Org hierarchy for lists/dropdowns — employee always last. */
const KIND_RANK = {
  finance: 0,
  hr: 1,
  hod: 2,
  employee: 9,
};

function kindRank(kind) {
  if (Object.prototype.hasOwnProperty.call(KIND_RANK, kind)) return KIND_RANK[kind];
  return 5;
}

function sortByKindHierarchy(a, b, nameOf = (item) => item?.name || '') {
  const rankA = kindRank(a?.kind || a?.role);
  const rankB = kindRank(b?.kind || b?.role);
  if (rankA !== rankB) return rankA - rankB;
  return String(nameOf(a)).localeCompare(String(nameOf(b)));
}

/**
 * Infer leave/OT routing from the role name so admins never pick a "type".
 * e.g. "HOD" → hod, "HR manager" → hr, "PRO Access" → employee
 */
function inferKindFromName(name) {
  const cleaned = String(name || '').trim().toLowerCase();
  if (!cleaned) return 'employee';
  if (/\bhod\b|head of department|department head/.test(cleaned)) return 'hod';
  if (/\bhr\b|human resources?/.test(cleaned)) return 'hr';
  if (/\bfinance\b/.test(cleaned)) return 'finance';
  // Department Admin, Pay Master, PRO → staff kind until permission matrix lands
  return 'employee';
}

function publicRole(role) {
  if (!role) return null;
  const meta = KIND_META.find((item) => item.value === role.kind);
  return {
    id: String(role._id),
    name: role.name,
    kind: role.kind,
    active: role.active !== false,
    unique: meta?.unique || null,
    requiresDepartment: Boolean(meta?.requiresDepartment),
  };
}

/** Ensure all System Access presets exist (idempotent; adds any missing by name). */
async function ensureCompanyRoles(companyId) {
  const existing = await Role.find({ company: companyId });
  const byName = new Map(
    existing.map((role) => [String(role.name || '').trim().toLowerCase(), role]),
  );

  const created = [];
  for (const preset of DEFAULT_ROLES) {
    const key = preset.name.toLowerCase();
    if (byName.has(key)) continue;
    const role = await Role.create({
      company: companyId,
      name: preset.name,
      kind: preset.kind,
      active: true,
    });
    created.push(role);
    byName.set(key, role);
  }

  const roles = await Role.find({ company: companyId });
  return { roles, created };
}

/** Default Employee role for new hires. */
async function defaultEmployeeRole(companyId) {
  await ensureCompanyRoles(companyId);
  const byKind = await Role.findOne({ company: companyId, kind: 'employee', active: true }).sort({ createdAt: 1 });
  if (byKind) return byKind;
  return Role.findOne({ company: companyId, active: true }).sort({ createdAt: 1 });
}

/** Attach customRole for users still on bare kind strings. */
async function backfillUserCustomRoles(companyId) {
  await ensureCompanyRoles(companyId);
  const roles = await Role.find({ company: companyId, active: true });
  const byKind = new Map();
  for (const role of roles) {
    if (!byKind.has(role.kind)) byKind.set(role.kind, role);
  }

  const users = await User.find({
    company: companyId,
    role: { $in: ['employee', 'hod', 'hr', 'finance'] },
    $or: [{ customRole: null }, { customRole: { $exists: false } }],
  });

  for (const user of users) {
    const match = byKind.get(user.role);
    if (!match) continue;
    user.customRole = match._id;
    await user.save();
  }
}

module.exports = {
  DEFAULT_ROLES,
  KIND_META,
  KIND_RANK,
  kindRank,
  sortByKindHierarchy,
  inferKindFromName,
  publicRole,
  ensureCompanyRoles,
  defaultEmployeeRole,
  backfillUserCustomRoles,
};
