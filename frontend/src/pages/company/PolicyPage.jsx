import { useEffect, useMemo, useState } from 'react'
import { Baby, Clock3, HeartPulse, Palmtree, Save } from 'lucide-react'
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  PageHeader,
  Switch,
} from '../../design-system'
import { api } from '../../lib/api'
import { DashboardShell } from '../../components/DashboardShell'

const emptyPolicy = {
  annualLeaveUnder5Years: 14,
  annualLeaveFrom5Years: 21,
  sickLeaveDays: 14,
  sickLeaveExtraDays: 14,
  maternityLeaveDays: 70,
  paternityLeaveDays: 2,
  overtimeMultiplier: 1.25,
  overtimeRequiresHodApproval: true,
  publicHolidayWorkMultiplier: 1.5,
  standardWorkingHours: 9,
}

function asNumber(value, fallback = 0) {
  const next = Number(value)
  return Number.isFinite(next) ? next : fallback
}

function Field({ label, hint, children }) {
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint ? <p className="mt-0.5 text-xs leading-5 text-muted">{hint}</p> : null}
      </div>
      {children}
    </div>
  )
}

function SummaryRow({ label, value, note }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-3 last:border-b-0">
      <div className="min-w-0">
        <p className="text-sm text-foreground">{label}</p>
        {note ? <p className="mt-0.5 text-xs text-muted">{note}</p> : null}
      </div>
      <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  )
}

export default function PolicyPage() {
  const [policy, setPolicy] = useState(emptyPolicy)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    api('/api/company/policy')
      .then((data) => {
        if (active) setPolicy({ ...emptyPolicy, ...data.policy })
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
  }, [])

  function updateNumber(field) {
    return (event) => {
      setPolicy((current) => ({ ...current, [field]: event.target.value }))
      setNotice('')
    }
  }

  const preview = useMemo(() => {
    const under5 = asNumber(policy.annualLeaveUnder5Years, 14)
    const from5 = asNumber(policy.annualLeaveFrom5Years, 21)
    const sick = asNumber(policy.sickLeaveDays, 14)
    const sickExtra = asNumber(policy.sickLeaveExtraDays, 14)
    const maternity = asNumber(policy.maternityLeaveDays, 70)
    const paternity = asNumber(policy.paternityLeaveDays, 2)
    const ot = asNumber(policy.overtimeMultiplier, 1.25)
    const ph = asNumber(policy.publicHolidayWorkMultiplier, 1.5)
    const standardHours = asNumber(policy.standardWorkingHours, 9)
    return {
      under5,
      from5,
      sickTotal: sick + sickExtra,
      sick,
      sickExtra,
      maternity,
      paternity,
      ot,
      ph,
      standardHours,
      hod: Boolean(policy.overtimeRequiresHodApproval),
    }
  }, [policy])

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    try {
      const body = {
        annualLeaveUnder5Years: Number(policy.annualLeaveUnder5Years),
        annualLeaveFrom5Years: Number(policy.annualLeaveFrom5Years),
        sickLeaveDays: Number(policy.sickLeaveDays),
        sickLeaveExtraDays: Number(policy.sickLeaveExtraDays),
        maternityLeaveDays: Number(policy.maternityLeaveDays),
        paternityLeaveDays: Number(policy.paternityLeaveDays),
        overtimeMultiplier: Number(policy.overtimeMultiplier),
        overtimeRequiresHodApproval: Boolean(policy.overtimeRequiresHodApproval),
        publicHolidayWorkMultiplier: Number(policy.publicHolidayWorkMultiplier),
        standardWorkingHours: Number(policy.standardWorkingHours),
      }
      const data = await api('/api/company/policy', { method: 'PUT', body })
      setPolicy({ ...emptyPolicy, ...data.policy })
      setNotice('Policy saved. Employee balances will use these rules.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardShell title="Leave & OT policy">
      <PageHeader
        title="Leave & OT policy"
        description="Set entitlements and multipliers for this company. Changes apply to balances immediately after save."
        actions={(
          <Button form="policy-form" type="submit" loading={saving} disabled={loading}>
            <Save className="size-4" aria-hidden="true" />
            Save policy
          </Button>
        )}
      />

      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      {loading ? (
        <p className="mt-6 text-sm text-muted">Loading policy…</p>
      ) : (
        <form id="policy-form" className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]" onSubmit={onSubmit}>
          <div className="flex min-w-0 flex-col gap-6">
            <section className="rounded-xl border border-border bg-background">
              <div className="flex items-start gap-3 border-b border-border px-5 py-4">
                <span className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-success-light text-success-dark">
                  <Palmtree className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-foreground">Annual leave</h2>
                  <p className="mt-0.5 text-sm text-muted">Days by years of service from the employee hire date.</p>
                </div>
              </div>
              <div className="grid gap-5 px-5 py-5 sm:grid-cols-2">
                <Field label="Under 5 years" hint="Default entitlement for newer staff">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    aria-label="Annual leave under 5 years"
                    value={policy.annualLeaveUnder5Years}
                    onChange={updateNumber('annualLeaveUnder5Years')}
                  />
                </Field>
                <Field label="5 years or more" hint="Increases after five full years">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    aria-label="Annual leave from 5 years"
                    value={policy.annualLeaveFrom5Years}
                    onChange={updateNumber('annualLeaveFrom5Years')}
                  />
                </Field>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-background">
              <div className="flex items-start gap-3 border-b border-border px-5 py-4">
                <span className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-warning-light text-warning-dark">
                  <HeartPulse className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-foreground">Sick leave</h2>
                  <p className="mt-0.5 text-sm text-muted">Base days plus an optional extra block.</p>
                </div>
              </div>
              <div className="grid gap-5 px-5 py-5 sm:grid-cols-2">
                <Field label="Base days" hint="Standard sick entitlement">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    aria-label="Sick leave days"
                    value={policy.sickLeaveDays}
                    onChange={updateNumber('sickLeaveDays')}
                  />
                </Field>
                <Field label="Extra days" hint="Added on top of the base">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    aria-label="Sick leave extra days"
                    value={policy.sickLeaveExtraDays}
                    onChange={updateNumber('sickLeaveExtraDays')}
                  />
                </Field>
              </div>
              <div className="border-t border-border bg-surface px-5 py-3 text-sm text-muted">
                Total sick entitlement: <span className="font-semibold text-foreground">{preview.sickTotal} days</span>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-background">
              <div className="flex items-start gap-3 border-b border-border px-5 py-4">
                <span className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-accent-light text-accent-dark">
                  <Baby className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-foreground">Family leave</h2>
                  <p className="mt-0.5 text-sm text-muted">Applied by gender on the employee profile.</p>
                </div>
              </div>
              <div className="grid gap-5 px-5 py-5 sm:grid-cols-2">
                <Field label="Maternity" hint="Female employees only">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    aria-label="Maternity leave days"
                    value={policy.maternityLeaveDays}
                    onChange={updateNumber('maternityLeaveDays')}
                  />
                </Field>
                <Field label="Paternity" hint="Male employees only">
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    required
                    aria-label="Paternity leave days"
                    value={policy.paternityLeaveDays}
                    onChange={updateNumber('paternityLeaveDays')}
                  />
                </Field>
              </div>
            </section>

            <section className="rounded-xl border border-border bg-background">
              <div className="flex items-start gap-3 border-b border-border px-5 py-4">
                <span className="mt-0.5 flex size-9 items-center justify-center rounded-lg bg-primary-light text-primary-dark">
                  <Clock3 className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-foreground">Overtime & holiday work</h2>
                  <p className="mt-0.5 text-sm text-muted">Multipliers for credit into the compensatory balance.</p>
                </div>
              </div>
              <div className="grid gap-5 px-5 py-5 sm:grid-cols-2">
                <Field label="Overtime rate" hint="Extra hours credit (e.g. 1.25)">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    aria-label="Overtime multiplier"
                    value={policy.overtimeMultiplier}
                    onChange={updateNumber('overtimeMultiplier')}
                  />
                </Field>
                <Field label="Public holiday work" hint="Each PW day credits this many units">
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    aria-label="Public holiday work multiplier"
                    value={policy.publicHolidayWorkMultiplier}
                    onChange={updateNumber('publicHolidayWorkMultiplier')}
                  />
                </Field>
                <Field
                  label="Standard working hours / day"
                  hint="Reference day length for attendance reports (overtime vs short hours)"
                >
                  <Input
                    type="number"
                    min="0.25"
                    step="0.25"
                    required
                    aria-label="Standard working hours per day"
                    value={policy.standardWorkingHours}
                    onChange={updateNumber('standardWorkingHours')}
                  />
                </Field>
              </div>
              <div className="border-t border-border px-5 py-4">
                <Switch
                  label="Require HOD approval before overtime"
                  description="Employees must get prior HOD approval for overtime requests."
                  checked={Boolean(policy.overtimeRequiresHodApproval)}
                  onChange={(checked) => {
                    setNotice('')
                    setPolicy((current) => ({ ...current, overtimeRequiresHodApproval: checked }))
                  }}
                />
              </div>
            </section>

            <div className="flex justify-end xl:hidden">
              <Button type="submit" loading={saving}>
                <Save className="size-4" aria-hidden="true" />
                Save policy
              </Button>
            </div>
          </div>

          <aside className="xl:sticky xl:top-6">
            <Card>
              <CardHeader>
                <CardTitle>Live preview</CardTitle>
                <CardDescription>What these numbers mean for staff balances.</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <SummaryRow label="Annual · under 5 yrs" value={`${preview.under5}d`} />
                <SummaryRow label="Annual · 5+ yrs" value={`${preview.from5}d`} />
                <SummaryRow
                  label="Sick total"
                  value={`${preview.sickTotal}d`}
                  note={`${preview.sick} base + ${preview.sickExtra} extra`}
                />
                <SummaryRow label="Maternity" value={`${preview.maternity}d`} note="Female only" />
                <SummaryRow label="Paternity" value={`${preview.paternity}d`} note="Male only" />
                <SummaryRow label="Overtime credit" value={`×${preview.ot}`} />
                <SummaryRow label="PH work credit" value={`×${preview.ph}`} note="Per PW day" />
                <SummaryRow
                  label="Standard day"
                  value={`${preview.standardHours}h`}
                  note="Report OT / short hours baseline"
                />
                <SummaryRow
                  label="OT HOD gate"
                  value={preview.hod ? 'Required' : 'Off'}
                  note={preview.hod ? 'Prior approval needed' : 'No prior approval'}
                />
              </CardContent>
            </Card>
            <p className="mt-3 text-xs leading-5 text-muted">
              Hire date and gender on each employee profile decide which annual and family rules apply.
            </p>
          </aside>
        </form>
      )}
    </DashboardShell>
  )
}
