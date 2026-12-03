import { cn } from '../../design-system'

export function ShowcaseSection({ id, eyebrow, title, description, children }) {
  return (
    <section id={id} className="scroll-mt-24">
      <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">{eyebrow}</p>
      <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{title}</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">{description}</p>
      <div className="mt-6 flex flex-col gap-6">{children}</div>
    </section>
  )
}

export function ShowcasePanel({ title, children, className }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background shadow-xs">
      {title ? (
        <div className="border-b border-border bg-surface px-4 py-3 text-sm font-medium text-foreground sm:px-5">
          {title}
        </div>
      ) : null}
      <div className={cn('p-4 sm:p-6', className)}>{children}</div>
    </div>
  )
}

export const navItems = [
  { id: 'foundations', label: 'Foundations' },
  { id: 'buttons', label: 'Buttons' },
  { id: 'forms', label: 'Forms' },
  { id: 'navigation', label: 'Navigation' },
  { id: 'cards', label: 'Cards' },
  { id: 'data', label: 'Data display' },
  { id: 'feedback', label: 'Feedback' },
  { id: 'advanced', label: 'Advanced' },
]
