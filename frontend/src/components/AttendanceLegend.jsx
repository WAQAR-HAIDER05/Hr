import { cn } from '../design-system'
import { codeIcon, codeLook } from '../lib/attendance'

function CodeMark({ code }) {
  const Icon = codeIcon(code)
  const look = codeLook(code)
  return (
    <span className={cn('inline-flex h-5 shrink-0 items-center justify-center gap-0.5 border border-border px-1 text-[9px] font-semibold leading-none', look.className)}>
      {Icon ? <Icon className="size-2.5 shrink-0" aria-hidden="true" /> : null}
      {code}
    </span>
  )
}

export function AttendanceLegend({ codes }) {
  if (!codes?.length) return null

  return (
    <ul className="flex flex-wrap gap-1.5">
      {codes.map((item) => (
        <li key={item.code}>
          <span
            title={item.description}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background py-0.5 pr-2 pl-0.5"
          >
            <CodeMark code={item.code} />
            <span className="text-xs font-medium text-foreground">{item.label}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
