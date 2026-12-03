import { Inbox } from 'lucide-react'
import { cn } from '../../utils/cn'

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'Records you add will show up in this list.',
  action,
  className,
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <span className="flex size-12 items-center justify-center rounded-full bg-surface text-muted">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-6 text-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
