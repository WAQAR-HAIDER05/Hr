/**
 * Leave balance strip shown inside each leave request card
 * (employee, HOD, HR, finance — all levels).
 */
import { cn } from '../design-system'

function Item({ label, value, warn = false }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[10px] uppercase tracking-wide text-muted">{label}</p>
      <p className={cn('mt-0.5 text-xs font-semibold', warn ? 'text-danger' : 'text-foreground')}>
        {value}
      </p>
    </div>
  )
}

export function LeaveBalanceBox({ balances, highlightType = '' }) {
  if (!balances) return null

  const annualHint = balances.annualBand === 'from5'
    ? '5+ yrs'
    : 'under 5 yrs'

  const items = [
    {
      key: 'V',
      label: `Annual (${annualHint})`,
      value: `${balances.annualRemaining ?? 0}/${balances.annualEntitlement ?? 0}`,
      warn: (balances.annualRemaining ?? 0) < 0,
    },
    {
      key: 'S',
      label: 'Sick',
      value: `${balances.sickRemaining ?? 0}/${balances.sickEntitlement ?? 0}`,
      warn: (balances.sickRemaining ?? 0) < 0,
    },
    {
      key: 'comp',
      label: 'Comp days',
      value: String(balances.compensatoryAvailable ?? 0),
      warn: (balances.compensatoryAvailable ?? 0) < 0,
    },
    {
      key: 'E',
      label: 'Emergency',
      value: String(balances.emergencyUsed ?? 0),
    },
    {
      key: 'I',
      label: 'Injury',
      value: String(balances.workInjuryUsed ?? 0),
    },
    {
      key: 'Ab',
      label: 'Absence',
      value: String(balances.absenceUsed ?? 0),
    },
    {
      key: 'OVL',
      label: 'OT hours',
      value: String(balances.otHoursAvailable ?? 0),
      warn: (balances.otHoursAvailable ?? 0) < 0,
    },
  ]

  if ((balances.maternityEntitlement ?? 0) > 0) {
    items.splice(2, 0, {
      key: 'M',
      label: 'Maternity',
      value: `${balances.maternityRemaining ?? 0}/${balances.maternityEntitlement ?? 0}`,
      warn: (balances.maternityRemaining ?? 0) < 0,
    })
  }
  if ((balances.paternityEntitlement ?? 0) > 0) {
    items.splice(2, 0, {
      key: 'PF',
      label: 'Paternity',
      value: `${balances.paternityRemaining ?? 0}/${balances.paternityEntitlement ?? 0}`,
      warn: (balances.paternityRemaining ?? 0) < 0,
    })
  }

  return (
    <div className="mt-3 rounded-lg border border-border/80 bg-surface px-3 py-2">
      <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-muted">Leave balances</p>
      <div className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((item) => (
          <div
            key={item.key}
            className={cn(
              'rounded-md px-1.5 py-1',
              highlightType && item.key === highlightType ? 'bg-primary-light/60 ring-1 ring-primary/30' : null,
            )}
          >
            <Item label={item.label} value={item.value} warn={item.warn} />
          </div>
        ))}
      </div>
    </div>
  )
}
