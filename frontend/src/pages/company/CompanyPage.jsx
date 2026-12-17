import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DatePicker, EmailInput, Input, PageHeader, PasswordInput, Select, Table } from '../../design-system'
import { cn } from '../../design-system/utils/cn'
import { api } from '../../lib/api'
import { parseISODate, toISODate } from '../../lib/attendance'
import { countryOptions } from '../../lib/countries'
import { DashboardShell } from '../../components/DashboardShell'
import { EmployeeProfileExtraSections } from './EmployeeProfileExtraSections'
import {
  BLOOD_TYPE_OPTIONS,
  DISABILITY_TYPE_OPTIONS,
  emptyPendingDocuments,
  extendedBodyFromForm,
  extendedEmptyFields,
  pickExtendedFromEmployee,
  syncEmployeeDocuments,
  YES_NO_OPTIONS,
} from './employeeProfileExtras'

const PROFILE_SECTIONS = [
  { id: 'personal', label: 'Personal Information' },
  { id: 'employment', label: 'Employment & Contract' },
  { id: 'family', label: 'Family Information' },
  { id: 'contact', label: 'Contact Details' },
  { id: 'government', label: 'Government Information' },
  { id: 'education', label: 'Education' },
  { id: 'bank', label: 'Bank Details' },
  { id: 'custodies', label: 'Custodies' },
  { id: 'insurance', label: 'Insurance' },
  { id: 'vacation', label: 'Vacation Entitlement' },
  { id: 'social', label: 'Social Security & Tax' },
  { id: 'expat', label: 'Expatriate Information' },
  { id: 'documents', label: 'Employee Documents' },
]

const emptyForm = {
  employeeCode: '',
  firstName: '',
  secondName: '',
  thirdName: '',
  familyName: '',
  arabicFirstName: '',
  arabicSecondName: '',
  arabicThirdName: '',
  arabicFamilyName: '',
  placeOfBirth: '',
  nationality: '',
  email: '',
  password: '',
  jobTitle: '',
  departmentId: '',
  section: '',
  gradeId: '',
  employeeType: 'employee',
  contractType: 'unlimited',
  contractStartDate: null,
  contractEndDate: null,
  noticePeriodDays: '90',
  noticeStartDate: null,
  roleId: '',
  gender: '',
  hireDate: null,
  dailyLeaveCost: '0',
  leaveApprovalChain: [],
  maritalStatus: '',
  spouseName: '',
  spouseFirstName: '',
  spouseMiddleName: '',
  spouseFamilyName: '',
  spouseArabicFirstName: '',
  spouseArabicMiddleName: '',
  spouseArabicFamilyName: '',
  spouseEmployed: '',
  spouseNationalId: '',
  spouseSocialSecurityNumber: '',
  spouseTaxNumber: '',
  dependents: [],
  ...extendedEmptyFields,
}

const EMPLOYEE_TYPE_OPTIONS = [
  { value: 'employee', label: 'Employee' },
  { value: 'expat', label: 'Expat' },
  { value: 'trainee', label: 'Trainee' },
  { value: 'part_time', label: 'Part-time' },
]

const CONTRACT_TYPE_OPTIONS = [
  { value: 'unlimited', label: 'Unlimited Period Contract' },
  { value: 'limited', label: 'Limited Period Contract' },
]

const ROLE_KIND_RANK = {
  finance: 0,
  hr: 1,
  hod: 2,
  employee: 9,
}

function roleKindRank(kind) {
  return Object.prototype.hasOwnProperty.call(ROLE_KIND_RANK, kind) ? ROLE_KIND_RANK[kind] : 5
}

const MAX_APPROVERS = 8

const ROLE_LABEL = {
  employee: 'Employee',
  hod: 'HOD',
  hr: 'HR manager',
  finance: 'Finance manager',
}

function approverLabel(person) {
  if (!person) return ''
  const roleBit = person.roleLabel
    || person.customRole?.name
    || ROLE_LABEL[person.role]
    || person.jobTitle
    || person.role
    || ''
  const deptBit = person.department?.name || person.departmentName || ''
  const bits = [roleBit, deptBit].filter(Boolean)
  return bits.length ? `${person.name} (${bits.join(' · ')})` : person.name
}

const APPROVER_ROLE_RANK = {
  finance: 0,
  hr: 1,
  hod: 2,
  employee: 9,
}

function displayRole(employee) {
  return employee.roleLabel || employee.customRole?.name || ROLE_LABEL[employee.role] || employee.role
}

function splitLegacyName(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) {
    return { firstName: '', secondName: '', thirdName: '', familyName: '' }
  }
  if (parts.length === 1) {
    return { firstName: parts[0], secondName: '', thirdName: '', familyName: '' }
  }
  if (parts.length === 2) {
    return { firstName: parts[0], secondName: '', thirdName: '', familyName: parts[1] }
  }
  if (parts.length === 3) {
    return { firstName: parts[0], secondName: parts[1], thirdName: '', familyName: parts[2] }
  }
  return {
    firstName: parts[0],
    secondName: parts[1],
    thirdName: parts.slice(2, -1).join(' '),
    familyName: parts[parts.length - 1],
  }
}

const ROLE_TONE = {
  employee: 'neutral',
  hod: 'primary',
  hr: 'accent',
  finance: 'success',
}

export default function CompanyPage() {
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [roles, setRoles] = useState([])
  const [grades, setGrades] = useState([])
  const [approverCandidates, setApproverCandidates] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [pendingDocs, setPendingDocs] = useState(emptyPendingDocuments)
  const [section, setSection] = useState('personal')
  const [editingEmployeeId, setEditingEmployeeId] = useState('')
  const [formMode, setFormMode] = useState('create') // create | edit | view
  const [fieldError, setFieldError] = useState(null)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadingPeople, setLoadingPeople] = useState(true)
  const [saving, setSaving] = useState(false)
  const nationalityOptions = useMemo(() => countryOptions(), [])
  const readOnly = formMode === 'view'

  useEffect(() => {
    if (!fieldError?.field) return undefined
    const node = document.querySelector(`[data-field="${fieldError.field}"]`)
    if (!node) return undefined
    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const focusable = node.querySelector('input, textarea, button, [role="combobox"]')
    if (focusable && typeof focusable.focus === 'function') {
      window.setTimeout(() => focusable.focus(), 150)
    }
    return undefined
  }, [fieldError])

  function clearErrors() {
    setFieldError(null)
    setFormError('')
  }

  function errFor(field) {
    return fieldError?.field === field ? fieldError.message : undefined
  }

  function showFieldIssue(sectionId, field, message) {
    setFormError('')
    setNotice('')
    setSection(sectionId)
    setFieldError({ field, message })
  }

  function defaultEmployeeRoleId(list) {
    const items = list || []
    const employeeRole = items.find((role) => role.kind === 'employee' && /^employee$/i.test(role.name))
      || items.find((role) => role.kind === 'employee')
    return employeeRole?.id || items[items.length - 1]?.id || ''
  }

  function blankForm(roleList = roles, employeeCode = '') {
    return { ...emptyForm, roleId: defaultEmployeeRoleId(roleList), employeeCode }
  }

  function applyEmployeesPayload(data) {
    const nextRoles = Array.isArray(data.roles) ? data.roles : []
    setEmployees(data.employees || [])
    setRoles(nextRoles)
    setGrades(Array.isArray(data.grades) ? data.grades : [])
    setApproverCandidates(Array.isArray(data.leaveApproverCandidates) ? data.leaveApproverCandidates : [])
  }

  async function loadNextCode() {
    const data = await api('/api/employees/next-code')
    return data.employeeCode || ''
  }

  useEffect(() => {
    if (editingEmployeeId || form.roleId || roles.length === 0) return undefined
    setForm((current) => ({ ...current, roleId: defaultEmployeeRoleId(roles) }))
    return undefined
  }, [roles, editingEmployeeId, form.roleId])

  const roleOptions = useMemo(
    () => [...roles]
      .sort((a, b) => {
        const rankA = roleKindRank(a.kind)
        const rankB = roleKindRank(b.kind)
        if (rankA !== rankB) return rankA - rankB
        return String(a.name).localeCompare(String(b.name))
      })
      .map((role) => ({ value: role.id, label: role.name })),
    [roles],
  )

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === form.roleId) || null,
    [roles, form.roleId],
  )

  const selectedDepartment = useMemo(
    () => departments.find((department) => department.id === form.departmentId) || null,
    [departments, form.departmentId],
  )

  const sectionOptions = useMemo(() => {
    if (!selectedDepartment) return []
    const sections = Array.isArray(selectedDepartment.sections) ? selectedDepartment.sections.filter(Boolean) : []
    const names = sections.length ? sections : [selectedDepartment.name]
    return names.map((name) => ({ value: name, label: name }))
  }, [selectedDepartment])

  useEffect(() => {
    if (!selectedDepartment) {
      if (form.section) setForm((current) => ({ ...current, section: '' }))
      return
    }
    const allowed = sectionOptions.map((item) => item.value)
    if (!allowed.includes(form.section)) {
      setForm((current) => ({
        ...current,
        section: allowed.length === 1 ? allowed[0] : '',
      }))
    }
  }, [selectedDepartment, sectionOptions, form.section])

  const employeesByHierarchy = useMemo(() => {
    function roleSortParts(person) {
      const kind = person.customRole?.kind || person.role
      const label = displayRole(person)
      const bareEmployee = kind === 'employee' && /^employee$/i.test(String(label).trim())
      return {
        kindRank: roleKindRank(kind),
        labelRank: bareEmployee ? 1 : 0,
        label: String(label || ''),
        name: String(person.name || ''),
      }
    }
    return [...employees].sort((a, b) => {
      const left = roleSortParts(a)
      const right = roleSortParts(b)
      if (left.kindRank !== right.kindRank) return left.kindRank - right.kindRank
      if (left.labelRank !== right.labelRank) return left.labelRank - right.labelRank
      if (left.label !== right.label) return left.label.localeCompare(right.label)
      return left.name.localeCompare(right.name)
    })
  }, [employees])

  async function loadEmployees() {
    const data = await api('/api/employees')
    applyEmployeesPayload(data)
  }

  useEffect(() => {
    let active = true
    Promise.all([
      api('/api/employees'),
      api('/api/departments'),
      api('/api/employees/next-code'),
    ])
      .then(([people, depts, code]) => {
        if (!active) return
        applyEmployeesPayload(people)
        setDepartments(depts.departments || [])
        setForm((current) => (
          current.employeeCode || editingEmployeeId
            ? current
            : { ...current, employeeCode: code.employeeCode || '', roleId: current.roleId || defaultEmployeeRoleId(people.roles || []) }
        ))
      })
      .catch((err) => {
        if (active) setFormError(err.message)
      })
      .finally(() => {
        if (active) setLoadingPeople(false)
      })
    return () => {
      active = false
    }
  }, [])

  const missingApproverCount = employees.filter((employee) => !employee.leaveApproverConfigured).length

  const approverById = useMemo(() => {
    const map = new Map()
    for (const person of employees) {
      if (!person?.id) continue
      map.set(String(person.id), person)
    }
    for (const person of approverCandidates) {
      if (!person?.id) continue
      map.set(String(person.id), { ...(map.get(String(person.id)) || {}), ...person })
    }
    return map
  }, [employees, approverCandidates])

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  function addApproverRow() {
    clearErrors()
    setForm((current) => {
      if (current.leaveApprovalChain.length >= MAX_APPROVERS) return current
      return { ...current, leaveApprovalChain: [...current.leaveApprovalChain, ''] }
    })
  }

  function updateApproverRow(index, value) {
    clearErrors()
    setForm((current) => {
      const next = [...current.leaveApprovalChain]
      next[index] = value
      return { ...current, leaveApprovalChain: next }
    })
  }

  function removeApproverRow(index) {
    setForm((current) => ({
      ...current,
      leaveApprovalChain: current.leaveApprovalChain.filter((_, i) => i !== index),
    }))
  }

  function candidateOptionsFor(index) {
    const selected = new Set(
      form.leaveApprovalChain
        .filter((id, i) => id && i !== index)
        .map(String),
    )
    const byId = new Map()
    for (const person of employees) {
      if (!person?.id) continue
      byId.set(String(person.id), {
        id: String(person.id),
        name: person.name || '',
        role: person.role || '',
        roleLabel: person.roleLabel || person.customRole?.name || ROLE_LABEL[person.role] || '',
        customRole: person.customRole || null,
        jobTitle: person.jobTitle || '',
        department: person.department || null,
        departmentName: person.department?.name || '',
      })
    }
    for (const person of approverCandidates) {
      if (!person?.id) continue
      const id = String(person.id)
      const existing = byId.get(id) || {}
      byId.set(id, {
        ...existing,
        ...person,
        id,
        roleLabel: person.roleLabel || existing.roleLabel || ROLE_LABEL[person.role] || '',
        department: person.department || existing.department || null,
        departmentName: person.department?.name || person.departmentName || existing.departmentName || '',
      })
    }

    return [...byId.values()]
      .filter((person) => !editingEmployeeId || person.id !== editingEmployeeId)
      .sort((a, b) => {
        const rankA = Object.prototype.hasOwnProperty.call(APPROVER_ROLE_RANK, a.role)
          ? APPROVER_ROLE_RANK[a.role]
          : 5
        const rankB = Object.prototype.hasOwnProperty.call(APPROVER_ROLE_RANK, b.role)
          ? APPROVER_ROLE_RANK[b.role]
          : 5
        if (rankA !== rankB) return rankA - rankB
        return String(a.name).localeCompare(String(b.name))
      })
      .map((person) => ({
        value: person.id,
        label: approverLabel(person),
        disabled: selected.has(person.id),
      }))
  }

  function applyEmployeeDocuments(employee) {
    if (!employee) return
    setForm((current) => ({
      ...current,
      documents: pickExtendedFromEmployee(employee).documents,
    }))
  }

  function employeeToForm(employee) {
    const legacy = splitLegacyName(employee.name)
    return {
      employeeCode: employee.employeeCode || '',
      firstName: employee.firstName || legacy.firstName,
      secondName: employee.secondName || legacy.secondName,
      thirdName: employee.thirdName || legacy.thirdName,
      familyName: employee.familyName || legacy.familyName,
      arabicFirstName: employee.arabicFirstName || '',
      arabicSecondName: employee.arabicSecondName || '',
      arabicThirdName: employee.arabicThirdName || '',
      arabicFamilyName: employee.arabicFamilyName || '',
      placeOfBirth: employee.placeOfBirth || '',
      nationality: employee.nationality || '',
      email: employee.email || '',
      password: '',
      jobTitle: employee.jobTitle || '',
      departmentId: employee.department?.id || '',
      section: employee.section || '',
      gradeId: employee.grade?.id || '',
      employeeType: employee.employeeType || 'employee',
      contractType: employee.contractType || 'unlimited',
      contractStartDate: employee.contractStartDate ? parseISODate(employee.contractStartDate) : null,
      contractEndDate: employee.contractEndDate ? parseISODate(employee.contractEndDate) : null,
      noticePeriodDays: '90',
      noticeStartDate: employee.noticeStartDate ? parseISODate(employee.noticeStartDate) : null,
      roleId: employee.customRole?.id || defaultEmployeeRoleId(roles),
      gender: employee.gender || '',
      hireDate: employee.hireDate ? parseISODate(employee.hireDate) : null,
      dailyLeaveCost: String(employee.dailyLeaveCost ?? 0),
      leaveApprovalChain: Array.isArray(employee.leaveApprovalChain)
        ? employee.leaveApprovalChain.map(String)
        : [],
      maritalStatus: employee.maritalStatus || '',
      spouseName: employee.spouseName || '',
      spouseFirstName: employee.spouseFirstName || (employee.spouseName || '').split(/\s+/)[0] || '',
      spouseMiddleName: employee.spouseMiddleName || '',
      spouseFamilyName: employee.spouseFamilyName || '',
      spouseArabicFirstName: employee.spouseArabicFirstName || '',
      spouseArabicMiddleName: employee.spouseArabicMiddleName || '',
      spouseArabicFamilyName: employee.spouseArabicFamilyName || '',
      spouseEmployed: employee.spouseEmployed || '',
      spouseNationalId: employee.spouseNationalId || '',
      spouseSocialSecurityNumber: employee.spouseSocialSecurityNumber || '',
      spouseTaxNumber: employee.spouseTaxNumber || '',
      dependents: Array.isArray(employee.dependents) ? employee.dependents.map(String) : [],
      ...pickExtendedFromEmployee(employee),
      dateOfBirth: employee.dateOfBirth ? parseISODate(employee.dateOfBirth) : null,
      noCriminalRecordDate: employee.noCriminalRecordDate ? parseISODate(employee.noCriminalRecordDate) : null,
      passportIssueDate: employee.passportIssueDate ? parseISODate(employee.passportIssueDate) : null,
      passportExpiryDate: employee.passportExpiryDate ? parseISODate(employee.passportExpiryDate) : null,
      visaExpiryDate: employee.visaExpiryDate ? parseISODate(employee.visaExpiryDate) : null,
      workPermitExpiryDate: employee.workPermitExpiryDate ? parseISODate(employee.workPermitExpiryDate) : null,
    }
  }

  function openEmployeeForm(employee, mode) {
    setEditingEmployeeId(employee.id)
    setFormMode(mode)
    setSection('personal')
    clearErrors()
    setNotice('')
    setPendingDocs(emptyPendingDocuments())
    setForm(employeeToForm(employee))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function startViewEmployee(employee) {
    openEmployeeForm(employee, 'view')
  }

  function startEditEmployee(employee) {
    openEmployeeForm(employee, 'edit')
  }

  async function cancelEditEmployee() {
    setEditingEmployeeId('')
    setFormMode('create')
    setSection('personal')
    clearErrors()
    setNotice('')
    setPendingDocs(emptyPendingDocuments())
    try {
      const code = await loadNextCode()
      setForm(blankForm(roles, code))
    } catch {
      setForm(blankForm())
    }
  }

  function firstFormIssue() {
    return validateSection('personal')
      || validateSection('employment')
      || validateSection('family')
      || validateSection('insurance')
      || validateSection('vacation')
      || (form.employeeType === 'expat' ? validateSection('expat') : null)
  }

  async function onSubmit(event) {
    event.preventDefault()
    if (readOnly) return
    clearErrors()
    setNotice('')

    const issue = firstFormIssue()
    if (issue) {
      showFieldIssue(issue.section, issue.field, issue.message)
      return
    }

    setSaving(true)
    try {
      const body = {
        firstName: form.firstName,
        secondName: form.secondName,
        thirdName: form.thirdName,
        familyName: form.familyName,
        arabicFirstName: form.arabicFirstName,
        arabicSecondName: form.arabicSecondName,
        arabicThirdName: form.arabicThirdName,
        arabicFamilyName: form.arabicFamilyName,
        placeOfBirth: form.placeOfBirth,
        nationality: form.nationality,
        email: form.email,
        password: form.password,
        jobTitle: form.jobTitle,
        departmentId: form.departmentId,
        section: form.section,
        gradeId: form.gradeId,
        employeeType: form.employeeType,
        contractType: form.contractType,
        contractStartDate: form.contractStartDate ? toISODate(form.contractStartDate) : null,
        contractEndDate: form.contractType === 'limited' && form.contractEndDate
          ? toISODate(form.contractEndDate)
          : null,
        noticePeriodDays: 90,
        noticeStartDate: form.noticeStartDate ? toISODate(form.noticeStartDate) : null,
        roleId: form.roleId,
        gender: form.gender,
        hireDate: form.hireDate ? toISODate(form.hireDate) : null,
        dailyLeaveCost: Number(form.dailyLeaveCost) || 0,
        leaveApprovalChain: chain,
        maritalStatus: form.maritalStatus,
        spouseName: [form.spouseFirstName, form.spouseMiddleName, form.spouseFamilyName].filter(Boolean).join(' '),
        spouseFirstName: form.spouseFirstName,
        spouseMiddleName: form.spouseMiddleName,
        spouseFamilyName: form.spouseFamilyName,
        spouseArabicFirstName: form.spouseArabicFirstName,
        spouseArabicMiddleName: form.spouseArabicMiddleName,
        spouseArabicFamilyName: form.spouseArabicFamilyName,
        spouseEmployed: form.spouseEmployed,
        spouseNationalId: form.spouseNationalId,
        spouseSocialSecurityNumber: form.spouseSocialSecurityNumber,
        spouseTaxNumber: form.spouseTaxNumber,
        dependents: form.maritalStatus === 'married' ? form.dependents : [],
        ...extendedBodyFromForm({
          ...form,
          dateOfBirth: form.dateOfBirth ? toISODate(form.dateOfBirth) : null,
          noCriminalRecordDate: form.noCriminalRecordDate ? toISODate(form.noCriminalRecordDate) : null,
          passportIssueDate: form.passportIssueDate ? toISODate(form.passportIssueDate) : null,
          passportExpiryDate: form.passportExpiryDate ? toISODate(form.passportExpiryDate) : null,
          visaExpiryDate: form.visaExpiryDate ? toISODate(form.visaExpiryDate) : null,
          workPermitExpiryDate: form.workPermitExpiryDate ? toISODate(form.workPermitExpiryDate) : null,
        }),
      }
      if (editingEmployeeId) {
        await api(`/api/employees/${editingEmployeeId}`, {
          method: 'PATCH',
          body: {
            ...body,
            password: form.password || undefined,
          },
        })
        await syncEmployeeDocuments(editingEmployeeId, pendingDocs)
        setPendingDocs(emptyPendingDocuments())
        setNotice('Employee updated.')
        await cancelEditEmployee()
      } else {
        const created = await api('/api/employees', { method: 'POST', body })
        const newId = created.employee?.id
        if (newId) {
          await syncEmployeeDocuments(newId, pendingDocs)
        }
        setPendingDocs(emptyPendingDocuments())
        setFormMode('create')
        setEditingEmployeeId('')
        const code = await loadNextCode()
        setForm(blankForm(roles, code))
        setSection('personal')
        setNotice('Employee registered. They can sign in with the company email.')
      }
      await loadEmployees()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const visibleSections = PROFILE_SECTIONS.filter((item) => (
    item.id !== 'expat' || form.employeeType === 'expat'
  ))
  const sectionIndex = visibleSections.findIndex((item) => item.id === section)

  useEffect(() => {
    if (form.employeeType !== 'expat' && section === 'expat') {
      setSection('employment')
    }
  }, [form.employeeType, section])

  function validateSection(sectionId) {
    if (sectionId === 'personal') {
      if (!form.firstName.trim()) {
        return { section: 'personal', field: 'firstName', message: 'Enter the employee first name.' }
      }
      if (!form.email.trim()) {
        return { section: 'personal', field: 'email', message: 'Enter the company email.' }
      }
      if (!form.placeOfBirth.trim()) {
        return { section: 'personal', field: 'placeOfBirth', message: 'Enter place of birth.' }
      }
      if (!form.nationality) {
        return { section: 'personal', field: 'nationality', message: 'Select a nationality.' }
      }
      if (!form.gender) {
        return { section: 'personal', field: 'gender', message: 'Select gender.' }
      }
      if (form.hasDisability && !form.disabilityType) {
        return { section: 'personal', field: 'disabilityType', message: 'Choose a disability type.' }
      }
      return null
    }
    if (sectionId === 'employment') {
      if (!form.roleId) {
        return { section: 'employment', field: 'roleId', message: 'Choose a System Access role.' }
      }
      if (!form.employeeType) {
        return { section: 'employment', field: 'employeeType', message: 'Choose an employee type.' }
      }
      if (!form.contractType) {
        return { section: 'employment', field: 'contractType', message: 'Choose a contract type.' }
      }
      if (form.contractType === 'limited' && !form.contractEndDate) {
        return { section: 'employment', field: 'contractEndDate', message: 'Limited contracts need an end date.' }
      }
      if (selectedRole?.requiresDepartment && !form.departmentId) {
        return { section: 'employment', field: 'departmentId', message: 'Assign a department for this role.' }
      }
      if (form.departmentId && !form.section) {
        return { section: 'employment', field: 'section', message: 'Select a section for the department.' }
      }
      const chain = form.leaveApprovalChain.map((id) => String(id || '').trim()).filter(Boolean)
      if (chain.length === 0) {
        return { section: 'employment', field: 'leaveApprovers', message: 'Add at least one leave approver.' }
      }
      if (!editingEmployeeId && !form.password) {
        return { section: 'employment', field: 'password', message: 'Enter a password.' }
      }
      if (!editingEmployeeId && form.password && form.password.length < 8) {
        return { section: 'employment', field: 'password', message: 'Password must be at least 8 characters.' }
      }
      return null
    }
    if (sectionId === 'family') {
      if (!form.maritalStatus) {
        return { section: 'family', field: 'maritalStatus', message: 'Select marital status.' }
      }
      if (form.maritalStatus === 'married' && !form.spouseFirstName.trim()) {
        return { section: 'family', field: 'spouseFirstName', message: 'Enter the spouse first name.' }
      }
      return null
    }
    if (sectionId === 'insurance') {
      if (!form.lifeInsuranceCovered) {
        return { section: 'insurance', field: 'lifeInsuranceCovered', message: 'Choose Yes or No for life insurance.' }
      }
      if (form.lifeInsuranceCovered === 'yes' && !form.lifeInsuranceClass) {
        return { section: 'insurance', field: 'lifeInsuranceClass', message: 'Select life insurance class A or B.' }
      }
      if (!form.medicalInsuranceCovered) {
        return { section: 'insurance', field: 'medicalInsuranceCovered', message: 'Choose Yes or No for medical insurance.' }
      }
      if (form.medicalInsuranceCovered === 'yes' && !form.medicalInsuranceClass) {
        return { section: 'insurance', field: 'medicalInsuranceClass', message: 'Select medical insurance class.' }
      }
      if (form.medicalInsuranceCovered === 'yes' && !form.medicalCompanyCoverage) {
        return { section: 'insurance', field: 'medicalCompanyCoverage', message: 'Select company coverage %.' }
      }
      return null
    }
    if (sectionId === 'vacation') {
      if (!form.vacationEntitlement) {
        return { section: 'vacation', field: 'vacationEntitlement', message: 'Select 14 or 21 vacation days.' }
      }
      return null
    }
    if (sectionId === 'expat' && form.employeeType === 'expat') {
      if (!form.visaNumber.trim()) {
        return { section: 'expat', field: 'visaNumber', message: 'Enter visa number.' }
      }
      if (!form.visaExpiryDate) {
        return { section: 'expat', field: 'visaExpiryDate', message: 'Enter visa expiry date.' }
      }
      if (!form.workPermitNumber.trim()) {
        return { section: 'expat', field: 'workPermitNumber', message: 'Enter work permit number.' }
      }
      if (!form.workPermitExpiryDate) {
        return { section: 'expat', field: 'workPermitExpiryDate', message: 'Enter work permit expiry date.' }
      }
      return null
    }
    return null
  }

  function goToSection(nextId) {
    clearErrors()
    setSection(nextId)
  }

  function goNext() {
    if (!readOnly) {
      const issue = validateSection(section)
      if (issue) {
        showFieldIssue(issue.section, issue.field, issue.message)
        return
      }
    }
    if (sectionIndex < 0 || sectionIndex >= visibleSections.length - 1) return
    goToSection(visibleSections[sectionIndex + 1].id)
  }

  return (
    <DashboardShell title="Add User">
      <PageHeader
        title="Add User"
        description="Add and edit users across all profile tabs. Departments & Sections / Grades are under User management."
      />
      {!loadingPeople && missingApproverCount > 0 ? (
        <Alert className="mt-6" tone="warning" title="Existing users need leave approvers">
          {missingApproverCount} user{missingApproverCount === 1 ? '' : 's'} have no leave approvers yet.
          Edit each person and add at least one approver on the Employment tab.
        </Alert>
      ) : null}

      <div className="mt-6 flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>
              {formMode === 'view' ? 'View user' : editingEmployeeId ? 'Edit user' : 'Add user'}
            </CardTitle>
            <CardDescription>
              {editingEmployeeId
                ? `${form.firstName || 'Employee'} · ${form.employeeCode || 'No ID yet'}${formMode === 'view' ? ' · read only' : ''}`
                : 'Complete each tab, then Save. Expat tab appears only for Expat employees.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {notice ? (
              <Alert className="mb-4" tone="success" title={editingEmployeeId ? 'Saved' : 'Employee created'}>
                {notice}
              </Alert>
            ) : null}

            <form className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]" onSubmit={onSubmit}>
              <div className="flex flex-row gap-1 overflow-x-auto lg:flex-col">
                {visibleSections.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goToSection(item.id)}
                    className={cn(
                      'shrink-0 rounded-xl px-3 py-2 text-left text-sm transition',
                      section === item.id
                        ? 'bg-primary-light font-medium text-primary'
                        : 'text-muted hover:bg-surface hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex min-w-0 flex-col gap-4">
                <fieldset
                  disabled={readOnly}
                  className={cn('m-0 flex min-w-0 flex-col gap-4 border-0 p-0', readOnly && 'opacity-95')}
                >
                {section === 'personal' ? (
                  <>
                    <Input label="Employee ID" value={form.employeeCode} readOnly hint="Auto-generated" />
                    <div data-field="email">
                      <EmailInput
                        label="Company email"
                        required
                        value={form.email}
                        error={errFor('email')}
                        onChange={(event) => {
                          clearErrors()
                          update('email')(event)
                        }}
                      />
                    </div>
                    <p className="text-sm font-medium text-foreground">Employee name — English</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div data-field="firstName">
                        <Input
                          label="First name"
                          required
                          value={form.firstName}
                          error={errFor('firstName')}
                          onChange={(event) => {
                            clearErrors()
                            update('firstName')(event)
                          }}
                        />
                      </div>
                      <Input label="Second name" value={form.secondName} onChange={update('secondName')} />
                      <Input label="Third name" value={form.thirdName} onChange={update('thirdName')} />
                      <Input label="Family name" value={form.familyName} onChange={update('familyName')} />
                    </div>
                    <p className="text-sm font-medium text-foreground" dir="rtl">اسم الموظف — بالعربية</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Input label="الاسم الأول" dir="rtl" value={form.arabicFirstName} onChange={update('arabicFirstName')} />
                      <Input label="الاسم الثاني" dir="rtl" value={form.arabicSecondName} onChange={update('arabicSecondName')} />
                      <Input label="الاسم الثالث" dir="rtl" value={form.arabicThirdName} onChange={update('arabicThirdName')} />
                      <Input label="اسم العائلة" dir="rtl" value={form.arabicFamilyName} onChange={update('arabicFamilyName')} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div data-field="placeOfBirth">
                        <Input
                          label="Place of birth"
                          required
                          value={form.placeOfBirth}
                          error={errFor('placeOfBirth')}
                          onChange={(event) => {
                            clearErrors()
                            update('placeOfBirth')(event)
                          }}
                        />
                      </div>
                      <div data-field="nationality">
                        <Select
                          label="Nationality"
                          required
                          value={form.nationality}
                          error={errFor('nationality')}
                          onChange={(value) => {
                            clearErrors()
                            setForm((current) => ({ ...current, nationality: value }))
                          }}
                          placeholder="Select nationality"
                          options={nationalityOptions}
                        />
                      </div>
                      <div data-field="gender">
                        <Select
                          label="Gender"
                          required
                          value={form.gender}
                          error={errFor('gender')}
                          onChange={(value) => {
                            clearErrors()
                            setForm((current) => ({ ...current, gender: value }))
                          }}
                          placeholder="Select gender"
                          options={[
                            { value: 'female', label: 'Female' },
                            { value: 'male', label: 'Male' },
                          ]}
                        />
                      </div>
                      <DatePicker
                        label="Date of birth"
                        value={form.dateOfBirth}
                        onChange={(value) => {
                          clearErrors()
                          setForm((current) => ({ ...current, dateOfBirth: value }))
                        }}
                        hint="Used for birthday reminders on the dashboard"
                      />
                      <Input label="Preferred name" value={form.preferredName} onChange={update('preferredName')} />
                      <Input
                        label="Languages"
                        value={form.languages}
                        onChange={update('languages')}
                        placeholder="e.g. Arabic, English"
                      />
                      <Select
                        label="Blood type"
                        value={form.bloodType}
                        onChange={(value) => setForm((current) => ({ ...current, bloodType: value }))}
                        options={BLOOD_TYPE_OPTIONS}
                        placeholder="Select"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Select
                        label="Employee with disability"
                        value={form.hasDisability ? 'yes' : 'no'}
                        onChange={(value) => {
                          clearErrors()
                          setForm((current) => ({
                            ...current,
                            hasDisability: value === 'yes',
                            disabilityType: value === 'yes' ? current.disabilityType : '',
                          }))
                        }}
                        options={YES_NO_OPTIONS}
                      />
                      {form.hasDisability ? (
                        <div data-field="disabilityType">
                          <Select
                            label="Disability type"
                            required
                            value={form.disabilityType}
                            error={errFor('disabilityType')}
                            onChange={(value) => {
                              clearErrors()
                              setForm((current) => ({ ...current, disabilityType: value }))
                            }}
                            options={DISABILITY_TYPE_OPTIONS}
                            placeholder="Select type"
                          />
                        </div>
                      ) : null}
                    </div>
                  </>
                ) : null}

                {section === 'employment' ? (
                  <>
                    <div data-field="roleId">
                      <Select
                        label="System Access role"
                        required
                        value={form.roleId}
                        error={errFor('roleId')}
                        onChange={(value) => {
                          clearErrors()
                          setForm((current) => ({ ...current, roleId: value }))
                        }}
                        placeholder={roles.length ? 'Choose role' : 'Create roles first'}
                        options={roleOptions}
                        hint="Separate from Grade"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div data-field="employeeType">
                        <Select
                          label="Employee type"
                          required
                          value={form.employeeType}
                          error={errFor('employeeType')}
                          onChange={(value) => {
                            clearErrors()
                            setForm((current) => ({ ...current, employeeType: value }))
                          }}
                          options={EMPLOYEE_TYPE_OPTIONS}
                        />
                      </div>
                      <div data-field="contractType">
                        <Select
                          label="Contract type"
                          required
                          value={form.contractType}
                          error={errFor('contractType')}
                          onChange={(value) => {
                            clearErrors()
                            setForm((current) => ({
                              ...current,
                              contractType: value,
                              contractEndDate: value === 'unlimited' ? null : current.contractEndDate,
                            }))
                          }}
                          options={CONTRACT_TYPE_OPTIONS}
                          hint="Independent of employee type"
                        />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <DatePicker
                        label="Contract start date"
                        value={form.contractStartDate}
                        onChange={(value) => setForm((current) => ({ ...current, contractStartDate: value }))}
                      />
                      <div data-field="contractEndDate">
                        <DatePicker
                          label="Contract end date"
                          value={form.contractEndDate}
                          error={errFor('contractEndDate')}
                          onChange={(value) => {
                            clearErrors()
                            setForm((current) => ({ ...current, contractEndDate: value }))
                          }}
                          disabled={form.contractType !== 'limited'}
                          hint={form.contractType === 'limited' ? 'Required for limited contracts' : 'Not required for unlimited'}
                        />
                      </div>
                    </div>
                    <Input
                      label="Notice period (days)"
                      value="90"
                      readOnly
                      hint="Fixed at 90 days · reminders on day 45 and day 80"
                    />
                    <DatePicker
                      label="Notice start date"
                      value={form.noticeStartDate}
                      onChange={(value) => {
                        clearErrors()
                        setForm((current) => ({ ...current, noticeStartDate: value }))
                      }}
                      hint="Set when the employee begins notice. Leave empty if not on notice."
                    />
                    <Input label="Position" value={form.jobTitle} onChange={update('jobTitle')} />
                    <Select
                      label="Grade"
                      value={form.gradeId}
                      onChange={(value) => setForm((current) => ({ ...current, gradeId: value }))}
                      placeholder={grades.length ? 'Select grade' : 'Create grades first'}
                      options={grades.map((grade) => ({
                        value: grade.id,
                        label: `${grade.level}. ${grade.name}`,
                      }))}
                    />
                    <div data-field="departmentId">
                      <Select
                        label="Department"
                        required={Boolean(selectedRole?.requiresDepartment)}
                        value={form.departmentId}
                        error={errFor('departmentId')}
                        onChange={(value) => {
                          clearErrors()
                          setForm((current) => ({ ...current, departmentId: value, section: '' }))
                        }}
                        placeholder={selectedRole?.requiresDepartment ? 'Required for this role' : 'No department'}
                        options={departments.map((department) => ({ value: department.id, label: department.name }))}
                      />
                    </div>
                    <div data-field="section">
                      <Select
                        label="Section"
                        required={Boolean(form.departmentId)}
                        value={form.section}
                        error={errFor('section')}
                        onChange={(value) => {
                          clearErrors()
                          setForm((current) => ({ ...current, section: value }))
                        }}
                        placeholder={form.departmentId ? 'Select section' : 'Choose department first'}
                        options={sectionOptions}
                        disabled={!form.departmentId}
                        hint={!selectedDepartment?.sections?.length && form.departmentId ? 'Fallback: department name' : undefined}
                      />
                    </div>
                    <DatePicker
                      label="Hire date"
                      value={form.hireDate}
                      onChange={(value) => setForm((current) => ({ ...current, hireDate: value }))}
                    />
                    <Input
                      label="Daily leave cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.dailyLeaveCost}
                      onChange={update('dailyLeaveCost')}
                    />
                    <div
                      data-field="leaveApprovers"
                      className={cn(
                        'rounded-lg border p-3',
                        errFor('leaveApprovers') ? 'border-danger' : 'border-border',
                      )}
                    >
                      <p className="text-sm font-medium text-foreground">
                        Leave approvers
                        <span className="ml-0.5 text-danger">*</span>
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        Required · order leave should be approved (for example HOD → HR → Finance).
                      </p>
                      {errFor('leaveApprovers') ? (
                        <p className="mt-2 text-xs text-danger">{errFor('leaveApprovers')}</p>
                      ) : null}
                      {form.leaveApprovalChain.some(Boolean) ? (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-surface px-3 py-2">
                          {form.leaveApprovalChain.map((userId, index) => {
                            const person = approverById.get(String(userId))
                            if (!userId) return null
                            return (
                              <span key={`preview-${index}`} className="inline-flex items-center gap-1.5 text-xs">
                                {index > 0 ? <span className="text-muted" aria-hidden="true">→</span> : null}
                                <span className="rounded-md border border-border bg-background px-2 py-1 font-medium text-foreground">
                                  {person ? approverLabel(person) : 'Selected person'}
                                </span>
                              </span>
                            )
                          })}
                        </div>
                      ) : null}
                      <div className="mt-3 flex flex-col gap-3">
                        {form.leaveApprovalChain.length === 0 ? (
                          <p className="text-xs text-muted">No approvers yet.</p>
                        ) : null}
                        {form.leaveApprovalChain.map((userId, index) => (
                          <div key={`approver-${index}`} className="flex items-end gap-2">
                            <div className="min-w-0 flex-1">
                              <Select
                                label={index === 0 ? 'First approver' : index === form.leaveApprovalChain.length - 1 && index > 0 ? 'Final approver' : 'Next approver'}
                                required
                                value={userId}
                                onChange={(value) => updateApproverRow(index, value)}
                                placeholder="Select person"
                                options={candidateOptionsFor(index)}
                              />
                            </div>
                            <Button type="button" size="sm" variant="ghost" onClick={() => removeApproverRow(index)}>
                              Remove
                            </Button>
                          </div>
                        ))}
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={form.leaveApprovalChain.length >= MAX_APPROVERS || approverCandidates.length === 0}
                          onClick={addApproverRow}
                        >
                          Add approver
                        </Button>
                      </div>
                    </div>
                    {!readOnly ? (
                      <div data-field="password">
                        <PasswordInput
                          label="Password"
                          required={!editingEmployeeId}
                          autoComplete="new-password"
                          error={errFor('password')}
                          hint={editingEmployeeId ? 'Leave blank to keep the current password' : 'At least 8 characters'}
                          value={form.password}
                          onChange={(event) => {
                            clearErrors()
                            update('password')(event)
                          }}
                        />
                      </div>
                    ) : null}
                  </>
                ) : null}

                {section === 'family' ? (
                  <>
                    <div data-field="maritalStatus">
                      <Select
                        label="Marital status"
                        required
                        value={form.maritalStatus}
                        error={errFor('maritalStatus')}
                        onChange={(value) => {
                          clearErrors()
                          setForm((current) => ({
                            ...current,
                            maritalStatus: value,
                            ...(value !== 'married'
                              ? {
                                spouseName: '',
                                spouseFirstName: '',
                                spouseMiddleName: '',
                                spouseFamilyName: '',
                                spouseArabicFirstName: '',
                                spouseArabicMiddleName: '',
                                spouseArabicFamilyName: '',
                                spouseEmployed: '',
                                spouseNationalId: '',
                                spouseSocialSecurityNumber: '',
                                spouseTaxNumber: '',
                                dependents: [],
                              }
                              : null),
                          }))
                        }}
                        placeholder="Select status"
                        options={[
                          { value: 'single', label: 'Single' },
                          { value: 'married', label: 'Married' },
                        ]}
                        hint="Used for tax and medical insurance"
                      />
                    </div>
                    {form.maritalStatus === 'married' ? (
                      <>
                        <p className="text-sm font-medium text-foreground">Spouse — English</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div data-field="spouseFirstName">
                            <Input
                              label="First name"
                              required
                              value={form.spouseFirstName}
                              error={errFor('spouseFirstName')}
                              onChange={(event) => {
                                clearErrors()
                                update('spouseFirstName')(event)
                              }}
                            />
                          </div>
                          <Input label="Middle name" value={form.spouseMiddleName} onChange={update('spouseMiddleName')} />
                          <Input label="Family name" value={form.spouseFamilyName} onChange={update('spouseFamilyName')} />
                          <Select
                            label="Employed"
                            value={form.spouseEmployed}
                            onChange={(value) => setForm((current) => ({ ...current, spouseEmployed: value }))}
                            options={YES_NO_OPTIONS}
                            placeholder="Select"
                          />
                        </div>
                        <p className="text-sm font-medium text-foreground" dir="rtl">اسم الزوج/الزوجة — بالعربية</p>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input label="الاسم الأول" dir="rtl" value={form.spouseArabicFirstName} onChange={update('spouseArabicFirstName')} />
                          <Input label="الاسم الأوسط" dir="rtl" value={form.spouseArabicMiddleName} onChange={update('spouseArabicMiddleName')} />
                          <Input label="اسم العائلة" dir="rtl" value={form.spouseArabicFamilyName} onChange={update('spouseArabicFamilyName')} />
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Input
                            label="Spouse national ID"
                            value={form.spouseNationalId}
                            onChange={update('spouseNationalId')}
                          />
                          <Input
                            label="Spouse social security number"
                            value={form.spouseSocialSecurityNumber}
                            onChange={update('spouseSocialSecurityNumber')}
                          />
                          <Input
                            label="Spouse tax number"
                            value={form.spouseTaxNumber}
                            onChange={update('spouseTaxNumber')}
                          />
                        </div>
                        <div className="rounded-lg border border-border p-3">
                          <p className="text-sm font-medium text-foreground">Dependents</p>
                          <p className="mt-1 text-xs text-muted">First name only. Linked to Insurance later.</p>
                          <div className="mt-3 flex flex-col gap-3">
                            {form.dependents.length === 0 ? (
                              <p className="text-xs text-muted">No dependents yet.</p>
                            ) : null}
                            {form.dependents.map((name, index) => (
                              <div key={`dep-${index}`} className="flex items-end gap-2">
                                <div className="min-w-0 flex-1">
                                  <Input
                                    label={`Dependent ${index + 1}`}
                                    value={name}
                                    onChange={(event) => {
                                      const value = event.target.value
                                      setForm((current) => {
                                        const next = [...current.dependents]
                                        next[index] = value
                                        return { ...current, dependents: next }
                                      })
                                    }}
                                    placeholder="First name"
                                  />
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setForm((current) => ({
                                    ...current,
                                    dependents: current.dependents.filter((_, i) => i !== index),
                                  }))}
                                >
                                  Remove
                                </Button>
                              </div>
                            ))}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setForm((current) => ({
                                ...current,
                                dependents: [...current.dependents, ''],
                              }))}
                            >
                              Add dependent
                            </Button>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </>
                ) : null}

                </fieldset>
                <EmployeeProfileExtraSections
                  section={section}
                  form={form}
                  setForm={setForm}
                  update={update}
                  clearErrors={clearErrors}
                  errFor={errFor}
                  employeeId={editingEmployeeId}
                  pendingDocs={pendingDocs}
                  setPendingDocs={setPendingDocs}
                  onDocumentsUpdated={applyEmployeeDocuments}
                  setDocError={setFormError}
                  readOnly={readOnly}
                />

                <div className="flex flex-col gap-3 border-t border-border pt-4">
                  {formError ? <Alert tone="danger">{formError}</Alert> : null}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={sectionIndex <= 0}
                      onClick={() => goToSection(visibleSections[Math.max(0, sectionIndex - 1)].id)}
                    >
                      Previous
                    </Button>
                    <div className="flex flex-wrap gap-2">
                      {editingEmployeeId ? (
                        <Button type="button" variant="ghost" onClick={cancelEditEmployee}>
                          {formMode === 'view' ? 'Close' : 'Cancel'}
                        </Button>
                      ) : null}
                      {formMode === 'view' ? (
                        <Button
                          type="button"
                          onClick={() => {
                            const current = employees.find((item) => item.id === editingEmployeeId)
                            if (current) startEditEmployee(current)
                            else setFormMode('edit')
                          }}
                        >
                          Edit
                        </Button>
                      ) : (
                        <Button type="submit" loading={saving}>
                          Save user
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        disabled={sectionIndex < 0 || sectionIndex >= visibleSections.length - 1}
                        onClick={goNext}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
            <CardDescription>View the full profile, or Edit to update any tab.</CardDescription>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            <Table
              caption="Employees"
              sortable
              rowKey="id"
              rows={employeesByHierarchy}
              empty={loadingPeople ? <p className="px-6 py-10 text-sm text-muted">Loading employees…</p> : undefined}
              columns={[
                {
                  key: 'name',
                  header: 'Name',
                  sortable: true,
                  render: (value, row) => (
                    <div>
                      <p className="font-medium text-foreground">{value}</p>
                      <p className="text-xs text-muted">{row.employeeCode || 'No ID'}</p>
                    </div>
                  ),
                },
                { key: 'jobTitle', header: 'Position', sortable: true, render: (value) => value || '—' },
                {
                  key: 'role',
                  header: 'Role',
                  sortable: true,
                  sortValue: (row) => {
                    const kind = row.customRole?.kind || row.role
                    const label = displayRole(row)
                    const bareEmployee = kind === 'employee' && /^employee$/i.test(String(label).trim())
                    return `${String(roleKindRank(kind)).padStart(2, '0')}-${bareEmployee ? 1 : 0}-${label}`
                  },
                  render: (value, row) => (
                    <Badge tone={ROLE_TONE[value] || 'neutral'}>
                      {displayRole(row)}
                    </Badge>
                  ),
                },
                {
                  key: 'department',
                  header: 'Department',
                  sortable: true,
                  sortValue: (row) => row.department?.name || '',
                  render: (department) => department?.name || '—',
                },
                {
                  key: 'nationality',
                  header: 'Nationality',
                  sortable: true,
                  render: (value) => value || '—',
                },
                {
                  key: 'gender',
                  header: 'Gender',
                  sortable: true,
                  render: (value) => (value === 'female' || value === 'male' ? value : '—'),
                },
                { key: 'email', header: 'Email', sortable: true },
                {
                  key: 'actions',
                  header: '',
                  sortable: false,
                  render: (_, row) => (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="ghost" onClick={() => startViewEmployee(row)}>
                        View
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => startEditEmployee(row)}>
                        Edit
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  )
}
