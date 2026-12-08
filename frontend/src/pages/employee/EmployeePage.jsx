import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, cn, PageHeader, Select } from '../../design-system'
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { currentMonth, parseISODate, WEEKDAYS } from '../../lib/attendance'
import { DashboardShell } from '../../components/DashboardShell'
import { AttendanceGrid } from '../../components/AttendanceGrid'
import { AttendanceLegend } from '../../components/AttendanceLegend'
import { MonthSwitcher } from '../../components/MonthSwitcher'
import { PunchRecordsTable } from '../../components/PunchRecordsTable'
import { TimeClockCard } from '../../components/TimeClockCard'

function BalanceCard({ label, value, hint, warn = false }) {
  return (
    <Card>
      <CardContent>
        <p className="text-sm text-muted">{label}</p>
        <p className={cn('mt-2 text-2xl font-semibold', warn ? 'text-danger' : 'text-foreground')}>{value}</p>
        {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      </CardContent>
    </Card>
  )
}

export default function EmployeePage() {
  const { user } = useAuth()
  const [month, setMonth] = useState(currentMonth)
  const [sheet, setSheet] = useState(null)
  const [punches, setPunches] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [punchesLoading, setPunchesLoading] = useState(true)
  const [punchWeekday, setPunchWeekday] = useState('')
  const [punchStatus, setPunchStatus] = useState('all')

  const loadSheet = useCallback((activeMonth) => {
    setLoading(true)
    setError('')
    return api(`/api/attendance/me?month=${activeMonth}`)
      .then((data) => {
        setSheet(data)
      })
      .catch((err) => {
        setError(err.message)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  const loadPunches = useCallback((activeMonth) => {
    setPunchesLoading(true)
    return api(`/api/timeclock/history?month=${activeMonth}`)
      .then((data) => {
        setPunches(data.punches || [])
      })
      .catch((err) => {
        setError(err.message)
      })
      .finally(() => {
        setPunchesLoading(false)
      })
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setPunchesLoading(true)
    Promise.all([
      api(`/api/attendance/me?month=${month}`),
      api(`/api/timeclock/history?month=${month}`),
    ])
      .then(([sheetData, punchData]) => {
        if (!active) return
        setSheet(sheetData)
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
  }, [month])

  const detail = [user.jobTitle, user.department?.name, user.company?.name].filter(Boolean).join(' · ')
  const balances = sheet?.row?.balances

  const filteredPunches = useMemo(() => punches.filter((punch) => {
    if (punchWeekday !== '' && parseISODate(punch.date).getDay() !== Number(punchWeekday)) return false
    if (punchStatus === 'open' && punch.clockOut) return false
    if (punchStatus === 'closed' && !punch.clockOut) return false
    return true
  }), [punches, punchWeekday, punchStatus])

  return (
    <DashboardShell title="My attendance">
      <PageHeader
        title={user.name}
        description={detail || 'Your attendance sheet'}
        actions={<MonthSwitcher month={month} onChange={setMonth} />}
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      <div className="mt-6">
        <TimeClockCard
          onChanged={() => {
            loadSheet(month)
            loadPunches(month)
          }}
        />
      </div>
      {balances ? (
        <div className="mt-6 flex flex-col gap-6">
          <div>
            <p className="mb-3 text-sm font-medium text-foreground">My balances</p>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <BalanceCard
                label="OW · Off work day"
                value={balances.owDays ?? balances.offDays ?? 0}
                hint="Accumulated OW days (worked on a weekly off)"
              />
              <BalanceCard
                label="V · Annual leave"
                value={balances.annualPendingRemaining ?? balances.annualRemaining ?? 0}
                hint={`${balances.annualEntitlement ?? 0} entitlement · ${balances.annualUsed ?? balances.annualLeaveUsed ?? 0} used · ${balances.annualWaiting ?? 0} waiting`}
                warn={(balances.annualPendingRemaining ?? balances.annualRemaining ?? 0) < 0}
              />
              <BalanceCard
                label="PH · Public holidays"
                value={balances.phCreditRemaining ?? balances.compensatoryAvailable ?? 0}
                hint={`Comp credit left · ${balances.phWaiting ?? 0} PT waiting · multiplier ${balances.policySnapshot?.publicHolidayWorkMultiplier ?? 1.5}`}
                warn={(balances.phCreditRemaining ?? balances.compensatoryAvailable ?? 0) < 0}
              />
              <BalanceCard
                label="PW · Paid / holiday work"
                value={balances.pwDays ?? 0}
                hint="Accumulated PW days (worked on a public holiday)"
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <BalanceCard
              label="Annual leave remaining"
              value={`${balances.annualRemaining ?? 0} / ${balances.annualEntitlement ?? 0}`}
              hint={`${balances.annualUsed ?? balances.annualLeaveUsed ?? 0} used · ${
                balances.annualBand === 'from5'
                  ? `5+ yrs (${balances.policySnapshot?.annualLeaveFrom5Years ?? balances.annualEntitlement}d)`
                  : `under 5 yrs (${balances.policySnapshot?.annualLeaveUnder5Years ?? balances.annualEntitlement}d)`
              }`}
              warn={(balances.annualRemaining ?? 0) < 0}
            />
            <BalanceCard
              label="Sick leave remaining"
              value={`${balances.sickRemaining ?? 0} / ${balances.sickEntitlement ?? 0}`}
              hint={`${balances.sickUsed ?? 0} used`}
              warn={(balances.sickRemaining ?? 0) < 0}
            />
            {(balances.maternityEntitlement ?? 0) > 0 ? (
              <BalanceCard
                label="Maternity remaining"
                value={`${balances.maternityRemaining} / ${balances.maternityEntitlement}`}
                hint={`${balances.maternityUsed} used${!balances.genderSet ? ' · gender not set' : ''}`}
                warn={balances.maternityRemaining < 0}
              />
            ) : null}
            {(balances.paternityEntitlement ?? 0) > 0 ? (
              <BalanceCard
                label="Paternity remaining"
                value={`${balances.paternityRemaining} / ${balances.paternityEntitlement}`}
                hint={`${balances.paternityUsed} used${!balances.genderSet ? ' · gender not set' : ''}`}
                warn={balances.paternityRemaining < 0}
              />
            ) : null}
            <BalanceCard label="Unpaid leave" value={balances.unpaidUsed ?? 0} hint="U days used" />
            <BalanceCard label="Emergency leave" value={balances.emergencyUsed} hint="E days used" />
            <BalanceCard
              label="OT hours available"
              value={balances.otHoursAvailable ?? 0}
              hint={`${balances.otHoursEarned ?? 0} earned · ${balances.otHoursUsed ?? 0} used · OVL ${balances.overtimeLeaveDays ?? 0}d`}
              warn={(balances.otHoursAvailable ?? 0) < 0}
            />
            <BalanceCard
              label="Public Taken / Comp"
              value={`${balances.publicTakenUsed ?? 0} / ${balances.compensatoryAvailable ?? 0}`}
              hint={`PT used · comp left (PH work × ${balances.policySnapshot?.publicHolidayWorkMultiplier ?? 1.5})`}
              warn={(balances.compensatoryAvailable ?? 0) < 0}
            />
          </div>
        </div>
      ) : null}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Time records</CardTitle>
          <CardDescription>Your clock-in and clock-out times by weekday for this month.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-0 pb-0">
          <div className="grid gap-3 px-5 sm:grid-cols-3">
            <Select
              label="Weekday"
              value={punchWeekday}
              onChange={setPunchWeekday}
              options={[
                { value: '', label: 'All weekdays' },
                ...WEEKDAYS.map((day) => ({ value: String(day.id), label: day.label })),
              ]}
            />
            <Select
              label="Status"
              value={punchStatus}
              onChange={setPunchStatus}
              options={[
                { value: 'all', label: 'All punches' },
                { value: 'open', label: 'Open' },
                { value: 'closed', label: 'Closed' },
              ]}
            />
            <div className="flex items-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPunchWeekday('')
                  setPunchStatus('all')
                }}
              >
                Clear filters
              </Button>
            </div>
          </div>
          <PunchRecordsTable
            punches={filteredPunches}
            loading={punchesLoading}
            emptyText="No clock-in records match these filters."
          />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardContent>
          {loading ? <p className="text-sm text-muted">Loading the sheet…</p> : null}
          {sheet ? (
            <div className="flex flex-col gap-5">
              <AttendanceLegend codes={sheet.codes} />
              <AttendanceGrid
                days={sheet.days}
                weekendDays={sheet.weekendDays}
                holidays={sheet.holidays}
                codes={sheet.codes}
                rows={[sheet.row]}
                readOnly
              />
            </div>
          ) : null}
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
