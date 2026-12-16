/**
 * Per-employee leave approval chain: ordered list of any company staff
 * (Manager, HOD, HR, finance, or other roles). At least one person required.
 * Legacy leaveApprovers.{hod,hr,finance} is still read when the new chain is empty.
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const { sortByKindHierarchy } = require('./companyRoles');

const LEGACY_STAGES = ['hod', 'hr', 'finance'];
const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];
const MAX_CHAIN = 8;

function idOf(value) {
  if (!value) return null;
  if (typeof value === 'object' && value._id) return String(value._id);
  return String(value);
}

function roleLabelOf(user) {
  if (!user) return 'Approver';
  if (user.customRole?.name) return user.customRole.name;
  if (user.role === 'hod') return 'HOD';
  if (user.role === 'hr') return 'HR manager';
  if (user.role === 'finance') return 'Finance manager';
  if (user.role === 'employee') return 'Employee';
  if (user.jobTitle) return user.jobTitle;
  return 'Approver';
}

function publicApproverPerson(user) {
  if (!user || !user._id) return null;
  const department = user.department && typeof user.department === 'object' && user.department._id
    ? { id: String(user.department._id), name: user.department.name || '' }
    : user.department
      ? { id: String(user.department), name: '' }
      : null;
  return {
    id: String(user._id),
    name: user.name || '',
    email: user.email || '',
    role: user.role || '',
    roleLabel: roleLabelOf(user),
    jobTitle: user.jobTitle || '',
    department,
    departmentName: department?.name || '',
  };
}

/** Parse API body: array of user ids (ordered). */
function parseLeaveApprovalChainBody(raw) {
  if (raw == null) return { value: [] };
  if (!Array.isArray(raw)) {
    return { error: 'Leave approvers must be a list of people' };
  }
  if (raw.length > MAX_CHAIN) {
    return { error: `Choose at most ${MAX_CHAIN} leave approvers` };
  }

  const ids = [];
  const seen = new Set();
  for (const item of raw) {
    const cleaned = typeof item === 'object' && item
      ? String(item.user || item.id || '').trim()
      : String(item ?? '').trim();
    if (!cleaned) continue;
    if (!mongoose.isValidObjectId(cleaned)) {
      return { error: 'Choose leave approvers from your company staff' };
    }
    if (seen.has(cleaned)) {
      return { error: 'Each leave approver can appear only once' };
    }
    seen.add(cleaned);
    ids.push(cleaned);
  }
  return { value: ids };
}

/** Legacy hod/hr/finance object → ordered ids. */
function legacyApproverIds(leaveApprovers) {
  const stored = leaveApprovers || {};
  return LEGACY_STAGES
    .map((stage) => (stored[stage] ? String(stored[stage]) : null))
    .filter(Boolean);
}

function chainIdsFromUser(user) {
  const chain = user?.leaveApprovalChain;
  if (Array.isArray(chain) && chain.length > 0) {
    return chain.map((step) => idOf(step.user || step)).filter(Boolean);
  }
  return legacyApproverIds(user?.leaveApprovers);
}

function hasConfiguredChain(user) {
  return chainIdsFromUser(user).length > 0;
}

async function loadStaffMap(companyId, userIds = []) {
  const users = await User.find({
    company: companyId,
    role: { $in: STAFF_ROLES },
    ...(userIds.length ? { _id: { $in: userIds } } : {}),
  })
    .select('name email role jobTitle customRole department')
    .populate('customRole', 'name')
    .populate('department', 'name')
    .sort({ name: 1 });

  const byId = new Map(users.map((user) => [String(user._id), user]));
  return { users, byId };
}

/**
 * Resolve the live approval chain for one employee.
 * Returns people in order + all staff as candidates for the form.
 */
async function resolveLeaveApprovers(employee, companyId) {
  const { users: candidates, byId } = await loadStaffMap(companyId);
  const ids = chainIdsFromUser(employee);
  const chain = [];
  for (const id of ids) {
    let person = byId.get(id);
    if (!person) {
      person = await User.findOne({
        _id: id,
        company: companyId,
        role: { $in: STAFF_ROLES },
      })
        .select('name email role jobTitle customRole department')
        .populate('customRole', 'name')
        .populate('department', 'name');
    }
    if (person) chain.push(person);
  }

  return {
    chain,
    ids: chain.map((user) => String(user._id)),
    configured: ids.length > 0,
    candidates,
  };
}

function publicLeaveApproverPeople(resolved) {
  return (resolved.chain || []).map(publicApproverPerson);
}

function publicApproverCandidates(resolved) {
  return (resolved.candidates || [])
    .map(publicApproverPerson)
    .filter(Boolean)
    .sort(sortByKindHierarchy);
}

/** Validate ordered chain: at least one, all company staff. */
async function assertLeaveApprovalChain(companyId, rawIds, { excludeUserId = null } = {}) {
  const parsed = parseLeaveApprovalChainBody(rawIds);
  if (parsed.error) return parsed;
  if (parsed.value.length === 0) {
    return { error: 'Add at least one leave approver' };
  }

  const { byId } = await loadStaffMap(companyId, parsed.value);
  for (const id of parsed.value) {
    if (excludeUserId && id === String(excludeUserId)) {
      return { error: 'A person cannot be their own leave approver' };
    }
    if (!byId.has(id)) {
      return { error: 'Choose leave approvers from your company staff' };
    }
  }

  return {
    value: parsed.value.map((id) => ({ user: id })),
    ids: parsed.value,
  };
}

/** Snapshot stored on the leave request when submitted. */
function snapshotChain(chainUsers) {
  return (chainUsers || []).map((user, index) => ({
    user: user._id,
    name: user.name || '',
    roleKind: user.role || 'employee',
    roleLabel: roleLabelOf(user),
    step: index,
  }));
}

async function approvalChainForEmployee(employee, companyId) {
  const resolved = await resolveLeaveApprovers(employee, companyId);
  return {
    stages: resolved.chain,
    ids: resolved.ids,
    configured: resolved.configured,
    snapshot: snapshotChain(resolved.chain),
  };
}

/** Employees who listed this user somewhere in their leaveApprovalChain / legacy picks. */
async function employeeIdsWithApprover(companyId, approverId) {
  const approver = String(approverId);
  const users = await User.find({
    company: companyId,
    role: { $in: STAFF_ROLES },
    $or: [
      { 'leaveApprovalChain.user': approverId },
      { 'leaveApprovers.hod': approverId },
      { 'leaveApprovers.hr': approverId },
      { 'leaveApprovers.finance': approverId },
    ],
  }).select('_id leaveApprovalChain leaveApprovers');

  return users
    .filter((user) => chainIdsFromUser(user).includes(approver))
    .map((user) => user._id);
}

module.exports = {
  MAX_CHAIN,
  STAFF_ROLES,
  parseLeaveApprovalChainBody,
  resolveLeaveApprovers,
  publicLeaveApproverPeople,
  publicApproverCandidates,
  assertLeaveApprovalChain,
  approvalChainForEmployee,
  hasConfiguredChain,
  chainIdsFromUser,
  snapshotChain,
  roleLabelOf,
  employeeIdsWithApprover,
  idOf,
  // Backward-compatible aliases used by older callers
  assertLeaveApprovers: async (companyId, ids, opts = {}) => {
    // Old shape { hod, hr, finance } → ordered list
    if (ids && typeof ids === 'object' && !Array.isArray(ids)) {
      const ordered = LEGACY_STAGES.map((stage) => ids[stage]).filter(Boolean);
      return assertLeaveApprovalChain(companyId, ordered, opts);
    }
    return assertLeaveApprovalChain(companyId, ids, opts);
  },
  publicLeaveApprovers: (resolved) => ({
    chain: publicLeaveApproverPeople(resolved),
  }),
};
