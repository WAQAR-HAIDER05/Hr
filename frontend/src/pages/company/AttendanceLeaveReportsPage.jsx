/**
 * Attendance & leave reports for company admin and HR.
 * Modes: leave/day marks (multi filters) · individual employee punch attendance.
 */
import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  FileBarChart,
  FileText,
  Info,
} from 'lucide-react'
import {
  Alert,
  Button,
  Calendar,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DatePicker,
  MultiSelect,
  PageHeader,
  Pagination,
  Select,
  Table,
} from '../../design-system'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { parseISODate, toISODate } from '../../lib/attendance'
import { formatDate, startOfDay } from '../../design-system/utils/date'
import { useClickOutside } from '../../design-system/hooks/useClickOutside'
import { controlClass, labelClass, menuClass } from '../../design-system/utils/styles'
import { DashboardShell } from '../../components/DashboardShell'
import { cn } from '../../design-system/utils/cn'

const PERIOD_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
]

/** Presets for leave activity reports (C / E / F). */
const LEAVE_ACTIVITY_PERIOD_PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
]

function addDaysLocal(date, delta) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + delta)
  return startOfDay(next)
}

function mondayOfWeek(date) {
  const day = date.getDay()
  const offset = day === 0 ? -6 : 1 - day
  return addDaysLocal(date, offset)
}

function resolveLocalPeriodRange(period, customFrom, customTo, today = startOfDay(new Date())) {
  if (period === 'today') return { start: today, end: today, label: 'Today' }
  if (period === 'yesterday') {
    const day = addDaysLocal(today, -1)
    return { start: day, end: day, label: 'Yesterday' }
  }
  if (period === 'last7') return { start: addDaysLocal(today, -6), end: today, label: 'Last 7 days' }
  if (period === 'last30') return { start: addDaysLocal(today, -29), end: today, label: 'Last 30 days' }
  if (period === 'week') {
    const start = mondayOfWeek(today)
    return { start, end: today, label: 'This week' }
  }
  if (period === 'year') {
    return { start: new Date(today.getFullYear(), 0, 1), end: today, label: 'This year' }
  }
  if (period === 'custom' && customFrom && customTo) {
    const start = startOfDay(customFrom)
    const end = startOfDay(customTo)
    return {
      start: start <= end ? start : end,
      end: start <= end ? end : start,
      label: `${formatDate(customFrom)} – ${formatDate(customTo)}`,
    }
  }
  // month default
  const start = new Date(today.getFullYear(), today.getMonth(), 1)
  return { start, end: today, label: 'This month' }
}

function PeriodRangePicker({
  label = 'Time Period',
  required = false,
  period,
  customFrom,
  customTo,
  onPeriodChange,
  onCustomChange,
  presets = PERIOD_PRESETS,
}) {
  const [open, setOpen] = useState(false)
  const [pickingEnd, setPickingEnd] = useState(false)
  const ref = useRef(null)
  useClickOutside(ref, () => setOpen(false), open)

  const range = useMemo(
    () => resolveLocalPeriodRange(period, customFrom, customTo),
    [period, customFrom, customTo],
  )

  const triggerLabel = period === 'custom' && customFrom && customTo
    ? `${formatDate(customFrom)} – ${formatDate(customTo)}`
    : (presets.find((item) => item.value === period)?.label
      || PERIOD_PRESETS.find((item) => item.value === period)?.label
      || `${formatDate(range.start)} – ${formatDate(range.end)}`)

  function applyPreset(value) {
    onPeriodChange(value)
    if (value !== 'custom') {
      onCustomChange({ from: null, to: null })
      setPickingEnd(false)
      setOpen(false)
    }
  }

  function handleCalendarPick(date) {
    const picked = startOfDay(date)
    if (!pickingEnd || !customFrom) {
      onPeriodChange('custom')
      onCustomChange({ from: picked, to: null })
      setPickingEnd(true)
      return
    }
    const from = startOfDay(customFrom)
    if (picked < from) {
      onCustomChange({ from: picked, to: from })
    } else {
      onCustomChange({ from, to: picked })
    }
    setPickingEnd(false)
    setOpen(false)
  }

  return (
    <div className="relative flex w-full flex-col gap-1.5" ref={ref}>
      <span className={labelClass}>
        {label}
        {required ? <span className="ml-0.5 text-danger">*</span> : null}
      </span>
      <button
        type="button"
        className={cn(controlClass, 'flex items-center gap-2 text-left')}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{triggerLabel}</span>
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </button>

      {open ? (
        <div
          className={cn(
            menuClass,
            'absolute top-full left-0 z-[var(--ds-z-overlay)] mt-2 w-[min(100vw-2rem,36rem)] p-3 sm:w-[36rem]',
          )}
          role="dialog"
          aria-label="Choose time period"
        >
          <div className="grid gap-3 sm:grid-cols-[11rem_1fr]">
            <div className="flex flex-col gap-1">
              {presets.map((item) => {
                const active = period === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    className={cn(
                      'rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                      active
                        ? 'bg-primary font-medium text-primary-foreground'
                        : 'text-foreground hover:bg-surface',
                    )}
                    onClick={() => applyPreset(item.value)}
                  >
                    {item.label}
                  </button>
                )
              })}
              <button
                type="button"
                className={cn(
                  'rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                  period === 'custom'
                    ? 'bg-primary font-medium text-primary-foreground'
                    : 'text-foreground hover:bg-surface',
                )}
                onClick={() => {
                  onPeriodChange('custom')
                  setPickingEnd(Boolean(customFrom) && !customTo)
                }}
              >
                Custom range
              </button>
            </div>

            <div className="rounded-lg border border-border bg-background p-2">
              <p className="mb-2 text-xs text-muted">
                {pickingEnd
                  ? 'Select end date'
                  : period === 'custom'
                    ? 'Select start date, then end date'
                    : 'Or pick a custom range on the calendar'}
              </p>
              <Calendar
                startValue={period === 'custom' ? customFrom : range.start}
                endValue={period === 'custom' ? customTo : range.end}
                onChange={handleCalendarPick}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

const REPORT_MODES = [
  { value: 'leave', label: 'Vacation & Leaves', icon: CalendarDays },
  { value: 'attendance', label: 'Attendance Report', icon: BarChart3 },
  { value: 'sheet', label: 'Sign In / Sign Out Sheet', icon: FileText },
]

const FTE_SCOPE_OPTIONS = [
  { value: 'employee', label: 'Per Employee' },
  { value: 'department', label: 'Per Department' },
  { value: 'company', label: 'Per Company' },
]

const DEFAULT_ATTENDANCE_KINDS = [
  {
    value: 'sheet-details',
    label: '1 · Attendance Sheet details',
    description: 'Original attendance matrix: day marks (P, V, Ab, …), working hours, and avg. day — unchanged.',
    ready: true,
  },
  {
    value: 'fte',
    label: '2 · FTE',
    description: 'Full-time equivalent (9h = 1 day). FTE = Working Hours ÷ Full FTE 1. Choose Per Employee, Per Department, or Per Company. Example: 189 / 270 = 70%.',
    ready: true,
  },
  {
    value: 'missing-punch',
    label: '3 · Pending Punch',
    description: 'Only dates with a missing punch. Pending Missing in, Missing out, or Missing in -Out.',
    ready: true,
  },
  {
    value: 'extra-hours',
    label: '4 · Extra Hours Report',
    description: 'Approved extra/OT hours by day. Only dates with extra hours are shown; Working Hours is the row total.',
    ready: true,
  },
  {
    value: 'attendance-summary',
    label: '5 · Attendance Summary',
    description: 'Per employee: Present, Off, leave/code counts, OV Hours, and Working Hours for the period.',
    ready: true,
  },
]

const ATTENDANCE_SUMMARY_COLUMNS = [
  { key: 'Present', header: 'Present' },
  { key: 'Off', header: 'Off' },
  { key: 'OW', header: 'OW' },
  { key: 'OT', header: 'OT' },
  { key: 'U', header: 'U' },
  { key: 'V', header: 'V' },
  { key: 'PH', header: 'PH' },
  { key: 'PW', header: 'PW' },
  { key: 'PT', header: 'PT' },
  { key: 'S', header: 'S' },
  { key: 'M', header: 'M' },
  { key: 'PF', header: 'PF' },
  { key: 'W', header: 'W' },
  { key: 'ovHours', header: 'OV Hours' },
  { key: 'OVL', header: 'OVL' },
  { key: 'E', header: 'E' },
  { key: 'WR', header: 'WR' },
  { key: 'workingHours', header: 'Working Hours' },
]

const DEFAULT_VACATION_KINDS = [
  {
    value: 'balance',
    label: 'A · Vacation balance within period',
    description: 'Leave entitlement, days used inside the selected start–end dates, and remaining balance for each employee (period usage, not a transaction list).',
  },
  {
    value: 'balance-approved',
    label: 'B · Balance with approved vacations',
    description: 'Current leave balances as of a single date, also subtracting approved upcoming leave booked after that date.',
  },
  {
    value: 'taken',
    label: 'C · Vacations taken in period',
    description: 'Leave requests that overlap the selected date range (Today shows only leave covering today).',
  },
  {
    value: 'current',
    label: 'D · Currently on vacation',
    description: 'Employees whose approved leave covers the as-of date (who are on leave that day).',
  },
  {
    value: 'approved',
    label: 'E · Approved vacations',
    description: 'Approved leave requests that overlap the selected date range.',
  },
  {
    value: 'pending',
    label: 'F · Pending vacations',
    description: 'Leave requests still awaiting approval that overlap the selected date range.',
  },
]

const LEAVE_VACATION_TYPE_CODES = new Set([
  'OW', 'OT', 'U', 'V', 'PH', 'PW', 'S', 'M', 'PF', 'W', 'OVL', 'E',
])
const REPORT_PAGE_SIZE = 10

function employeeCodeFromList(employeeId, employees = []) {
  const sorted = [...employees].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
  const index = sorted.findIndex((person) => String(person.id) === String(employeeId))
  return `EMP-${String(index >= 0 ? index + 1 : 0).padStart(3, '0')}`
}

function attendanceCellClass(cell) {
  if (!cell || cell.kind === 'empty') return 'text-muted'
  if (cell.tone === 'off') return 'bg-amber-100 font-semibold text-amber-900'
  if (cell.tone === 'vacation') return 'bg-emerald-100 font-semibold text-emerald-800'
  if (cell.tone === 'holiday') return 'bg-violet-100 font-semibold text-violet-900'
  if (
    cell.tone === 'absent'
    || cell.code === 'Ab'
    || cell.code === 'AB'
    || cell.display === 'Ab'
    || cell.display === 'AB'
  ) {
    return 'bg-red-100 font-semibold text-red-700'
  }
  if (cell.code === 'P' || cell.display === 'P') return 'bg-emerald-50 font-semibold text-emerald-800'
  if (cell.kind === 'code') return 'bg-sky-50 font-medium text-sky-900'
  return 'tabular-nums text-foreground'
}

function renderAttendanceCell(cell) {
  if (!cell || cell.kind === 'empty' || !cell.display) {
    return <span className="text-muted"> </span>
  }
  return (
    <span
      title={cell.holidayName || undefined}
      className={cn('inline-flex min-w-[1.75rem] justify-center rounded px-1 py-0.5 text-xs', attendanceCellClass(cell))}
    >
      {cell.display}
    </span>
  )
}

function sheetWorkedClass(tone, label = '') {
  if (tone === 'off') return 'bg-amber-100 font-semibold text-amber-900'
  if (tone === 'vacation') return 'bg-emerald-100 font-semibold text-emerald-800'
  if (tone === 'holiday') return 'bg-violet-100 font-semibold text-violet-900'
  if (tone === 'absent' || label === 'Ab' || label === 'AB') {
    return 'bg-red-100 font-semibold text-red-700'
  }
  if (tone === 'present') return 'bg-sky-50 font-medium text-sky-900'
  if (tone === 'mark') return 'bg-sky-50 font-medium text-sky-900'
  return 'tabular-nums text-foreground'
}

function AttendanceSheetGrid({ rows, dates, dateLabels }) {
  if (!rows.length) {
    return <p className="px-6 py-10 text-sm text-muted">No matching records for these filters.</p>
  }

  // Fixed sticky widths so date columns never bleed between Emp ID / Employee / Department.
  // Inset shadows draw vertical cell borders (sticky bg otherwise covers collapse borders).
  const stickyEmpId = 'left-0 w-[7rem] min-w-[7rem] max-w-[7rem]'
  const stickyEmployee = 'left-[7rem] w-[11rem] min-w-[11rem] max-w-[11rem]'
  const stickyDepartment = 'left-[18rem] w-[9rem] min-w-[9rem] max-w-[9rem]'
  const stickyCellBorder = 'border-y border-[#c5c9d0] shadow-[inset_-1px_0_0_#c5c9d0]'
  const stickyDeptBorder =
    'border-y border-[#c5c9d0] shadow-[inset_-1px_0_0_#c5c9d0,2px_0_4px_-2px_rgba(0,0,0,0.12)]'

  return (
    <div className="overflow-x-auto rounded-md border border-[#c5c9d0] bg-background shadow-xs">
      <table className="w-full min-w-max border-collapse text-left text-sm">
        <thead>
          <tr className="bg-[#f3f4f6]">
            <th
              rowSpan={2}
              className={cn(
                'sticky z-[2] bg-[#f3f4f6] px-3 py-2 font-semibold whitespace-nowrap',
                stickyEmpId,
                stickyCellBorder,
              )}
            >
              Emp ID
            </th>
            <th
              rowSpan={2}
              className={cn(
                'sticky z-[2] bg-[#f3f4f6] px-3 py-2 font-semibold whitespace-nowrap',
                stickyEmployee,
                stickyCellBorder,
              )}
            >
              Employee
            </th>
            <th
              rowSpan={2}
              className={cn(
                'sticky z-[2] bg-[#f3f4f6] px-3 py-2 font-semibold whitespace-nowrap',
                stickyDepartment,
                stickyDeptBorder,
              )}
            >
              Department
            </th>
            {dates.map((date, index) => (
              <th
                key={`date-${date}`}
                colSpan={3}
                className="border border-[#c5c9d0] px-2 py-2 text-center font-semibold whitespace-nowrap"
              >
                {dateLabels[index] || date}
              </th>
            ))}
          </tr>
          <tr className="bg-[#f3f4f6]">
            {dates.map((date) => (
              <Fragment key={`sub-${date}`}>
                <th className="border border-[#c5c9d0] px-2 py-1.5 text-center text-xs font-medium whitespace-nowrap">
                  Sign In
                </th>
                <th className="border border-[#c5c9d0] px-2 py-1.5 text-center text-xs font-medium whitespace-nowrap">
                  Sign Out
                </th>
                <th className="border border-[#c5c9d0] px-2 py-1.5 text-center text-xs font-medium whitespace-nowrap">
                  Worked Hours
                </th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => {
            const rowBg = rowIndex % 2 === 0 ? 'bg-white' : 'bg-[#fafbfc]'
            return (
              <tr key={row.id} className={rowBg}>
                <td
                  className={cn(
                    'sticky z-[1] px-3 py-2 font-medium tabular-nums whitespace-nowrap',
                    stickyEmpId,
                    stickyCellBorder,
                    rowBg,
                  )}
                >
                  {row.empCode}
                </td>
                <td
                  className={cn(
                    'sticky z-[1] px-3 py-2 font-medium whitespace-nowrap',
                    stickyEmployee,
                    stickyCellBorder,
                    rowBg,
                  )}
                >
                  {row.employeeName || '—'}
                </td>
                <td
                  className={cn(
                    'sticky z-[1] px-3 py-2 whitespace-nowrap',
                    stickyDepartment,
                    stickyDeptBorder,
                    rowBg,
                  )}
                >
                  {row.department?.name || '—'}
                </td>
                {dates.map((date) => {
                  const cell = row.cells?.[date] || {}
                  const hasPunchTimes = Boolean(cell.signIn || cell.signOut)
                  const isClockHours = cell.worked === '…'
                    || /^\d+:\d{2}$/.test(String(cell.worked || ''))
                  // Status badges (Ab / P / V / OFF) → one centered cell across Sign In/Out/Hours
                  const statusOnly = Boolean(cell.worked) && !hasPunchTimes && !isClockHours

                  if (statusOnly) {
                    return (
                      <td
                        key={`${row.id}-${date}`}
                        colSpan={3}
                        className="border border-[#c5c9d0] px-2 py-1.5 text-center whitespace-nowrap"
                        title={cell.holidayName || undefined}
                      >
                        <span className={cn('inline-flex rounded px-1.5 py-0.5 text-xs', sheetWorkedClass(cell.tone, cell.worked))}>
                          {cell.worked}
                        </span>
                      </td>
                    )
                  }

                  return (
                    <Fragment key={`${row.id}-${date}`}>
                      <td className="border border-[#c5c9d0] px-2 py-1.5 text-center tabular-nums whitespace-nowrap">
                        {cell.signIn || ''}
                      </td>
                      <td className="border border-[#c5c9d0] px-2 py-1.5 text-center tabular-nums whitespace-nowrap">
                        {cell.signOut || ''}
                      </td>
                      <td className="border border-[#c5c9d0] px-2 py-1.5 text-center whitespace-nowrap">
                        {cell.worked ? (
                          <span
                            className={cn(
                              'inline-flex rounded px-1.5 py-0.5 text-sm font-medium tabular-nums',
                              sheetWorkedClass(cell.tone, cell.worked),
                            )}
                          >
                            {cell.worked}
                          </span>
                        ) : null}
                      </td>
                    </Fragment>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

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

export default function AttendanceLeaveReportsPage() {
  const { user } = useAuth()
  const [mode, setMode] = useState('leave')
  const [vacationKind, setVacationKind] = useState('balance')
  const [attendanceKind, setAttendanceKind] = useState('sheet-details')
  const [fteScope, setFteScope] = useState('employee')
  const [filterMeta, setFilterMeta] = useState({
    company: null,
    departments: [],
    employees: [],
    types: [],
    standardWorkingHours: 9,
    vacationKinds: DEFAULT_VACATION_KINDS,
    attendanceKinds: DEFAULT_ATTENDANCE_KINDS,
    access: null,
    financialPolicy: null,
  })
  const canViewFinancial = filterMeta.access?.canViewFinancial
    ?? (user?.role === 'company' || user?.role === 'hr')
  const [period, setPeriod] = useState('today')
  const [customFrom, setCustomFrom] = useState(null)
  const [customTo, setCustomTo] = useState(null)
  /** Vacation & Leaves: A uses Start/End; B/D use As of Date */
  const [asOfDate, setAsOfDate] = useState(() => startOfDay(new Date()))
  const [balanceFrom, setBalanceFrom] = useState(() => {
    const today = startOfDay(new Date())
    return new Date(today.getFullYear(), 0, 1)
  })
  const [balanceTo, setBalanceTo] = useState(() => startOfDay(new Date()))
  const [departmentIds, setDepartmentIds] = useState([])
  const [employeeIds, setEmployeeIds] = useState([])
  const [types, setTypes] = useState([])
  const [rows, setRows] = useState([])
  const [leaveTypes, setLeaveTypes] = useState([])
  const [totalsByCode, setTotalsByCode] = useState({})
  const [attendanceSummary, setAttendanceSummary] = useState(null)
  const [attendanceEmployee, setAttendanceEmployee] = useState(null)
  const [attendanceDates, setAttendanceDates] = useState([])
  const [attendanceDateLabels, setAttendanceDateLabels] = useState([])
  const [attendanceHolidays, setAttendanceHolidays] = useState([])
  const [standardHours, setStandardHours] = useState(9)
  const [rangeLabel, setRangeLabel] = useState('')
  const [error, setError] = useState('')
  const [loadingFilters, setLoadingFilters] = useState(true)
  const [loadingReport, setLoadingReport] = useState(false)
  const [hasRun, setHasRun] = useState(false)
  const [resultsPage, setResultsPage] = useState(1)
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
          attendanceKinds: data.attendanceKinds?.length ? data.attendanceKinds : DEFAULT_ATTENDANCE_KINDS,
          access: data.access || null,
          financialPolicy: data.financialPolicy || null,
        })
        setTypes(
          (data.types || [])
            .map((item) => item.code)
            .filter((code) => LEAVE_VACATION_TYPE_CODES.has(code)),
        )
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
    () => (filterMeta.types || [])
      .filter((item) => LEAVE_VACATION_TYPE_CODES.has(item.code))
      .map((item) => ({
        value: item.code,
        label: item.label,
      })),
    [filterMeta.types],
  )

  const periodDisplayLabel = useMemo(() => {
    const range = resolveLocalPeriodRange(period, customFrom, customTo)
    if (period === 'custom' && customFrom && customTo) {
      return `${formatDate(customFrom)} – ${formatDate(customTo)}`
    }
    return PERIOD_PRESETS.find((item) => item.value === period)?.label
      || `${formatDate(range.start)} – ${formatDate(range.end)}`
  }, [period, customFrom, customTo])

  const departmentFilterLabel = useMemo(() => {
    if (!departmentIds.length) return 'All'
    return departmentOptions
      .filter((item) => departmentIds.includes(item.value))
      .map((item) => item.label)
      .join(', ') || 'All'
  }, [departmentIds, departmentOptions])

  const employeeFilterLabel = useMemo(() => {
    if (!employeeIds.length) return 'All'
    return employeeOptions
      .filter((item) => employeeIds.includes(item.value))
      .map((item) => item.label)
      .join(', ') || 'All'
  }, [employeeIds, employeeOptions])

  const vacationTypeFilterLabel = useMemo(() => {
    if (!types.length || types.length >= typeOptions.length) return 'All'
    return typeOptions
      .filter((item) => types.includes(item.value))
      .map((item) => item.label)
      .join(', ') || 'All'
  }, [types, typeOptions])

  const vacationKindOptions = filterMeta.vacationKinds?.length
    ? filterMeta.vacationKinds
    : DEFAULT_VACATION_KINDS

  const attendanceKindOptions = filterMeta.attendanceKinds?.length
    ? filterMeta.attendanceKinds
    : DEFAULT_ATTENDANCE_KINDS

  const vacationKindLabel = useMemo(
    () => vacationKindOptions.find((item) => item.value === vacationKind)?.label || vacationKind,
    [vacationKindOptions, vacationKind],
  )

  const vacationKindDescription = useMemo(() => {
    const fromApi = vacationKindOptions.find((item) => item.value === vacationKind)
    if (fromApi?.description) return fromApi.description
    return DEFAULT_VACATION_KINDS.find((item) => item.value === vacationKind)?.description || ''
  }, [vacationKindOptions, vacationKind])

  const attendanceKindMeta = useMemo(
    () => attendanceKindOptions.find((item) => item.value === attendanceKind)
      || DEFAULT_ATTENDANCE_KINDS.find((item) => item.value === attendanceKind)
      || null,
    [attendanceKindOptions, attendanceKind],
  )

  const attendanceKindLabel = attendanceKindMeta?.label || attendanceKind
  const attendanceKindDescription = attendanceKindMeta?.description || ''
  const attendanceKindReady = attendanceKindMeta?.ready !== false
  const isFteAttendanceKind = attendanceKind === 'fte'
  const fteApiKind = fteScope === 'department'
    ? 'fte-department'
    : fteScope === 'company'
      ? 'fte-company'
      : 'fte-employee'
  const fteScopeLabel = FTE_SCOPE_OPTIONS.find((item) => item.value === fteScope)?.label || 'Per Employee'
  const attendanceResultsTitle = isFteAttendanceKind
    ? `FTE · ${fteScopeLabel}`
    : attendanceKind === 'missing-punch'
      ? 'Pending Punch'
      : attendanceKind === 'extra-hours'
        ? 'Extra Hours Report'
        : attendanceKind === 'attendance-summary'
          ? 'Attendance Summary'
          : (attendanceKindLabel || 'Attendance Report')

  const isBalanceVacationKind = vacationKind === 'balance' || vacationKind === 'balance-approved'
  /** A: balances using Start Date / End Date (usage within period). */
  const isLeaveBalancePeriodKind = mode === 'leave' && vacationKind === 'balance'
  /** B/D: current balances / currently on leave — As of Date only. */
  const isLeaveSnapshotKind = mode === 'leave' && (
    vacationKind === 'balance-approved'
    || vacationKind === 'current'
  )
  /** Activity reports: taken / approved / pending — period presets. */
  const isLeaveActivityKind = mode === 'leave' && (
    vacationKind === 'taken'
    || vacationKind === 'approved'
    || vacationKind === 'pending'
  )
  const showVacationTypeFilter = mode === 'leave'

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

  /**
   * Vacation & Leaves date params:
   * - A → custom Start/End (usage within period)
   * - B/D → as_of
   * - C/E/F → period presets
   */
  function leaveDateParams() {
    const params = new URLSearchParams()
    const today = startOfDay(new Date())
    if (isLeaveBalancePeriodKind) {
      const fromDate = balanceFrom || new Date(today.getFullYear(), 0, 1)
      const toDate = balanceTo || today
      const from = toISODate(fromDate)
      const to = toISODate(toDate)
      if (from > to) throw new Error('End date must be on or after the start date')
      params.set('period', 'custom')
      params.set('from', from)
      params.set('to', to)
      return params
    }
    if (isLeaveSnapshotKind) {
      const iso = toISODate(asOfDate || today)
      params.set('period', 'as_of')
      params.set('asOf', iso)
      params.set('from', iso)
      params.set('to', iso)
      return params
    }
    return periodParams()
  }

  function resetLeaveDateFiltersForKind(kind) {
    const today = startOfDay(new Date())
    if (kind === 'balance') {
      setBalanceFrom(new Date(today.getFullYear(), 0, 1))
      setBalanceTo(today)
    } else if (kind === 'balance-approved' || kind === 'current') {
      setAsOfDate(today)
    } else {
      setPeriod('today')
      setCustomFrom(null)
      setCustomTo(null)
    }
  }

  const leaveDateSummaryLabel = useMemo(() => {
    const today = startOfDay(new Date())
    if (isLeaveBalancePeriodKind) {
      const from = balanceFrom || new Date(today.getFullYear(), 0, 1)
      const to = balanceTo || today
      return `${formatDate(from)} – ${formatDate(to)}`
    }
    if (isLeaveSnapshotKind) {
      return `As of ${formatDate(asOfDate || today)}`
    }
    if (isLeaveActivityKind) return periodDisplayLabel
    return periodDisplayLabel
  }, [
    isLeaveBalancePeriodKind,
    isLeaveSnapshotKind,
    isLeaveActivityKind,
    balanceFrom,
    balanceTo,
    asOfDate,
    periodDisplayLabel,
  ])

  async function loadCompanySummary() {
    setLoadingSummary(true)
    try {
      // Independent of report filters: whole-company (or HOD-scoped) KPIs for this month.
      const params = new URLSearchParams()
      params.set('period', 'month')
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once filters meta is ready; not tied to report filters
  }, [loadingFilters])

  async function runSheetReport() {
    // Attendance Sheet: Sign In / Sign Out / Worked Hours per day.
    const params = periodParams()
    if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
    if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))

    const data = await api(`/api/reports/attendance-sheet?${params.toString()}`)
    setRows(data.rows || [])
    setTotalsByCode({})
    setRangeLabel(data.range?.label || '')
    setAttendanceSummary(null)
    setAttendanceEmployee(null)
    setAttendanceDates(data.dates || [])
    setAttendanceDateLabels(data.dateLabels || [])
    setAttendanceHolidays(data.holidays || [])
    setResultsPage(1)
  }

  async function runAttendanceReport() {
    const params = periodParams()
    if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
    if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))

    if (attendanceKind === 'sheet-details') {
      // Original attendance matrix (day codes + Working Hours / Avg. Day) — unchanged
      const data = await api(`/api/reports/attendance-matrix?${params.toString()}`)
      setRows(data.rows || [])
      setTotalsByCode({})
      setRangeLabel(data.range?.label || '')
      setAttendanceDates(data.dates || [])
      setAttendanceDateLabels(data.dateLabels || [])
      setAttendanceHolidays(data.holidays || [])
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
      setStandardHours(data.standardWorkingHours ?? filterMeta.standardWorkingHours ?? 9)
      setResultsPage(1)
      return
    }

    if (attendanceKind === 'fte') {
      if (fteScope === 'department' && !departmentIds.length) {
        throw new Error('Select a department first for FTE Per Department')
      }
      // Per Company always uses the full company scope (ignore dept/employee filters)
      if (fteScope === 'company') {
        params.delete('departmentIds')
        params.delete('employeeIds')
      }
      params.set('kind', fteApiKind)
      const data = await api(`/api/reports/fte?${params.toString()}`)
      setRows(data.rows || [])
      setTotalsByCode({})
      setRangeLabel(data.range?.label || '')
      setAttendanceDates([])
      setAttendanceDateLabels([])
      setAttendanceHolidays([])
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
      setStandardHours(data.standardWorkingHours ?? filterMeta.standardWorkingHours ?? 9)
      setResultsPage(1)
      return
    }

    if (attendanceKind === 'missing-punch') {
      const data = await api(`/api/reports/missing-punch?${params.toString()}`)
      setRows(data.rows || [])
      setTotalsByCode({})
      setRangeLabel([
        data.range?.label,
        data.departmentLabel,
      ].filter(Boolean).join(' · '))
      setAttendanceDates(data.dates || [])
      setAttendanceDateLabels(data.dateLabels || [])
      setAttendanceHolidays([])
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
      setResultsPage(1)
      return
    }

    if (attendanceKind === 'extra-hours') {
      const data = await api(`/api/reports/extra-hours?${params.toString()}`)
      setRows(data.rows || [])
      setTotalsByCode({})
      setRangeLabel(data.range?.label || '')
      setAttendanceDates(data.dates || [])
      setAttendanceDateLabels(data.dateLabels || [])
      setAttendanceHolidays([])
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
      setResultsPage(1)
      return
    }

    if (attendanceKind === 'attendance-summary') {
      const data = await api(`/api/reports/attendance-summary?${params.toString()}`)
      setRows(data.rows || [])
      setTotalsByCode({})
      setRangeLabel(data.range?.label || '')
      setAttendanceDates([])
      setAttendanceDateLabels([])
      setAttendanceHolidays([])
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
      setResultsPage(1)
      return
    }

    throw new Error('This attendance report type will be added next.')
  }

  async function runVacationReport() {
    const params = leaveDateParams()
    params.set('kind', vacationKind)
    if (departmentIds.length) params.set('departmentIds', departmentIds.join(','))
    if (employeeIds.length) params.set('employeeIds', employeeIds.join(','))
    if (types.length && types.length < typeOptions.length) {
      params.set('types', types.join(','))
    }
    const data = await api(`/api/reports/vacations?${params.toString()}`)
    setRows(data.rows || [])
    setLeaveTypes(Array.isArray(data.leaveTypes) ? data.leaveTypes : [])
    setTotalsByCode({})
    setRangeLabel(data.range?.label || leaveDateSummaryLabel)
    setAttendanceSummary(null)
    setAttendanceEmployee(null)
    setAttendanceDates([])
    setAttendanceDateLabels([])
    setAttendanceHolidays([])
    setResultsPage(1)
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
      else if (mode === 'leave') await runVacationReport()
      else await runSheetReport()
    } catch (err) {
      setError(err.message)
      setRows([])
      setLeaveTypes([])
      setTotalsByCode({})
      setAttendanceSummary(null)
      setAttendanceEmployee(null)
    } finally {
      setLoadingReport(false)
    }
  }

  const totalChips = Object.entries(totalsByCode)
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => {
      const meta = filterMeta.types.find((item) => item.code === code)
      return { code, count, label: meta?.label || code }
    })

  const sheetColumns = [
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

  // A/B: Excel-style balance grid — remaining/entitlement or used count per leave type
  const vacationBalanceColumns = useMemo(() => {
    const typeCols = (leaveTypes.length
      ? leaveTypes
      : typeOptions.map((item) => ({ code: item.value, label: item.label }))
    ).map((item) => ({
      key: `leave:${item.code}`,
      header: item.label,
      sortable: true,
      widthClass: 'min-w-[6.5rem] whitespace-nowrap text-center',
      align: 'right',
      sortValue: (row) => String(row.leaves?.[item.code] ?? ''),
      render: (_value, row) => {
        const cell = row.leaves?.[item.code] ?? '—'
        return (
          <span className="block text-center tabular-nums text-foreground">
            {cell}
          </span>
        )
      },
    }))
    return [
      {
        key: 'employeeName',
        header: 'Employee',
        sortable: true,
        widthClass: 'min-w-[10rem] whitespace-nowrap',
        render: (name) => (
          <span className="text-sm font-medium text-foreground">{name || '—'}</span>
        ),
      },
      ...typeCols,
    ]
  }, [leaveTypes, typeOptions])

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
      key: 'employeeId',
      header: 'Emp ID',
      sortable: true,
      widthClass: 'w-28',
      render: (_value, row) => (
        <span className="font-medium tabular-nums text-foreground">
          {employeeCodeFromList(row.employeeId, filterMeta.employees)}
        </span>
      ),
    },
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
      render: (value) => (
        <span className="tabular-nums text-foreground">{value ?? 0}d</span>
      ),
    },
    {
      key: 'entitlement',
      header: 'Entitlement',
      sortable: true,
      render: (value) => (
        <span className="tabular-nums text-foreground">{value ?? 0}d</span>
      ),
    },
    {
      key: 'leaveTaken',
      header: 'Used',
      sortable: true,
      render: (value) => (
        <span className="tabular-nums text-foreground">{value ?? 0}d</span>
      ),
    },
    {
      key: 'remainingBalance',
      header: 'Balance',
      sortable: true,
      render: (value) => (
        <span className="tabular-nums font-semibold text-foreground">{value ?? 0}d</span>
      ),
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

  const attendanceMatrixColumns = useMemo(() => {
    const dayColumns = attendanceDates.map((date, index) => ({
      key: `day:${date}`,
      header: attendanceDateLabels[index] || date,
      sortable: false,
      widthClass: 'min-w-[3.25rem] whitespace-nowrap text-center',
      align: 'right',
      render: (_value, row) => (
        <div className="flex justify-center">
          {row.isDepartmentTotal ? null : renderAttendanceCell(row.cells?.[date])}
        </div>
      ),
    }))

    return [
      {
        key: 'empCode',
        header: 'Emp ID',
        sortable: true,
        widthClass: 'w-28 whitespace-nowrap',
        render: (value, row) => (
          <span className="font-medium tabular-nums text-foreground">
            {row.isDepartmentTotal
              ? ''
              : (value || employeeCodeFromList(row.employeeId, filterMeta.employees))}
          </span>
        ),
      },
      {
        key: 'employeeName',
        header: 'Employee Name',
        sortable: true,
        widthClass: 'min-w-[9rem] whitespace-nowrap',
        render: (name, row) => (
          <span className="font-medium text-foreground">
            {row.isDepartmentTotal ? '' : (name || '—')}
          </span>
        ),
      },
      {
        key: 'department',
        header: 'Department',
        sortable: true,
        widthClass: 'min-w-[8rem] whitespace-nowrap',
        sortValue: (row) => row.department?.name || '',
        render: (department, row) => (
          <span className={cn(row.isDepartmentTotal && 'font-semibold text-primary')}>
            {department?.name || '—'}
          </span>
        ),
      },
      ...dayColumns,
      {
        key: 'workingHours',
        header: 'Working Hours',
        sortable: true,
        widthClass: 'min-w-[7rem] whitespace-nowrap',
        align: 'right',
        render: (value, row) => (
          <span className={cn(
            'tabular-nums font-medium text-foreground',
            row.isDepartmentTotal && 'font-semibold',
          )}
          >
            {Number(value ?? 0).toFixed(2)}
          </span>
        ),
      },
      {
        key: 'avgDay',
        header: 'Avg. Day',
        sortable: true,
        widthClass: 'min-w-[5.5rem] whitespace-nowrap',
        align: 'right',
        render: (value, row) => (
          <span className={cn(
            'tabular-nums text-foreground',
            row.isDepartmentTotal && 'font-semibold',
          )}
          >
            {Number(value ?? 0)}
          </span>
        ),
      },
    ]
  }, [attendanceDates, attendanceDateLabels, filterMeta.employees])

  /** Excel layout: Name/Department | Working Hours | Full FTE 1 | FTE */
  const fteColumns = useMemo(() => {
    const nameHeader = fteScope === 'employee' ? 'Name' : 'Department'
    return [
      {
        key: 'name',
        header: nameHeader,
        sortable: true,
        render: (name, row) => (
          <span className={cn(
            'font-medium text-foreground',
            (row.isCompanyTotal || row.isDepartmentTotal) && 'font-semibold',
            row.isDepartmentTotal && 'text-primary',
          )}
          >
            {name || '—'}
          </span>
        ),
      },
      {
        key: 'workedHours',
        header: 'Working Hours',
        sortable: true,
        align: 'right',
        render: (value, row) => (
          <span className={cn(
            'tabular-nums text-foreground',
            (row.isCompanyTotal || row.isDepartmentTotal) && 'font-semibold',
          )}
          >
            {Number(value ?? 0).toFixed(2)}
          </span>
        ),
      },
      {
        key: 'fullFte1',
        header: 'Full FTE 1',
        sortable: true,
        align: 'right',
        render: (value, row) => (
          <span className={cn(
            'tabular-nums text-foreground',
            (row.isCompanyTotal || row.isDepartmentTotal) && 'font-semibold',
          )}
          >
            {Number(value ?? 0).toFixed(0)}
          </span>
        ),
      },
      {
        key: 'ftePercent',
        header: 'FTE',
        sortable: true,
        align: 'right',
        render: (value, row) => (
          <span className={cn(
            'tabular-nums font-semibold text-foreground',
            (row.isCompanyTotal || row.isDepartmentTotal) && 'text-primary',
          )}
          >
            {`${Math.round(Number(value ?? 0))}%`}
          </span>
        ),
      },
    ]
  }, [fteScope])

  const attendanceSummaryColumns = useMemo(() => [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      widthClass: 'min-w-[9rem] whitespace-nowrap',
      render: (name, row) => (
        <span className={cn('font-medium text-foreground', row.isTotal && 'font-semibold')}>
          {name || '—'}
        </span>
      ),
    },
    ...ATTENDANCE_SUMMARY_COLUMNS.map((col) => ({
      key: col.key,
      header: col.header,
      sortable: true,
      align: 'right',
      widthClass: 'min-w-[4.5rem] whitespace-nowrap text-center',
      render: (value, row) => {
        if (col.key === 'workingHours' || col.key === 'ovHours') {
          return (
            <span className={cn('tabular-nums text-foreground', row.isTotal && 'font-semibold')}>
              {Number(value ?? 0).toFixed(2)}
            </span>
          )
        }
        return (
          <span className={cn('tabular-nums text-foreground', row.isTotal && 'font-semibold')}>
            {Number(value ?? 0)}
          </span>
        )
      },
    })),
  ], [])

  const missingPunchColumns = useMemo(() => {
    const dayColumns = attendanceDates.map((date, index) => ({
      key: `miss:${date}`,
      header: attendanceDateLabels[index] || date,
      sortable: false,
      widthClass: 'min-w-[8.5rem] whitespace-nowrap text-center',
      align: 'right',
      render: (_value, row) => {
        const cell = row.cells?.[date]
        if (!cell?.display) return <span className="text-muted"> </span>
        return (
          <span className="inline-flex max-w-[9rem] rounded bg-amber-50 px-1.5 py-0.5 text-left text-[11px] font-medium leading-snug text-amber-900">
            {cell.display}
          </span>
        )
      },
    }))

    return [
      {
        key: 'name',
        header: 'Name',
        sortable: true,
        widthClass: 'min-w-[9rem] whitespace-nowrap',
        render: (name, row) => (
          <span className={cn('font-medium text-foreground', row.isTotal && 'font-semibold')}>
            {row.isTotal ? `${name} (${row.missingCount || 0})` : (name || '—')}
          </span>
        ),
      },
      ...dayColumns,
    ]
  }, [attendanceDates, attendanceDateLabels])

  const extraHoursColumns = useMemo(() => {
    const dayColumns = attendanceDates.map((date, index) => ({
      key: `extra:${date}`,
      header: attendanceDateLabels[index] || date,
      sortable: false,
      widthClass: 'min-w-[4.5rem] whitespace-nowrap text-center',
      align: 'right',
      render: (_value, row) => {
        const cell = row.cells?.[date]
        if (!cell?.display) return <span className="text-muted"> </span>
        return (
          <span className={cn('tabular-nums text-foreground', row.isTotal && 'font-semibold')}>
            {cell.display}
          </span>
        )
      },
    }))

    return [
      {
        key: 'name',
        header: 'Name',
        sortable: true,
        widthClass: 'min-w-[9rem] whitespace-nowrap',
        render: (name, row) => (
          <span className={cn('font-medium text-foreground', row.isTotal && 'font-semibold')}>
            {name || '—'}
          </span>
        ),
      },
      ...dayColumns,
      {
        key: 'workingHours',
        header: 'Working Hours',
        sortable: true,
        align: 'right',
        widthClass: 'min-w-[7rem] whitespace-nowrap',
        render: (value, row) => (
          <span className={cn(
            'tabular-nums font-semibold text-foreground',
            row.isTotal && 'text-primary',
          )}
          >
            {Number(value ?? 0).toFixed(1)}
          </span>
        ),
      },
    ]
  }, [attendanceDates, attendanceDateLabels])

  const activeTableColumns = mode === 'attendance'
    ? (isFteAttendanceKind
      ? fteColumns
      : attendanceKind === 'missing-punch'
        ? missingPunchColumns
        : attendanceKind === 'extra-hours'
          ? extraHoursColumns
          : attendanceKind === 'attendance-summary'
            ? attendanceSummaryColumns
            : attendanceMatrixColumns)
    : mode === 'leave'
      ? (isBalanceVacationKind ? vacationBalanceColumns : vacationRequestColumns)
      : sheetColumns

  const dataRows = useMemo(
    () => rows.filter((row) => !row.isTotal && !row.isCompanyTotal),
    [rows],
  )
  const totalRow = useMemo(
    () => rows.find((row) => row.isTotal || row.isCompanyTotal) || null,
    [rows],
  )
  const resultsPageCount = Math.max(1, Math.ceil(dataRows.length / REPORT_PAGE_SIZE))
  const pagedRows = useMemo(() => {
    const start = (resultsPage - 1) * REPORT_PAGE_SIZE
    const page = dataRows.slice(start, start + REPORT_PAGE_SIZE)
    if (totalRow && resultsPage >= resultsPageCount) return [...page, totalRow]
    return page
  }, [dataRows, totalRow, resultsPage, resultsPageCount])

  useEffect(() => {
    if (resultsPage > resultsPageCount) setResultsPage(resultsPageCount)
  }, [resultsPage, resultsPageCount])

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
          <CardTitle>
            {filterMeta.access?.lockedDepartments ? 'Department summary' : 'Whole company summary'}
          </CardTitle>
          <CardDescription>
            {summaryLabel ? `Period: ${summaryLabel}` : 'This month'}
            {loadingSummary ? ' · refreshing…' : ''}
            . Present / absent / on vacation are for today
            {filterMeta.access?.lockedDepartments ? ' · limited to your departments' : ' · independent of report filters'}
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          {companySummary ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[
                { label: 'Total employees', value: companySummary.totalEmployees },
                { label: 'Present today', value: companySummary.presentToday },
                { label: 'Absent today', value: companySummary.absentToday },
                { label: 'On vacation today', value: companySummary.onVacationToday },
                { label: 'Approved vacation days', value: companySummary.approvedVacationDays, hint: 'This month' },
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
            <p className="text-sm text-muted">{loadingSummary ? 'Loading summary…' : 'Summary will appear shortly.'}</p>
          )}
        </CardContent>
      </Card>

      <Card className="relative z-[var(--ds-z-overlay)] mt-6">
        <CardHeader className="pb-3">
          <CardTitle>Reports</CardTitle>
          <CardDescription>
            Generate and view attendance and leave reports
            {filterMeta.company?.name ? ` · ${filterMeta.company.name}` : ''}
            {filterMeta.access?.lockedDepartments ? ' · your departments' : ''}
            {canViewFinancial ? ' · financial values included' : ''}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {loadingFilters ? (
            <p className="text-sm text-muted">Loading filters…</p>
          ) : (
            <form className="flex flex-col gap-5" onSubmit={runReport}>
              <div
                className="inline-flex flex-wrap gap-1 rounded-xl border border-border bg-surface p-1"
                role="group"
                aria-label="Report type"
              >
                {REPORT_MODES.map((item) => {
                  const Icon = item.icon
                  const active = mode === item.value
                  return (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={active}
                      className={cn(
                        'inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'text-foreground hover:bg-background',
                      )}
                      onClick={() => {
                        setMode(item.value)
                        if (item.value === 'leave') {
                          resetLeaveDateFiltersForKind(vacationKind)
                        } else if (item.value === 'attendance') {
                          setPeriod('month')
                          setCustomFrom(null)
                          setCustomTo(null)
                        } else if (item.value === 'sheet') {
                          setPeriod('month')
                          setCustomFrom(null)
                          setCustomTo(null)
                        }
                        setHasRun(false)
                        setRows([])
                        setLeaveTypes([])
                        setTotalsByCode({})
                        setAttendanceSummary(null)
                        setAttendanceEmployee(null)
                        setAttendanceDates([])
                        setAttendanceDateLabels([])
                        setAttendanceHolidays([])
                        setError('')
                      }}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {item.label}
                    </button>
                  )
                })}
              </div>

              <div className="rounded-xl border border-border bg-background">
                {mode === 'leave' ? (
                  <div className="rounded-t-xl border-b border-border bg-surface/70 px-4 py-4 sm:px-5">
                    <div className="max-w-2xl">
                      <Select
                        label="Vacation Report Type"
                        required
                        value={vacationKind}
                        onChange={(value) => {
                          setVacationKind(value)
                          resetLeaveDateFiltersForKind(value)
                          setHasRun(false)
                          setRows([])
                          setLeaveTypes([])
                          setError('')
                        }}
                        options={vacationKindOptions.map((item) => ({
                          value: item.value,
                          label: item.label,
                        }))}
                      />
                      {vacationKindDescription ? (
                        <div className="mt-3 flex gap-2.5 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2.5">
                          <Info
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <p className="text-sm leading-relaxed text-foreground/80">
                            {vacationKindDescription}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {mode === 'attendance' ? (
                  <div className="rounded-t-xl border-b border-border bg-surface/70 px-4 py-4 sm:px-5">
                    <div className="max-w-2xl">
                      <Select
                        label="Attendance Report Type"
                        required
                        value={attendanceKind}
                        onChange={(value) => {
                          setAttendanceKind(value)
                          if (value === 'fte') setFteScope('employee')
                          setHasRun(false)
                          setRows([])
                          setAttendanceDates([])
                          setAttendanceDateLabels([])
                          setAttendanceHolidays([])
                          setError('')
                        }}
                        options={attendanceKindOptions.map((item) => ({
                          value: item.value,
                          label: item.ready === false ? `${item.label} (soon)` : item.label,
                        }))}
                      />
                      {attendanceKindDescription ? (
                        <div className="mt-3 flex gap-2.5 rounded-lg border border-primary/15 bg-primary/5 px-3 py-2.5">
                          <Info
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <p className="text-sm leading-relaxed text-foreground/80">
                            {attendanceKindDescription}
                            {!attendanceKindReady ? ' Coming next.' : ''}
                          </p>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                <div className="flex flex-col gap-4 px-4 py-4 sm:px-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                      Filters
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      Narrow the report by date, department, employees
                      {showVacationTypeFilter ? ', and vacation type' : ''}
                      {mode === 'attendance' && isFteAttendanceKind ? ', and FTE scope' : ''}.
                    </p>
                  </div>

                  <div className={cn(
                    'grid gap-4 sm:grid-cols-2',
                    mode === 'leave'
                      ? (isLeaveBalancePeriodKind ? 'xl:grid-cols-5' : 'xl:grid-cols-4')
                      : mode === 'attendance' && isFteAttendanceKind
                        ? 'xl:grid-cols-4'
                        : 'lg:grid-cols-3',
                  )}>
                    {mode === 'attendance' && isFteAttendanceKind ? (
                      <Select
                        label="FTE"
                        required
                        value={fteScope}
                        onChange={(value) => {
                          setFteScope(value)
                          if (value === 'department') {
                            // Per Department requires an explicit department selection
                            setDepartmentIds([])
                          }
                          if (value === 'company') {
                            // Per Company is whole-company — no department filter
                            setDepartmentIds([])
                            setEmployeeIds([])
                          }
                          setHasRun(false)
                          setRows([])
                          setError('')
                        }}
                        options={FTE_SCOPE_OPTIONS}
                      />
                    ) : null}

                    {/* A: Start/End · B/D: as-of · C/E/F: period presets · attendance: time period */}
                    {mode === 'leave' && isLeaveBalancePeriodKind ? (
                      <>
                        <DatePicker
                          label="Start Date"
                          value={balanceFrom}
                          onChange={(value) => setBalanceFrom(value ? startOfDay(value) : null)}
                          hint="Optional · defaults to 1 Jan this year"
                        />
                        <DatePicker
                          label="End Date"
                          value={balanceTo}
                          onChange={(value) => setBalanceTo(value ? startOfDay(value) : null)}
                          hint="Optional · defaults to today"
                        />
                      </>
                    ) : null}

                    {mode === 'leave' && isLeaveSnapshotKind ? (
                      <DatePicker
                        label="As of Date"
                        value={asOfDate}
                        onChange={(value) => setAsOfDate(value ? startOfDay(value) : null)}
                        hint="Optional · defaults to today · balances as of this date"
                      />
                    ) : null}

                    {mode === 'leave' && isLeaveActivityKind ? (
                      <PeriodRangePicker
                        label="Time Period"
                        period={period}
                        customFrom={customFrom}
                        customTo={customTo}
                        onPeriodChange={setPeriod}
                        onCustomChange={({ from, to }) => {
                          setCustomFrom(from)
                          setCustomTo(to)
                        }}
                        presets={LEAVE_ACTIVITY_PERIOD_PRESETS}
                      />
                    ) : null}

                    {mode !== 'leave' ? (
                      <PeriodRangePicker
                        label="Time Period"
                        required
                        period={period}
                        customFrom={customFrom}
                        customTo={customTo}
                        onPeriodChange={setPeriod}
                        onCustomChange={({ from, to }) => {
                          setCustomFrom(from)
                          setCustomTo(to)
                        }}
                      />
                    ) : null}

                    {!(mode === 'attendance' && isFteAttendanceKind && fteScope === 'company') ? (
                      <MultiSelect
                        label="Department"
                        required={mode === 'attendance' && isFteAttendanceKind && fteScope === 'department'}
                        placeholder={
                          mode === 'attendance' && isFteAttendanceKind && fteScope === 'department'
                            ? 'Select department'
                            : 'All Departments'
                        }
                        options={departmentOptions}
                        value={departmentIds}
                        onChange={setDepartmentIds}
                        showSelectedCards={false}
                      />
                    ) : null}

                    {!(mode === 'attendance' && isFteAttendanceKind && fteScope === 'company') ? (
                      <MultiSelect
                        label="Employees"
                        placeholder="All Employees"
                        options={employeeOptions}
                        value={employeeIds}
                        onChange={setEmployeeIds}
                        showSelectedCards={false}
                      />
                    ) : null}

                    {showVacationTypeFilter ? (
                      <MultiSelect
                        label="Vacation Type"
                        placeholder="All Vacation Types"
                        options={typeOptions}
                        value={types}
                        onChange={setTypes}
                        showSelectedCards={false}
                      />
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-col gap-3 rounded-b-xl border-t border-border bg-surface/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <p className="text-xs text-muted sm:max-w-md">
                    {mode === 'leave'
                      ? (isLeaveBalancePeriodKind
                        ? `Balances use leave taken between ${leaveDateSummaryLabel}.`
                        : isLeaveSnapshotKind
                          ? `Balances and on-leave status use As of Date (${leaveDateSummaryLabel}).`
                          : `Only leave overlapping ${leaveDateSummaryLabel} will be returned.`)
                      : mode === 'attendance' && isFteAttendanceKind && fteScope === 'department'
                        ? 'Select at least one department, then generate FTE for that department.'
                        : mode === 'attendance' && isFteAttendanceKind && fteScope === 'company'
                          ? `Company-wide FTE for ${periodDisplayLabel} (all departments).`
                          : `Attendance data will be loaded for ${periodDisplayLabel}.`}
                  </p>
                  <Button
                    type="submit"
                    loading={loadingReport}
                    leadingIcon={FileBarChart}
                    className="w-full sm:w-auto"
                  >
                    Generate Report
                  </Button>
                </div>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card className="relative z-0 mt-6">
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle>
                {mode === 'leave'
                  ? vacationKindLabel || 'Vacation & Leaves Report'
                  : mode === 'attendance'
                    ? attendanceResultsTitle
                    : mode === 'sheet'
                      ? 'Sign In / Sign Out Sheet'
                      : 'Results'}
              </CardTitle>
              <CardDescription className="mt-1">
                {!hasRun
                  ? 'Choose filters and generate a report to load results.'
                  : 'Matching the filters above.'}
              </CardDescription>
            </div>
            {hasRun ? (
              <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold tabular-nums text-foreground">
                {rows.length} row{rows.length === 1 ? '' : 's'}
              </span>
            ) : null}
          </div>
          {hasRun ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {(mode === 'leave'
                ? [
                  isLeaveSnapshotKind
                    ? leaveDateSummaryLabel
                    : `Period: ${leaveDateSummaryLabel}`,
                  `Dept: ${departmentFilterLabel}`,
                  `Employees: ${employeeFilterLabel}`,
                  `Type: ${vacationTypeFilterLabel}`,
                ]
                : [
                  `Period: ${periodDisplayLabel}`,
                  `Dept: ${departmentFilterLabel}`,
                  `Employees: ${employeeFilterLabel}`,
                  ...(mode === 'sheet'
                    || (mode === 'attendance' && attendanceKind === 'sheet-details')
                    ? [
                      attendanceHolidays.length
                        ? `Holidays: ${attendanceHolidays.map((item) => `${item.label} (${item.name})`).join(', ')}`
                        : 'Holidays: none in period',
                    ]
                    : mode === 'attendance' && isFteAttendanceKind
                      ? [
                        fteScopeLabel,
                        ...(fteScope === 'company'
                          ? ['All departments']
                          : [
                            fteScope === 'department'
                              ? `Dept: ${departmentFilterLabel === 'All' ? 'Select required' : departmentFilterLabel}`
                              : `Dept: ${departmentFilterLabel}`,
                          ]),
                        `Standard day: ${standardHours}h`,
                        'FTE = Working Hours ÷ Full FTE 1',
                      ]
                      : []),
                ]
              ).map((chip) => (
                <span
                  key={chip}
                  className="inline-flex max-w-full truncate rounded-md border border-border bg-background px-2 py-1 text-xs text-muted"
                  title={chip}
                >
                  {chip}
                </span>
              ))}
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {loadingReport ? <p className="text-sm text-muted">Loading report…</p> : null}
          {!loadingReport && hasRun ? (
            <>
              {mode === 'sheet' ? (
                <AttendanceSheetGrid
                  rows={pagedRows}
                  dates={attendanceDates}
                  dateLabels={attendanceDateLabels}
                />
              ) : (
                <Table
                  variant="sheet"
                  rowKey="id"
                  rows={pagedRows}
                  empty={<p className="px-6 py-10 text-sm text-muted">No matching records for these filters.</p>}
                  columns={activeTableColumns}
                  rowClassName={(row) => (
                    row.isTotal || row.isCompanyTotal
                      ? 'bg-[#f3f4f6] text-foreground hover:bg-[#eceef2]'
                      : undefined
                  )}
                />
              )}
              {rows.length > 0 ? (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-muted">
                    Showing{' '}
                    {dataRows.length
                      ? `${(resultsPage - 1) * REPORT_PAGE_SIZE + 1} to ${Math.min(resultsPage * REPORT_PAGE_SIZE, dataRows.length)} of ${dataRows.length}`
                      : '0'}
                    {' '}
                    records
                    {totalRow ? ' · totals included' : ''}
                  </p>
                  <Pagination
                    page={resultsPage}
                    pageCount={resultsPageCount}
                    onPageChange={setResultsPage}
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
