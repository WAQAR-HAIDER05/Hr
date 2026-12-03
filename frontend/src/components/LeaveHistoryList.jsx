/**
 * Shared leave history list with approval trail.
 * Used by HOD/HR/finance portals and company leave history.
 * Each card includes full leave balances for every level.
 */
import { Badge, cn } from '../design-system'
import { parseISODate } from '../lib/attendance'
import { formatDate } from '../design-system/utils/date'
import { LeaveBalanceBox } from './LeaveBalanceBox'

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

const ROLE_LABEL = {
  hod: 'HOD',
  hr: 'HR',
  finance: 'Finance',
}

function formatWhen(value) {
  if (!value) return ''
  const date = new Date(value)
  return `${formatDate(date)} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

export function LeaveHistoryList({ requests, emptyText = 'No leave history yet.' }) {
  if (!requests?.length) {
    return <p className="text-sm text-muted">{emptyText}</p>
  }

  return (
    <ul className="flex flex-col gap-3">
      {requests.map((request) => (
        <li
          key={request.id}
          className={cn(
            'rounded-xl border px-4 py-4',
            request.exceedsBalance ? 'border-danger/30 bg-danger-light/40' : 'border-border bg-background',
          )}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {request.employee?.name || 'Employee'}
                <span className="font-normal text-muted"> · {request.typeLabel}</span>
              </p>
              <p className="mt-1 text-xs text-muted">
                {request.employee?.department?.name || 'No department'}
                {' · '}
                {formatDate(parseISODate(request.startDate))} → {formatDate(parseISODate(request.endDate))}
                {' · '}
                {request.dayCount} day{request.dayCount === 1 ? '' : 's'}
              </p>
            </div>
            <Badge tone={STATUS_TONE[request.status] || 'neutral'}>
              {STATUS_LABEL[request.status] || request.status}
            </Badge>
          </div>

          {request.reason ? <p className="mt-2 text-sm text-muted">{request.reason}</p> : null}
          {request.rejectionReason ? (
            <p className="mt-2 text-xs text-danger">Rejection note: {request.rejectionReason}</p>
          ) : null}

          <LeaveBalanceBox balances={request.balances} highlightType={request.type} />

          {request.approvals?.length ? (
            <ol className="mt-3 space-y-1.5 border-t border-border pt-3">
              {request.approvals.map((step, index) => (
                <li key={`${request.id}-${index}`} className="text-xs text-muted">
                  <span className="font-medium text-foreground">
                    {ROLE_LABEL[step.role] || step.role}
                    {step.userName ? ` · ${step.userName}` : ''}
                  </span>
                  {' · '}
                  <span className={step.decision === 'rejected' ? 'text-danger' : 'text-success-dark'}>
                    {step.decision}
                  </span>
                  {step.at ? ` · ${formatWhen(step.at)}` : ''}
                  {step.note ? ` · “${step.note}”` : ''}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 border-t border-border pt-3 text-xs text-muted">No approval steps yet.</p>
          )}
        </li>
      ))}
    </ul>
  )
}
