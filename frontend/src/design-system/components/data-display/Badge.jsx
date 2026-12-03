import { cn } from '../../utils/cn'

const tones = {
  neutral: 'border border-border bg-surface text-foreground',
  primary: 'bg-primary-light text-primary-dark',
  secondary: 'bg-secondary-light text-secondary-dark',
  accent: 'bg-accent-light text-accent-dark',
  success: 'bg-success-light text-success-dark',
  warning: 'bg-warning-light text-warning-dark',
  danger: 'bg-danger-light text-danger-dark',
}

export function Badge({ tone = 'neutral', className, children }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone], className)}>
      {children}
    </span>
  )
}
