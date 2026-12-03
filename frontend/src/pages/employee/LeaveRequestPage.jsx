/**
 * Employee leave request form + my requests list.
 * Types are gender-aware (male → paternity, female → maternity, unset → both).
 * Annual entitlement follows under-5 / 5+ years from hire date.
 * Sick leave uses FileUpload in dummy mode: only file name/size/type are sent.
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
import { api } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { toISODate, parseISODate } from '../../lib/attendance'
import { formatDate } from '../../design-system/utils/date'
import { DashboardShell } from '../../components/DashboardShell'
import { LeaveBalanceBox } from '../../components/LeaveBalanceBox'

const STATUS_LABEL = {
  pending_hod: 'Waiting for HOD',
  pending_hr: 'Waiting for HR',
  pending_finance: 'Waiting for finance',
  approved: 'Approved',
  rejected: 'Rejected',
}

const STATUS_TONE = {
  pending_hod: 'warning',
  pending_hr: 'warning',
  pending_finance: 'warning',
  approved: 'success',
  rejected: 'danger',
}

function typeOptionLabel(item) {
  if (item.entitlementDays != null) {
    return `${item.code} · ${item.label} (${item.entitlementDays}d)`
  }
  return `${item.code} · ${item.label}`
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
  const needsMedical = selectedType?.needsMedical
  const latestBalances = requests.find((request) => request.balances)?.balances || null

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!startDate || !endDate) {
      setError('Choose start and end dates')
      return
    }
    setSaving(true)
    try {
      // Dummy upload: never send file bytes — metadata only
      const attachments = files.map((file) => ({
        name: file.name,
        size: file.size,
        type: file.type || '',
      }))
      const data = await api('/api/leaves', {
        method: 'POST',
        body: {
          type,
          startDate: toISODate(startDate),
          endDate: toISODate(endDate),
          reason,
          attachments,
        },
      })
      setReason('')
      setStartDate(null)
      setEndDate(null)
      setFiles([])
      setNotice(
        data.request.exceedsBalance
          ? 'Request submitted (over balance — shown in red to approvers).'
          : 'Leave request submitted to your HOD.',
      )
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardShell title="Request leave">
      <PageHeader
        title="Request leave"
        description="Submit a leave request for HOD → HR → finance approval. Approved leave marks your attendance sheet."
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
                  onChange={setType}
                  options={types.map((item) => ({ value: item.code, label: typeOptionLabel(item) }))}
                />
                {selectedType?.entitlementDays != null ? (
                  <p className="text-xs text-muted">
                    Entitlement for this type: {selectedType.entitlementDays} day{selectedType.entitlementDays === 1 ? '' : 's'}
                    {selectedType.code === 'V' && profile
                      ? (profile.annualBand === 'from5' ? ' · 5+ years band' : ' · under 5 years band')
                      : ''}
                  </p>
                ) : null}
                <DatePicker label="Start date" required value={startDate} onChange={setStartDate} />
                <DatePicker label="End date" required value={endDate} onChange={setEndDate} />
                <Input
                  label="Reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  hint="Optional note for approvers"
                />
                {needsMedical ? (
                  <FileUpload
                    label="Medical report"
                    hint="Dummy upload only — the file stays in your browser; we save the file name for the request."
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
            <CardDescription>Track approval progress. Over-balance requests stay visible in red.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {latestBalances ? <LeaveBalanceBox balances={latestBalances} highlightType={type} /> : null}
            {requests.length === 0 ? <p className="text-sm text-muted">No leave requests yet.</p> : null}
            {requests.map((request) => (
              <div
                key={request.id}
                className={cn(
                  'rounded-xl border px-4 py-3',
                  request.exceedsBalance ? 'border-danger/40 bg-danger-light' : 'border-border bg-background',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className={cn('text-sm font-semibold', request.exceedsBalance ? 'text-danger-dark' : 'text-foreground')}>
                    {request.typeLabel}
                    {request.exceedsBalance ? ' · over balance' : ''}
                  </p>
                  <Badge tone={STATUS_TONE[request.status] || 'neutral'}>
                    {STATUS_LABEL[request.status] || request.status}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {formatDate(parseISODate(request.startDate))} → {formatDate(parseISODate(request.endDate))}
                  {' · '}
                  {request.dayCount} working day{request.dayCount === 1 ? '' : 's'}
                </p>
                {request.reason ? <p className="mt-2 text-sm text-foreground">{request.reason}</p> : null}
                {request.attachments?.length ? (
                  <p className="mt-2 text-xs text-muted">
                    Attachment: {request.attachments.map((item) => item.name).join(', ')}
                  </p>
                ) : null}
                <LeaveBalanceBox balances={request.balances} highlightType={request.type} />
                {request.rejectionReason ? (
                  <p className="mt-2 text-xs text-danger">Rejected: {request.rejectionReason}</p>
                ) : null}
                {request.approvals?.length ? (
                  <ol className="mt-3 space-y-1 border-t border-border/70 pt-2">
                    {request.approvals.map((step, index) => (
                      <li key={`${request.id}-${index}`} className="text-xs text-muted">
                        <span className="font-medium text-foreground">
                          {step.role.toUpperCase()}
                          {step.userName ? ` · ${step.userName}` : ''}
                        </span>
                        {' · '}
                        {step.decision}
                        {step.note ? ` · “${step.note}”` : ''}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  )
}
