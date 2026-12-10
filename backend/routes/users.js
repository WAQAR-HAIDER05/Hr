/**
 * Company user management API.
 * Assigns company-created roles (by roleId). System kind on the user drives leave/OT routing.
 */
const express = require('express');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const Role = require('../models/Role');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { publicUser } = require('../utils/validators');
const {
  KIND_META,
  backfillUserCustomRoles,
  ensureCompanyRoles,
  publicRole,
  sortByKindHierarchy,
} = require('../utils/companyRoles');
const {
  reportsGrantedByRole,
  dashboardGrantedByRole,
  truthyFlag,
} = require('../utils/moduleAccess');

const router = express.Router();

const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];
const COMPANY_UNIQUE_KINDS = KIND_META
  .filter((item) => item.unique === 'company')
  .map((item) => item.value);

router.use(requireAuth, requireRole('company'));

function requireCompany(req, res) {
  const companyId = companyIdOf(req.user);
  if (!companyId) {
    res.status(403).json({ success: false, message: 'This account is not linked to a company' });
    return null;
  }
  return companyId;
}

/** Remove this user as head from any department in the company. */
async function clearHeadWhereUser(companyId, userId) {
  await Department.updateMany(
    { company: companyId, head: userId },
    { $set: { head: null } },
  );
}

/** Demote the previous department head so a department never keeps two HODs. */
async function demotePreviousHod(companyId, department, nextHodId) {
  const previousHeadId = department.head ? String(department.head) : null;
  if (!previousHeadId || previousHeadId === String(nextHodId)) return;

  const previous = await User.findOne({
    _id: previousHeadId,
    company: companyId,
    role: 'hod',
  });
  if (!previous) return;

  const employeeRole = await Role.findOne({
    company: companyId,
    kind: 'employee',
    active: true,
  }).sort({ createdAt: 1 });

  previous.role = 'employee';
  previous.customRole = employeeRole ? employeeRole._id : null;
  await previous.save();
}

/** GET /api/users — list staff + assignable company roles. */
router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  await ensureCompanyRoles(companyId);
  await backfillUserCustomRoles(companyId);

  const users = await User.find({ company: companyId, role: { $in: STAFF_ROLES } })
    .populate('department', 'name head')
    .populate('customRole', 'name kind active')
    .sort({ name: 1 });

  const departments = await Department.find({ company: companyId }).sort({ name: 1 });
  const roles = (await Role.find({ company: companyId, active: true }))
    .sort(sortByKindHierarchy);

  const headByDepartment = new Map(
    departments
      .filter((department) => department.head)
      .map((department) => [String(department._id), String(department.head)]),
  );

  const occupied = {
    hr: null,
    finance: null,
    hodByDepartment: Object.fromEntries(headByDepartment),
  };
  for (const user of users) {
    if (user.role === 'hr' && !occupied.hr) occupied.hr = String(user._id);
    if (user.role === 'finance' && !occupied.finance) occupied.finance = String(user._id);
  }

  return res.json({
    success: true,
    roles: roles.map(publicRole),
    kinds: KIND_META,
    occupied,
    departments: departments.map((department) => ({
      id: String(department._id),
      name: department.name,
      headId: department.head ? String(department.head) : null,
    })),
    users: users.map((user) => ({
      ...publicUser(user),
      isDepartmentHead: user.department
        ? headByDepartment.get(String(user.department._id || user.department)) === String(user._id)
        : false,
    })),
  });
}));

/** PATCH /api/users/:id — assign a company role (+ department when needed). */
router.patch('/:id', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const user = await User.findOne({
    _id: req.params.id,
    company: companyId,
    role: { $in: STAFF_ROLES },
  }).populate('department', 'name');

  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  const roleId = String(req.body.roleId ?? '').trim();
  if (!mongoose.isValidObjectId(roleId)) {
    return res.status(400).json({ success: false, message: 'Choose a role from the list' });
  }

  const customRole = await Role.findOne({
    _id: roleId,
    company: companyId,
    active: true,
  });
  if (!customRole) {
    return res.status(400).json({ success: false, message: 'Choose a role from the list' });
  }

  const kind = customRole.kind;
  const kindMeta = KIND_META.find((item) => item.value === kind);

  let department = null;
  const departmentId = String(req.body.departmentId ?? '').trim();
  if (departmentId) {
    if (!mongoose.isValidObjectId(departmentId)) {
      return res.status(400).json({ success: false, message: 'Choose a department from the list' });
    }
    department = await Department.findOne({ _id: departmentId, company: companyId });
    if (!department) {
      return res.status(400).json({ success: false, message: 'Choose a department from the list' });
    }
  }

  if (kindMeta?.requiresDepartment && !department) {
    return res.status(400).json({ success: false, message: 'Assign a department for this role' });
  }

  if (COMPANY_UNIQUE_KINDS.includes(kind)) {
    const existing = await User.findOne({
      company: companyId,
      role: kind,
      _id: { $ne: user._id },
    }).select('name');
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `${customRole.name} is already filled by ${existing.name}. Demote them first.`,
      });
    }
  }

  if (kind === 'hod' && department) {
    await demotePreviousHod(companyId, department, user._id);
  }

  user.role = kind;
  user.customRole = customRole._id;
  user.department = department ? department._id : null;

  // Module grants (admin-only extras). Role defaults stay effective even if flags are false.
  if (Object.prototype.hasOwnProperty.call(req.body, 'canAccessReports')) {
    user.canAccessReports = reportsGrantedByRole(kind) ? false : truthyFlag(req.body.canAccessReports);
  }
  if (Object.prototype.hasOwnProperty.call(req.body, 'canAccessDashboard')) {
    user.canAccessDashboard = dashboardGrantedByRole(kind) ? false : truthyFlag(req.body.canAccessDashboard);
  }

  await user.save();

  await clearHeadWhereUser(companyId, user._id);
  if (kind === 'hod' && department) {
    department.head = user._id;
    await department.save();

    const LeaveRequest = require('../models/LeaveRequest');
    const empIds = await User.find({
      company: companyId,
      department: department._id,
    }).distinct('_id');
    if (empIds.length > 0) {
      await LeaveRequest.updateMany(
        {
          company: companyId,
          status: 'pending_hod',
          employee: { $in: empIds },
          $or: [{ department: null }, { department: { $exists: false } }],
        },
        { $set: { department: department._id } },
      );
    }
  }

  const refreshed = await User.findById(user._id)
    .populate('department', 'name')
    .populate('customRole', 'name kind active');

  return res.json({
    success: true,
    user: {
      ...publicUser(refreshed),
      isDepartmentHead: Boolean(kind === 'hod' && department),
    },
  });
}));

module.exports = router;
