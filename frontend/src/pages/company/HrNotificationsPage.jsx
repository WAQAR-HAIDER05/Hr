/**
 * HR Notifications — prototype-style reminder schedule preview.
 * Notice (45/80), contract (45/40/30), expat visa & work permit (1 month / 15 days).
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
} from '../../design-system'
import { api } from '../../lib/api'
import { parseISODate } from '../../lib/attendance'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'
import { navigate } from '../../lib/nav'

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'due_today', label: 'Due today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
]

function statusTone(status) {
  if (status === 'due_today') return 'danger'
  if (status === 'upcoming') return 'warning'
  return 'neutral'
}

function statusLabel(status) {
  if (status === 'due_today') return 'Due today'
  if (status === 'upcoming') return 'Upcoming'
  return 'Past'
}

function kindTone(kind) {
  if (kind === 'notice') return 'warning'
  if (kind === 'contract') return 'danger'
  if (kind === 'visa' || kind === 'workPermit') return 'accent'
  return 'primary'
}

export default function HrNotificationsPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('all')
  const [savingId, setSavingId] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const payload = await api('/api/hr/notifications')
      setData(payload)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const items = useMemo(() => {
    const list = data?.items || []
    if (filter === 'all') return list
    return list.filter((item) => item.status === filter)
  }, [data, filter])

  async function decideRenewal(employeeId, decision, rowId) {
    setSavingId(rowId)
    setError('')
    try {
      await api('/api/hr/notifications/contract-renewal', {
        method: 'POST',
        body: { employeeId, decision },
      })
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId('')
    }
  }

  return (
    <DashboardShell title="HR Notifications">
      <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary-light/40 via-background to-surface px-5 py-6 sm:px-8">
        <PageHeader
          title="HR Notifications"
          description="Reminder schedule + in-app alerts for company admins (bell). Email delivery not enabled yet."
        />

        {error ? <Alert className="mt-4" tone="danger">{error}</Alert> : null}
        {loading ? <p className="mt-4 text-sm text-muted">Loading reminder schedule…</p> : null}

        {!loading && data ? (
          <div className="mt-5 flex flex-col gap-5">
            <div className="flex flex-wrap gap-2">
              {FILTERS.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  size="sm"
                  variant={filter === item.id ? 'primary' : 'outline'}
                  onClick={() => setFilter(item.id)}
                >
                  {item.label}
                  {' '}
                  ({data.counts?.[item.id] ?? 0})
                </Button>
              ))}
            </div>

            <Card>
              <CardHeader className="border-b border-border/70 bg-surface/60">
                <CardTitle className="text-base">Reminder rules</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 pt-4 text-sm text-muted sm:grid-cols-2">
                <p>
                  Notice period:
                  {' '}
                  day
                  {' '}
                  {(data.rules?.noticeReminderDays || []).join(' & ')}
                  {' '}
                  of
                  {' '}
                  {data.rules?.noticePeriodDays || 90}
                </p>
                <p>
                  Limited contract:
                  {' '}
                  {(data.rules?.contractReminderDaysBefore || []).join(' / ')}
                  {' '}
                  days before end
                </p>
                <p>
                  Visa / work permit (Expat):
                  {' '}
                  {(data.rules?.visaWorkPermit || []).join(' · ')}
                </p>
                <p>As of {formatDate(parseISODate(data.asOf))}</p>
              </CardContent>
            </Card>

            <Card className="overflow-hidden">
              <CardHeader className="border-b border-border/70 bg-surface/60">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-base">Reminder schedule</CardTitle>
                  <Badge tone="primary">{items.length}</Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                {!items.length ? (
                  <p className="text-sm text-muted">
                    Add notice start, limited contract end, or expat visa / work permit dates to generate reminder previews.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-border/80 bg-background px-4 py-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-medium text-foreground">
                                {item.person?.name}
                                {' · '}
                                {item.title}
                              </p>
                              <Badge tone={kindTone(item.kind)}>{item.milestone}</Badge>
                              <Badge tone={statusTone(item.status)}>{statusLabel(item.status)}</Badge>
                            </div>
                            <p className="mt-1 text-xs text-muted">
                              Reminder date:
                              {' '}
                              {formatDate(parseISODate(item.dueDate))}
                              {' · '}
                              {item.eventLabel}
                              :
                              {' '}
                              {item.eventDate ? formatDate(parseISODate(item.eventDate)) : '—'}
                            </p>
                            <p className="mt-1 text-xs text-muted">
                              Recipients:
                              {' '}
                              {item.recipients}
                            </p>
                            {[item.person?.jobTitle, item.person?.department?.name]
                              .filter(Boolean)
                              .length ? (
                                <p className="mt-1 text-xs text-muted">
                                  {[item.person?.jobTitle, item.person?.department?.name]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </p>
                              ) : null}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate('/company')}
                          >
                            Open user
                          </Button>
                        </div>

                        {item.kind === 'contract' ? (
                          <div className="mt-3 rounded-lg border border-border/70 bg-surface/50 px-3 py-3">
                            <p className="text-xs text-muted">
                              HOD: Are you satisfied with performance and would you like to renew the contract?
                            </p>
                            {item.renewalDecision === 'yes' || item.renewalDecision === 'no' ? (
                              <p className="mt-2 text-sm font-medium text-foreground">
                                Decision:
                                {' '}
                                {item.renewalDecision === 'yes' ? 'Yes — renew' : 'No — do not renew'}
                              </p>
                            ) : (
                              <div className="mt-2 flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  loading={savingId === item.id}
                                  onClick={() => decideRenewal(item.person.id, 'yes', item.id)}
                                >
                                  Yes
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  loading={savingId === item.id}
                                  onClick={() => decideRenewal(item.person.id, 'no', item.id)}
                                >
                                  No
                                </Button>
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </div>
    </DashboardShell>
  )
}
