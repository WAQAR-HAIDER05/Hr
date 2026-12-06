/**
 * Shared leave history list with named approval trail.
 * Used by HOD/HR/finance portals and company leave history.
 */
import { Badge, cn } from '../design-system'
import { parseISODate } from '../lib/attendance'
import { openAuthenticatedFile } from '../lib/api'
import { formatDate } from '../design-system/utils/date'
import { LeaveBalanceBox } from './LeaveBalanceBox'

const STATUS_LABEL = {
  pending: 'Pending approval',
  pending_hod: 'Waiting for HOD',
  pending_hr: 'Waiting for HR',
  pending_finance: 'Waiting for finance',
  approved: 'Approved',
  rejected: 'Rejected',
  returned: 'Sent back',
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
                <span className="font-normal text-muted"> · {request.type} · {request.typeLabel}</span>
              </p>
              <p className="mt-1 text-xs text-muted">
                {[
                  request.employee?.email || null,
                  request.employee?.jobTitle || null,
                  request.employee?.department?.name || 'No department',
                ].filter(Boolean).join(' · ')}
              </p>
              <p className="mt-1 text-xs text-muted">
                {formatDate(parseISODate(request.startDate))} → {formatDate(parseISODate(request.endDate))}
                {' · '}
                {request.dayCount} day{request.dayCount === 1 ? '' : 's'}
              </p>
            </div>
            <Badge tone={STATUS_TONE[request.status] || (String(request.status || '').startsWith('pending') ? 'warning' : 'neutral')}>
              {request.statusLabel || STATUS_LABEL[request.status] || request.status}
            </Badge>
          </div>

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
                    openAuthenticatedFile(item.url).catch(() => {})
                  }}
                >
                  {item.name || 'file'}
                </button>
              ))}
            </div>
          ) : null}
          {request.rejectionReason ? (
            <p className="mt-2 text-xs text-danger">Rejection note: {request.rejectionReason}</p>
          ) : null}
          {request.returnReason ? (
            <p className="mt-2 text-xs text-warning-dark">Sent back: {request.returnReason}</p>
          ) : null}

          <LeaveBalanceBox balances={request.balances} highlightType={request.type} />

          {request.chain?.length ? (
            <ol className="mt-3 space-y-1.5 border-t border-border pt-3">
              {request.chain.map((step, index) => {
                const matched = (request.approvals || []).filter((item) => Number(item.step) === index)
                const latest = matched[matched.length - 1] || null
                const isPending = request.status === 'pending' && index === (request.pendingStep || 0)
                return (
                  <li key={`${request.id}-c-${index}`} className="text-xs text-muted">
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
                        {latest.at ? ` · ${formatWhen(latest.at)}` : ''}
                        {latest.note ? ` · “${latest.note}”` : ''}
                      </>
                    ) : null}
                  </li>
                )
              })}
            </ol>
          ) : request.approvals?.length ? (
            <ol className="mt-3 space-y-1.5 border-t border-border pt-3">
              {request.approvals.map((step, index) => (
                <li key={`${request.id}-${index}`} className="text-xs text-muted">
                  <span className="font-medium text-foreground">
                    {step.role}
                    {step.userName ? ` · ${step.userName}` : ''}
                  </span>
                  {' · '}
                  <span className={step.decision === 'rejected' || step.decision === 'returned' ? 'text-danger' : 'text-success-dark'}>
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
