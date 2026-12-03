import { cn } from '../design-system'
import { codeLook, codeTitle, dayKind, parseISODate, todayISO, WEEKDAYS } from '../lib/attendance'

const CELL = 'size-7'

function holidayName(holidays, date) {
  return holidays.find((holiday) => holiday.date === date)?.name || ''
}

function cellLabel(cell) {
  const code = cell?.code || ''
  const hours = cell?.hours
  if (hours != null) return String(hours)
  return code || ''
}

function CellMark({ cell, title, selected, readOnly, onClick }) {
  const code = cell?.code || ''
  const hours = cell?.hours
  const underHours = hours != null && Number(hours) < 5
  const look = code ? codeLook(code) : null
  const label = cellLabel(cell)
  const className = cn(
    'inline-flex items-center justify-center font-semibold leading-none',
    CELL,
    hours != null ? 'text-[10px]' : 'text-[11px]',
    underHours
      ? 'bg-danger text-white'
      : code
        ? look.className
        : 'bg-background text-foreground',
    selected && 'ring-2 ring-inset ring-primary',
    !readOnly && 'cursor-pointer hover:brightness-95',
  )
  const fullTitle = hours != null
    ? `${title} · ${hours}h${underHours ? ' (under 5h)' : ''}`
    : title

  if (readOnly) {
    return (
      <span className={className} title={fullTitle}>
        {label}
      </span>
    )
  }

  return (
    <button
      type="button"
      className={className}
      title={fullTitle}
      aria-label={fullTitle}
      aria-pressed={selected}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

export function AttendanceGrid({
  days,
  weekendDays,
  holidays,
  codes,
  rows,
  selectedKey,
  onSelect,
  readOnly = false,
}) {
  const holidayDates = new Set(holidays.map((holiday) => holiday.date))
  const today = todayISO()
  const codeOrder = new Map(codes.map((item, index) => [item.code, index]))

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-max min-w-full border-collapse text-center">
        <caption className="sr-only">Monthly attendance sheet</caption>
        <thead>
          <tr>
            <th className="sticky left-0 z-30 min-w-36 border border-border bg-surface px-2 py-1 text-left text-[11px] font-semibold text-foreground">
              Employee
            </th>
            {days.map((date) => {
              const kind = dayKind(date, weekendDays, holidayDates)
              const day = parseISODate(date)
              const name = holidayName(holidays, date)
              const weekday = WEEKDAYS[day.getDay()]
              return (
                <th
                  key={date}
                  className={cn(
                    'border border-border p-0 align-bottom',
                    CELL,
                    kind === 'off' && 'bg-warning-light/70',
                    kind === 'holiday' && 'bg-warning-light',
                    kind === 'work' && 'bg-surface',
                  )}
                  title={name ? `${weekday.label} · ${name}` : weekday.label}
                >
                  <span className={cn('block text-[10px] font-semibold leading-none text-foreground', date === today && 'text-primary')}>
                    {day.getDate()}
                  </span>
                  <span
                    className={cn(
                      'block text-[9px] font-semibold leading-none',
                      kind === 'work' ? 'text-muted' : 'text-warning-dark',
                    )}
                  >
                    {weekday.short}
                  </span>
                </th>
              )
            })}
            <th className="sticky right-0 z-30 min-w-36 border border-border bg-surface px-2 py-1 text-left text-[11px] font-semibold text-foreground">
              Totals
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const subtitle = row.employee.jobTitle || row.employee.email
            return (
              <tr key={row.employee.id} className="h-7">
                <th
                  className="sticky left-0 z-20 h-7 border border-border bg-background px-2 text-left align-middle"
                  title={subtitle}
                >
                  <span className="block max-w-36 truncate text-xs font-medium leading-none text-foreground">
                    {row.employee.name}
                  </span>
                </th>
                {days.map((date) => {
                  const cell = row.cells[date]
                  const key = `${row.employee.id}:${date}`
                  const title = `${row.employee.name}, ${date}: ${codeTitle(cell?.code, cell?.source)}`
                  return (
                    <td key={date} className={cn('border border-border p-0 align-middle', CELL)}>
                      <CellMark
                        cell={cell}
                        title={title}
                        selected={selectedKey === key}
                        readOnly={readOnly}
                        onClick={() => onSelect?.(row.employee.id, date)}
                      />
                    </td>
                  )
                })}
                <td className="sticky right-0 z-20 h-7 border border-border bg-background px-2 text-left align-middle">
                  <Totals totals={row.totals} balances={row.balances} codeOrder={codeOrder} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Totals({ totals, balances, codeOrder }) {
  const entries = Object.entries(totals).sort((a, b) => (codeOrder.get(a[0]) ?? 99) - (codeOrder.get(b[0]) ?? 99))
  const monthLine = entries.map(([code, count]) => `${code}${count}`).join(' ')
  const tip = [
    monthLine && `This month: ${entries.map(([code, count]) => `${code} ${count}`).join(' · ')}`,
    `Comp left ${balances.compensatoryAvailable}`,
    `Annual ${balances.annualRemaining ?? '—'} / ${balances.annualEntitlement ?? '—'}`,
    `Sick ${balances.sickRemaining ?? '—'} / ${balances.sickEntitlement ?? '—'}`,
    `Emergency ${balances.emergencyUsed}`,
    `Work injury ${balances.workInjuryUsed ?? 0}`,
    `Absence ${balances.absenceUsed ?? 0}`,
    `OT hours ${balances.otHoursAvailable ?? 0}`,
    `Overtime leave ${balances.overtimeLeaveDays}`,
  ].filter(Boolean).join('\n')

  return (
    <p className="max-w-36 truncate text-[10px] leading-none text-muted" title={tip}>
      {monthLine || '—'}
      <span className="text-disabled"> · </span>
      C{balances.compensatoryAvailable}
      <span className="text-disabled"> · </span>
      V{balances.annualRemaining ?? 0}/{balances.annualEntitlement ?? 0}
    </p>
  )
}
