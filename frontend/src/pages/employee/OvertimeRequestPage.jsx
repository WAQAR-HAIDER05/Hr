/**
 * Employee OT view — read-only history + hour bank.
 * Only HOD can grant overtime; employees cannot request it.
 */
import { useEffect, useState } from 'react'
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  PageHeader,
} from '../../design-system'
import { api } from '../../lib/api'
import { parseISODate } from '../../lib/attendance'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'

const STATUS_LABEL = {
  pending_hod: 'Waiting for HOD',
  approved: 'Approved',
  rejected: 'Rejected',
}

const STATUS_TONE = {
  pending_hod: 'warning',
  approved: 'success',
  rejected: 'danger',
}

export default function OvertimeRequestPage() {
  const [requests, setRequests] = useState([])
  const [balance, setBalance] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    Promise.all([api('/api/overtime/mine'), api('/api/overtime/balance')])
      .then(([mine, otBalance]) => {
        if (!active) return
        setRequests(mine.requests)
        setBalance(otBalance)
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

  return (
    <DashboardShell title="My overtime">
      <PageHeader
        title="My overtime"
        description="Overtime is granted by your HOD. Clock the hours on that day to earn OT credit for overtime leave (OVL)."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}

      {balance ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Card>
            <CardContent>
              <p className="text-sm text-muted">OT hours earned</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{balance.otHoursEarned}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <p className="text-sm text-muted">OT hours used (OVL)</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{balance.otHoursUsed}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <p className="text-sm text-muted">OT hours available</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{balance.otHoursAvailable}</p>
              <p className="mt-1 text-xs text-muted">{balance.ovlHoursPerDay}h per OVL day</p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Granted overtime</CardTitle>
          <CardDescription>OT your HOD approved for you, plus credited hours after you work them.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {loading ? <p className="text-sm text-muted">Loading…</p> : null}
          {!loading && requests.length === 0 ? (
            <p className="text-sm text-muted">No overtime granted yet. Ask your HOD if you need OT.</p>
          ) : null}
          {requests.map((request) => (
            <div key={request.id} className="rounded-xl border border-border px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {formatDate(parseISODate(request.date))}
                    <span className="font-normal text-muted"> · {request.hours}h planned</span>
                  </p>
                  {request.reason ? <p className="mt-1 text-sm text-muted">{request.reason}</p> : null}
                  {request.status === 'approved' ? (
                    <p className="mt-1 text-xs text-muted">
                      Worked {request.workedHours || 0}h · credited {request.creditedHours || 0}h
                    </p>
                  ) : null}
                  {request.approvals?.length ? (
                    <p className="mt-1 text-xs text-muted">
                      {request.approvals.map((step) => (
                        `${step.userName || 'Approver'} · ${step.decision}${step.note ? ` · ${step.note}` : ''}`
                      )).join(' → ')}
                    </p>
                  ) : null}
                </div>
                <Badge tone={STATUS_TONE[request.status] || 'neutral'}>
                  {STATUS_LABEL[request.status] || request.status}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
