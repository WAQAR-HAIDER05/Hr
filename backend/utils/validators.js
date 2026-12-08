const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function cleanText(value) {
  return String(value ?? '').trim();
}

function cleanEmail(value) {
  return cleanText(value).toLowerCase();
}

function validateGender(value) {
  const cleaned = cleanText(value).toLowerCase();
  if (!cleaned) {
    return { error: 'Choose female or male' };
  }
  if (cleaned !== 'female' && cleaned !== 'male') {
    return { error: 'Choose female or male' };
  }
  return { value: cleaned };
}

function validateHireDate(value) {
  if (value == null || value === '') return { value: null };
  const cleaned = cleanText(value);
  if (!isISODate(cleaned)) {
    return { error: 'Choose a valid hire date' };
  }
  return { value: cleaned };
}

function parseDailyLeaveCost(raw) {
  if (raw == null || raw === '') return { value: 0 };
  const number = Number(raw);
  if (!Number.isFinite(number) || number < 0) {
    return { error: 'Daily leave cost must be 0 or greater' };
  }
  return { value: Math.round(number * 100) / 100 };
}

function validatePerson({ name, email, password, jobTitle, gender, hireDate, dailyLeaveCost }) {
  const cleanedName = cleanText(name);
  const cleanedEmail = cleanEmail(email);
  const cleanedPassword = String(password ?? '');
  const cleanedTitle = cleanText(jobTitle);
  const genderResult = validateGender(gender);
  const hireDateResult = validateHireDate(hireDate);
  const costResult = parseDailyLeaveCost(dailyLeaveCost);

  if (!cleanedName || cleanedName.length > 80) {
    return { error: 'Enter a name up to 80 characters' };
  }
  if (!EMAIL_PATTERN.test(cleanedEmail) || cleanedEmail.length > 120) {
    return { error: 'Enter a valid email address' };
  }
  if (cleanedPassword.length < 8 || cleanedPassword.length > 72) {
    return { error: 'Password must be 8 to 72 characters' };
  }
  if (cleanedTitle.length > 80) {
    return { error: 'Job title must be 80 characters or fewer' };
  }
  if (genderResult.error) return { error: genderResult.error };
  if (hireDateResult.error) return { error: hireDateResult.error };
  if (costResult.error) return { error: costResult.error };

  return {
    value: {
      name: cleanedName,
      email: cleanedEmail,
      password: cleanedPassword,
      jobTitle: cleanedTitle,
      gender: genderResult.value,
      hireDate: hireDateResult.value,
      dailyLeaveCost: costResult.value,
    },
  };
}

function validateCompanyName(name) {
  const cleaned = cleanText(name);
  if (!cleaned || cleaned.length > 120) {
    return { error: 'Enter a company name up to 120 characters' };
  }
  return { value: cleaned };
}

/** Validate employee/staff profile on edit; password is optional (leave blank to keep). */
function validatePersonUpdate({ name, email, password, jobTitle, gender, hireDate, dailyLeaveCost }) {
  const cleanedName = cleanText(name);
  const cleanedEmail = cleanEmail(email);
  const cleanedPassword = String(password ?? '');
  const cleanedTitle = cleanText(jobTitle);
  const genderResult = validateGender(gender);
  const hireDateResult = validateHireDate(hireDate);
  const costResult = parseDailyLeaveCost(dailyLeaveCost);

  if (!cleanedName || cleanedName.length > 80) {
    return { error: 'Enter a name up to 80 characters' };
  }
  if (!EMAIL_PATTERN.test(cleanedEmail) || cleanedEmail.length > 120) {
    return { error: 'Enter a valid email address' };
  }
  if (cleanedPassword && (cleanedPassword.length < 8 || cleanedPassword.length > 72)) {
    return { error: 'Password must be 8 to 72 characters' };
  }
  if (cleanedTitle.length > 80) {
    return { error: 'Job title must be 80 characters or fewer' };
  }
  if (genderResult.error) return { error: genderResult.error };
  if (hireDateResult.error) return { error: hireDateResult.error };
  if (costResult.error) return { error: costResult.error };

  return {
    value: {
      name: cleanedName,
      email: cleanedEmail,
      password: cleanedPassword || null,
      jobTitle: cleanedTitle,
      gender: genderResult.value,
      hireDate: hireDateResult.value,
      dailyLeaveCost: costResult.value,
    },
  };
}

/** Validate company admin fields on edit; password is optional (leave blank to keep). */
function validateCompanyAdminUpdate({ name, email, password }) {
  const cleanedName = cleanText(name);
  const cleanedEmail = cleanEmail(email);
  const cleanedPassword = String(password ?? '');

  if (!cleanedName || cleanedName.length > 80) {
    return { error: 'Enter a name up to 80 characters' };
  }
  if (!EMAIL_PATTERN.test(cleanedEmail) || cleanedEmail.length > 120) {
    return { error: 'Enter a valid email address' };
  }
  if (cleanedPassword && (cleanedPassword.length < 8 || cleanedPassword.length > 72)) {
    return { error: 'Password must be 8 to 72 characters' };
  }

  return {
    value: {
      name: cleanedName,
      email: cleanedEmail,
      password: cleanedPassword || null,
    },
  };
}

function validateDepartmentName(name) {
  const cleaned = cleanText(name);
  if (!cleaned || cleaned.length > 80) {
    return { error: 'Enter a department name up to 80 characters' };
  }
  return { value: cleaned };
}

function publicDepartment(department) {
  if (!department) return null;
  if (typeof department === 'object' && department._id) {
    return { id: String(department._id), name: department.name || '' };
  }
  return { id: String(department), name: '' };
}

function isISODate(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function publicCustomRole(role) {
  if (!role) return null;
  if (typeof role === 'object' && role._id) {
    return {
      id: String(role._id),
      name: role.name || '',
      kind: role.kind || '',
    };
  }
  return { id: String(role), name: '', kind: '' };
}

function publicLeaveApprovalChain(user) {
  const chain = Array.isArray(user.leaveApprovalChain) ? user.leaveApprovalChain : [];
  if (chain.length > 0) {
    return chain
      .map((step) => {
        const id = step?.user?._id || step?.user;
        return id ? String(id) : null;
      })
      .filter(Boolean);
  }
  // Legacy fixed stages → ordered ids
  const legacy = user.leaveApprovers || {};
  return ['hod', 'hr', 'finance']
    .map((stage) => {
      const value = legacy[stage];
      if (!value) return null;
      return typeof value === 'object' && value._id ? String(value._id) : String(value);
    })
    .filter(Boolean);
}

function publicUser(user) {
  const companyDoc = user.company && typeof user.company === 'object' && user.company._id
    ? user.company
    : null;
  const customRole = publicCustomRole(user.customRole);
  const leaveApprovalChain = publicLeaveApprovalChain(user);
  const fallbackRoleLabel = {
    employee: 'Employee',
    hod: 'HOD',
    hr: 'HR manager',
    finance: 'Finance manager',
    company: 'Company',
  }[user.role] || '';

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    roleLabel: customRole?.name || fallbackRoleLabel,
    customRole,
    jobTitle: user.jobTitle || '',
    gender: user.gender || '',
    hireDate: user.hireDate || null,
    dailyLeaveCost: Number(user.dailyLeaveCost) || 0,
    canAccessDashboard: Boolean(user.canAccessDashboard),
    canAccessReports: Boolean(user.canAccessReports),
    department: publicDepartment(user.department),
    leaveApprovalChain,
    company: companyDoc
      ? { id: String(companyDoc._id), name: companyDoc.name }
      : user.company
        ? { id: String(user.company) }
        : null,
  };
}

module.exports = {
  cleanText,
  validatePerson,
  validatePersonUpdate,
  validateCompanyName,
  validateCompanyAdminUpdate,
  validateDepartmentName,
  isISODate,
  todayISO,
  publicUser,
};
