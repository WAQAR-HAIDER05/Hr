/** Defaults + helpers for remaining Add User tabs. */
import { api } from '../../lib/api'

export const CUSTODY_OPTIONS = [
  { value: 'not_assigned', label: 'Not assigned' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'returned', label: 'Returned' },
]

export const CUSTODY_FIELDS = [
  { key: 'cashFlow', label: 'Cash flow' },
  { key: 'car', label: 'Car' },
  { key: 'laptop', label: 'Laptop' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'officeKeys', label: 'Office keys' },
  { key: 'tools', label: 'Tools & equipment' },
  { key: 'locker', label: 'Locker' },
  { key: 'uniform', label: 'Uniform' },
  { key: 'other', label: 'Other' },
]

export const DEGREE_OPTIONS = [
  { value: 'High School', label: 'High School' },
  { value: 'Diploma', label: 'Diploma' },
  { value: 'Bachelor', label: 'Bachelor' },
  { value: 'Master', label: 'Master' },
  { value: 'PhD', label: 'PhD' },
  { value: 'Other', label: 'Other' },
]

export const YES_NO_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

export const WORKING_STATUS_OPTIONS = [
  { value: 'yes', label: 'Working' },
  { value: 'no', label: 'Not Working' },
]

export const GENDER_OPTIONS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
]

export const SPOUSE_RELATIONSHIP_OPTIONS = [
  { value: 'husband', label: 'Husband' },
  { value: 'wife', label: 'Wife' },
]

export const DEPENDENT_RELATIONSHIP_OPTIONS = [
  { value: 'son', label: 'Son' },
  { value: 'daughter', label: 'Daughter' },
  { value: 'father', label: 'Father' },
  { value: 'mother', label: 'Mother' },
  { value: 'other', label: 'Other' },
]

export const DEPENDENT_RELATIONSHIP_VALUES = new Set(
  DEPENDENT_RELATIONSHIP_OPTIONS.map((item) => item.value),
)

export function dependentRelationshipLabel(value) {
  return DEPENDENT_RELATIONSHIP_OPTIONS.find((item) => item.value === value)?.label || '—'
}

export const SS_MAX_APPLICABLE_WAGE = 3733
export const SS_EMPLOYEE_RATE = 0.075
export const SS_COMPANY_RATE = 0.1425

export function emptyDependent() {
  return {
    name: '',
    gender: '',
    dateOfBirth: null,
    relationship: '',
  }
}

export function normalizeDependent(item) {
  if (typeof item === 'string') {
    return {
      name: String(item || '').trim(),
      gender: '',
      dateOfBirth: null,
      relationship: '',
    }
  }
  if (!item || typeof item !== 'object') return emptyDependent()
  const gender = item.gender === 'male' || item.gender === 'female' ? item.gender : ''
  const relationship = DEPENDENT_RELATIONSHIP_VALUES.has(item.relationship)
    ? item.relationship
    : ''
  return {
    name: String(item.name || '').trim(),
    gender,
    dateOfBirth: item.dateOfBirth || null,
    relationship,
  }
}

export function normalizeDependents(list) {
  if (!Array.isArray(list)) return []
  return list.map(normalizeDependent)
}

/** Completed years from a date of birth; empty when missing/invalid. Not stored. */
export function ageFromDate(value, today = new Date()) {
  if (!value) return ''
  const dob = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(dob.getTime())) return ''
  let age = today.getFullYear() - dob.getFullYear()
  const monthDiff = today.getMonth() - dob.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) age -= 1
  if (age < 0) return ''
  return String(age)
}

export function isFutureDate(value, today = new Date()) {
  if (!value) return false
  const date = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(date.getTime())) return false
  const startToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  return startDate.getTime() > startToday.getTime()
}

export function formatJod(amount) {
  const n = Math.max(0, Number(amount) || 0)
  return `${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} JOD`
}

export function salaryTotals(form) {
  const basic = Math.max(0, Number(form.basicSalary) || 0)
  const transport = Math.max(0, Number(form.fixedTransportation) || 0)
  const housing = Math.max(0, Number(form.fixedHousing) || 0)
  const mobile = Math.max(0, Number(form.mobileAllowance) || 0)
  const education = Math.max(0, Number(form.educationAllowance) || 0)
  const totalAllowances = transport + housing + mobile + education
  return {
    basic,
    transport,
    housing,
    mobile,
    education,
    totalAllowances,
    totalIncome: basic + totalAllowances,
  }
}

export function spouseRelationshipForGender(gender) {
  if (gender === 'male') return 'husband'
  if (gender === 'female') return 'wife'
  return ''
}

export function spouseGenderForRelationship(relationship) {
  if (relationship === 'husband') return 'male'
  if (relationship === 'wife') return 'female'
  return ''
}

export const LIFE_CLASS_OPTIONS = [
  { value: 'A', label: 'Class A' },
  { value: 'B', label: 'Class B' },
]

export const MED_CLASS_OPTIONS = [
  { value: 'A', label: 'Class A' },
  { value: 'B', label: 'Class B' },
  { value: 'C', label: 'Class C' },
]

export const COVER_OPTIONS = [
  { value: '100', label: '100%' },
  { value: '75', label: '75%' },
  { value: '50', label: '50%' },
  { value: '25', label: '25%' },
  { value: '0', label: '0%' },
]

export const BLOOD_TYPE_OPTIONS = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
]

export const RELIGION_OPTIONS = [
  { value: 'muslim', label: 'Muslim' },
  { value: 'christian', label: 'Christian' },
  { value: 'buddhist', label: 'Buddhist' },
  { value: 'hindu', label: 'Hindu' },
  { value: 'other', label: 'Other' },
]

export const DISABILITY_TYPE_OPTIONS = [
  { value: 'physical', label: 'Physical Disability' },
  { value: 'sensory', label: 'Sensory Disability' },
  { value: 'intellectual', label: 'Intellectual Disability' },
  { value: 'psychosocial', label: 'Psychosocial Disability (As Per Law)' },
  { value: 'neurological', label: 'Neurological Disability (As Per Law)' },
]

export const DOC_SLOTS = [
  'passport',
  'nationalId',
  'visa',
  'workPermit',
  'medicalInsuranceCard',
  'noCriminalRecord',
  'cv',
  'educationCertificates',
  'employmentCertificates',
  'otherCertificates',
  'familyBook',
  'bankDetails',
]

export const DOC_FIELD_LABELS = {
  passport: 'Passport',
  nationalId: 'National ID',
  visa: 'Visa',
  workPermit: 'Work permit',
  medicalInsuranceCard: 'Medical insurance card',
  noCriminalRecord: 'No criminal record',
  cv: 'CV',
  educationCertificates: 'Education certificates',
  employmentCertificates: 'Employment certificates',
  otherCertificates: 'Other certificates',
  familyBook: 'Family book',
  bankDetails: 'Bank details',
}

export const emptyCustodies = () => ({
  cashFlow: 'not_assigned',
  car: 'not_assigned',
  laptop: 'not_assigned',
  mobile: 'not_assigned',
  officeKeys: 'not_assigned',
  tools: 'not_assigned',
  locker: 'not_assigned',
  uniform: 'not_assigned',
  other: 'not_assigned',
})

export const emptyDocuments = () => ({
  passport: null,
  nationalId: null,
  visa: null,
  workPermit: null,
  medicalInsuranceCard: null,
  noCriminalRecord: null,
  cv: null,
  educationCertificates: null,
  employmentCertificates: null,
  otherCertificates: null,
  familyBook: null,
  bankDetails: null,
})

export const emptyPendingDocuments = () => ({
  passport: null,
  nationalId: null,
  visa: null,
  workPermit: null,
  medicalInsuranceCard: null,
  noCriminalRecord: null,
  cv: null,
  educationCertificates: null,
  employmentCertificates: null,
  otherCertificates: null,
  familyBook: null,
  bankDetails: null,
})

export const extendedEmptyFields = {
  preferredName: '',
  languages: '',
  bloodType: '',
  dateOfBirth: null,
  hasDisability: false,
  disabilityType: '',
  mobileNumber: '',
  emergencyNumber: '',
  emergencyBelongsTo: '',
  address: '',
  city: '',
  area: '',
  street: '',
  building: '',
  apartment: '',
  postalCode: '',
  poBox: '',
  motherFirstName: '',
  motherFamilyName: '',
  noCriminalRecordNumber: '',
  noCriminalRecordDate: null,
  religion: '',
  passportNumber: '',
  passportIssueDate: null,
  passportExpiryDate: null,
  socialSecurityNumber: '',
  taxNumber: '',
  nationalId: '',
  ministryOfLaborNumber: '',
  degree: '',
  instituteName: '',
  educationCountry: '',
  graduationYear: '',
  specialization: '',
  bankName: '',
  bankBranch: '',
  iban: '',
  accountNumber: '',
  custodies: emptyCustodies(),
  lifeInsuranceCovered: '',
  lifeInsuranceClass: '',
  medicalInsuranceCovered: '',
  medicalInsuranceClass: '',
  medicalCompanyCoverage: '',
  medicalInsuranceNumber: '',
  familyMedical: [],
  vacationEntitlement: '',
  basicSalary: '0',
  fixedTransportation: '0',
  fixedHousing: '0',
  mobileAllowance: '0',
  educationAllowance: '0',
  otherFixedAllowances: '0',
  taxYearKey: '2026-12',
  taxpayerStatus: '',
  taxMonths: '12',
  claimAdditionalExemptions: '',
  eligibleExpenseAmount: '0',
  taxAdditionalEarnings: '0',
  visaNumber: '',
  visaExpiryDate: null,
  workPermitNumber: '',
  workPermitExpiryDate: null,
  ticketDetails: '',
  documents: emptyDocuments(),
}

export function buildFamilyMedicalRows(form) {
  if (form.maritalStatus !== 'married') return []
  const rows = []
  const spouseLabel = [form.spouseFirstName, form.spouseMiddleName, form.spouseFamilyName]
    .filter(Boolean)
    .join(' ') || form.spouseName
  if (spouseLabel) {
    const existing = (form.familyMedical || []).find((row) => row.key === 'spouse')
    rows.push({
      key: 'spouse',
      name: spouseLabel,
      covered: existing?.covered || '',
      class: existing?.class || '',
      companyCoverage: existing?.companyCoverage || '',
    })
  }
  ;(form.dependents || []).forEach((item, index) => {
    const dep = normalizeDependent(item)
    if (!dep.name) return
    const key = `dependent-${index}`
    const existing = (form.familyMedical || []).find((row) => row.key === key)
    rows.push({
      key,
      name: dep.name,
      covered: existing?.covered || '',
      class: existing?.class || '',
      companyCoverage: existing?.companyCoverage || '',
    })
  })
  return rows
}

export function socialSecurityCalc(form) {
  const { basic, transport, housing, education } = salaryTotals(form)
  // Mobile allowance SS eligibility pending client confirmation — excluded for now.
  const eligibleAllowances = transport + housing + education
  const applicable = basic + eligibleAllowances
  const capped = Math.min(SS_MAX_APPLICABLE_WAGE, applicable)
  const employeeShare = capped * SS_EMPLOYEE_RATE
  const companyShare = capped * SS_COMPANY_RATE
  return {
    basic,
    eligibleAllowances,
    applicable,
    total: applicable,
    maxWage: SS_MAX_APPLICABLE_WAGE,
    capped,
    employeeRate: SS_EMPLOYEE_RATE,
    companyRate: SS_COMPANY_RATE,
    employeeShare,
    companyShare,
    totalContribution: employeeShare + companyShare,
  }
}

export function pickExtendedFromEmployee(employee) {
  const docs = emptyDocuments()
  for (const slot of DOC_SLOTS) {
    docs[slot] = employee.documents?.[slot] || null
  }
  return {
    preferredName: employee.preferredName || '',
    languages: employee.languages || '',
    bloodType: employee.bloodType || '',
    dateOfBirth: employee.dateOfBirth || null,
    hasDisability: Boolean(employee.hasDisability),
    disabilityType: employee.disabilityType || '',
    mobileNumber: employee.mobileNumber || '',
    emergencyNumber: employee.emergencyNumber || '',
    emergencyBelongsTo: employee.emergencyBelongsTo || '',
    address: employee.address || '',
    city: employee.city || '',
    area: employee.area || '',
    street: employee.street || '',
    building: employee.building || '',
    apartment: employee.apartment || '',
    postalCode: employee.postalCode || '',
    poBox: employee.poBox || '',
    motherFirstName: employee.motherFirstName || '',
    motherFamilyName: employee.motherFamilyName || '',
    noCriminalRecordNumber: employee.noCriminalRecordNumber || '',
    noCriminalRecordDate: employee.noCriminalRecordDate || null,
    religion: employee.religion || '',
    passportNumber: employee.passportNumber || '',
    passportIssueDate: employee.passportIssueDate || null,
    passportExpiryDate: employee.passportExpiryDate || null,
    socialSecurityNumber: employee.socialSecurityNumber || '',
    taxNumber: employee.taxNumber || '',
    nationalId: employee.nationalId || '',
    ministryOfLaborNumber: employee.ministryOfLaborNumber || '',
    degree: employee.degree || '',
    instituteName: employee.instituteName || '',
    educationCountry: employee.educationCountry || '',
    graduationYear: employee.graduationYear || '',
    specialization: employee.specialization || '',
    bankName: employee.bankName || '',
    bankBranch: employee.bankBranch || '',
    iban: employee.iban || '',
    accountNumber: employee.accountNumber || '',
    custodies: { ...emptyCustodies(), ...(employee.custodies || {}) },
    lifeInsuranceCovered: employee.lifeInsuranceCovered || '',
    lifeInsuranceClass: employee.lifeInsuranceClass || '',
    medicalInsuranceCovered: employee.medicalInsuranceCovered || '',
    medicalInsuranceClass: employee.medicalInsuranceClass || '',
    medicalCompanyCoverage: employee.medicalCompanyCoverage || '',
    medicalInsuranceNumber: employee.medicalInsuranceNumber || '',
    familyMedical: Array.isArray(employee.familyMedical) ? employee.familyMedical : [],
    vacationEntitlement: employee.vacationEntitlement || '',
    basicSalary: String(employee.basicSalary ?? 0),
    fixedTransportation: String(employee.fixedTransportation ?? 0),
    fixedHousing: String(employee.fixedHousing ?? 0),
    mobileAllowance: String(employee.mobileAllowance ?? 0),
    educationAllowance: String(employee.educationAllowance ?? 0),
    otherFixedAllowances: String(employee.otherFixedAllowances ?? 0),
    taxYearKey: employee.taxYearKey === '2020-2021' ? '2026-12' : (employee.taxYearKey || '2026-12'),
    taxpayerStatus: employee.taxpayerStatus || '',
    taxMonths: String(employee.taxMonths ?? 12),
    claimAdditionalExemptions: employee.claimAdditionalExemptions || '',
    eligibleExpenseAmount: String(employee.eligibleExpenseAmount ?? 0),
    taxAdditionalEarnings: String(employee.taxAdditionalEarnings ?? 0),
    visaNumber: employee.visaNumber || '',
    visaExpiryDate: employee.visaExpiryDate || null,
    workPermitNumber: employee.workPermitNumber || '',
    workPermitExpiryDate: employee.workPermitExpiryDate || null,
    ticketDetails: employee.ticketDetails || '',
    documents: docs,
  }
}

export function extendedBodyFromForm(form) {
  return {
    preferredName: form.preferredName,
    languages: form.languages,
    bloodType: form.bloodType,
    dateOfBirth: form.dateOfBirth,
    hasDisability: Boolean(form.hasDisability),
    disabilityType: form.hasDisability ? form.disabilityType : '',
    mobileNumber: form.mobileNumber,
    emergencyNumber: form.emergencyNumber,
    emergencyBelongsTo: form.emergencyBelongsTo,
    address: form.address,
    city: form.city,
    area: form.area,
    street: form.street,
    building: form.building,
    apartment: form.apartment,
    postalCode: form.postalCode,
    poBox: form.poBox,
    motherFirstName: form.motherFirstName,
    motherFamilyName: form.motherFamilyName,
    noCriminalRecordNumber: form.noCriminalRecordNumber,
    noCriminalRecordDate: form.noCriminalRecordDate,
    religion: form.religion,
    passportNumber: form.passportNumber,
    passportIssueDate: form.passportIssueDate,
    passportExpiryDate: form.passportExpiryDate,
    socialSecurityNumber: form.socialSecurityNumber,
    taxNumber: form.taxNumber,
    nationalId: form.nationalId,
    ministryOfLaborNumber: form.ministryOfLaborNumber,
    degree: form.degree,
    instituteName: form.instituteName,
    educationCountry: form.educationCountry,
    graduationYear: form.graduationYear,
    specialization: form.specialization,
    bankName: form.bankName,
    bankBranch: form.bankBranch,
    iban: form.iban,
    accountNumber: form.accountNumber,
    custodies: form.custodies,
    lifeInsuranceCovered: form.lifeInsuranceCovered,
    lifeInsuranceClass: form.lifeInsuranceClass,
    medicalInsuranceCovered: form.medicalInsuranceCovered,
    medicalInsuranceClass: form.medicalInsuranceClass,
    medicalCompanyCoverage: form.medicalCompanyCoverage,
    medicalInsuranceNumber: form.medicalInsuranceNumber,
    familyMedical: form.maritalStatus === 'married' ? buildFamilyMedicalRows(form) : [],
    vacationEntitlement: form.vacationEntitlement,
    basicSalary: Number(form.basicSalary) || 0,
    fixedTransportation: Number(form.fixedTransportation) || 0,
    fixedHousing: Number(form.fixedHousing) || 0,
    mobileAllowance: Number(form.mobileAllowance) || 0,
    educationAllowance: Number(form.educationAllowance) || 0,
    otherFixedAllowances: Number(form.otherFixedAllowances) || 0,
    taxYearKey: form.taxYearKey || '2026-12',
    taxpayerStatus: form.taxpayerStatus || '',
    taxMonths: Number(form.taxMonths) || 12,
    claimAdditionalExemptions: form.claimAdditionalExemptions || '',
    eligibleExpenseAmount: Number(form.eligibleExpenseAmount) || 0,
    taxAdditionalEarnings: Number(form.taxAdditionalEarnings) || 0,
    visaNumber: form.visaNumber,
    visaExpiryDate: form.visaExpiryDate,
    workPermitNumber: form.workPermitNumber,
    workPermitExpiryDate: form.workPermitExpiryDate,
    ticketDetails: form.ticketDetails,
  }
}

export async function syncEmployeeDocuments(employeeId, pendingDocs) {
  for (const slot of DOC_SLOTS) {
    const file = pendingDocs?.[slot]
    if (!file) continue
    const body = new FormData()
    body.append('file', file)
    await api(`/api/employees/${employeeId}/documents/${slot}`, { method: 'POST', body })
  }
}
