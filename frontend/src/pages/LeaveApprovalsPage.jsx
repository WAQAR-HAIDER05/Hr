/**
 * Shared leave approval queue + history for HOD, HR, and finance.
 * HOD can grant overtime; approvers can approve / reject / send back leave.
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
  Select,
  cn,
} from '../design-system'
import { api, openAuthenticatedFile } from '../lib/api'
import { useAuth } from '../lib/auth'
import { parseISODate, toISODate } from '../lib/attendance'
import { formatDate } from '../design-system/utils/date'
import { DashboardShell } from '../components/DashboardShell'
import { LeaveBalanceBox } from '../components/LeaveBalanceBox'
import { LeaveHistoryList } from '../components/LeaveHistoryList'

const ROLE_TITLE = {
  employee: 'Leave approvals',
  hod: 'HOD approvals',
  hr: 'HR leave approvals',
  finance: 'Finance leave approvals',
}

const OT_STATUS_LABEL = {
  pending_hod: 'Waiting for HOD',
  approved: 'Approved',
  rejected: 'Rejected',
}

function formatWhen(value) {
  if (!value) return ''
  const date = new Date(value)
  return `${formatDate(date)} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

function EmployeeIdentity({ employee, exceedsBalance }) {
  return (
    <div className="min-w-0">
      <p className={cn('text-sm font-semibold', exceedsBalance ? 'text-danger-dark' : 'text-foreground')}>
        {employee?.name || 'Unknown employee'}
        {exceedsBalance ? ' · exceeds balance' : ''}
      </p>
      <p className="mt-1 text-xs text-muted">
        {[
          employee?.email || null,
          employee?.jobTitle || null,
          employee?.department?.name || 'No department',
        ].filter(Boolean).join(' · ')}
      </p>
    </div>
  )
}

function ApprovalTrail({ request }) {
  const chain = request.chain || []
  const approvals = request.approvals || []
  const pendingStep = request.pendingStep ?? 0

  if (!chain.length && !approvals.length) {
    return <p className="mt-3 border-t border-border pt-3 text-xs text-muted">No approval steps yet.</p>
  }

  return (
    <div className="mt-3 space-y-2 border-t border-border pt-3">
      <p className="text-[10px] font-medium uppercase tracking-wide text-muted">Approval trail</p>
      {chain.length ? (
        <ol className="space-y-1.5">
          {chain.map((step, index) => {
            const matched = approvals.filter((item) => Number(item.step) === index)
            const latest = matched[matched.length - 1] || null
            const isPending = request.status === 'pending' && index === pendingStep
            return (
              <li
                key={`${request.id}-chain-${index}`}
                className={cn(
                  'rounded-lg px-2 py-1.5 text-xs',
                  isPending ? 'bg-warning-light/60 text-foreground' : 'text-muted',
                )}
              >
                <span className="font-medium text-foreground">
                  {step.roleLabel || 'Approver'}
                  {step.name ? ` · ${step.name}` : ''}
                </span>
                {isPending ? ' · waiting now' : null}
                {latest ? (
                  <>
                    {' · '}
                    <span className={
                      latest.decision === 'rejected' || latest.decision === 'returned'
                        ? 'text-danger'
                        : 'text-success-dark'
                    }
                    >
                      {latest.decision}
                    </span>
                    {latest.userName && latest.userName !== step.name ? ` by ${latest.userName}` : ''}
                    {latest.at ? ` · ${formatWhen(latest.at)}` : ''}
                    {latest.note ? ` · “${latest.note}”` : ''}
                  </>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : (
        <ol className="space-y-1.5">
          {approvals.map((step, index) => (
            <li key={`${request.id}-appr-${index}`} className="text-xs text-muted">
              <span className="font-medium text-foreground">
                {step.role}
                {step.userName ? ` · ${step.userName}` : ''}
              </span>
              {' · '}
              {step.decision}
              {step.at ? ` · ${formatWhen(step.at)}` : ''}
              {step.note ? ` · “${step.note}”` : ''}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export default function LeaveApprovalsPage({ initialTab = 'queue' }) {
  const { user } = useAuth()
  const isHod = user.role === 'hod'
  const [tab, setTab] = useState(initialTab)
  const [historyKind, setHistoryKind] = useState('leave')
  const [requests, setRequests] = useState([])
  const [history, setHistory] = useState([])
  const [otRequests, setOtRequests] = useState([])
  const [otHistory, setOtHistory] = useState([])
  const [staff, setStaff] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [notes, setNotes] = useState({})
  const [noteErrors, setNoteErrors] = useState({})
  const [grantEmployeeId, setGrantEmployeeId] = useState('')
  const [grantDate, setGrantDate] = useState(null)
  const [grantHours, setGrantHours] = useState('2')
  const [grantReason, setGrantReason] = useState('')
  const [granting, setGranting] = useState(false)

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

  async function loadStaff() {
    if (!isHod) return
    const data = await api('/api/overtime/staff')
    setStaff(data.staff || [])
    if (!grantEmployeeId && data.staff?.[0]) setGrantEmployeeId(data.staff[0].id)
  }

  async function loadQueues() {
    if (isHod) {
      await Promise.all([loadLeaveQueue(), loadOtQueue(), loadStaff()])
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
    const note = notes[request.id] || ''
    if (decision === 'returned' && !note.trim()) {
      setNoteErrors((current) => ({
        ...current,
        [request.id]: 'Add a comment explaining what to fix or attach.',
      }))
      return
    }
    setNoteErrors((current) => {
      if (!current[request.id]) return current
      const next = { ...current }
      delete next[request.id]
      return next
    })
    setBusyId(request.id)
    try {
      await api(`/api/leaves/${request.id}/decision`, {
        method: 'POST',
        body: { decision, note },
      })
      await loadLeaveQueue()
      if (tab === 'history' && historyKind === 'leave') await loadLeaveHistory()
      setNotice(
        decision === 'approved'
          ? (user.role === 'finance'
            ? 'Approved. Leave days were written to the attendance sheet.'
            : 'Approved and sent to the next stage.')
          : decision === 'returned'
            ? 'Sent back to the employee with your comment.'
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

  async function grantOvertime(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!grantEmployeeId) {
      setError('Choose an employee')
      return
    }
    if (!grantDate) {
      setError('Choose a date')
      return
    }
    setGranting(true)
    try {
      await api('/api/overtime', {
        method: 'POST',
        body: {
          employeeId: grantEmployeeId,
          date: toISODate(grantDate),
          hours: Number(grantHours),
          reason: grantReason,
        },
      })
      setGrantDate(null)
      setGrantHours('2')
      setGrantReason('')
      setNotice('Overtime granted. Employee can clock those hours to earn OT credit.')
      if (tab === 'history' && historyKind === 'ot') await loadOtHistory()
      else await loadOtHistory().catch(() => {})
    } catch (err) {
      setError(err.message)
    } finally {
      setGranting(false)
    }
  }

  function renderOtCard(request) {
    return (
      <div key={request.id} className="rounded-xl border border-border bg-background px-4 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <EmployeeIdentity employee={request.employee} />
          <Badge tone="accent">{request.hours}h OT</Badge>
        </div>
        <p className="mt-3 text-sm text-foreground">{formatDate(parseISODate(request.date))}</p>
        {request.reason ? <p className="mt-2 text-sm text-muted">{request.reason}</p> : null}
        {request.approvals?.length ? (
          <ol className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-muted">
            {request.approvals.map((step, index) => (
              <li key={`${request.id}-ot-${index}`}>
                <span className="font-medium text-foreground">
                  {step.role}{step.userName ? ` · ${step.userName}` : ''}
                </span>
                {' · '}{step.decision}
                {step.note ? ` · “${step.note}”` : ''}
              </li>
            ))}
          </ol>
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
            ? 'Grant overtime for your team, then review leave requests. Send back if documents or details are missing.'
            : 'Review requests, send back with comments if needed, then open History for the full trail.'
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
          {isHod ? (
            <Card>
              <CardHeader>
                <CardTitle>Grant overtime</CardTitle>
                <CardDescription>Only HOD can give OT. The grant is approved immediately; credit comes after they clock the hours.</CardDescription>
              </CardHeader>
              <CardContent>
                <form className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" onSubmit={grantOvertime}>
                  <Select
                    label="Employee"
                    value={grantEmployeeId}
                    onChange={setGrantEmployeeId}
                    options={staff.map((person) => ({
                      value: person.id,
                      label: `${person.name}${person.department?.name ? ` · ${person.department.name}` : ''}`,
                    }))}
                  />
                  <DatePicker label="Date" required value={grantDate} onChange={setGrantDate} />
                  <Input
                    label="Hours"
                    type="number"
                    min="0.25"
                    max="24"
                    step="0.25"
                    required
                    value={grantHours}
                    onChange={(event) => setGrantHours(event.target.value)}
                  />
                  <Input
                    label="Reason"
                    value={grantReason}
                    onChange={(event) => setGrantReason(event.target.value)}
                    hint="Optional"
                  />
                  <div className="sm:col-span-2 xl:col-span-4">
                    <Button type="submit" loading={granting}>Grant overtime</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          {isHod && otRequests.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Overtime queue</CardTitle>
                <CardDescription>Legacy pending OT requests (employees can no longer self-request).</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                {otRequests.map(renderOtCard)}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{isHod ? 'Leave queue' : 'Queue'}</CardTitle>
              <CardDescription>
                {user.role === 'hod' && 'Leave requests waiting for you.'}
                {user.role === 'hr' && 'Showing requests waiting for HR.'}
                {user.role === 'finance' && 'Final approval writes leave onto the attendance sheet.'}
                {user.role === 'employee' && 'Leave requests waiting for your approval.'}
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
                    <EmployeeIdentity employee={request.employee} exceedsBalance={request.exceedsBalance} />
                    <Badge tone={request.exceedsBalance ? 'danger' : 'primary'}>
                      {request.type} · {request.typeLabel}
                    </Badge>
                  </div>

                  <p className="mt-3 text-sm text-foreground">
                    {formatDate(parseISODate(request.startDate))} → {formatDate(parseISODate(request.endDate))}
                    <span className="text-muted"> · {request.dayCount} working day{request.dayCount === 1 ? '' : 's'}</span>
                  </p>
                  {request.reason ? <p className="mt-2 text-sm text-muted">{request.reason}</p> : null}
                  {request.attachments?.length ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted">Attachment:</span>
                      {request.attachments.map((item) => (
                        <button
                          key={`${request.id}-${item.url}`}
                          type="button"
                          className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                          onClick={() => {
                            openAuthenticatedFile(item.url).catch((err) => {
                              setError(err.message)
                            })
                          }}
                        >
                          {item.name || 'file'}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  <LeaveBalanceBox balances={request.balances} highlightType={request.type} />
                  <ApprovalTrail request={request} />

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <Input
                        label="Comment"
                        value={notes[request.id] || ''}
                        onChange={(event) => {
                          const value = event.target.value
                          setNotes((current) => ({ ...current, [request.id]: value }))
                          if (noteErrors[request.id]) {
                            setNoteErrors((current) => {
                              const next = { ...current }
                              delete next[request.id]
                              return next
                            })
                          }
                        }}
                        error={noteErrors[request.id] || undefined}
                        hint={noteErrors[request.id] ? undefined : 'Required when sending back (ask for documents or changes)'}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        disabled={busyId === request.id}
                        onClick={() => decideLeave(request, 'returned')}
                      >
                        Send back
                      </Button>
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
                <CardDescription>Granted and decided OT for your departments.</CardDescription>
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
                            {' '}· {request.employee?.email || ''}
                            {' · '}{formatDate(parseISODate(request.date))} · {request.hours}h
                          </span>
                        </p>
                        {request.reason ? <p className="mt-1 text-sm text-muted">{request.reason}</p> : null}
                        {request.approvals?.length ? (
                          <p className="mt-1 text-xs text-muted">
                            {request.approvals.map((step) => (
                              `${step.userName || step.role} · ${step.decision}${step.note ? ` · ${step.note}` : ''}`
                            )).join(' → ')}
                          </p>
                        ) : null}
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
                <CardDescription>Past and in-progress leave for your scope, with who approved, rejected, or sent back.</CardDescription>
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
