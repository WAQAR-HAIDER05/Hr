import { cn } from '../../utils/cn'

const tones = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  accent: 'bg-accent',
  danger: 'bg-danger',
  muted: 'bg-disabled',
}

export function Timeline({ items = [] }) {
  return (
    <ol className="flex flex-col">
      {items.map((item, index) => (
        <li key={item.id ?? item.title} className="relative flex gap-4 pb-6 last:pb-0">
          {index < items.length - 1 ? (
            <span className="absolute top-3 left-[7px] h-[calc(100%-4px)] w-px bg-border" aria-hidden="true" />
          ) : null}
          <span className={cn('relative mt-1 size-4 shrink-0 rounded-full ring-4 ring-background', tones[item.tone] ?? tones.primary)} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <h3 className="text-sm font-semibold text-foreground">{item.title}</h3>
              {item.time ? <time className="text-xs text-muted">{item.time}</time> : null}
            </div>
            {item.description ? <p className="mt-1 text-sm leading-6 text-muted">{item.description}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
