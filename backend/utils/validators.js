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
  if (!cleaned) return { value: '' };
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

function validatePerson({ name, email, password, jobTitle, gender, hireDate }) {
  const cleanedName = cleanText(name);
  const cleanedEmail = cleanEmail(email);
  const cleanedPassword = String(password ?? '');
  const cleanedTitle = cleanText(jobTitle);
  const genderResult = validateGender(gender);
  const hireDateResult = validateHireDate(hireDate);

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

  return {
    value: {
      name: cleanedName,
      email: cleanedEmail,
      password: cleanedPassword,
      jobTitle: cleanedTitle,
      gender: genderResult.value,
      hireDate: hireDateResult.value,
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
function validatePersonUpdate({ name, email, password, jobTitle, gender, hireDate }) {
  const cleanedName = cleanText(name);
  const cleanedEmail = cleanEmail(email);
  const cleanedPassword = String(password ?? '');
  const cleanedTitle = cleanText(jobTitle);
  const genderResult = validateGender(gender);
  const hireDateResult = validateHireDate(hireDate);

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

  return {
    value: {
      name: cleanedName,
      email: cleanedEmail,
      password: cleanedPassword || null,
      jobTitle: cleanedTitle,
      gender: genderResult.value,
      hireDate: hireDateResult.value,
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

function publicUser(user) {
  const companyDoc = user.company && typeof user.company === 'object' && user.company._id
    ? user.company
    : null;

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    jobTitle: user.jobTitle || '',
    gender: user.gender || '',
    hireDate: user.hireDate || null,
    department: publicDepartment(user.department),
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
