import { CircleAlert, CircleCheck } from 'lucide-react'
import { cn } from '../../utils/cn'

function StatePanel({ icon: Icon, title, description, action, toneClass, iconClass }) {
  return (
    <div className={cn('flex flex-col items-center rounded-xl border px-6 py-12 text-center', toneClass)}>
      <span className={cn('flex size-12 items-center justify-center rounded-full bg-background', iconClass)}>
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
      {description ? <p className="mt-1 max-w-md text-sm leading-6 text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function SuccessState({
  title = 'Saved successfully',
  description = 'The record is up to date and ready to use.',
  action,
}) {
  return (
    <StatePanel
      icon={CircleCheck}
      title={title}
      description={description}
      action={action}
      toneClass="border-secondary/25 bg-secondary-light"
      iconClass="text-secondary-dark"
    />
  )
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not complete that request. Try again in a moment.',
  action,
}) {
  return (
    <StatePanel
      icon={CircleAlert}
      title={title}
      description={description}
      action={action}
      toneClass="border-danger/25 bg-danger-light"
      iconClass="text-danger"
    />
  )
}
