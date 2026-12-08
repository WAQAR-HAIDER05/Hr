/**
 * Attendance & leave reports for company admin and HR.
 * Modes: leave/day marks (multi filters) · individual employee punch attendance.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DatePicker,
  MultiSelect,
  PageHeader,
  Select,
  Table,
} from '../../design-system'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { parseISODate, toISODate } from '../../lib/attendance'
import {
  buildReportMeta,
  exportReportExcel,
  exportReportPdf,
  printReport,
} from '../../lib/reportExport'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'

const PERIOD_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
  { value: 'custom', label: 'Custom date range' },
]

const REPORT_MODES = [
  { value: 'leave', label: 'Leave & day marks' },
  { value: 'attendance', label: 'Individual attendance' },
  { value: 'vacation', label: 'Vacation & leave' },
  { value: 'overtime', label: 'Overtime' },
]

const DEFAULT_VACATION_KINDS = [
  { value: 'balance', label: 'A · Vacation balance up-to-date' },
  { value: 'balance-approved', label: 'B · Balance with approved vacations' },
  { value: 'taken', label: 'C · Vacations taken in period' },
  { value: 'current', label: 'D · Currently on vacation' },
  { value: 'approved', label: 'E · Approved vacations' },
  { value: 'pending', label: 'F · Pending vacations' },
]

function moneyLabel(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatClockLocal(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function hoursLabel(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return `${Number(value).toFixed(2)}h`
}

function formatDateCell(value) {
  if (!value) return '—'
  return formatDate(parseISODate(value))
}

function ReportExportActions({ disabled, onExcel, onPdf, onPrint }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onExcel}>
        Export Excel
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onPdf}>
        Export PDF
      </Button>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onPrint}>
        Print
      </Button>
    </div>
  )
}

export default function AttendanceLeaveReportsPage() {
  const { user } = useAuth()
  const [mode, setMode] = useState('leave')
  const [vacationKind, setVacationKind] = useState('balance')
  const [filterMeta, setFilterMeta] = useState({
    company: null,
    departments: [],
    employees: [],
    types: [],
    standardWorkingHours: 9,
    vacationKinds: DEFAULT_VACATION_KINDS,
    access: null,
    financialPolicy: null,
  })
  const canViewFinancial = filterMeta.access?.canViewFinancial
    ?? (user?.role === 'company' || user?.role === 'hr')
  const [period, setPeriod] = useState('month')
  const [customFrom, setCustomFrom] = useState(null)
  const [customTo, setCustomTo] = useState(null)
  const [departmentIds, setDepartmentIds] = useState([])
  const [employeeIds, setEmployeeIds] = useState([])
  const [singleEmployeeId, setSingleEmployeeId] = useState('')
  const [types, setTypes] = useState([])
  const [rows, setRows] = useState([])
  const [totalsByCode, setTotalsByCode] = useState({})
  const [attendanceSummary, setAttendanceSummary] = useState(null)
  const [attendanceEmployee, setAttendanceEmployee] = useState(null)
  const [standardHours, setStandardHours] = useState(9)
  const [rangeLabel, setRangeLabel] = useState('')
  const [error, setError] = useState('')
  const [loadingFilters, setLoadingFilters] = useState(true)
  const [loadingReport, setLoadingReport] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [companySummary, setCompanySummary] = useState(null)
  const [summaryLabel, setSummaryLabel] = useState('')
  const [loadingSummary, setLoadingSummary] = useState(false)

  useEffect(() => {
    let active = true
    setLoadingFilters(true)
    api('/api/reports/filters')
      .then((data) => {
        if (!active) return
        setFilterMeta({
          company: data.company || null,
          departments: data.departments || [],
          employees: data.employees || [],
          types: data.types || [],
          standardWorkingHours: data.standardWorkingHours ?? 9,
          vacationKinds: data.vacationKinds?.length ? data.vacationKinds : DEFAULT_VACATION_KINDS,
          access: data.access || null,
          financialPolicy: data.financialPolicy || null,
        })
        setTypes((data.types || []).map((item) => item.code))
        setStandardHours(data.standardWorkingHours ?? 9)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoadingFilters(false)
      })
    return () => {
      active = false
    }
  }, [])

  const employeeOptions = useMemo(() => {
    const selectedDepts = new Set(departmentIds.map(String))
    return (filterMeta.employees || [])
      .filter((person) => {
        if (!selectedDepts.size) return true
        return person.department?.id && selectedDepts.has(String(person.department.id))
      })
      .map((person) => ({
        value: person.id,
        label: person.department?.name
          ? `${person.name} · ${person.department.name}`
          : person.name,
      }))
  }, [filterMeta.employees, departmentIds])

  const allEmployeeOptions = useMemo(
    () => (filterMeta.employees || []).map((person) => ({
      value: person.id,
      label: person.department?.name
        ? `${person.name} · ${person.department.name}`
        : person.name,
    })),
    [filterMeta.employees],
  )

  useEffect(() => {
    if (!departmentIds.length) return
    const allowed = new Set(employeeOptions.map((item) => item.value))
    setEmployeeIds((current) => current.filter((id) => allowed.has(id)))
  }, [departmentIds, employeeOptions])

  const departmentOptions = useMemo(
    () => (filterMeta.departments || []).map((department) => ({
      value: department.id,
      label: department.name,
    })),
    [filterMeta.departments],
  )

  const typeOptions = useMemo(
    () => (filterMeta.types || []).map((item) => ({
      value: item.code,
      label: item.label,
    })),
    [filterMeta.types],
  )

  function periodParams() {
    const params = new URLSearchParams()
    params.set('period', period)
    if (period === 'custom') {
      if (!customFrom || !customTo) {
        throw new Error('Choose a custom start and end date')
      }
      params.set('from', toISODate(customFrom))
      params.set('to', toISODate(customTo))
    }
    return params
  }

  async function loadCompanySummary() {
    if (period === 'custom' && (!customFrom || !customTo)) return
    setLoadingSummary(true)
    try {
      const params = periodParams()
      if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
      if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))
      const data = await api(`/api/reports/summary?${params.toString()}`)
      setCompanySummary(data.summary || null)
      setSummaryLabel(data.range?.label || '')
    } catch (err) {
      // Keep prior summary visible; surface error only if nothing else is showing
      if (!companySummary) setError(err.message)
    } finally {
      setLoadingSummary(false)
    }
  }

  useEffect(() => {
    if (loadingFilters) return undefined
    loadCompanySummary().catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refresh when filter inputs change
  }, [loadingFilters, period, customFrom, customTo, departmentIds, employeeIds])

  async function runLeaveReport() {
    const params = periodParams()
    if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
    if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))
    if (types.length) params.set('types', types.join(','))

    const data = await api(`/api/reports/attendance-leave?${params.toString()}`)
    setRows(data.rows || [])
    setTotalsByCode(data.totalsByCode || {})
    setRangeLabel(data.range?.label || '')
    setAttendanceSummary(null)
    setAttendanceEmployee(null)
  }

  async function runAttendanceReport() {
    if (!singleEmployeeId) {
      throw new Error('Choose an employee')
    }
    const params = periodParams()
    params.set('employeeId', singleEmployeeId)
    const data = await api(`/api/reports/employee-attendance?${params.toString()}`)
    setRows(data.rows || [])
    setTotalsByCode({})
    setRangeLabel(data.range?.label || '')
    setAttendanceSummary(data.summary || null)
    setAttendanceEmployee(data.employee || null)
    setStandardHours(data.standardWorkingHours ?? filterMeta.standardWorkingHours ?? 9)
  }

  async function runVacationReport() {
    const params = periodParams()
    params.set('kind', vacationKind)
    if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
    if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))
    const data = await api(`/api/reports/vacations?${params.toString()}`)
    setRows(data.rows || [])
    setTotalsByCode({})
    setRangeLabel(data.range?.label || '')
    setAttendanceSummary(null)
    setAttendanceEmployee(null)
  }

  async function runOvertimeReport() {
    const params = periodParams()
    if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
    if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))
    const data = await api(`/api/reports/overtime?${params.toString()}`)
    setRows(data.rows || [])
    setTotalsByCode({})
    setRangeLabel(data.range?.label || '')
    setAttendanceSummary(null)
    setAttendanceEmployee(null)
    setStandardHours(data.standardWorkingHours ?? filterMeta.standardWorkingHours ?? 9)
  }

  async function runReport(event) {
    event?.preventDefault?.()
    setError('')
    setLoadingReport(true)
    setHasRun(true)
    try {
      if (mode === 'attendance') await runAttendanceReport()
      else if (mode === 'vacation') await runVacationReport()
      else if (mode === 'overtime') await runOvertimeReport()
      else await runLeaveReport()
    } catch (err) {
      setError(err.message)
      setRows([])
      setTotalsByCode({})
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
    } finally {
      setLoadingReport(false)
    }
  }

  const needsPeriod = mode === 'overtime'
    || mode === 'leave'
    || mode === 'attendance'
    || (mode === 'vacation' && !['balance', 'balance-approved', 'current'].includes(vacationKind))

  const totalChips = Object.entries(totalsByCode)
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => {
      const meta = filterMeta.types.find((item) => item.code === code)
      return { code, count, label: meta?.label || code }
    })

  const leaveColumns = [
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (value) => (value ? formatDate(parseISODate(value)) : '—'),
    },
    {
      key: 'employee',
      header: 'Employee',
      sortable: true,
      sortValue: (row) => row.employee?.name || '',
      render: (employee) => (
        <div>
          <p className="text-sm font-medium text-foreground">{employee?.name || '—'}</p>
          {employee?.jobTitle ? (
            <p className="text-xs text-muted">{employee.jobTitle}</p>
          ) : null}
        </div>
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
      key: 'code',
      header: 'Type',
      sortable: true,
      render: (code, row) => (
        <span className="text-sm text-foreground">
          <span className="font-medium">{code}</span>
          {row.codeLabel ? (
            <span className="text-muted"> · {row.codeLabel}</span>
          ) : null}
        </span>
      ),
    },
  ]

  const vacationBalanceColumns = [
    {
      key: 'employeeName',
      header: 'Employee',
      sortable: true,
      render: (name, row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{name || '—'}</p>
          {row.jobTitle ? <p className="text-xs text-muted">{row.jobTitle}</p> : null}
        </div>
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
      key: 'entitlement',
      header: 'Entitlement',
      sortable: true,
      render: (value, row) => `${value ?? 0}d · ${row.annualBand === 'from5' ? '5+ yrs' : 'under 5'}`,
    },
    {
      key: 'leaveAccumulated',
      header: 'Accumulated',
      sortable: true,
      render: (value) => `${value ?? 0}d`,
    },
    ...(vacationKind === 'balance-approved'
      ? [
        { key: 'approvedVacationDays', header: 'Approved days', sortable: true, render: (value) => `${value ?? 0}d` },
        { key: 'pendingVacationDays', header: 'Pending days', sortable: true, render: (value) => `${value ?? 0}d` },
      ]
      : [
        { key: 'leaveTaken', header: 'Taken', sortable: true, render: (value) => `${value ?? 0}d` },
        { key: 'approvedUpcomingLeave', header: 'Approved upcoming', sortable: true, render: (value) => `${value ?? 0}d` },
        { key: 'pendingLeaveRequests', header: 'Pending requests', sortable: true, render: (value) => `${value ?? 0}d` },
      ]),
    {
      key: 'remainingBalance',
      header: 'Remaining',
      sortable: true,
      render: (value) => `${value ?? 0}d`,
    },
    ...(canViewFinancial
      ? [{
        key: 'financialValue',
        header: 'Financial value',
        sortable: true,
        render: (value, row) => (
          <span>
            {moneyLabel(value)}
            {row.dailyLeaveCost ? (
              <span className="text-xs text-muted"> · {moneyLabel(row.dailyLeaveCost)}/day</span>
            ) : null}
          </span>
        ),
      }]
      : []),
  ]

  const overtimeColumns = [
    {
      key: 'employeeName',
      header: 'Employee',
      sortable: true,
      render: (name, row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{name || '—'}</p>
          {row.department?.name ? <p className="text-xs text-muted">{row.department.name}</p> : null}
        </div>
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
      key: 'totalOvertimeHours',
      header: 'Total OT hours',
      sortable: true,
      render: (value) => hoursLabel(value),
    },
    {
      key: 'overtimeInPeriod',
      header: 'OT in period',
      sortable: true,
      render: (value) => hoursLabel(value),
    },
    {
      key: 'overtimeUsed',
      header: 'OT used (OVL)',
      sortable: true,
      render: (value) => hoursLabel(value),
    },
    {
      key: 'remainingBalance',
      header: 'Remaining OT',
      sortable: true,
      render: (value) => hoursLabel(value),
    },
    ...(canViewFinancial
      ? [
        {
          key: 'financialValue',
          header: 'Remaining OT value',
          sortable: true,
          render: (value, row) => (
            <span>
              {moneyLabel(value)}
              {row.hourlyLeaveCost ? (
                <span className="text-xs text-muted"> · {moneyLabel(row.hourlyLeaveCost)}/h</span>
              ) : null}
            </span>
          ),
        },
        {
          key: 'periodFinancialValue',
          header: 'Period OT value',
          sortable: true,
          render: (value) => moneyLabel(value),
        },
      ]
      : []),
  ]

  const vacationRequestColumns = [
    {
      key: 'employeeName',
      header: 'Employee',
      sortable: true,
      render: (name, row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{name || '—'}</p>
          {row.department?.name ? <p className="text-xs text-muted">{row.department.name}</p> : null}
        </div>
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
      key: 'vacationType',
      header: 'Type',
      sortable: true,
      render: (code, row) => (
        <span>
          <span className="font-medium">{code}</span>
          {row.vacationTypeLabel ? <span className="text-muted"> · {row.vacationTypeLabel}</span> : null}
        </span>
      ),
    },
    {
      key: 'startDate',
      header: vacationKind === 'current' ? 'Start' : 'Start date',
      sortable: true,
      render: (value) => (value ? formatDate(parseISODate(value)) : '—'),
    },
    {
      key: 'endDate',
      header: vacationKind === 'current' ? 'Return' : 'End date',
      sortable: true,
      render: (value) => (value ? formatDate(parseISODate(value)) : '—'),
    },
    {
      key: 'dayCount',
      header: 'Days',
      sortable: true,
      render: (value) => `${value ?? 0}`,
    },
    ...(vacationKind === 'pending'
      ? [{
        key: 'submittedAt',
        header: 'Submitted',
        sortable: true,
        render: (value) => (value ? new Date(value).toLocaleString() : '—'),
      }]
      : []),
    {
      key: 'statusLabel',
      header: 'Status',
      sortable: true,
    },
    ...(canViewFinancial
      ? [{
        key: 'financialValue',
        header: 'Financial value',
        sortable: true,
        render: (value) => moneyLabel(value),
      }]
      : []),
  ]

  const attendanceColumns = [
    {
      key: 'employeeName',
      header: 'Employee',
      sortable: true,
      render: (name, row) => (
        <div>
          <p className="text-sm font-medium text-foreground">{name || '—'}</p>
          {row.department?.name ? <p className="text-xs text-muted">{row.department.name}</p> : null}
        </div>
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
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (value) => (value ? formatDate(parseISODate(value)) : '—'),
    },
    {
      key: 'signIn',
      header: 'Sign-in',
      sortable: true,
      render: (value) => formatClockLocal(value),
    },
    {
      key: 'signOut',
      header: 'Sign-out',
      sortable: true,
      render: (value) => formatClockLocal(value),
    },
    {
      key: 'workedHours',
      header: 'Worked',
      sortable: true,
      render: (value, row) => (row.incomplete ? 'Open' : hoursLabel(value)),
    },
    {
      key: 'variation',
      header: `vs ${standardHours}h`,
      sortable: true,
      render: (value, row) => {
        if (row.incomplete || value == null) return '—'
        const sign = value > 0 ? '+' : ''
        return `${sign}${Number(value).toFixed(2)}h`
      },
    },
    {
      key: 'overtimeHours',
      header: 'Overtime',
      sortable: true,
      render: (value, row) => (row.incomplete ? '—' : hoursLabel(value)),
    },
    {
      key: 'shortHours',
      header: 'Short',
      sortable: true,
      render: (value, row) => (row.incomplete ? '—' : hoursLabel(value)),
    },
  ]

  const activeTableColumns = mode === 'attendance'
    ? attendanceColumns
    : mode === 'overtime'
      ? overtimeColumns
      : mode === 'vacation'
        ? (vacationKind === 'balance' || vacationKind === 'balance-approved'
          ? vacationBalanceColumns
          : vacationRequestColumns)
        : leaveColumns

  function companyFilterNotes() {
    const notes = []
    const locked = filterMeta.access?.lockedDepartments
    if (!departmentIds.length && !employeeIds.length) {
      notes.push(locked ? 'Scope: authorized departments' : 'Scope: whole company')
    }
    if (departmentIds.length) {
      const names = departmentOptions
        .filter((item) => departmentIds.includes(item.value))
        .map((item) => item.label)
      notes.push(`Departments: ${names.join(', ') || departmentIds.length}`)
    }
    if (employeeIds.length) {
      const names = employeeOptions
        .filter((item) => employeeIds.includes(item.value))
        .map((item) => item.label)
      notes.push(`Employees: ${names.join(', ') || employeeIds.length}`)
    }
    return notes
  }

  function filterScopeNotes() {
    if (mode === 'attendance') {
      const person = allEmployeeOptions.find((item) => item.value === singleEmployeeId)
        || (attendanceEmployee
          ? { label: attendanceEmployee.department?.name
            ? `${attendanceEmployee.name} · ${attendanceEmployee.department.name}`
            : attendanceEmployee.name }
          : null)
      return [person ? `Employee: ${person.label}` : 'Employee: selected employee']
    }
    const notes = companyFilterNotes()
    if (mode === 'leave' && types.length && types.length < typeOptions.length) {
      const labels = typeOptions
        .filter((item) => types.includes(item.value))
        .map((item) => item.label)
      notes.push(`Day types: ${labels.join(', ')}`)
    }
    return notes
  }

  function currentReportTitle() {
    if (mode === 'attendance') {
      const name = attendanceEmployee?.name || 'Employee'
      return `Individual attendance — ${name}`
    }
    if (mode === 'vacation') {
      const kind = (filterMeta.vacationKinds || DEFAULT_VACATION_KINDS)
        .find((item) => item.value === vacationKind)
      return kind?.label || 'Vacation & leave'
    }
    if (mode === 'overtime') return 'Overtime'
    return 'Leave & day marks'
  }

  function exportDetailColumns() {
    if (mode === 'leave') {
      return [
        { header: 'Date', value: (row) => formatDateCell(row.date) },
        { header: 'Employee', value: (row) => row.employee?.name || '—' },
        { header: 'Job title', value: (row) => row.employee?.jobTitle || '—' },
        { header: 'Department', value: (row) => row.department?.name || '—' },
        { header: 'Type code', value: (row) => row.code || '—' },
        { header: 'Type', value: (row) => row.codeLabel || row.code || '—' },
      ]
    }
    if (mode === 'attendance') {
      return [
        { header: 'Employee', value: (row) => row.employeeName || '—' },
        { header: 'Department', value: (row) => row.department?.name || '—' },
        { header: 'Date', value: (row) => formatDateCell(row.date) },
        { header: 'Sign-in', value: (row) => formatClockLocal(row.signIn) },
        { header: 'Sign-out', value: (row) => formatClockLocal(row.signOut) },
        { header: 'Worked', value: (row) => (row.incomplete ? 'Open' : hoursLabel(row.workedHours)) },
        {
          header: `vs ${standardHours}h`,
          value: (row) => {
            if (row.incomplete || row.variation == null) return '—'
            const sign = row.variation > 0 ? '+' : ''
            return `${sign}${Number(row.variation).toFixed(2)}h`
          },
        },
        { header: 'Overtime', value: (row) => (row.incomplete ? '—' : hoursLabel(row.overtimeHours)) },
        { header: 'Short', value: (row) => (row.incomplete ? '—' : hoursLabel(row.shortHours)) },
      ]
    }
    if (mode === 'overtime') {
      return [
        { header: 'Employee', value: (row) => row.employeeName || '—' },
        { header: 'Department', value: (row) => row.department?.name || '—' },
        { header: 'Total OT hours', value: (row) => hoursLabel(row.totalOvertimeHours) },
        { header: 'OT in period', value: (row) => hoursLabel(row.overtimeInPeriod) },
        { header: 'OT used (OVL)', value: (row) => hoursLabel(row.overtimeUsed) },
        { header: 'Remaining OT', value: (row) => hoursLabel(row.remainingBalance) },
        ...(canViewFinancial
          ? [
            { header: 'Remaining OT value', value: (row) => moneyLabel(row.financialValue) },
            { header: 'Period OT value', value: (row) => moneyLabel(row.periodFinancialValue) },
            { header: 'Daily rate', value: (row) => moneyLabel(row.dailyLeaveCost) },
            { header: 'Hourly rate', value: (row) => moneyLabel(row.hourlyLeaveCost) },
          ]
          : []),
      ]
    }
    if (vacationKind === 'balance' || vacationKind === 'balance-approved') {
      const cols = [
        { header: 'Employee', value: (row) => row.employeeName || '—' },
        { header: 'Department', value: (row) => row.department?.name || '—' },
        {
          header: 'Entitlement',
          value: (row) => `${row.entitlement ?? 0}d · ${row.annualBand === 'from5' ? '5+ yrs' : 'under 5'}`,
        },
        { header: 'Accumulated', value: (row) => `${row.leaveAccumulated ?? 0}d` },
      ]
      if (vacationKind === 'balance-approved') {
        cols.push(
          { header: 'Approved days', value: (row) => `${row.approvedVacationDays ?? 0}d` },
          { header: 'Pending days', value: (row) => `${row.pendingVacationDays ?? 0}d` },
        )
      } else {
        cols.push(
          { header: 'Taken', value: (row) => `${row.leaveTaken ?? 0}d` },
          { header: 'Approved upcoming', value: (row) => `${row.approvedUpcomingLeave ?? 0}d` },
          { header: 'Pending requests', value: (row) => `${row.pendingLeaveRequests ?? 0}d` },
        )
      }
      cols.push({ header: 'Remaining', value: (row) => `${row.remainingBalance ?? 0}d` })
      if (canViewFinancial) {
        cols.push(
          { header: 'Financial value', value: (row) => moneyLabel(row.financialValue) },
          { header: 'Daily rate', value: (row) => moneyLabel(row.dailyLeaveCost) },
        )
      }
      return cols
    }
    const requestCols = [
      { header: 'Employee', value: (row) => row.employeeName || '—' },
      { header: 'Department', value: (row) => row.department?.name || '—' },
      {
        header: 'Type',
        value: (row) => (row.vacationTypeLabel
          ? `${row.vacationType} · ${row.vacationTypeLabel}`
          : (row.vacationType || '—')),
      },
      { header: vacationKind === 'current' ? 'Start' : 'Start date', value: (row) => formatDateCell(row.startDate) },
      { header: vacationKind === 'current' ? 'Return' : 'End date', value: (row) => formatDateCell(row.endDate) },
      { header: 'Days', value: (row) => `${row.dayCount ?? 0}` },
    ]
    if (vacationKind === 'pending') {
      requestCols.push({
        header: 'Submitted',
        value: (row) => (row.submittedAt ? new Date(row.submittedAt).toLocaleString() : '—'),
      })
    }
    requestCols.push({ header: 'Status', value: (row) => row.statusLabel || row.status || '—' })
    if (canViewFinancial) {
      requestCols.push(
        { header: 'Financial value', value: (row) => moneyLabel(row.financialValue) },
        { header: 'Daily rate', value: (row) => moneyLabel(row.dailyLeaveCost) },
      )
    }
    return requestCols
  }

  function detailSummaryRows() {
    if (mode === 'leave' && totalChips.length) {
      return totalChips.map((item) => [`${item.code} · ${item.label}`, item.count])
    }
    if (mode === 'attendance' && attendanceSummary) {
      return [
        ['Total worked hours', hoursLabel(attendanceSummary.totalWorkedHours)],
        [`Hours above ${standardHours}h (OT)`, hoursLabel(attendanceSummary.totalOvertimeHours)],
        [`Hours below ${standardHours}h (short)`, hoursLabel(attendanceSummary.totalShortHours)],
        ['Days with punches (complete/total)', `${attendanceSummary.completeDays}/${attendanceSummary.daysWithPunches}`],
      ]
    }
    return []
  }

  function companySummaryExportRows() {
    if (!companySummary) return []
    return [
      ['Total employees', companySummary.totalEmployees],
      ['Present today', companySummary.presentToday],
      ['Absent today', companySummary.absentToday],
      ['On vacation today', companySummary.onVacationToday],
      ['Approved vacation days', companySummary.approvedVacationDays],
      ['Pending vacation days', companySummary.pendingVacationDays],
      ['Annual leave entitlement', `${companySummary.totalAnnualEntitlement}d`],
      ['Accumulated overtime', hoursLabel(companySummary.totalAccumulatedOvertime)],
      ['Outstanding vacation balance', `${companySummary.outstandingVacationBalance}d`],
    ]
  }

  function runDetailExport(kind) {
    if (!hasRun) {
      setError('Apply filters to generate a report before exporting.')
      return
    }
    const payload = {
      meta: buildReportMeta({
        companyName: filterMeta.company?.name,
        title: currentReportTitle(),
        periodLabel: rangeLabel || summaryLabel || 'Selected period',
        filterNotes: filterScopeNotes(),
      }),
      columns: exportDetailColumns(),
      rows,
      summaryRows: detailSummaryRows(),
    }
    try {
      if (kind === 'excel') exportReportExcel(payload)
      else if (kind === 'pdf') exportReportPdf(payload)
      else printReport(payload)
    } catch (err) {
      setError(err.message || 'Export failed')
    }
  }

  function runSummaryExport(kind) {
    if (!companySummary) {
      setError('Company summary is not ready yet.')
      return
    }
    const payload = {
      meta: buildReportMeta({
        companyName: filterMeta.company?.name,
        title: filterMeta.access?.lockedDepartments ? 'Department summary' : 'Whole company summary',
        periodLabel: summaryLabel || rangeLabel || 'Selected period',
        filterNotes: [
          ...companyFilterNotes(),
          'Present / absent / on vacation are for today',
        ],
      }),
      columns: [
        { header: 'Metric', value: (row) => row[0] },
        { header: 'Value', value: (row) => row[1] },
      ],
      rows: companySummaryExportRows(),
      summaryRows: [],
    }
    try {
      if (kind === 'excel') exportReportExcel(payload)
      else if (kind === 'pdf') exportReportPdf(payload)
      else printReport(payload)
    } catch (err) {
      setError(err.message || 'Export failed')
    }
  }

  return (
    <DashboardShell title="Attendance & leave reports">
      <PageHeader
        title="Attendance & leave reports"
        description={
          user?.role === 'hod'
            ? 'Department-scoped attendance, leave, vacation, and overtime reports for your authorized departments.'
            : canViewFinancial
              ? 'Attendance, leave, vacation, and overtime reports with financial cost values.'
              : 'Attendance, leave, vacation, and overtime reports for your company.'
        }
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Report filters</CardTitle>
          <CardDescription>
            {[
              filterMeta.company?.name ? `Company: ${filterMeta.company.name}` : null,
              filterMeta.access?.lockedDepartments
                ? 'Scope: your authorized departments'
                : 'Scope: whole company',
              canViewFinancial
                ? `Financial values included (leave: days × daily rate; OT: hours × daily rate ÷ ${filterMeta.standardWorkingHours ?? 9}h)`
                : null,
              `Standard day: ${filterMeta.standardWorkingHours ?? 9}h${user?.role === 'company' ? ' (set under OT & leave policy)' : ''}`,
            ].filter(Boolean).join(' · ')}.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingFilters ? (
            <p className="text-sm text-muted">Loading filters…</p>
          ) : (
            <form className="flex flex-col gap-4" onSubmit={runReport}>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Select
                  label="Report type"
                  value={mode}
                  onChange={(value) => {
                    setMode(value)
                    setHasRun(false)
                    setRows([])
                    setTotalsByCode({})
                    setAttendanceSummary(null)
                    setAttendanceEmployee(null)
                    setError('')
                  }}
                  options={REPORT_MODES}
                />
                {mode === 'vacation' ? (
                  <Select
                    label="Vacation report"
                    value={vacationKind}
                    onChange={(value) => {
                      setVacationKind(value)
                      setHasRun(false)
                      setRows([])
                    }}
                    options={filterMeta.vacationKinds || DEFAULT_VACATION_KINDS}
                  />
                ) : null}

                {(mode !== 'vacation' || needsPeriod) ? (
                  <Select
                    label="Time period"
                    value={period}
                    onChange={setPeriod}
                    options={PERIOD_OPTIONS}
                  />
                ) : null}
                {(mode !== 'vacation' || needsPeriod) && period === 'custom' ? (
                  <>
                    <DatePicker
                      label="From"
                      required
                      value={customFrom}
                      onChange={setCustomFrom}
                    />
                    <DatePicker
                      label="To"
                      required
                      value={customTo}
                      onChange={setCustomTo}
                    />
                  </>
                ) : null}

                {mode === 'leave' ? (
                  <>
                    <MultiSelect
                      label="Departments"
                      placeholder="All departments"
                      options={departmentOptions}
                      value={departmentIds}
                      onChange={setDepartmentIds}
                    />
                    <MultiSelect
                      label="Employees"
                      placeholder="All employees"
                      options={employeeOptions}
                      value={employeeIds}
                      onChange={setEmployeeIds}
                    />
                    <MultiSelect
                      label="Vacation / day type"
                      placeholder="All types"
                      options={typeOptions}
                      value={types}
                      onChange={setTypes}
                    />
                  </>
                ) : null}

                {mode === 'vacation' || mode === 'overtime' ? (
                  <>
                    <MultiSelect
                      label="Departments"
                      placeholder="All departments"
                      options={departmentOptions}
                      value={departmentIds}
                      onChange={setDepartmentIds}
                    />
                    <MultiSelect
                      label="Employees"
                      placeholder="All employees"
                      options={employeeOptions}
                      value={employeeIds}
                      onChange={setEmployeeIds}
                    />
                  </>
                ) : null}

                {mode === 'attendance' ? (
                  <Select
                    label="Employee"
                    required
                    placeholder="Select employee"
                    value={singleEmployeeId}
                    onChange={setSingleEmployeeId}
                    options={allEmployeeOptions}
                  />
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={loadingReport}>Apply filters</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPeriod('month')
                    setCustomFrom(null)
                    setCustomTo(null)
                    setDepartmentIds([])
                    setEmployeeIds([])
                    setSingleEmployeeId('')
                    setTypes((filterMeta.types || []).map((item) => item.code))
                    setHasRun(false)
                    setRows([])
                    setTotalsByCode({})
                    setAttendanceSummary(null)
                    setAttendanceEmployee(null)
                  }}
                >
                  Reset
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>
              {filterMeta.access?.lockedDepartments ? 'Department summary' : 'Whole company summary'}
            </CardTitle>
            <CardDescription>
              {summaryLabel ? `Period: ${summaryLabel}` : 'Updates with period, department, and employee filters'}
              {loadingSummary ? ' · refreshing…' : ''}
              . Present / absent / on vacation are for today
              {filterMeta.access?.lockedDepartments ? ' · limited to your departments' : ''}.
            </CardDescription>
          </div>
          <ReportExportActions
            disabled={!companySummary || loadingSummary}
            onExcel={() => runSummaryExport('excel')}
            onPdf={() => runSummaryExport('pdf')}
            onPrint={() => runSummaryExport('print')}
          />
        </CardHeader>
        <CardContent>
          {companySummary ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: 'Total employees', value: companySummary.totalEmployees },
                { label: 'Present today', value: companySummary.presentToday },
                { label: 'Absent today', value: companySummary.absentToday },
                { label: 'On vacation today', value: companySummary.onVacationToday },
                { label: 'Approved vacation days', value: companySummary.approvedVacationDays, hint: 'In selected period' },
                { label: 'Pending vacation days', value: companySummary.pendingVacationDays },
                { label: 'Annual leave entitlement', value: `${companySummary.totalAnnualEntitlement}d`, hint: 'Sum of 14/21 by eligibility' },
                { label: 'Accumulated overtime', value: hoursLabel(companySummary.totalAccumulatedOvertime) },
                { label: 'Outstanding vacation balance', value: `${companySummary.outstandingVacationBalance}d` },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-xs text-muted">{item.label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{item.value}</p>
                  {item.hint ? <p className="mt-0.5 text-[11px] text-muted">{item.hint}</p> : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">{loadingSummary ? 'Loading summary…' : 'Summary will appear when filters load.'}</p>
          )}
        </CardContent>
      </Card>

      {mode === 'attendance' && attendanceSummary && attendanceEmployee ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Attendance summary</CardTitle>
            <CardDescription>
              {attendanceEmployee.name}
              {attendanceEmployee.jobTitle ? ` · ${attendanceEmployee.jobTitle}` : ''}
              {attendanceEmployee.department?.name ? ` · ${attendanceEmployee.department.name}` : ''}
              {rangeLabel ? ` · ${rangeLabel}` : ''}
              {' · '}
              Standard day {standardHours}h
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl border border-border bg-surface px-4 py-3">
                <p className="text-xs text-muted">Total worked hours</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {hoursLabel(attendanceSummary.totalWorkedHours)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface px-4 py-3">
                <p className="text-xs text-muted">Hours above {standardHours}h (OT)</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {hoursLabel(attendanceSummary.totalOvertimeHours)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface px-4 py-3">
                <p className="text-xs text-muted">Hours below {standardHours}h (short)</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {hoursLabel(attendanceSummary.totalShortHours)}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-surface px-4 py-3">
                <p className="text-xs text-muted">Days with punches</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                  {attendanceSummary.completeDays}/{attendanceSummary.daysWithPunches}
                  <span className="ml-1 text-sm font-normal text-muted">complete</span>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <CardTitle>Results</CardTitle>
            <CardDescription>
              {hasRun
                ? `${rangeLabel || 'Selected range'} · ${rows.length} row${rows.length === 1 ? '' : 's'}`
                : 'Choose filters and apply to load the report. Exports use the same filtered rows.'}
            </CardDescription>
          </div>
          <ReportExportActions
            disabled={!hasRun || loadingReport}
            onExcel={() => runDetailExport('excel')}
            onPdf={() => runDetailExport('pdf')}
            onPrint={() => runDetailExport('print')}
          />
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {mode === 'leave' && totalChips.length ? (
            <div className="flex flex-wrap gap-2">
              {totalChips.map((item) => (
                <Badge key={item.code} tone="neutral">
                  {item.code}: {item.count}
                </Badge>
              ))}
            </div>
          ) : null}
          {loadingReport ? <p className="text-sm text-muted">Loading report…</p> : null}
          {!loadingReport && hasRun ? (
            <Table
              rowKey="id"
              rows={rows}
              empty={<p className="px-6 py-10 text-sm text-muted">No matching records for these filters.</p>}
              columns={activeTableColumns}
            />
          ) : null}
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
