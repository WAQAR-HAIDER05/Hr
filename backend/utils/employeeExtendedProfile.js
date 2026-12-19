/**
 * Read/apply extended Add User profile tabs (contact → documents).
 */
const { cleanText, isISODate } = require('./validators');

const CUSTODY_KEYS = [
  'cashFlow', 'car', 'laptop', 'mobile', 'officeKeys', 'tools', 'locker', 'uniform', 'other',
];
const CUSTODY_VALUES = new Set(['not_assigned', 'assigned', 'returned']);
const YES_NO = new Set(['', 'yes', 'no']);
const LIFE_CLASS = new Set(['', 'A', 'B']);
const MED_CLASS = new Set(['', 'A', 'B', 'C']);
const COVER = new Set(['', '100', '75', '50', '25', '0']);
const VACATION = new Set(['', '14', '21']);
const RELIGION = new Set(['', 'muslim', 'christian', 'buddhist', 'hindu', 'other']);
const BLOOD = new Set(['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
const DISABILITY = new Set(['', 'physical', 'sensory', 'intellectual', 'psychosocial', 'neurological']);
const DOC_PUBLIC_SLOTS = [
  'passport', 'nationalId', 'visa', 'workPermit', 'medicalInsuranceCard',
  'noCriminalRecord', 'cv', 'educationCertificates', 'employmentCertificates',
  'otherCertificates', 'familyBook', 'bankDetails',
];

function num(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function optionalISO(raw, label) {
  if (raw == null || String(raw).trim() === '') return { value: null };
  const value = String(raw).trim();
  if (!isISODate(value)) return { error: `Enter a valid ${label}` };
  return { value };
}

function readCustodies(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of CUSTODY_KEYS) {
    const value = cleanText(source[key]).toLowerCase() || 'not_assigned';
    out[key] = CUSTODY_VALUES.has(value) ? value : 'not_assigned';
  }
  return out;
}

function readFamilyMedical(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((row, index) => {
    const covered = cleanText(row?.covered).toLowerCase();
    const klass = cleanText(row?.class);
    const companyCoverage = cleanText(row?.companyCoverage);
    return {
      key: cleanText(row?.key) || `family-${index}`,
      name: cleanText(row?.name),
      covered: YES_NO.has(covered) ? covered : '',
      class: MED_CLASS.has(klass) ? klass : '',
      companyCoverage: COVER.has(companyCoverage) ? companyCoverage : '',
    };
  }).filter((row) => row.name);
}

function readExtendedProfile(body = {}, { employeeType = 'employee', maritalStatus = '' } = {}) {
  const lifeInsuranceCovered = cleanText(body.lifeInsuranceCovered).toLowerCase();
  const lifeInsuranceClass = cleanText(body.lifeInsuranceClass);
  const medicalInsuranceCovered = cleanText(body.medicalInsuranceCovered).toLowerCase();
  const medicalInsuranceClass = cleanText(body.medicalInsuranceClass);
  const medicalCompanyCoverage = cleanText(body.medicalCompanyCoverage);
  const vacationEntitlement = cleanText(body.vacationEntitlement);
  const religion = cleanText(body.religion).toLowerCase();
  const bloodType = cleanText(body.bloodType);
  const disabilityType = cleanText(body.disabilityType).toLowerCase();
  const hasDisability = body.hasDisability === true
    || body.hasDisability === 'true'
    || body.hasDisability === 'yes'
    || body.hasDisability === '1';

  if (lifeInsuranceCovered && !YES_NO.has(lifeInsuranceCovered)) {
    return { error: 'Choose Yes or No for life insurance' };
  }
  if (lifeInsuranceCovered === 'yes' && lifeInsuranceClass && !LIFE_CLASS.has(lifeInsuranceClass)) {
    return { error: 'Choose life insurance class A or B' };
  }
  if (medicalInsuranceCovered && !YES_NO.has(medicalInsuranceCovered)) {
    return { error: 'Choose Yes or No for medical insurance' };
  }
  if (medicalInsuranceCovered === 'yes') {
    if (medicalInsuranceClass && !MED_CLASS.has(medicalInsuranceClass)) {
      return { error: 'Choose medical insurance class A, B, or C' };
    }
    if (medicalCompanyCoverage && !COVER.has(medicalCompanyCoverage)) {
      return { error: 'Choose a valid company coverage percentage' };
    }
  }
  if (vacationEntitlement && !VACATION.has(vacationEntitlement)) {
    return { error: 'Vacation entitlement must be 14 or 21 days' };
  }
  if (religion && !RELIGION.has(religion)) {
    return { error: 'Choose a valid religion' };
  }
  if (bloodType && !BLOOD.has(bloodType)) {
    return { error: 'Choose a valid blood type' };
  }
  if (hasDisability && disabilityType && !DISABILITY.has(disabilityType)) {
    return { error: 'Choose a valid disability type' };
  }
  if (hasDisability && !disabilityType) {
    return { error: 'Choose a disability type' };
  }

  const dateOfBirth = optionalISO(body.dateOfBirth, 'date of birth');
  if (dateOfBirth.error) return dateOfBirth;
  if (dateOfBirth.value) {
    const today = new Date();
    const dob = new Date(`${dateOfBirth.value}T00:00:00`);
    const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (Number.isNaN(dob.getTime()) || dob.getTime() > startToday.getTime()) {
      return { error: 'Date of birth cannot be in the future' };
    }
  }
  const noCriminalRecordDate = optionalISO(body.noCriminalRecordDate, 'no-criminal-record date');
  if (noCriminalRecordDate.error) return noCriminalRecordDate;
  const passportIssueDate = optionalISO(body.passportIssueDate, 'passport issue date');
  if (passportIssueDate.error) return passportIssueDate;
  const passportExpiryDate = optionalISO(body.passportExpiryDate, 'passport expiry date');
  if (passportExpiryDate.error) return passportExpiryDate;

  let visaExpiryDate = body.visaExpiryDate ? String(body.visaExpiryDate).trim() : null;
  let workPermitExpiryDate = body.workPermitExpiryDate ? String(body.workPermitExpiryDate).trim() : null;
  if (visaExpiryDate && !isISODate(visaExpiryDate)) {
    return { error: 'Enter a valid visa expiry date' };
  }
  if (workPermitExpiryDate && !isISODate(workPermitExpiryDate)) {
    return { error: 'Enter a valid work permit expiry date' };
  }

  const isExpat = employeeType === 'expat';
  const familyMedical = maritalStatus === 'married' ? readFamilyMedical(body.familyMedical) : [];

  return {
    value: {
      preferredName: cleanText(body.preferredName),
      languages: cleanText(body.languages),
      bloodType: BLOOD.has(bloodType) ? bloodType : '',
      dateOfBirth: dateOfBirth.value,
      hasDisability,
      disabilityType: hasDisability && DISABILITY.has(disabilityType) ? disabilityType : '',
      mobileNumber: cleanText(body.mobileNumber),
      emergencyNumber: cleanText(body.emergencyNumber),
      emergencyBelongsTo: cleanText(body.emergencyBelongsTo),
      address: cleanText(body.address),
      city: cleanText(body.city),
      area: cleanText(body.area),
      street: cleanText(body.street),
      building: cleanText(body.building),
      apartment: cleanText(body.apartment),
      postalCode: cleanText(body.postalCode),
      poBox: cleanText(body.poBox),
      motherFirstName: cleanText(body.motherFirstName),
      motherFamilyName: cleanText(body.motherFamilyName),
      noCriminalRecordNumber: cleanText(body.noCriminalRecordNumber),
      noCriminalRecordDate: noCriminalRecordDate.value,
      religion: RELIGION.has(religion) ? religion : '',
      passportNumber: cleanText(body.passportNumber),
      passportIssueDate: passportIssueDate.value,
      passportExpiryDate: passportExpiryDate.value,
      socialSecurityNumber: cleanText(body.socialSecurityNumber),
      taxNumber: cleanText(body.taxNumber),
      nationalId: cleanText(body.nationalId),
      ministryOfLaborNumber: cleanText(body.ministryOfLaborNumber),
      degree: cleanText(body.degree),
      instituteName: cleanText(body.instituteName),
      educationCountry: cleanText(body.educationCountry),
      graduationYear: cleanText(body.graduationYear),
      specialization: cleanText(body.specialization),
      bankName: cleanText(body.bankName),
      bankBranch: cleanText(body.bankBranch),
      iban: cleanText(body.iban),
      accountNumber: cleanText(body.accountNumber),
      custodies: readCustodies(body.custodies),
      lifeInsuranceCovered: YES_NO.has(lifeInsuranceCovered) ? lifeInsuranceCovered : '',
      lifeInsuranceClass: lifeInsuranceCovered === 'yes' && LIFE_CLASS.has(lifeInsuranceClass) ? lifeInsuranceClass : '',
      medicalInsuranceCovered: YES_NO.has(medicalInsuranceCovered) ? medicalInsuranceCovered : '',
      medicalInsuranceClass: medicalInsuranceCovered === 'yes' && MED_CLASS.has(medicalInsuranceClass) ? medicalInsuranceClass : '',
      medicalCompanyCoverage: medicalInsuranceCovered === 'yes' && COVER.has(medicalCompanyCoverage) ? medicalCompanyCoverage : '',
      medicalInsuranceNumber: cleanText(body.medicalInsuranceNumber),
      familyMedical,
      vacationEntitlement: VACATION.has(vacationEntitlement) ? vacationEntitlement : '',
      basicSalary: num(body.basicSalary),
      fixedTransportation: num(body.fixedTransportation),
      fixedHousing: num(body.fixedHousing),
      mobileAllowance: num(body.mobileAllowance),
      educationAllowance: num(body.educationAllowance),
      otherFixedAllowances: num(body.otherFixedAllowances),
      taxYearKey: cleanText(body.taxYearKey) || '2026-12',
      taxpayerStatus: ['individual', 'supporter'].includes(cleanText(body.taxpayerStatus).toLowerCase())
        ? cleanText(body.taxpayerStatus).toLowerCase()
        : '',
      taxMonths: (() => {
        const months = Number(body.taxMonths);
        if (!Number.isInteger(months) || months < 1 || months > 12) return 12;
        return months;
      })(),
      claimAdditionalExemptions: YES_NO.has(cleanText(body.claimAdditionalExemptions).toLowerCase())
        ? cleanText(body.claimAdditionalExemptions).toLowerCase()
        : '',
      eligibleExpenseAmount: num(body.eligibleExpenseAmount),
      taxAdditionalEarnings: num(body.taxAdditionalEarnings),
      visaNumber: isExpat ? cleanText(body.visaNumber) : '',
      visaExpiryDate: isExpat ? (visaExpiryDate || null) : null,
      workPermitNumber: isExpat ? cleanText(body.workPermitNumber) : '',
      workPermitExpiryDate: isExpat ? (workPermitExpiryDate || null) : null,
      ticketDetails: isExpat ? cleanText(body.ticketDetails) : '',
    },
  };
}

function applyExtendedProfile(employee, profile) {
  const keys = [
    'preferredName', 'languages', 'bloodType', 'dateOfBirth', 'hasDisability', 'disabilityType',
    'mobileNumber', 'emergencyNumber', 'emergencyBelongsTo', 'address', 'city', 'area', 'street',
    'building', 'apartment', 'postalCode', 'poBox',
    'motherFirstName', 'motherFamilyName', 'noCriminalRecordNumber', 'noCriminalRecordDate',
    'religion', 'passportNumber', 'passportIssueDate', 'passportExpiryDate',
    'socialSecurityNumber', 'taxNumber', 'nationalId', 'ministryOfLaborNumber',
    'degree', 'instituteName', 'educationCountry', 'graduationYear', 'specialization',
    'bankName', 'bankBranch', 'iban', 'accountNumber',
    'lifeInsuranceCovered', 'lifeInsuranceClass',
    'medicalInsuranceCovered', 'medicalInsuranceClass', 'medicalCompanyCoverage', 'medicalInsuranceNumber',
    'vacationEntitlement',
    'basicSalary', 'fixedTransportation', 'fixedHousing', 'mobileAllowance', 'educationAllowance', 'otherFixedAllowances',
    'taxYearKey', 'taxpayerStatus', 'taxMonths', 'claimAdditionalExemptions', 'eligibleExpenseAmount',
    'taxAdditionalEarnings',
    'visaNumber', 'visaExpiryDate', 'workPermitNumber', 'workPermitExpiryDate', 'ticketDetails',
  ];
  for (const key of keys) {
    employee[key] = profile[key];
  }
  employee.custodies = profile.custodies;
  employee.familyMedical = profile.familyMedical;
  if (employee.employeeType !== 'expat') {
    const { deleteEmployeeDocFile, emptyDocSlot } = require('./employeeDocUploads');
    for (const slot of ['visa', 'workPermit']) {
      deleteEmployeeDocFile(employee.documents?.[slot]);
      if (!employee.documents) employee.documents = {};
      employee.documents[slot] = emptyDocSlot();
    }
  }
}

function publicDocSlot(user, slot) {
  const { normalizeDocSlot } = require('./employeeDocUploads');
  const docs = user.documents && typeof user.documents === 'object' ? user.documents : {};
  const doc = normalizeDocSlot(docs[slot]);
  if (!doc.name && !doc.path) return null;
  const id = user._id ? String(user._id) : '';
  return {
    name: doc.name || 'file',
    size: doc.size || 0,
    type: doc.type || '',
    url: doc.path && id ? `/api/employees/${id}/documents/${slot}` : null,
  };
}

function publicExtendedProfile(user) {
  const custodies = user.custodies && typeof user.custodies === 'object' ? user.custodies : {};
  const documents = {};
  for (const slot of DOC_PUBLIC_SLOTS) {
    documents[slot] = publicDocSlot(user, slot);
  }
  return {
    preferredName: user.preferredName || '',
    languages: user.languages || '',
    bloodType: user.bloodType || '',
    dateOfBirth: user.dateOfBirth || null,
    hasDisability: Boolean(user.hasDisability),
    disabilityType: user.disabilityType || '',
    mobileNumber: user.mobileNumber || '',
    emergencyNumber: user.emergencyNumber || '',
    emergencyBelongsTo: user.emergencyBelongsTo || '',
    address: user.address || '',
    city: user.city || '',
    area: user.area || '',
    street: user.street || '',
    building: user.building || '',
    apartment: user.apartment || '',
    postalCode: user.postalCode || '',
    poBox: user.poBox || '',
    motherFirstName: user.motherFirstName || '',
    motherFamilyName: user.motherFamilyName || '',
    noCriminalRecordNumber: user.noCriminalRecordNumber || '',
    noCriminalRecordDate: user.noCriminalRecordDate || null,
    religion: user.religion || '',
    passportNumber: user.passportNumber || '',
    passportIssueDate: user.passportIssueDate || null,
    passportExpiryDate: user.passportExpiryDate || null,
    socialSecurityNumber: user.socialSecurityNumber || '',
    taxNumber: user.taxNumber || '',
    nationalId: user.nationalId || '',
    ministryOfLaborNumber: user.ministryOfLaborNumber || '',
    degree: user.degree || '',
    instituteName: user.instituteName || '',
    educationCountry: user.educationCountry || '',
    graduationYear: user.graduationYear || '',
    specialization: user.specialization || '',
    bankName: user.bankName || '',
    bankBranch: user.bankBranch || '',
    iban: user.iban || '',
    accountNumber: user.accountNumber || '',
    custodies: {
      cashFlow: custodies.cashFlow || 'not_assigned',
      car: custodies.car || 'not_assigned',
      laptop: custodies.laptop || 'not_assigned',
      mobile: custodies.mobile || 'not_assigned',
      officeKeys: custodies.officeKeys || 'not_assigned',
      tools: custodies.tools || 'not_assigned',
      locker: custodies.locker || 'not_assigned',
      uniform: custodies.uniform || 'not_assigned',
      other: custodies.other || 'not_assigned',
    },
    lifeInsuranceCovered: user.lifeInsuranceCovered || '',
    lifeInsuranceClass: user.lifeInsuranceClass || '',
    medicalInsuranceCovered: user.medicalInsuranceCovered || '',
    medicalInsuranceClass: user.medicalInsuranceClass || '',
    medicalCompanyCoverage: user.medicalCompanyCoverage || '',
    medicalInsuranceNumber: user.medicalInsuranceNumber || '',
    familyMedical: Array.isArray(user.familyMedical)
      ? user.familyMedical.map((row) => ({
        key: row.key || '',
        name: row.name || '',
        covered: row.covered || '',
        class: row.class || '',
        companyCoverage: row.companyCoverage || '',
      }))
      : [],
    vacationEntitlement: user.vacationEntitlement || '',
    basicSalary: Number(user.basicSalary) || 0,
    fixedTransportation: Number(user.fixedTransportation) || 0,
    fixedHousing: Number(user.fixedHousing) || 0,
    mobileAllowance: Number(user.mobileAllowance) || 0,
    educationAllowance: Number(user.educationAllowance) || 0,
    otherFixedAllowances: Number(user.otherFixedAllowances) || 0,
    taxYearKey: user.taxYearKey === '2020-2021' ? '2026-12' : (user.taxYearKey || '2026-12'),
    taxpayerStatus: user.taxpayerStatus || '',
    taxMonths: Number(user.taxMonths) || 12,
    claimAdditionalExemptions: user.claimAdditionalExemptions || '',
    eligibleExpenseAmount: Number(user.eligibleExpenseAmount) || 0,
    taxAdditionalEarnings: Number(user.taxAdditionalEarnings) || 0,
    visaNumber: user.visaNumber || '',
    visaExpiryDate: user.visaExpiryDate || null,
    workPermitNumber: user.workPermitNumber || '',
    workPermitExpiryDate: user.workPermitExpiryDate || null,
    ticketDetails: user.ticketDetails || '',
    documents,
  };
}

module.exports = {
  CUSTODY_KEYS,
  readExtendedProfile,
  applyExtendedProfile,
  publicExtendedProfile,
};
