import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { cn } from '../../utils/cn'
import { IconButton } from '../buttons/Button'

const tones = {
  info: {
    box: 'border-primary/20 bg-primary-light text-foreground',
    icon: 'text-primary',
    Icon: Info,
  },
  success: {
    box: 'border-secondary/25 bg-secondary-light text-foreground',
    icon: 'text-secondary-dark',
    Icon: CircleCheck,
  },
  warning: {
    box: 'border-warning/25 bg-warning-light text-foreground',
    icon: 'text-warning-dark',
    Icon: TriangleAlert,
  },
  danger: {
    box: 'border-danger/25 bg-danger-light text-foreground',
    icon: 'text-danger',
    Icon: CircleAlert,
  },
}

export function Alert({ tone = 'info', title, children, onDismiss, className }) {
  const style = tones[tone] ?? tones.info
  const Icon = style.Icon

  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-xl border px-4 py-3', style.box, className)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', style.icon)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="text-sm font-semibold">{title}</p> : null}
        {children ? <div className={cn('text-sm leading-6 text-muted', title && 'mt-0.5')}>{children}</div> : null}
      </div>
      {onDismiss ? <IconButton label="Dismiss alert" icon={X} variant="ghost" size="sm" onClick={onDismiss} /> : null}
    </div>
  )
}
