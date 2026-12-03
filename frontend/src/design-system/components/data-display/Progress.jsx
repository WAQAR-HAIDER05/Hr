import { cn } from '../../utils/cn'

const tones = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  accent: 'bg-accent',
  danger: 'bg-danger',
}

export function Progress({ value = 0, max = 100, label, tone = 'primary', showValue = true }) {
  const safe = Math.max(0, Math.min(Number(value) || 0, max))
  const percent = Math.round((safe / max) * 100)

  return (
    <div className="w-full">
      {label || showValue ? (
        <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
          {label ? <span className="font-medium text-foreground">{label}</span> : <span />}
          {showValue ? <span className="text-muted">{percent}%</span> : null}
        </div>
      ) : null}
      <div
        className="h-2 overflow-hidden rounded-full bg-surface"
        role="progressbar"
        aria-valuenow={safe}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
      >
        <div className={cn('h-full rounded-full transition-[width] duration-150 ease-standard', tones[tone])} style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
