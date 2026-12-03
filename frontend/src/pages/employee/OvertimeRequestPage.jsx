/**
 * Employee overtime request form + my OT requests.
 * HOD approval is required when company policy overtimeRequiresHodApproval is on.
 */
import { useEffect, useState } from 'react'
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
  Input,
  PageHeader,
} from '../../design-system'
import { api } from '../../lib/api'
import { toISODate, parseISODate } from '../../lib/attendance'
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
  const [date, setDate] = useState(null)
  const [hours, setHours] = useState('2')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  async function load() {
    const [mine, otBalance] = await Promise.all([
      api('/api/overtime/mine'),
      api('/api/overtime/balance'),
    ])
    setRequests(mine.requests)
    setBalance(otBalance)
  }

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

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!date) {
      setError('Choose a date')
      return
    }
    setSaving(true)
    try {
      const data = await api('/api/overtime', {
        method: 'POST',
        body: {
          date: toISODate(date),
          hours: Number(hours),
          reason,
        },
      })
      setDate(null)
      setHours('2')
      setReason('')
      setNotice(
        data.autoApproved
          ? 'Overtime approved automatically (HOD gate is off in policy). Clock in on that day to earn OT hours.'
          : 'Overtime request sent to your HOD.',
      )
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardShell title="Request overtime">
      <PageHeader
        title="Request overtime"
        description="Ask for prior approval to work overtime. Credit is added after you clock the hours (× policy rate)."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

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

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>New request</CardTitle>
            <CardDescription>Date, planned hours, and a short reason for your HOD.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={onSubmit}>
              <DatePicker label="Date" required value={date} onChange={setDate} />
              <Input
                label="Planned hours"
                type="number"
                min="0.25"
                max="24"
                step="0.25"
                required
                value={hours}
                onChange={(event) => setHours(event.target.value)}
                hint="Credit is capped at these hours × the company OT rate"
              />
              <Input
                label="Reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                hint="Optional, up to 500 characters"
              />
              <Button type="submit" loading={saving}>Submit overtime request</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>My overtime requests</CardTitle>
            <CardDescription>Status, planned hours, and credited hours after you work them.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {loading ? <p className="text-sm text-muted">Loading…</p> : null}
            {!loading && requests.length === 0 ? (
              <p className="text-sm text-muted">No overtime requests yet.</p>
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
                    {request.status === 'rejected' && request.rejectionReason ? (
                      <p className="mt-1 text-xs text-danger">{request.rejectionReason}</p>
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
      </div>
    </DashboardShell>
  )
}
