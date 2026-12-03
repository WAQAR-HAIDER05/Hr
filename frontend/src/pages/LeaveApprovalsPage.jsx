/**
 * Shared leave approval queue + history for HOD, HR, and finance.
 * HOD Queue always shows leave AND overtime sections (OT was easy to miss on a separate tab).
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
  Input,
  PageHeader,
  cn,
} from '../design-system'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { parseISODate } from '../lib/attendance'
import { formatDate } from '../design-system/utils/date'
import { DashboardShell } from '../components/DashboardShell'
import { LeaveBalanceBox } from '../components/LeaveBalanceBox'
import { LeaveHistoryList } from '../components/LeaveHistoryList'

const ROLE_TITLE = {
  hod: 'HOD approvals',
  hr: 'HR leave approvals',
  finance: 'Finance leave approvals',
}

const OT_STATUS_LABEL = {
  pending_hod: 'Waiting for HOD',
  approved: 'Approved',
  rejected: 'Rejected',
}

export default function LeaveApprovalsPage({ initialTab = 'queue' }) {
  const { user } = useAuth()
  const isHod = user.role === 'hod'
  const [tab, setTab] = useState(initialTab)
  // History sub-filter for HOD only (leave | ot)
  const [historyKind, setHistoryKind] = useState('leave')
  const [requests, setRequests] = useState([])
  const [history, setHistory] = useState([])
  const [otRequests, setOtRequests] = useState([])
  const [otHistory, setOtHistory] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [notes, setNotes] = useState({})

  async function loadLeaveQueue() {
    const data = await api('/api/leaves/queue')
    setRequests(data.requests)
  }

  async function loadOtQueue() {
    const data = await api('/api/overtime/queue')
    setOtRequests(data.requests)
  }

  async function loadLeaveHistory() {
    const data = await api('/api/leaves/history')
    setHistory(data.requests)
  }

  async function loadOtHistory() {
    const data = await api('/api/overtime/history')
    setOtHistory(data.requests)
  }

  async function loadQueues() {
    if (isHod) {
      await Promise.all([loadLeaveQueue(), loadOtQueue()])
    } else {
      await loadLeaveQueue()
      setOtRequests([])
    }
  }

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loadQueues()
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [isHod])

  useEffect(() => {
    if (tab !== 'history') return undefined
    let active = true
    setError('')
    setHistoryLoading(true)
    const loader = isHod && historyKind === 'ot' ? loadOtHistory : loadLeaveHistory
    loader()
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setHistoryLoading(false)
      })
    return () => {
      active = false
    }
  }, [tab, historyKind, isHod])

  async function decideLeave(request, decision) {
    setError('')
    setNotice('')
    setBusyId(request.id)
    try {
      await api(`/api/leaves/${request.id}/decision`, {
        method: 'POST',
        body: {
          decision,
          note: notes[request.id] || '',
        },
      })
      await loadLeaveQueue()
      if (tab === 'history' && historyKind === 'leave') await loadLeaveHistory()
      setNotice(
        decision === 'approved'
          ? (user.role === 'finance'
            ? 'Approved. Leave days were written to the attendance sheet.'
            : 'Approved and sent to the next stage.')
          : 'Request rejected.',
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId('')
    }
  }

  async function decideOt(request, decision) {
    setError('')
    setNotice('')
    setBusyId(request.id)
    try {
      await api(`/api/overtime/${request.id}/decision`, {
        method: 'POST',
        body: {
          decision,
          note: notes[request.id] || '',
        },
      })
      await loadOtQueue()
      if (tab === 'history' && historyKind === 'ot') await loadOtHistory()
      setNotice(
        decision === 'approved'
          ? 'Overtime approved. Hours credit after they clock the work.'
          : 'Overtime request rejected.',
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId('')
    }
  }

  function renderOtCard(request) {
    return (
      <div key={request.id} className="rounded-xl border border-border bg-background px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {request.employee?.name || 'Employee'}
            </p>
            <p className="mt-1 text-xs text-muted">
              {request.employee?.department?.name || 'No department'}
              {request.employee?.jobTitle ? ` · ${request.employee.jobTitle}` : ''}
            </p>
          </div>
          <Badge tone="accent">{request.hours}h OT</Badge>
        </div>
        <p className="mt-3 text-sm text-foreground">
          {formatDate(parseISODate(request.date))}
        </p>
        {request.reason ? <p className="mt-2 text-sm text-muted">{request.reason}</p> : null}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <Input
              label="Note"
              value={notes[request.id] || ''}
              onChange={(event) => setNotes((current) => ({ ...current, [request.id]: event.target.value }))}
              hint="Optional comment for the trail"
            />
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              disabled={busyId === request.id}
              onClick={() => decideOt(request, 'rejected')}
            >
              Reject
            </Button>
            <Button
              loading={busyId === request.id}
              onClick={() => decideOt(request, 'approved')}
            >
              Approve
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <DashboardShell title={ROLE_TITLE[user.role] || 'Leave approvals'}>
      <PageHeader
        title={ROLE_TITLE[user.role] || 'Leave approvals'}
        description={
          isHod
            ? 'Leave and overtime for your department appear in Queue. OT hours credit after clock-out.'
            : 'Review new requests, then open History for the full approval trail.'
        }
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      <div className="mt-6 flex gap-2 border-b border-border">
        <button
          type="button"
          className={cn(
            'border-b-2 px-3 py-2 text-sm font-medium',
            tab === 'queue' ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-foreground',
          )}
          onClick={() => setTab('queue')}
        >
          Queue
          {isHod && otRequests.length > 0 ? (
            <span className="ml-2 rounded-full bg-accent-light px-1.5 py-0.5 text-xs text-accent-dark">
              {otRequests.length} OT
            </span>
          ) : null}
        </button>
        <button
          type="button"
          className={cn(
            'border-b-2 px-3 py-2 text-sm font-medium',
            tab === 'history' ? 'border-primary text-primary' : 'border-transparent text-muted hover:text-foreground',
          )}
          onClick={() => setTab('history')}
        >
          History
        </button>
      </div>

      {tab === 'queue' ? (
        <div className="mt-6 flex flex-col gap-6">
          {/* Overtime first for HOD so it is not missed under leave */}
          {isHod ? (
            <Card>
              <CardHeader>
                <CardTitle>Overtime queue</CardTitle>
                <CardDescription>Prior approval for overtime in departments you head.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {loading ? <p className="text-sm text-muted">Loading overtime…</p> : null}
                {!loading && otRequests.length === 0 ? (
                  <p className="text-sm text-muted">No overtime requests waiting.</p>
                ) : null}
                {otRequests.map(renderOtCard)}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{isHod ? 'Leave queue' : 'Queue'}</CardTitle>
              <CardDescription>
                {user.role === 'hod' && 'Leave requests for departments you head.'}
                {user.role === 'hr' && 'Showing requests waiting for HR.'}
                {user.role === 'finance' && 'Final approval writes leave onto the attendance sheet.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {loading ? <p className="text-sm text-muted">Loading queue…</p> : null}
              {!loading && requests.length === 0 ? (
                <p className="text-sm text-muted">No leave requests waiting for you.</p>
              ) : null}
              {requests.map((request) => (
                <div
                  key={request.id}
                  className={cn(
                    'rounded-xl border px-4 py-4',
                    request.exceedsBalance ? 'border-danger/40 bg-danger-light' : 'border-border bg-background',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className={cn('text-sm font-semibold', request.exceedsBalance ? 'text-danger-dark' : 'text-foreground')}>
                        {request.employee?.name || 'Employee'}
                        {request.exceedsBalance ? ' · exceeds balance' : ''}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {request.employee?.department?.name || 'No department'}
                        {request.employee?.jobTitle ? ` · ${request.employee.jobTitle}` : ''}
                      </p>
                    </div>
                    <Badge tone={request.exceedsBalance ? 'danger' : 'primary'}>{request.typeLabel}</Badge>
                  </div>

                  <p className="mt-3 text-sm text-foreground">
                    {formatDate(parseISODate(request.startDate))} → {formatDate(parseISODate(request.endDate))}
                    <span className="text-muted"> · {request.dayCount} working day{request.dayCount === 1 ? '' : 's'}</span>
                  </p>
                  {request.reason ? <p className="mt-2 text-sm text-muted">{request.reason}</p> : null}
                  {request.attachments?.length ? (
                    <p className="mt-2 text-xs text-muted">
                      Medical file (name only): {request.attachments.map((item) => item.name).join(', ')}
                    </p>
                  ) : null}

                  {/* All leave categories in the same request box for every approval level */}
                  <LeaveBalanceBox balances={request.balances} highlightType={request.type} />

                  {request.approvals?.length ? (
                    <p className="mt-2 text-xs text-muted">
                      Trail: {request.approvals.map((step) => `${step.role} ${step.decision}`).join(' → ')}
                    </p>
                  ) : null}

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <Input
                        label="Note"
                        value={notes[request.id] || ''}
                        onChange={(event) => setNotes((current) => ({ ...current, [request.id]: event.target.value }))}
                        hint="Optional comment for the trail"
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        disabled={busyId === request.id}
                        onClick={() => decideLeave(request, 'rejected')}
                      >
                        Reject
                      </Button>
                      <Button
                        loading={busyId === request.id}
                        onClick={() => decideLeave(request, 'approved')}
                      >
                        Approve
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="mt-6">
          {isHod ? (
            <div className="mb-4 flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={historyKind === 'leave' ? 'primary' : 'outline'}
                onClick={() => setHistoryKind('leave')}
              >
                Leave
              </Button>
              <Button
                type="button"
                size="sm"
                variant={historyKind === 'ot' ? 'primary' : 'outline'}
                onClick={() => setHistoryKind('ot')}
              >
                Overtime
              </Button>
            </div>
          ) : null}

          {isHod && historyKind === 'ot' ? (
            <Card>
              <CardHeader>
                <CardTitle>Overtime history</CardTitle>
                <CardDescription>Approved and rejected OT for your departments.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {historyLoading ? <p className="text-sm text-muted">Loading history…</p> : null}
                {!historyLoading && otHistory.length === 0 ? (
                  <p className="text-sm text-muted">No overtime history yet.</p>
                ) : null}
                {otHistory.map((request) => (
                  <div key={request.id} className="rounded-xl border border-border px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {request.employee?.name || 'Employee'}
                          <span className="font-normal text-muted">
                            {' '}· {formatDate(parseISODate(request.date))} · {request.hours}h
                          </span>
                        </p>
                        {request.reason ? <p className="mt-1 text-sm text-muted">{request.reason}</p> : null}
                        {request.creditedHours > 0 ? (
                          <p className="mt-1 text-xs text-muted">Credited {request.creditedHours}h</p>
                        ) : null}
                      </div>
                      <Badge tone={request.status === 'approved' ? 'success' : request.status === 'rejected' ? 'danger' : 'warning'}>
                        {OT_STATUS_LABEL[request.status] || request.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Leave history</CardTitle>
                <CardDescription>Past and in-progress leave for your scope, with who approved or rejected.</CardDescription>
              </CardHeader>
              <CardContent>
                {historyLoading ? <p className="text-sm text-muted">Loading history…</p> : (
                  <LeaveHistoryList requests={history} />
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </DashboardShell>
  )
}
