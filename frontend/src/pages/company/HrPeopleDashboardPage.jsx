/**
 * User management dashboard — visual workforce overview (prototype-inspired).
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  cn,
} from '../../design-system'
import { api } from '../../lib/api'
import { parseISODate } from '../../lib/attendance'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'
import { navigate } from '../../lib/nav'
import {
  AlertTriangle,
  Bell,
  Cake,
  ClipboardList,
  FileWarning,
  PartyPopper,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react'

function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
  icon: Icon,
  active = false,
  onClick,
}) {
  const tones = {
    success: 'border-success/30 bg-success-light/35 text-success',
    primary: 'border-primary/25 bg-primary-light/45 text-primary',
    warning: 'border-warning/35 bg-warning-light/45 text-warning',
    danger: 'border-danger/30 bg-danger-light/35 text-danger',
    accent: 'border-accent/30 bg-accent-light/40 text-accent',
    neutral: 'border-border bg-background text-muted',
  }
  const content = (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border px-4 py-4 transition',
        tones[tone] || tones.neutral,
        onClick && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-sm',
        active && 'ring-2 ring-primary/40',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
            {value == null ? '—' : value}
          </p>
          {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
        </div>
        {Icon ? (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background/80">
            <Icon className="size-5" />
          </span>
        ) : null}
      </div>
    </div>
  )
  if (!onClick) return content
  return (
    <button type="button" className="w-full text-left" onClick={onClick}>
      {content}
    </button>
  )
}

function BreakdownBars({ rows, total, empty }) {
  const max = Math.max(1, ...rows.map((row) => row.count || 0), total || 0)
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => {
        const pct = Math.round(((row.count || 0) / max) * 100)
        return (
          <li key={row.id || row.name}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className="truncate text-foreground">{row.name}</span>
              <span className="tabular-nums font-semibold text-foreground">{row.count}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${pct}%` }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function GenderDonut({ male = 0, female = 0, maleRatio = 0, femaleRatio = 0 }) {
  const total = male + female
  const malePct = total ? (male / total) * 100 : 50
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div
        className="relative size-36 shrink-0 rounded-full shadow-inner"
        style={{
          background: total
            ? `conic-gradient(var(--color-primary, #2563eb) 0 ${malePct}%, var(--color-accent, #7c3aed) ${malePct}% 100%)`
            : 'conic-gradient(#e5e7eb 0 100%)',
        }}
      >
        <div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-background">
          <p className="text-2xl font-semibold tabular-nums text-foreground">{total || 0}</p>
          <p className="text-[10px] uppercase tracking-wide text-muted">Staff</p>
        </div>
      </div>
      <div className="flex w-full flex-col gap-3 text-sm">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background px-3 py-2.5">
          <span className="flex items-center gap-2 text-foreground">
            <span className="size-2.5 rounded-full bg-primary" />
            Male
          </span>
          <span className="tabular-nums font-semibold text-foreground">
            {male}
            {' '}
            <span className="font-normal text-muted">
              (
              {maleRatio}
              %)
            </span>
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/80 bg-background px-3 py-2.5">
          <span className="flex items-center gap-2 text-foreground">
            <span className="size-2.5 rounded-full bg-accent" />
            Female
          </span>
          <span className="tabular-nums font-semibold text-foreground">
            {female}
            {' '}
            <span className="font-normal text-muted">
              (
              {femaleRatio}
              %)
            </span>
          </span>
        </div>
        <p className="text-xs text-muted">Excluding trainees</p>
      </div>
    </div>
  )
}

function TypeMix({ byType }) {
  const rows = [
    { key: 'employees', label: 'Employee', value: byType?.employees || 0, tone: 'bg-primary' },
    { key: 'expat', label: 'Expat', value: byType?.expat || 0, tone: 'bg-accent' },
    { key: 'part_time', label: 'Part time', value: byType?.part_time || 0, tone: 'bg-secondary' },
    { key: 'trainee', label: 'Trainee', value: byType?.trainee || 0, tone: 'bg-warning' },
  ]
  const total = Math.max(1, rows.reduce((sum, row) => sum + row.value, 0))
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-3 overflow-hidden rounded-full bg-surface">
        {rows.map((row) => (
          row.value > 0 ? (
            <div
              key={row.key}
              className={cn('h-full transition-all', row.tone)}
              style={{ width: `${(row.value / total) * 100}%` }}
              title={`${row.label}: ${row.value}`}
            />
          ) : null
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.key}
            className="flex items-center justify-between rounded-xl border border-border/70 bg-background px-3 py-2 text-sm"
          >
            <span className="flex items-center gap-2 text-muted">
              <span className={cn('size-2.5 rounded-full', row.tone)} />
              {row.label}
            </span>
            <span className="tabular-nums font-semibold text-foreground">{row.value}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        Contracts · Unlimited
        {' '}
        {byType?.unlimited || 0}
        {' · '}
        Limited
        {' '}
        {byType?.limited || 0}
      </p>
    </div>
  )
}

function PersonChip({ person, meta }) {
  const detail = [
    person.jobTitle || null,
    person.department?.name || null,
    person.employeeTypeLabel || null,
    meta || null,
  ].filter(Boolean).join(' · ')

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border/80 bg-background px-3 py-2.5 transition hover:border-primary/30">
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

function ReminderRow({ item }) {
  const tone = item.kind === 'notice' ? 'warning' : 'danger'
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/80 bg-background px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-foreground">{item.person?.name}</p>
          <Badge tone={tone}>{item.kind === 'notice' ? 'Notice' : 'Contract'}</Badge>
        </div>
        <p className="mt-1 text-xs text-muted">{item.label}</p>
        {item.detail ? <p className="text-xs text-muted">{item.detail}</p> : null}
      </div>
      <p className="shrink-0 text-xs text-muted">
        {[item.person?.jobTitle, item.person?.department?.name].filter(Boolean).join(' · ') || '—'}
      </p>
    </div>
  )
}

function PeoplePanel({ title, people, empty }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-border/70 bg-surface/60">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-base">{title}</CardTitle>
          <Badge tone="primary">{people?.length || 0}</Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-4">
        {!people?.length ? (
          <p className="text-sm text-muted">{empty}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {people.map((person) => (
              <PersonChip
                key={`${title}-${person.id}`}
                person={person}
                meta={
                  person.noticeDay != null
                    ? `Day ${person.noticeDay} · ends ${person.noticeEndDate || '—'}`
                    : undefined
                }
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function SectionLabel({ children }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
      {children}
    </p>
  )
}

export default function HrPeopleDashboardPage() {
  const [hrData, setHrData] = useState(null)
  const [hrError, setHrError] = useState('')
  const [hrLoading, setHrLoading] = useState(true)
  const [hrFocus, setHrFocus] = useState('probation')

  useEffect(() => {
    let active = true
    setHrLoading(true)
    setHrError('')
    api('/api/hr/dashboard')
      .then((payload) => {
        if (active) setHrData(payload)
      })
      .catch((err) => {
        if (active) setHrError(err.message)
      })
      .finally(() => {
        if (active) setHrLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const hrScopeLabel = hrData?.scope === 'department'
    ? (hrData.departments?.length
      ? hrData.departments.map((item) => item.name).join(', ')
      : 'Department')
    : 'Company-wide'

  const hrPeopleByFocus = {
    probation: hrData?.probation?.people || [],
    completing: hrData?.probation?.completingToday || [],
    birthdays: hrData?.celebrations?.birthdaysToday || [],
    anniversaries: hrData?.celebrations?.anniversariesToday || [],
    disability: hrData?.disability?.people || [],
    resigned: hrData?.resignedPeople || [],
    onNotice: hrData?.reminders?.onNotice?.people || [],
  }

  const hrFocusMeta = {
    probation: { title: 'In probation', empty: 'Nobody is currently in probation.' },
    completing: { title: 'Completing probation today', empty: 'No probation completions today.' },
    birthdays: { title: 'Birthdays today', empty: 'No birthdays today.' },
    anniversaries: { title: 'Work anniversaries today', empty: 'No anniversaries today.' },
    disability: { title: 'Employees with disability', empty: 'No disability records yet.' },
    resigned: { title: 'Resigned employees', empty: 'No resigned employees recorded.' },
    onNotice: { title: 'On notice period', empty: 'Nobody is currently on notice.' },
  }[hrFocus]

  const todayReminders = hrData?.reminders?.today?.all || []
  const deptTotal = useMemo(
    () => (hrData?.byDepartment || []).reduce((sum, row) => sum + (row.count || 0), 0),
    [hrData],
  )

  return (
    <DashboardShell title="User management dashboard">
      <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary-light/55 via-background to-accent-light/20 px-5 py-6 sm:px-8">
        <div className="pointer-events-none absolute -top-20 right-0 size-64 rounded-full bg-primary/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-10 size-56 rounded-full bg-accent/10 blur-3xl" />

        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <PageHeader
            title="User management dashboard"
            description={
              hrData
                ? `${hrScopeLabel} · as of ${formatDate(parseISODate(hrData.asOf))}`
                : 'Visual overview of your workforce.'
            }
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => navigate('/company/notifications')}>
              HR Notifications
            </Button>
            <Button type="button" onClick={() => navigate('/company')}>
              + Add User
            </Button>
          </div>
        </div>

        {hrError ? <Alert className="relative mt-4" tone="danger">{hrError}</Alert> : null}
        {hrLoading ? <p className="relative mt-4 text-sm text-muted">Loading workforce overview…</p> : null}

        {!hrLoading && hrData ? (
          <div className="relative mt-6 flex flex-col gap-6">
            <section className="flex flex-col gap-3">
              <SectionLabel>Headcount</SectionLabel>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  label="Total employees"
                  value={hrData.totals?.employees}
                  hint="Active staff"
                  tone="primary"
                  icon={Users}
                />
                <StatCard
                  label="In probation"
                  value={hrData.probation?.count}
                  tone="warning"
                  icon={ClipboardList}
                  active={hrFocus === 'probation'}
                  onClick={() => setHrFocus('probation')}
                />
                <StatCard
                  label="Resigned"
                  value={hrData.totals?.resigned}
                  tone="danger"
                  icon={UserMinus}
                  active={hrFocus === 'resigned'}
                  onClick={() => setHrFocus('resigned')}
                />
                <StatCard
                  label="With disability"
                  value={hrData.disability?.count}
                  hint={`${hrData.disability?.ratio || 0}% of active`}
                  tone="warning"
                  icon={UserCheck}
                  active={hrFocus === 'disability'}
                  onClick={() => setHrFocus('disability')}
                />
              </div>
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <CardHeader className="border-b border-border/70 bg-surface/60">
                  <CardTitle className="text-base">Gender ratio</CardTitle>
                </CardHeader>
                <CardContent className="pt-5">
                  <GenderDonut
                    male={hrData.gender?.male || 0}
                    female={hrData.gender?.female || 0}
                    maleRatio={hrData.gender?.maleRatio || 0}
                    femaleRatio={hrData.gender?.femaleRatio || 0}
                  />
                </CardContent>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader className="border-b border-border/70 bg-surface/60">
                  <CardTitle className="text-base">Employee types</CardTitle>
                </CardHeader>
                <CardContent className="pt-5">
                  <TypeMix byType={hrData.byType} />
                </CardContent>
              </Card>
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <CardHeader className="border-b border-border/70 bg-surface/60">
                  <CardTitle className="text-base">Headcount by department</CardTitle>
                </CardHeader>
                <CardContent className="pt-5">
                  <BreakdownBars
                    rows={hrData.byDepartment || []}
                    total={deptTotal}
                    empty="No departments yet."
                  />
                </CardContent>
              </Card>

              <Card className="overflow-hidden">
                <CardHeader className="border-b border-border/70 bg-surface/60">
                  <CardTitle className="text-base">Nationality</CardTitle>
                </CardHeader>
                <CardContent className="pt-5">
                  <BreakdownBars
                    rows={hrData.byNationality || []}
                    total={hrData.totals?.employees || 0}
                    empty="No nationality data yet — fill profiles in Add User."
                  />
                </CardContent>
              </Card>
            </section>

            <section className="flex flex-col gap-3">
              <SectionLabel>Today</SectionLabel>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  label="Probation ends today"
                  value={hrData.probation?.completingToday?.length || 0}
                  tone="danger"
                  icon={AlertTriangle}
                  active={hrFocus === 'completing'}
                  onClick={() => setHrFocus('completing')}
                />
                <StatCard
                  label="Birthdays today"
                  value={hrData.celebrations?.birthdaysToday?.length || 0}
                  tone="accent"
                  icon={Cake}
                  active={hrFocus === 'birthdays'}
                  onClick={() => setHrFocus('birthdays')}
                />
                <StatCard
                  label="Anniversaries today"
                  value={hrData.celebrations?.anniversariesToday?.length || 0}
                  tone="success"
                  icon={PartyPopper}
                  active={hrFocus === 'anniversaries'}
                  onClick={() => setHrFocus('anniversaries')}
                />
                <StatCard
                  label="On notice"
                  value={hrData.reminders?.onNotice?.count || 0}
                  hint="90-day notice window"
                  tone="warning"
                  icon={FileWarning}
                  active={hrFocus === 'onNotice'}
                  onClick={() => setHrFocus('onNotice')}
                />
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              <StatCard
                label="Notice reminders today"
                value={hrData.reminders?.today?.notice?.length || 0}
                hint="Day 45 and day 80"
                tone="warning"
                icon={Bell}
              />
              <StatCard
                label="Contract reminders today"
                value={hrData.reminders?.today?.contract?.length || 0}
                hint="45 / 40 / 30 days before end"
                tone="danger"
                icon={FileWarning}
              />
            </section>

            <Card className="overflow-hidden">
              <CardHeader className="border-b border-border/70 bg-surface/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <CardTitle className="text-base">Reminders due today</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge tone={todayReminders.length ? 'danger' : 'primary'}>
                      {todayReminders.length}
                    </Badge>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => navigate('/company/notifications')}
                    >
                      Open schedule
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {!todayReminders.length ? (
                  <p className="text-sm text-muted">
                    No notice (day 45/80) or contract (45/40/30 days left) reminders today.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {todayReminders.map((item) => (
                      <ReminderRow key={item.id} item={item} />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <PeoplePanel
              title={hrFocusMeta.title}
              people={hrPeopleByFocus[hrFocus]}
              empty={hrFocusMeta.empty}
            />
          </div>
        ) : null}
      </div>
    </DashboardShell>
  )
}
