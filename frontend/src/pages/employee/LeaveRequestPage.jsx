/**
 * Employee leave request form + my requests list.
 * Types are gender-aware (male → paternity, female → maternity, unset → both).
 * Annual entitlement follows under-5 / 5+ years from hire date.
 * Sick leave documents are uploaded and stored on the server.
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
  FileUpload,
  Input,
  PageHeader,
  Select,
  cn,
} from '../../design-system'
import { api, openAuthenticatedFile } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { toISODate, parseISODate } from '../../lib/attendance'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'
import { LeaveBalanceBox } from '../../components/LeaveBalanceBox'

const STATUS_LABEL = {
  pending: 'Pending approval',
  pending_hod: 'Waiting for HOD',
  pending_hr: 'Waiting for HR',
  pending_finance: 'Waiting for finance',
  approved: 'Approved',
  rejected: 'Rejected',
  returned: 'Sent back · needs your update',
}

const STATUS_TONE = {
  pending: 'warning',
  pending_hod: 'warning',
  pending_hr: 'warning',
  pending_finance: 'warning',
  approved: 'success',
  rejected: 'danger',
  returned: 'accent',
}

function daysWord(count) {
  return count === 1 ? 'day' : 'days'
}

function isOpenLeaveStatus(status) {
  const value = String(status || '')
  return value === 'pending' || value.startsWith('pending_')
}

/** Prefer API waiting/remaining; fall back to summing open requests by type. */
function balanceForType(item, requests) {
  if (!item || item.entitlementDays == null) {
    return { entitlement: null, used: null, waiting: null, remaining: null }
  }

  // Always sum open requests locally so waiting is correct even if types API lags
  const waitingFromRequests = (requests || [])
    .filter((request) => request.type === item.code && isOpenLeaveStatus(request.status))
    .reduce((sum, request) => sum + (Number(request.dayCount) || 0), 0)

  const waitingApi = item.waitingDays == null ? null : Number(item.waitingDays) || 0
  const waiting = Math.max(waitingFromRequests, waitingApi == null ? 0 : waitingApi)
  const used = item.usedDays == null ? null : Number(item.usedDays) || 0
  const remaining = Math.max(
    0,
    item.entitlementDays - waiting - (used == null ? 0 : used),
  )

  return {
    entitlement: item.entitlementDays,
    used: used == null ? null : used,
    waiting,
    remaining,
  }
}

function typeOptionLabel(item, requests) {
  if (item.entitlementDays == null) {
    return `${item.code} · ${item.label}`
  }
  const bal = balanceForType(item, requests)
  if (bal.waiting > 0) {
    return `${item.code} · ${item.label} (${bal.remaining}d left · ${bal.waiting}d waiting)`
  }
  return `${item.code} · ${item.label} (${bal.remaining}d left)`
}

export default function LeaveRequestPage() {
  const { user } = useAuth()
  const [types, setTypes] = useState([])
  const [profile, setProfile] = useState(null)
  const [requests, setRequests] = useState([])
  const [type, setType] = useState('V')
  const [startDate, setStartDate] = useState(null)
  const [endDate, setEndDate] = useState(null)
  const [reason, setReason] = useState('')
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [resubmitId, setResubmitId] = useState('')
  const [resubmitReason, setResubmitReason] = useState('')
  const [resubmitStart, setResubmitStart] = useState(null)
  const [resubmitEnd, setResubmitEnd] = useState(null)
  const [resubmitFiles, setResubmitFiles] = useState([])
  const [resubmitting, setResubmitting] = useState(false)
  const [uploadKey, setUploadKey] = useState(0)
  const [resubmitUploadKey, setResubmitUploadKey] = useState(0)

  function openReturnedEditor(list) {
    const returned = (list || []).find((item) => item.status === 'returned')
    if (!returned) return
    setResubmitId(returned.id)
    setResubmitReason(returned.reason || '')
    setResubmitStart(parseISODate(returned.startDate))
    setResubmitEnd(parseISODate(returned.endDate))
    setResubmitFiles([])
  }

  async function load() {
    const [typeData, mine] = await Promise.all([
      api('/api/leaves/types'),
      api('/api/leaves/mine'),
    ])
    setTypes(typeData.types)
    setProfile(typeData.profile || null)
    setRequests(mine.requests)
    if (typeData.types?.length && !typeData.types.some((item) => item.code === type)) {
      setType(typeData.types[0].code)
    }
    if (!resubmitId) openReturnedEditor(mine.requests)
  }

  useEffect(() => {
    let active = true
    Promise.all([api('/api/leaves/types'), api('/api/leaves/mine')])
      .then(([typeData, mine]) => {
        if (!active) return
        setTypes(typeData.types)
        setProfile(typeData.profile || null)
        setRequests(mine.requests)
        if (typeData.types[0]) setType(typeData.types[0].code)
        openReturnedEditor(mine.requests)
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

  const selectedType = types.find((item) => item.code === type)
  const selectedBalance = balanceForType(selectedType, requests)
  const needsMedical = selectedType?.needsMedical
  const latestBalances = requests.find((request) => request.balances)?.balances || null
  const orderedRequests = [...requests].sort((a, b) => {
    if (a.status === 'returned' && b.status !== 'returned') return -1
    if (b.status === 'returned' && a.status !== 'returned') return 1
    return 0
  })

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!startDate || !endDate) {
      setError('Choose start and end dates')
      return
    }
    if (needsMedical && files.length === 0) {
      setError('Attach a medical report for sick leave')
      return
    }
    setSaving(true)
    try {
      const body = new FormData()
      body.append('type', type)
      body.append('startDate', toISODate(startDate))
      body.append('endDate', toISODate(endDate))
      body.append('reason', reason)
      if (needsMedical) files.forEach((file) => body.append('files', file))
      const data = await api('/api/leaves', { method: 'POST', body })
      setReason('')
      setStartDate(null)
      setEndDate(null)
      setFiles([])
      setUploadKey((current) => current + 1)
      setNotice(
        data.request.exceedsBalance
          ? 'Request submitted (over balance — shown in red to approvers).'
          : 'Leave request submitted for approval.',
      )
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function beginResubmit(request) {
    setResubmitId(request.id)
    setResubmitReason(request.reason || '')
    setResubmitStart(parseISODate(request.startDate))
    setResubmitEnd(parseISODate(request.endDate))
    setResubmitFiles([])
    setResubmitUploadKey((current) => current + 1)
    setError('')
    setNotice('')
  }

  async function onResubmit(event) {
    event.preventDefault()
    if (!resubmitId || !resubmitStart || !resubmitEnd) {
      setError('Choose start and end dates to resubmit')
      return
    }
    const current = requests.find((item) => item.id === resubmitId)
    if (current?.type === 'S' && resubmitFiles.length === 0 && !(current.attachments || []).length) {
      setError('Attach a medical report for sick leave')
      return
    }
    setResubmitting(true)
    setError('')
    setNotice('')
    try {
      const body = new FormData()
      body.append('startDate', toISODate(resubmitStart))
      body.append('endDate', toISODate(resubmitEnd))
      body.append('reason', resubmitReason)
      if (current?.type === 'S') resubmitFiles.forEach((file) => body.append('files', file))
      await api(`/api/leaves/${resubmitId}/resubmit`, { method: 'POST', body })
      setResubmitId('')
      setResubmitFiles([])
      setNotice('Request resubmitted to the same approver.')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setResubmitting(false)
    }
  }

  async function openAttachment(file) {
    try {
      await openAuthenticatedFile(file.url)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <DashboardShell title="Request leave">
      <PageHeader
        title="Request leave"
        description="Request V, U, S, M, PF, OVL, E, or PT. Approvers may send a request back with comments for documents or fixes."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}
      {!user.department?.id ? (
        <Alert className="mt-6" tone="warning">
          You have no department assigned. Ask your company admin to set your department so an HOD can approve your request.
        </Alert>
      ) : null}
      {profile && !profile.genderSet ? (
        <Alert className="mt-6" tone="warning">
          Gender is not set on your profile, so both maternity and paternity are listed. Ask your company admin to set male or female so only the matching leave shows.
        </Alert>
      ) : null}
      {profile && !profile.hireDate ? (
        <Alert className="mt-6" tone="warning">
          Hire date is not set, so annual leave uses the under-5-years entitlement ({profile.annualLeaveUnder5Years}d). Ask your company admin to set your hire date for the 5+ years rule.
        </Alert>
      ) : null}

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[24rem_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>New request</CardTitle>
            <CardDescription>Working days in the range are counted (weekends and public holidays are skipped).</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? <p className="text-sm text-muted">Loading…</p> : (
              <form className="flex flex-col gap-4" onSubmit={onSubmit}>
                <Select
                  label="Leave type"
                  value={type}
                  onChange={(value) => {
                    setType(value)
                    setFiles([])
                    setUploadKey((current) => current + 1)
                  }}
                  options={types.map((item) => ({ value: item.code, label: typeOptionLabel(item, requests) }))}
                />
                {selectedBalance.entitlement != null ? (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-muted">
                    <p>
                      Entitlement {selectedBalance.entitlement} {daysWord(selectedBalance.entitlement)}
                      {selectedType?.code === 'V' && profile
                        ? (profile.annualBand === 'from5' ? ' · 5+ years band' : ' · under 5 years band')
                        : ''}
                    </p>
                    <p className="mt-1 text-foreground">
                      Remaining <span className="font-semibold">{selectedBalance.remaining}</span>
                      {' · '}
                      Waiting approval <span className="font-semibold">{selectedBalance.waiting}</span>
                      {selectedBalance.used != null ? (
                        <>
                          {' · '}
                          Used {selectedBalance.used}
                        </>
                      ) : null}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-muted">This leave type has no fixed entitlement balance.</p>
                )}
                <DatePicker label="Start date" required value={startDate} onChange={setStartDate} />
                <DatePicker label="End date" required value={endDate} onChange={setEndDate} />
                {startDate && endDate ? (
                  <div className="rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground">
                    <p className="text-xs text-muted">You are asking for leave</p>
                    <p className="mt-0.5 font-medium">
                      From {formatDate(startDate)} to {formatDate(endDate)}
                    </p>
                    {toISODate(startDate) > toISODate(endDate) ? (
                      <p className="mt-1 text-xs text-danger">End date must be on or after the start date.</p>
                    ) : (
                      <p className="mt-1 text-xs text-muted">
                        Working days in this range are counted (weekends and public holidays are skipped).
                      </p>
                    )}
                  </div>
                ) : null}
                <Input
                  label="Reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  hint="Optional note for approvers"
                />
                {needsMedical ? (
                  <FileUpload
                    key={uploadKey}
                    label="Medical report"
                    hint="Required for sick leave · PDF or image saved on the server"
                    multiple={false}
                    accept=".pdf,image/*"
                    onFiles={setFiles}
                  />
                ) : null}
                <Button type="submit" loading={saving}>Submit request</Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>My requests</CardTitle>
            <CardDescription>
              Track approval progress. Sent-back requests stay at the top — use Edit &amp; resubmit to update and send again.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {latestBalances ? <LeaveBalanceBox balances={latestBalances} highlightType={type} /> : null}
            {orderedRequests.length === 0 ? <p className="text-sm text-muted">No leave requests yet.</p> : null}
            {orderedRequests.map((request) => (
              <div
                key={request.id}
                className={cn(
                  'rounded-xl border px-4 py-3',
                  request.status === 'returned'
                    ? 'border-accent/50 bg-accent-light/40'
                    : request.exceedsBalance
                      ? 'border-danger/40 bg-danger-light'
                      : 'border-border bg-background',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={cn(
                    'text-sm font-semibold',
                    request.exceedsBalance ? 'text-danger-dark' : 'text-foreground',
                  )}
                  >
                    {request.typeLabel}
                    {request.exceedsBalance ? ' · over balance' : ''}
                    {request.status === 'returned' ? ' · needs your update' : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[request.status] || 'neutral'}>
                      {request.statusLabel || STATUS_LABEL[request.status] || request.status}
                    </Badge>
                    {request.status === 'returned' && resubmitId !== request.id ? (
                      <Button type="button" size="sm" onClick={() => beginResubmit(request)}>
                        Edit &amp; resubmit
                      </Button>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 text-xs text-muted">
                  From {formatDate(parseISODate(request.startDate))} to {formatDate(parseISODate(request.endDate))}
                  {' · '}
                  {request.dayCount} working {daysWord(request.dayCount)}
                </p>
                {(() => {
                  const typeMeta = types.find((item) => item.code === request.type)
                  const bal = balanceForType(typeMeta, requests)
                  if (!isOpenLeaveStatus(request.status) || bal.entitlement == null) return null
                  return (
                    <p className="mt-1 text-xs text-foreground">
                      Remaining {bal.remaining}d · Waiting {bal.waiting}d
                    </p>
                  )
                })()}
                {request.reason ? <p className="mt-2 text-sm text-foreground">{request.reason}</p> : null}
                {request.attachments?.length ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {request.attachments.map((item) => (
                      <button
                        key={`${request.id}-${item.url}`}
                        type="button"
                        className="text-xs font-medium text-primary underline-offset-2 hover:underline"
                        onClick={() => openAttachment(item)}
                      >
                        {item.name || 'Attachment'}
                      </button>
                    ))}
                  </div>
                ) : null}
                <LeaveBalanceBox balances={request.balances} highlightType={request.type} />
                {request.returnReason ? (
                  <p className="mt-2 text-xs text-warning-dark">Sent back: {request.returnReason}</p>
                ) : null}
                {request.rejectionReason ? (
                  <p className="mt-2 text-xs text-danger">Rejected: {request.rejectionReason}</p>
                ) : null}
                {request.chain?.length ? (
                  <ol className="mt-3 space-y-1 border-t border-border/70 pt-2">
                    {request.chain.map((step, index) => {
                      const matched = (request.approvals || []).filter((item) => Number(item.step) === index)
                      const latest = matched[matched.length - 1]
                      const isPending = request.status === 'pending' && index === (request.pendingStep || 0)
                      return (
                        <li key={`${request.id}-c-${index}`} className="text-xs text-muted">
                          <span className="font-medium text-foreground">
                            {step.roleLabel || 'Approver'}
                            {step.name ? ` · ${step.name}` : ''}
                          </span>
                          {isPending ? ' · waiting now' : null}
                          {latest ? ` · ${latest.decision}${latest.note ? ` · “${latest.note}”` : ''}` : null}
                        </li>
                      )
                    })}
                  </ol>
                ) : request.approvals?.length ? (
                  <ol className="mt-3 space-y-1 border-t border-border/70 pt-2">
                    {request.approvals.map((step, index) => (
                      <li key={`${request.id}-${index}`} className="text-xs text-muted">
                        <span className="font-medium text-foreground">
                          {step.role}
                          {step.userName ? ` · ${step.userName}` : ''}
                        </span>
                        {' · '}
                        {step.decision}
                        {step.note ? ` · “${step.note}”` : ''}
                      </li>
                    ))}
                  </ol>
                ) : null}

                {request.status === 'returned' && resubmitId === request.id ? (
                  <form className="mt-3 flex flex-col gap-3 border-t border-border/70 pt-3" onSubmit={onResubmit}>
                    <p className="text-xs font-medium text-accent-dark">
                      Update the details below, then resubmit to the same approver.
                    </p>
                    <DatePicker label="Start date" required value={resubmitStart} onChange={setResubmitStart} />
                    <DatePicker label="End date" required value={resubmitEnd} onChange={setResubmitEnd} />
                    <Input
                      label="Updated reason / reply"
                      value={resubmitReason}
                      onChange={(event) => setResubmitReason(event.target.value)}
                      hint="Reply to the send-back note or explain what you changed"
                    />
                    {request.type === 'S' ? (
                      <>
                        {request.attachments?.length ? (
                          <p className="text-xs text-muted">
                            Current file{request.attachments.length === 1 ? '' : 's'}:{' '}
                            {request.attachments.map((item) => item.name).join(', ')}
                            {' · upload a new file only if you need to replace it'}
                          </p>
                        ) : null}
                        <FileUpload
                          key={`${resubmitUploadKey}-${request.id}`}
                          label="Medical report"
                          hint={
                            (request.attachments || []).length
                              ? 'PDF or image · replaces the previous file when uploaded'
                              : 'Required · PDF or image saved on the server'
                          }
                          multiple={false}
                          accept=".pdf,image/*"
                          onFiles={setResubmitFiles}
                        />
                      </>
                    ) : null}
                    <div className="flex gap-2">
                      <Button type="button" variant="outline" onClick={() => setResubmitId('')}>Cancel</Button>
                      <Button type="submit" loading={resubmitting}>Resubmit</Button>
                    </div>
                  </form>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  )
}
