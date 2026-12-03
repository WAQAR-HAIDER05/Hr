import { Check } from 'lucide-react'
import { cn } from '../../utils/cn'

export function Stepper({ steps = [], current = 0, onStepClick, className }) {
  return (
    <ol className={cn('flex flex-col gap-4 sm:flex-row sm:items-start', className)}>
      {steps.map((step, index) => {
        const state = index < current ? 'complete' : index === current ? 'current' : 'upcoming'
        return (
          <li key={step.label} className="flex min-w-0 flex-1 items-start gap-3" aria-current={state === 'current' ? 'step' : undefined}>
            <button
              type="button"
              disabled={!onStepClick}
              onClick={() => onStepClick?.(index)}
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
                state === 'complete' && 'bg-secondary-dark text-secondary-foreground',
                state === 'current' && 'bg-primary text-primary-foreground',
                state === 'upcoming' && 'bg-surface text-muted',
                onStepClick && 'cursor-pointer',
              )}
            >
              {state === 'complete' ? <Check className="size-4" aria-hidden="true" /> : index + 1}
            </button>
            <span className="min-w-0 pt-1">
              <span className="block text-sm font-medium text-foreground">{step.label}</span>
              {step.description ? <span className="mt-0.5 block text-xs leading-5 text-muted">{step.description}</span> : null}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
