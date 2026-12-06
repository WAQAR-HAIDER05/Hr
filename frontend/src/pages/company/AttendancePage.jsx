import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Checkbox, cn, DatePicker, Input, PageHeader, Select } from '../../design-system'
import { api } from '../../lib/api'
import { codeLook, codeTitle, currentMonth, dayKind, parseISODate, toISODate, WEEKDAYS } from '../../lib/attendance'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'
import { AttendanceGrid } from '../../components/AttendanceGrid'
import { AttendanceLegend } from '../../components/AttendanceLegend'
import { MonthSwitcher } from '../../components/MonthSwitcher'
import { PunchRecordsTable } from '../../components/PunchRecordsTable'

const DAY_TYPE_OPTIONS = [
  { value: 'all', label: 'All days' },
  { value: 'work', label: 'Working days only' },
  { value: 'off', label: 'Weekly offs only' },
  { value: 'holiday', label: 'Public holidays only' },
]

const PUNCH_STATUS_OPTIONS = [
  { value: 'all', label: 'All punches' },
  { value: 'open', label: 'Open (still clocked in)' },
  { value: 'closed', label: 'Closed' },
]

export default function AttendancePage() {
  const [month, setMonth] = useState(currentMonth)
  const [sheet, setSheet] = useState(null)
  const [holidays, setHolidays] = useState([])
  const [weekendDays, setWeekendDays] = useState([0, 6])
  const [punches, setPunches] = useState([])
  const [selected, setSelected] = useState(null)
  const [holidayDate, setHolidayDate] = useState(null)
  const [holidayName, setHolidayName] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [punchesLoading, setPunchesLoading] = useState(true)
  const [savingWeekend, setSavingWeekend] = useState(false)
  const [savingHoliday, setSavingHoliday] = useState(false)
  const [marking, setMarking] = useState(false)

  // Sheet filters
  const [sheetEmployeeId, setSheetEmployeeId] = useState('')
  const [sheetDepartmentId, setSheetDepartmentId] = useState('')
  const [sheetDayType, setSheetDayType] = useState('all')
  const [sheetWeekday, setSheetWeekday] = useState('')

  // Time-record filters
  const [punchEmployeeId, setPunchEmployeeId] = useState('')
  const [punchDepartmentId, setPunchDepartmentId] = useState('')
  const [punchWeekday, setPunchWeekday] = useState('')
  const [punchStatus, setPunchStatus] = useState('all')

  const year = month.slice(0, 4)

  useEffect(() => {
    let active = true
    setLoading(true)
    setPunchesLoading(true)
    setError('')
    setSelected(null)
    Promise.all([
      api(`/api/attendance/sheet?month=${month}`),
      api(`/api/attendance/holidays?year=${year}`),
      api(`/api/attendance/punches?month=${month}`),
    ])
      .then(([sheetData, holidayData, punchData]) => {
        if (!active) return
        setSheet(sheetData)
        setWeekendDays(sheetData.weekendDays)
        setHolidays(holidayData.holidays)
        setPunches(punchData.punches || [])
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (!active) return
        setLoading(false)
        setPunchesLoading(false)
      })
    return () => {
      active = false
    }
  }, [month, year])

  function refreshSheet() {
    return api(`/api/attendance/sheet?month=${month}`).then((data) => {
      setSheet(data)
      setWeekendDays(data.weekendDays)
      return data
    })
  }

  async function changeWeekend(day, checked) {
    const previous = weekendDays
    const next = checked
      ? [...new Set([...weekendDays, day])].sort((a, b) => a - b)
      : weekendDays.filter((value) => value !== day)
    setWeekendDays(next)
    setSavingWeekend(true)
    setError('')
    setNotice('')
    try {
      await api('/api/attendance/settings', { method: 'PUT', body: { weekendDays: next } })
      await refreshSheet()
    } catch (err) {
      setWeekendDays(previous)
      setError(err.message)
    } finally {
      setSavingWeekend(false)
    }
  }

  async function addHoliday(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!holidayDate) {
      setError('Choose the holiday date')
      return
    }
    setSavingHoliday(true)
    try {
      await api('/api/attendance/holidays', {
        method: 'POST',
        body: { date: toISODate(holidayDate), name: holidayName },
      })
      setHolidayName('')
      setHolidayDate(null)
      setNotice('Public holiday added.')
      const [sheetData, holidayData] = await Promise.all([
        api(`/api/attendance/sheet?month=${month}`),
        api(`/api/attendance/holidays?year=${year}`),
      ])
      setSheet(sheetData)
      setWeekendDays(sheetData.weekendDays)
      setHolidays(holidayData.holidays)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingHoliday(false)
    }
  }

  async function removeHoliday(id) {
    setError('')
    setNotice('')
    try {
      await api(`/api/attendance/holidays/${id}`, { method: 'DELETE' })
      setHolidays((current) => current.filter((holiday) => holiday.id !== id))
      await refreshSheet()
    } catch (err) {
      setError(err.message)
    }
  }

  async function mark(code) {
    if (!selected || !sheet) return
    const row = sheet.rows.find((item) => item.employee.id === selected.employeeId)
    const cell = row?.cells[selected.date]
    if (!cell) return
    if (code !== null && cell.source !== 'marked' && cell.code === code) return
    setMarking(true)
    setError('')
    setNotice('')
    try {
      await api('/api/attendance', {
        method: 'PUT',
        body: { employeeId: selected.employeeId, date: selected.date, code },
      })
      await refreshSheet()
    } catch (err) {
      setError(err.message)
    } finally {
      setMarking(false)
    }
  }

  const departmentOptions = useMemo(() => {
    const map = new Map()
    for (const row of sheet?.rows || []) {
      const department = row.employee?.department
      if (department?.id) map.set(department.id, department.name || 'Department')
    }
    for (const punch of punches) {
      const department = punch.employee?.department
      if (department?.id) map.set(department.id, department.name || 'Department')
    }
    return [
      { value: '', label: 'All departments' },
      ...[...map.entries()]
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([id, name]) => ({ value: id, label: name })),
    ]
  }, [sheet, punches])

  const employeeOptions = useMemo(() => {
    const rows = (sheet?.rows || []).filter((row) => (
      !sheetDepartmentId || row.employee?.department?.id === sheetDepartmentId
    ))
    return [
      { value: '', label: 'All employees' },
      ...rows.map((row) => ({
        value: row.employee.id,
        label: row.employee.name,
      })),
    ]
  }, [sheet, sheetDepartmentId])

  const punchEmployeeOptions = useMemo(() => {
    const rows = (sheet?.rows || []).filter((row) => (
      !punchDepartmentId || row.employee?.department?.id === punchDepartmentId
    ))
    return [
      { value: '', label: 'All employees' },
      ...rows.map((row) => ({
        value: row.employee.id,
        label: row.employee.name,
      })),
    ]
  }, [sheet, punchDepartmentId])

  const weekdayOptions = useMemo(() => ([
    { value: '', label: 'All weekdays' },
    ...WEEKDAYS.map((day) => ({ value: String(day.id), label: day.label })),
  ]), [])

  const holidayDates = useMemo(
    () => new Set((sheet?.holidays || holidays).map((holiday) => holiday.date)),
    [sheet, holidays],
  )

  const filteredSheetDays = useMemo(() => {
    if (!sheet?.days) return []
    const weekends = sheet.weekendDays || weekendDays
    return sheet.days.filter((date) => {
      const kind = dayKind(date, weekends, holidayDates)
      if (sheetDayType !== 'all' && kind !== sheetDayType) return false
      if (sheetWeekday !== '' && parseISODate(date).getDay() !== Number(sheetWeekday)) return false
      return true
    })
  }, [sheet, weekendDays, holidayDates, sheetDayType, sheetWeekday])

  const filteredSheetRows = useMemo(() => {
    if (!sheet?.rows) return []
    return sheet.rows.filter((row) => {
      if (sheetDepartmentId && row.employee?.department?.id !== sheetDepartmentId) return false
      if (sheetEmployeeId && row.employee.id !== sheetEmployeeId) return false
      return true
    })
  }, [sheet, sheetEmployeeId, sheetDepartmentId])

  const filteredPunches = useMemo(() => {
    return punches.filter((punch) => {
      if (punchDepartmentId && punch.employee?.department?.id !== punchDepartmentId) return false
      if (punchEmployeeId && punch.employee?.id !== punchEmployeeId) return false
      if (punchWeekday !== '' && parseISODate(punch.date).getDay() !== Number(punchWeekday)) return false
      if (punchStatus === 'open' && punch.clockOut) return false
      if (punchStatus === 'closed' && !punch.clockOut) return false
      return true
    })
  }, [punches, punchEmployeeId, punchDepartmentId, punchWeekday, punchStatus])

  const selectedRow = filteredSheetRows.find((row) => row.employee.id === selected?.employeeId) || null
  const selectedCell = selectedRow?.cells[selected?.date] || null
  // Show the full legend below; only codes matching this day type are clickable
  const markCodes = sheet?.codes || []
  const allowedKinds = selectedCell ? new Set(
    markCodes.filter((item) => item.kind === selectedCell.kind).map((item) => item.code),
  ) : new Set()

  function clearSheetFilters() {
    setSheetEmployeeId('')
    setSheetDepartmentId('')
    setSheetDayType('all')
    setSheetWeekday('')
  }

  function clearPunchFilters() {
    setPunchEmployeeId('')
    setPunchDepartmentId('')
    setPunchWeekday('')
    setPunchStatus('all')
  }

  return (
    <DashboardShell title="Attendance">
      <PageHeader
        title="Attendance"
        description="Month sheet and clock records. Filter by department, employee, and weekday on both views."
        actions={<MonthSwitcher month={month} onChange={(next) => { setSelected(null); setMonth(next) }} />}
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[20rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Weekly off</CardTitle>
              <CardDescription>These days show O for every employee. Change a cell to OW when someone works.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {WEEKDAYS.map((day) => (
                <Checkbox
                  key={day.id}
                  label={day.label}
                  checked={weekendDays.includes(day.id)}
                  disabled={savingWeekend || loading}
                  onChange={(checked) => changeWeekend(day.id, checked)}
                />
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Public holidays {year}</CardTitle>
              <CardDescription>A holiday on a working day shows PH. A holiday on a weekly off stays an off day, and the column keeps the holiday name.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form className="flex flex-col gap-3" onSubmit={addHoliday}>
                <Input
                  label="Holiday name"
                  required
                  value={holidayName}
                  onChange={(event) => setHolidayName(event.target.value)}
                />
                <DatePicker label="Date" required value={holidayDate} onChange={setHolidayDate} />
                <Button type="submit" loading={savingHoliday}>Add holiday</Button>
              </form>
              {holidays.length === 0 ? <p className="text-sm text-muted">No public holidays in {year}.</p> : null}
              <ul className="flex flex-col gap-2">
                {holidays.map((holiday) => (
                  <li key={holiday.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{holiday.name}</span>
                      <span className="block text-xs text-muted">{formatDate(parseISODate(holiday.date))}</span>
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => removeHoliday(holiday.id)}>Remove</Button>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader className="gap-0.5 px-4 pt-3">
              <CardTitle className="text-sm">Symbols</CardTitle>
              <CardDescription className="text-xs leading-4">Hover a symbol for what it means. P waits for punch hours. OVL is saved now and uses those hours later.</CardDescription>
            </CardHeader>
            <CardContent className="px-4 pt-2 pb-3">
              {sheet ? <AttendanceLegend codes={sheet.codes} /> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sheet</CardTitle>
              <CardDescription>Select a day, then choose the symbol. Filter by department, employee, or weekday.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-3 rounded-xl border border-border bg-surface px-3 py-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
                <Select
                  label="Department"
                  value={sheetDepartmentId}
                  onChange={(value) => {
                    setSheetDepartmentId(value)
                    setSheetEmployeeId('')
                  }}
                  options={departmentOptions}
                />
                <Select
                  label="Employee"
                  value={sheetEmployeeId}
                  onChange={setSheetEmployeeId}
                  options={employeeOptions}
                />
                <Select
                  label="Day type"
                  value={sheetDayType}
                  onChange={setSheetDayType}
                  options={DAY_TYPE_OPTIONS}
                />
                <Select
                  label="Weekday"
                  value={sheetWeekday}
                  onChange={setSheetWeekday}
                  options={weekdayOptions}
                />
                <div className="flex items-end">
                  <Button type="button" variant="ghost" size="sm" onClick={clearSheetFilters}>
                    Clear filters
                  </Button>
                </div>
              </div>

              {loading ? <p className="text-sm text-muted">Loading the sheet…</p> : null}
              {!loading && sheet && sheet.rows.length === 0 ? (
                <p className="text-sm text-muted">Register a user on Add User before marking the sheet.</p>
              ) : null}
              {!loading && sheet && filteredSheetRows.length === 0 ? (
                <p className="text-sm text-muted">No employees match the sheet filters.</p>
              ) : null}
              {!loading && sheet && filteredSheetDays.length === 0 ? (
                <p className="text-sm text-muted">No days match the weekday / day-type filters.</p>
              ) : null}

              {selectedRow && selectedCell ? (
                <div className="rounded-xl border border-border bg-surface px-4 py-3">
                  <p className="text-sm font-medium text-foreground">
                    {selectedRow.employee.name}
                    <span className="font-normal text-muted">
                      {' '}· {formatDate(parseISODate(selected.date))}
                      {' · '}
                      {WEEKDAYS[parseISODate(selected.date).getDay()].label}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted">{codeTitle(selectedCell.code, selectedCell.source)}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {markCodes.map((item) => {
                      const allowed = allowedKinds.has(item.code)
                      const selectedCode = selectedCell.code === item.code
                      return (
                        <Button
                          key={item.code}
                          size="sm"
                          variant={selectedCode ? 'primary' : 'outline'}
                          disabled={marking || !allowed}
                          title={allowed ? item.description : `${item.label} is not used on this day type`}
                          onClick={() => mark(item.code)}
                        >
                          <span className={cn('inline-flex h-6 min-w-6 items-center justify-center border border-border px-1 text-[10px] font-semibold', codeLook(item.code).className)}>
                            {item.code}
                          </span>
                          {item.label}
                        </Button>
                      )
                    })}
                    {selectedCell.source === 'marked' ? (
                      <Button size="sm" variant="ghost" disabled={marking} onClick={() => mark(null)}>
                        Clear
                      </Button>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {sheet && filteredSheetRows.length > 0 && filteredSheetDays.length > 0 ? (
                <AttendanceGrid
                  days={filteredSheetDays}
                  weekendDays={sheet.weekendDays}
                  holidays={sheet.holidays}
                  codes={sheet.codes}
                  rows={filteredSheetRows}
                  selectedKey={selected ? `${selected.employeeId}:${selected.date}` : ''}
                  onSelect={(employeeId, date) => setSelected({ employeeId, date })}
                />
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Time records</CardTitle>
              <CardDescription>
                Clock-in and clock-out by weekday. Filter by department, employee, day, or status.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 px-0 pb-0">
              <div className="grid gap-3 px-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
                <Select
                  label="Department"
                  value={punchDepartmentId}
                  onChange={(value) => {
                    setPunchDepartmentId(value)
                    setPunchEmployeeId('')
                  }}
                  options={departmentOptions}
                />
                <Select
                  label="Employee"
                  value={punchEmployeeId}
                  onChange={setPunchEmployeeId}
                  options={punchEmployeeOptions}
                />
                <Select
                  label="Weekday"
                  value={punchWeekday}
                  onChange={setPunchWeekday}
                  options={weekdayOptions}
                />
                <Select
                  label="Status"
                  value={punchStatus}
                  onChange={setPunchStatus}
                  options={PUNCH_STATUS_OPTIONS}
                />
                <div className="flex items-end">
                  <Button type="button" variant="ghost" size="sm" onClick={clearPunchFilters}>
                    Clear filters
                  </Button>
                </div>
              </div>
              <PunchRecordsTable
                punches={filteredPunches}
                loading={punchesLoading}
                showEmployee
                emptyText="No clock records match these filters."
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardShell>
  )
}
