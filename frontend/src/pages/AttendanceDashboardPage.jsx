/**
 * Attendance dashboard — Month / Week / Year filters, metrics, people lists.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  Select,
  cn,
} from '../design-system'
import { api } from '../lib/api'
import { parseISODate } from '../lib/attendance'
import { formatDate } from '../design-system/utils/date'
import { DashboardShell } from '../components/DashboardShell'

const FILTER_MODES = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'year', label: 'Year' },
]

const SNAPSHOT_CARDS = [
  { key: 'onDuty', label: 'On duty / clocked in', tone: 'success', peopleKey: 'onDuty' },
  { key: 'notOnLeave', label: 'Not on leave', tone: 'primary', peopleKey: 'notOnLeave' },
  { key: 'onLeave', label: 'On leave', tone: 'warning', peopleKey: 'onLeave' },
  { key: 'onVacation', label: 'Vacation', tone: 'accent', peopleKey: 'onVacation' },
  { key: 'onSick', label: 'Sick', tone: 'danger', peopleKey: 'onSick' },
  { key: 'onUnpaid', label: 'Unpaid', tone: 'neutral', peopleKey: 'onUnpaid' },
  { key: 'onPh', label: 'Public holiday', tone: 'accent', peopleKey: 'onPh' },
  { key: 'onOff', label: 'Off day', tone: 'neutral', peopleKey: 'onOff' },
  { key: 'approvedOt', label: 'Approved OT (day)', tone: 'success', peopleKey: 'overtime' },
]

const PERIOD_CARDS = [
  { key: 'workedHours', label: 'Worked hours', suffix: 'h' },
  { key: 'workedOtHours', label: 'Worked overtime', suffix: 'h' },
  { key: 'approvedOtCount', label: 'OT requests approved' },
  { key: 'takenVacation', label: 'Vacation days taken' },
  { key: 'takenPh', label: 'PH days taken' },
  { key: 'takenSick', label: 'Sick days taken' },
  { key: 'takenUnpaid', label: 'Unpaid days taken' },
]

const PEOPLE_SECTIONS = [
  { key: 'onDuty', title: 'Clocked in now', empty: 'Nobody is clocked in right now.', tone: 'success' },
  { key: 'notOnLeave', title: 'At work / not on leave', empty: 'No one marked as working.', tone: 'primary' },
  { key: 'onLeave', title: 'On leave', empty: 'Nobody on leave for this day.', tone: 'warning' },
  { key: 'onVacation', title: 'Vacation', empty: 'No one on vacation.', tone: 'accent' },
  { key: 'onSick', title: 'Sick leave', empty: 'No one on sick leave.', tone: 'danger' },
  { key: 'onUnpaid', title: 'Unpaid leave', empty: 'No one on unpaid leave.', tone: 'neutral' },
  { key: 'onPh', title: 'Public holiday', empty: 'No public-holiday staff listed.', tone: 'accent' },
  { key: 'onOff', title: 'Off day', empty: 'No off-day staff listed.', tone: 'neutral' },
  { key: 'overtime', title: 'Overtime in this period', empty: 'No approved overtime in this period.', tone: 'success' },
]

function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function addDays(iso, days) {
  const date = parseISODate(iso)
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

function mondayOf(iso) {
  const date = parseISODate(iso)
  const weekday = date.getDay()
  const offset = weekday === 0 ? -6 : 1 - weekday
  date.setDate(date.getDate() + offset)
  return toISODate(date)
}

function monthOptions(asOf) {
  const base = asOf ? parseISODate(asOf) : new Date()
  const options = []
  for (let i = 0; i < 18; i += 1) {
    const date = new Date(base.getFullYear(), base.getMonth() - i, 1)
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    options.push({
      value,
      label: date.toLocaleString(undefined, { month: 'long', year: 'numeric' }),
    })
  }
  return options
}

function yearOptions(asOf) {
  const baseYear = asOf ? parseISODate(asOf).getFullYear() : new Date().getFullYear()
  const options = []
  for (let i = 0; i < 8; i += 1) {
    const year = String(baseYear - i)
    options.push({ value: year, label: year })
  }
  return options
}

function weekOptions(asOf) {
  const today = asOf || toISODate(new Date())
  const thisMonday = mondayOf(today)
  const options = []
  for (let i = 0; i < 12; i += 1) {
    const start = addDays(thisMonday, -7 * i)
    const end = addDays(start, 6)
    const clippedEnd = end > today ? today : end
    let label = `${formatDate(parseISODate(start))} – ${formatDate(parseISODate(clippedEnd))}`
    if (i === 0) label = `This week · ${label}`
    else if (i === 1) label = `Last week · ${label}`
    options.push({ value: start, label })
  }
  return options
}

function MetricTile({ label, value, suffix = '', tone = 'neutral', active, onClick }) {
  const tones = {
    success: 'border-success/30 bg-success-light/40',
    primary: 'border-primary/25 bg-primary-light/50',
    warning: 'border-warning/30 bg-warning-light/50',
    danger: 'border-danger/25 bg-danger-light/40',
    accent: 'border-accent/25 bg-accent-light/40',
    neutral: 'border-border bg-background',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-2xl border px-4 py-4 text-left transition',
        tones[tone] || tones.neutral,
        active ? 'ring-2 ring-primary/40' : 'hover:border-primary/40',
      )}
    >
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
        {value == null ? '—' : value}
        {suffix ? <span className="ml-1 text-base font-medium text-muted">{suffix}</span> : null}
      </p>
    </button>
  )
}

function PersonChip({ person }) {
  const detail = [
    person.jobTitle || null,
    person.department?.name || null,
    person.code ? `· ${person.code}` : null,
    person.otHours != null ? `· ${person.otHours}h OT` : null,
  ].filter(Boolean).join(' ')

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border/80 bg-background px-3 py-2.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary">
        {(person.name || '?').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{person.name}</p>
        {detail ? <p className="truncate text-xs text-muted">{detail}</p> : null}
      </div>
    </div>
  )
}

function PeoplePanel({ title, people, empty, tone = 'neutral' }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-surface/60">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base">{title}</CardTitle>
          <Badge tone={tone}>{people?.length || 0}</Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {!people?.length ? (
          <p className="text-sm text-muted">{empty}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {people.map((person) => (
              <PersonChip key={`${title}-${person.id}-${person.otDate || person.code || ''}`} person={person} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default function AttendanceDashboardPage() {
  const [mode, setMode] = useState('month')
  const [month, setMonth] = useState('')
  const [week, setWeek] = useState('')
  const [year, setYear] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [focus, setFocus] = useState('onDuty')

  const months = useMemo(() => monthOptions(data?.asOf), [data?.asOf])
  const weeks = useMemo(() => weekOptions(data?.asOf), [data?.asOf])
  const years = useMemo(() => yearOptions(data?.asOf), [data?.asOf])

  useEffect(() => {
    if (mode === 'month' && !month && months[0]) setMonth(months[0].value)
    if (mode === 'week' && !week && weeks[0]) setWeek(weeks[0].value)
    if (mode === 'year' && !year && years[0]) setYear(years[0].value)
  }, [mode, month, months, week, weeks, year, years])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const params = new URLSearchParams({ period: mode })
    if (mode === 'month' && month) params.set('month', month)
    if (mode === 'week' && week) params.set('week', week)
    if (mode === 'year' && year) params.set('year', year)

    // Wait until the active picker has a value
    const ready = (mode === 'month' && month)
      || (mode === 'week' && week)
      || (mode === 'year' && year)
    if (!ready) {
      setLoading(false)
      return () => {
        active = false
      }
    }

    api(`/api/attendance/dashboard?${params.toString()}`)
      .then((payload) => {
        if (!active) return
        setData(payload)
        if (payload.month) setMonth((current) => current || payload.month)
        if (payload.week) setWeek((current) => current || payload.week)
        if (payload.year) setYear((current) => current || String(payload.year))
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [mode, month, week, year])

  const scopeLabel = data?.scope === 'department'
    ? (data.departments?.length
      ? data.departments.map((item) => item.name).join(', ')
      : 'Department')
    : 'Company-wide'

  const focusedPeople = data?.people?.[focus] || []
  const focusedMeta = PEOPLE_SECTIONS.find((item) => item.key === focus)
    || SNAPSHOT_CARDS.find((item) => item.peopleKey === focus)

  return (
    <DashboardShell title="Attendance dashboard">
      <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary-light/40 via-background to-accent-light/30 px-5 py-6 sm:px-8">
        <div className="pointer-events-none absolute -top-16 right-0 size-56 rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-10 size-48 rounded-full bg-accent/10 blur-3xl" />
        <PageHeader
          title="Attendance dashboard"
          description={
            data
              ? `${scopeLabel} · ${data.periodLabel} · ${formatDate(parseISODate(data.startDate))} → ${formatDate(parseISODate(data.endDate))}`
              : 'Choose Month, Week, or Year — then pick the value you want.'
          }
        />

        <div className="relative mt-5 flex flex-col gap-4">
          <div>
            <p className="mb-2 text-xs font-medium text-muted">Filter by</p>
            <div className="inline-flex rounded-2xl border border-border bg-background/80 p-1 shadow-sm">
              {FILTER_MODES.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setMode(item.value)}
                  className={cn(
                    'rounded-xl px-5 py-2 text-sm font-medium transition',
                    mode === item.value
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted hover:bg-surface hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            {mode === 'month' ? (
              <div className="min-w-[14rem]">
                <Select
                  label="Select month"
                  value={month || months[0]?.value || ''}
                  onChange={setMonth}
                  options={months}
                />
              </div>
            ) : null}
            {mode === 'week' ? (
              <div className="min-w-[18rem]">
                <Select
                  label="Select week"
                  value={week || weeks[0]?.value || ''}
                  onChange={setWeek}
                  options={weeks}
                />
              </div>
            ) : null}
            {mode === 'year' ? (
              <div className="min-w-[10rem]">
                <Select
                  label="Select year"
                  value={year || years[0]?.value || ''}
                  onChange={setYear}
                  options={years}
                />
              </div>
            ) : null}
            {data ? (
              <div className="flex flex-wrap gap-2 pb-1">
                <Badge tone="primary">{data.employeeCount} staff</Badge>
                <Badge tone="success">{data.live?.onDuty || 0} clocked in</Badge>
                <Badge tone="warning">{data.snapshot?.onLeave || 0} on leave</Badge>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {loading ? <p className="mt-6 text-sm text-muted">Loading dashboard…</p> : null}

      {!loading && data ? (
        <div className="mt-6 flex flex-col gap-6">
          <section>
            <div className="mb-3 flex items-end justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Snapshot · {formatDate(parseISODate(data.asOf))}</h2>
                <p className="text-xs text-muted">Tap a card to see who is in that group.</p>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {SNAPSHOT_CARDS.map((card) => (
                <MetricTile
                  key={card.key}
                  label={card.label}
                  value={data.snapshot?.[card.key]}
                  tone={card.tone}
                  active={focus === card.peopleKey}
                  onClick={() => setFocus(card.peopleKey)}
                />
              ))}
            </div>
          </section>

          <section>
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-foreground">Period totals · {data.periodLabel}</h2>
              <p className="text-xs text-muted">
                Accumulated from {formatDate(parseISODate(data.startDate))} to {formatDate(parseISODate(data.endDate))}.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {PERIOD_CARDS.map((card) => (
                <div
                  key={card.key}
                  className="rounded-2xl border border-border bg-background px-4 py-4 shadow-[0_1px_0_rgba(0,0,0,0.02)]"
                >
                  <p className="text-xs text-muted">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold text-foreground">
                    {data.periodTotals?.[card.key] ?? '—'}
                    {card.suffix ? <span className="ml-1 text-sm font-medium text-muted">{card.suffix}</span> : null}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-foreground">Who is who</h2>
              <p className="text-xs text-muted">
                Names for the selected group · click any snapshot card above to switch.
              </p>
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <PeoplePanel
                title={focusedMeta?.title || SNAPSHOT_CARDS.find((item) => item.peopleKey === focus)?.label || 'People'}
                people={focusedPeople}
                empty={focusedMeta?.empty || 'No people in this group.'}
                tone={focusedMeta?.tone || 'neutral'}
              />
              {['notOnLeave', 'onLeave', 'overtime']
                .filter((key) => key !== focus)
                .map((key) => {
                  const section = PEOPLE_SECTIONS.find((item) => item.key === key)
                  return (
                    <PeoplePanel
                      key={key}
                      title={section.title}
                      people={data.people?.[key] || []}
                      empty={section.empty}
                      tone={section.tone}
                    />
                  )
                })}
            </div>
          </section>
        </div>
      ) : null}
    </DashboardShell>
  )
}
