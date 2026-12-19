const mongoose = require('mongoose');

/**
 * App user account.
 * Roles used for leave approvals later:
 * - employee: day-to-day staff (clock in, request leave)
 * - hod: department head (first leave/OT approval)
 * - hr: HR manager (second approval)
 * - finance: finance manager (final approval)
 * - company: company admin (team, policy, user management)
 * - super_admin: platform admin (register companies)
 */
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['super_admin', 'company', 'employee', 'hod', 'hr', 'finance'],
      required: true,
    },
    // Company-created role definition (name shown in UI); `role` stays the system kind
    customRole: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: null },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    jobTitle: { type: String, trim: true, default: '' },
    // Auto-generated staff code (unique per company), e.g. EMP-0001
    employeeCode: { type: String, trim: true, default: '' },
    // Bilingual legal name parts (display `name` is derived from English parts)
    firstName: { type: String, trim: true, default: '' },
    secondName: { type: String, trim: true, default: '' },
    thirdName: { type: String, trim: true, default: '' },
    familyName: { type: String, trim: true, default: '' },
    arabicFirstName: { type: String, trim: true, default: '' },
    arabicSecondName: { type: String, trim: true, default: '' },
    arabicThirdName: { type: String, trim: true, default: '' },
    arabicFamilyName: { type: String, trim: true, default: '' },
    placeOfBirth: { type: String, trim: true, default: '' },
    // Used by leave policy (maternity / paternity) — required on create/update
    gender: {
      type: String,
      enum: ['female', 'male', ''],
      default: '',
      required: true,
    },
    // Used by leave policy (14 vs 21 annual days by years of service)
    hireDate: { type: String, default: null },
    // Org placement (section falls back to department name when dept has none)
    section: { type: String, trim: true, default: '' },
    grade: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', default: null },
    // Employee classification — separate from contract period
    employeeType: {
      type: String,
      // legacy unlimited/limited kept until migrateHrProfile rewrites them
      enum: ['employee', 'expat', 'trainee', 'part_time', 'unlimited', 'limited'],
      default: 'employee',
    },
    contractType: {
      type: String,
      enum: ['unlimited', 'limited'],
      default: 'unlimited',
    },
    contractStartDate: { type: String, default: null },
    contractEndDate: { type: String, default: null },
    // Fixed 90-day notice; reminders fire on day 45 and day 80 from noticeStartDate
    noticePeriodDays: { type: Number, default: 90, min: 0 },
    noticeStartDate: { type: String, default: null },
    // HOD/HR feedback on limited-contract renewal (from HR Notifications)
    contractRenewalDecision: {
      type: String,
      enum: ['', 'yes', 'no'],
      default: '',
    },
    contractRenewalDecidedAt: { type: String, default: null },
    nationality: { type: String, trim: true, default: '' },
    // Family (feeds tax + medical insurance later)
    maritalStatus: {
      type: String,
      enum: ['', 'single', 'married'],
      default: '',
    },
    spouseName: { type: String, trim: true, default: '' },
    spouseFirstName: { type: String, trim: true, default: '' },
    spouseMiddleName: { type: String, trim: true, default: '' },
    spouseFamilyName: { type: String, trim: true, default: '' },
    spouseArabicFirstName: { type: String, trim: true, default: '' },
    spouseArabicMiddleName: { type: String, trim: true, default: '' },
    spouseArabicFamilyName: { type: String, trim: true, default: '' },
    spouseEmployed: { type: String, enum: ['', 'yes', 'no'], default: '' },
    spouseGender: { type: String, enum: ['', 'male', 'female'], default: '' },
    spouseRelationship: { type: String, enum: ['', 'husband', 'wife'], default: '' },
    spouseDateOfBirth: { type: String, default: null },
    spouseNationalId: { type: String, trim: true, default: '' },
    spouseSocialSecurityNumber: { type: String, trim: true, default: '' },
    spouseTaxNumber: { type: String, trim: true, default: '' },
    // Dependents: objects { name, gender, dateOfBirth, relationship }; legacy string names still load
    dependents: { type: [mongoose.Schema.Types.Mixed], default: [] },
    // Personal extras
    preferredName: { type: String, trim: true, default: '' },
    languages: { type: String, trim: true, default: '' },
    bloodType: {
      type: String,
      enum: ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
      default: '',
    },
    // Contact
    mobileNumber: { type: String, trim: true, default: '' },
    emergencyNumber: { type: String, trim: true, default: '' },
    emergencyBelongsTo: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    area: { type: String, trim: true, default: '' },
    street: { type: String, trim: true, default: '' },
    building: { type: String, trim: true, default: '' },
    apartment: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    poBox: { type: String, trim: true, default: '' },
    // Government (feeds SS/Tax + payroll later)
    motherFirstName: { type: String, trim: true, default: '' },
    motherFamilyName: { type: String, trim: true, default: '' },
    noCriminalRecordNumber: { type: String, trim: true, default: '' },
    noCriminalRecordDate: { type: String, default: null },
    religion: {
      type: String,
      enum: ['', 'muslim', 'christian', 'buddhist', 'hindu', 'other'],
      default: '',
    },
    passportNumber: { type: String, trim: true, default: '' },
    passportIssueDate: { type: String, default: null },
    passportExpiryDate: { type: String, default: null },
    socialSecurityNumber: { type: String, trim: true, default: '' },
    taxNumber: { type: String, trim: true, default: '' },
    nationalId: { type: String, trim: true, default: '' },
    ministryOfLaborNumber: { type: String, trim: true, default: '' },
    // Education
    degree: { type: String, trim: true, default: '' },
    instituteName: { type: String, trim: true, default: '' },
    educationCountry: { type: String, trim: true, default: '' },
    graduationYear: { type: String, trim: true, default: '' },
    specialization: { type: String, trim: true, default: '' },
    // Bank
    bankName: { type: String, trim: true, default: '' },
    bankBranch: { type: String, trim: true, default: '' },
    iban: { type: String, trim: true, default: '' },
    accountNumber: { type: String, trim: true, default: '' },
    // Custodies: not_assigned | assigned | returned
    custodies: {
      cashFlow: { type: String, default: 'not_assigned' },
      car: { type: String, default: 'not_assigned' },
      laptop: { type: String, default: 'not_assigned' },
      mobile: { type: String, default: 'not_assigned' },
      officeKeys: { type: String, default: 'not_assigned' },
      tools: { type: String, default: 'not_assigned' },
      locker: { type: String, default: 'not_assigned' },
      uniform: { type: String, default: 'not_assigned' },
      other: { type: String, default: 'not_assigned' },
    },
    // Insurance
    lifeInsuranceCovered: { type: String, enum: ['', 'yes', 'no'], default: '' },
    lifeInsuranceClass: { type: String, enum: ['', 'A', 'B'], default: '' },
    medicalInsuranceCovered: { type: String, enum: ['', 'yes', 'no'], default: '' },
    medicalInsuranceClass: { type: String, enum: ['', 'A', 'B', 'C'], default: '' },
    medicalCompanyCoverage: { type: String, enum: ['', '100', '75', '50', '25', '0'], default: '' },
    medicalInsuranceNumber: { type: String, trim: true, default: '' },
    // Family medical rows: { key, name, covered, class, companyCoverage }
    familyMedical: {
      type: [{
        key: { type: String, trim: true },
        name: { type: String, trim: true, default: '' },
        covered: { type: String, enum: ['', 'yes', 'no'], default: '' },
        class: { type: String, enum: ['', 'A', 'B', 'C'], default: '' },
        companyCoverage: { type: String, enum: ['', '100', '75', '50', '25', '0'], default: '' },
      }],
      default: [],
    },
    // Vacation entitlement (manual select; rules: <5y → 14, ≥5y/managers → 21)
    vacationEntitlement: { type: String, enum: ['', '14', '21'], default: '' },
    // Payroll inputs for SS / fixed income (tax formula later)
    basicSalary: { type: Number, default: 0, min: 0 },
    fixedTransportation: { type: Number, default: 0, min: 0 },
    fixedHousing: { type: Number, default: 0, min: 0 },
    mobileAllowance: { type: Number, default: 0, min: 0 },
    educationAllowance: { type: Number, default: 0, min: 0 },
    otherFixedAllowances: { type: Number, default: 0, min: 0 },
    // Income tax preview inputs (not production payroll withholding)
    taxYearKey: { type: String, trim: true, default: '2026-12' },
    taxpayerStatus: { type: String, enum: ['', 'individual', 'supporter'], default: '' },
    taxMonths: { type: Number, default: 12, min: 1, max: 12 },
    claimAdditionalExemptions: { type: String, enum: ['', 'yes', 'no'], default: '' },
    eligibleExpenseAmount: { type: Number, default: 0, min: 0 },
    // Legacy field retained for backward compatibility; no longer used by Dec 2026 tax policy
    eligibleChildIndexes: { type: [Number], default: [] },
    taxAdditionalEarnings: { type: Number, default: 0, min: 0 },
    // Expat-only
    visaNumber: { type: String, trim: true, default: '' },
    visaExpiryDate: { type: String, default: null },
    workPermitNumber: { type: String, trim: true, default: '' },
    workPermitExpiryDate: { type: String, default: null },
    ticketDetails: { type: String, trim: true, default: '' },
    // Employee documents (PDF / images under uploads/employees/)
    documents: {
      passport: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      nationalId: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      visa: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      workPermit: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      medicalInsuranceCard: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      noCriminalRecord: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      cv: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      educationCertificates: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      employmentCertificates: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      otherCertificates: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      familyBook: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
      bankDetails: {
        name: { type: String, trim: true, default: '' },
        size: { type: Number, default: 0 },
        type: { type: String, trim: true, default: '' },
        path: { type: String, trim: true, default: '' },
      },
    },
    hasDisability: { type: Boolean, default: false },
    disabilityType: {
      type: String,
      enum: ['', 'physical', 'sensory', 'intellectual', 'psychosocial', 'neurological'],
      default: '',
    },
    dateOfBirth: { type: String, default: null },
    // ISO date when employment ended; null = active
    resignedAt: { type: String, default: null },
    // ISO date probation ends (default hireDate + 90 days when unset)
    probationEndDate: { type: String, default: null },
    // Optional daily cost used for leave-balance financial value in reports
    dailyLeaveCost: { type: Number, default: 0, min: 0 },
    // Company-admin grants (extras beyond role defaults)
    canAccessDashboard: { type: Boolean, default: false },
    canAccessReports: { type: Boolean, default: false },
    // Ordered leave approvers (any staff: Manager, HOD, HR, …). Empty = not configured yet.
    leaveApprovalChain: {
      type: [
        {
          user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        },
      ],
      default: [],
    },
    // Legacy fixed stages — still read when leaveApprovalChain is empty
    leaveApprovers: {
      hod: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      hr: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      finance: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
  },
  { timestamps: true },
);

userSchema.index(
  { company: 1, employeeCode: 1 },
  {
    unique: true,
    partialFilterExpression: { employeeCode: { $type: 'string', $gt: '' } },
  },
);

module.exports = mongoose.model('User', userSchema);
