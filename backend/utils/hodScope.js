/**
 * Departments a HOD is authorized to manage (Department.head),
 * plus staff ids in those departments.
 * Heals a missing head link from the HOD's own department when needed.
 */
const Department = require('../models/Department');
const User = require('../models/User');

async function hodScope(companyId, hodUserId) {
  let departments = await Department.find({ company: companyId, head: hodUserId }).select('_id');

  if (departments.length === 0) {
    const hod = await User.findById(hodUserId).select('department');
    const ownDeptId = hod?.department?._id || hod?.department || null;
    if (ownDeptId) {
      const dept = await Department.findOne({ _id: ownDeptId, company: companyId });
      if (dept) {
        dept.head = hodUserId;
        await dept.save();
        departments = [dept];
      }
    }
  }

  const departmentIds = departments.map((department) => department._id || department);
  const staffIds = await User.find({
    company: companyId,
    department: { $in: departmentIds },
    role: { $in: ['employee', 'hod', 'hr', 'finance'] },
  }).distinct('_id');

  return { departmentIds, staffIds };
}

module.exports = { hodScope };
