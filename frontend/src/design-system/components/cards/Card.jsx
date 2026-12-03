import { cn } from '../../utils/cn'

export function Card({ className, children, ...props }) {
  return (
    <section className={cn('rounded-xl border border-border bg-background shadow-xs', className)} {...props}>
      {children}
    </section>
  )
}

export function CardHeader({ className, children }) {
  return <div className={cn('flex flex-col gap-1 px-5 pt-5', className)}>{children}</div>
}

export function CardTitle({ className, children }) {
  return <h3 className={cn('text-base font-semibold text-foreground', className)}>{children}</h3>
}

export function CardDescription({ className, children }) {
  return <p className={cn('text-sm leading-6 text-muted', className)}>{children}</p>
}

export function CardContent({ className, children }) {
  return <div className={cn('px-5 py-5', className)}>{children}</div>
}

export function CardFooter({ className, children }) {
  return (
    <div className={cn('flex items-center gap-2 border-t border-border px-5 py-4', className)}>{children}</div>
  )
}

export function StatCard({ label, value, change, trend = 'up', icon: Icon, hint }) {
  const positive = trend === 'up'
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground">{value}</p>
          {change ? (
            <p className={cn('mt-2 text-xs font-medium', positive ? 'text-secondary-dark' : 'text-danger')}>
              {change}
              {hint ? <span className="font-normal text-muted"> {hint}</span> : null}
            </p>
          ) : null}
        </div>
        {Icon ? (
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary-light text-primary">
            <Icon className="size-5" aria-hidden="true" />
          </span>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function ProfileCard({ name, role, email, location, avatar, actions }) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <Card>
      <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        {avatar ? (
          <img src={avatar} alt="" className="size-14 rounded-full object-cover" />
        ) : (
          <span className="flex size-14 items-center justify-center rounded-full bg-accent-light text-base font-semibold text-accent-dark">
            {initials}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-foreground">{name}</h3>
          <p className="text-sm text-muted">{role}</p>
          <p className="mt-1 truncate text-sm text-foreground">{email}</p>
          {location ? <p className="text-xs text-muted">{location}</p> : null}
        </div>
        {actions ? <div className="flex gap-2">{actions}</div> : null}
      </CardContent>
    </Card>
  )
}

export function InfoCard({ title, description, icon: Icon, tone = 'primary' }) {
  const tones = {
    primary: 'bg-primary-light text-primary',
    secondary: 'bg-secondary-light text-secondary-dark',
    accent: 'bg-accent-light text-accent',
  }
  return (
    <Card>
      <CardContent className="flex gap-4">
        {Icon ? (
          <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', tones[tone])}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        ) : null}
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </div>
      </CardContent>
    </Card>
  )
}

export function AnalyticsCard({ title, description, value, children, footer }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {value ? <p className="pt-2 text-2xl font-semibold tracking-tight text-foreground">{value}</p> : null}
      </CardHeader>
      <CardContent className="pt-2">{children}</CardContent>
      {footer ? <CardFooter>{footer}</CardFooter> : null}
    </Card>
  )
}

export function ActionCard({ title, description, action }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardFooter>{action}</CardFooter>
    </Card>
  )
}

const noticeTones = {
  info: 'border-primary/20 bg-primary-light',
  success: 'border-secondary/20 bg-secondary-light',
  warning: 'border-warning/20 bg-warning-light',
  danger: 'border-danger/20 bg-danger-light',
}

const noticeIcon = {
  info: 'text-primary',
  success: 'text-secondary-dark',
  warning: 'text-warning-dark',
  danger: 'text-danger',
}

export function NotificationCard({ title, description, time, tone = 'info', icon: Icon, onDismiss }) {
  return (
    <article className={cn('flex gap-3 rounded-xl border px-4 py-3', noticeTones[tone])}>
      {Icon ? <Icon className={cn('mt-0.5 size-4 shrink-0', noticeIcon[tone])} aria-hidden="true" /> : null}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {time ? <time className="shrink-0 text-xs text-muted">{time}</time> : null}
        </div>
        {description ? <p className="mt-1 text-sm leading-6 text-muted">{description}</p> : null}
        {onDismiss ? (
          <button type="button" className="mt-2 text-xs font-medium text-foreground hover:text-primary-dark" onClick={onDismiss}>
            Dismiss
          </button>
        ) : null}
      </div>
    </article>
  )
}
