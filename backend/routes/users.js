/**
 * Company user management API.
 * Company admins list staff and assign roles: employee | hod | hr | finance.
 * Assigning HOD also sets Department.head for the chosen department.
 */
const express = require('express');
const mongoose = require('mongoose');
const Department = require('../models/Department');
const User = require('../models/User');
const { asyncHandler, companyIdOf, requireAuth, requireRole } = require('../middleware/auth');
const { publicUser } = require('../utils/validators');

const router = express.Router();

// Roles a company admin may assign (not company/super_admin)
const ASSIGNABLE_ROLES = ['employee', 'hod', 'hr', 'finance'];
// Staff accounts shown on the User management page
const STAFF_ROLES = ['employee', 'hod', 'hr', 'finance'];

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

/** GET /api/users — list staff + departments for the role assignment UI. */
router.get('/', asyncHandler(async (req, res) => {
  const companyId = requireCompany(req, res);
  if (!companyId) return undefined;

  const users = await User.find({ company: companyId, role: { $in: STAFF_ROLES } })
    .populate('department', 'name head')
    .sort({ name: 1 });

  const departments = await Department.find({ company: companyId }).sort({ name: 1 });
  const headByDepartment = new Map(
    departments
      .filter((department) => department.head)
      .map((department) => [String(department._id), String(department.head)]),
  );

  return res.json({
    success: true,
    roles: ASSIGNABLE_ROLES,
    departments: departments.map((department) => ({
      id: String(department._id),
      name: department.name,
      headId: department.head ? String(department.head) : null,
    })),
    users: users.map((user) => ({
      ...publicUser(user),
      // True when this user is Department.head for their department
      isDepartmentHead: user.department
        ? headByDepartment.get(String(user.department._id || user.department)) === String(user._id)
        : false,
    })),
  });
}));

/** PATCH /api/users/:id — change role and department; HOD becomes department head. */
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

  const role = String(req.body.role || '').trim().toLowerCase();
  if (!ASSIGNABLE_ROLES.includes(role)) {
    return res.status(400).json({ success: false, message: 'Choose employee, HOD, HR, or finance' });
  }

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

  // HOD must be tied to a department so leave routing knows which queue they own
  if (role === 'hod' && !department) {
    return res.status(400).json({ success: false, message: 'Assign a department when setting HOD' });
  }

  user.role = role;
  user.department = department ? department._id : null;
  await user.save();

  // Always clear old head links first, then set new HOD head if needed
  await clearHeadWhereUser(companyId, user._id);
  if (role === 'hod' && department) {
    department.head = user._id;
    await department.save();

    // Attach stuck pending leave (no department) for staff already in this department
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

  const refreshed = await User.findById(user._id).populate('department', 'name');

  return res.json({
    success: true,
    user: {
      ...publicUser(refreshed),
      isDepartmentHead: Boolean(role === 'hod' && department),
    },
  });
}));

module.exports = router;
