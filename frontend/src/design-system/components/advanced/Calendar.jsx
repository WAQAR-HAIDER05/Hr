import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '../buttons/Button'
import { addMonths, buildMonthGrid, isSameDay, startOfDay, weekdayLabels } from '../../utils/date'
import { cn } from '../../utils/cn'

const MONTH_OPTIONS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function isInRange(date, start, end) {
  if (!date || !start || !end) return false
  const time = startOfDay(date).getTime()
  const from = startOfDay(start).getTime()
  const to = startOfDay(end).getTime()
  const min = Math.min(from, to)
  const max = Math.max(from, to)
  return time > min && time < max
}

function yearRange(centerYear, { minYear, maxYear } = {}) {
  const now = new Date().getFullYear()
  const start = Number.isFinite(minYear) ? minYear : now - 100
  const end = Number.isFinite(maxYear) ? maxYear : now + 20
  const years = []
  for (let year = end; year >= start; year -= 1) years.push(year)
  if (!years.includes(centerYear)) {
    years.push(centerYear)
    years.sort((a, b) => b - a)
  }
  return years
}

export function Calendar({
  value,
  onChange,
  startValue,
  endValue,
  month,
  onMonthChange,
  className,
  minYear,
  maxYear,
}) {
  const rangeMode = startValue !== undefined || endValue !== undefined
  const [internalMonth, setInternalMonth] = useState(() => (
    month ?? endValue ?? startValue ?? value ?? new Date()
  ))
  const [today] = useState(() => new Date())
  const visibleMonth = month ?? internalMonth
  const cells = buildMonthGrid(visibleMonth)
  const years = useMemo(
    () => yearRange(visibleMonth.getFullYear(), { minYear, maxYear }),
    [visibleMonth, minYear, maxYear],
  )

  const setMonth = (next) => {
    if (month === undefined) setInternalMonth(next)
    onMonthChange?.(next)
  }

  const jumpTo = (year, monthIndex) => {
    setMonth(new Date(year, monthIndex, 1))
  }

  return (
    <div className={cn('w-full max-w-sm', className)}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <IconButton
          label="Previous month"
          icon={ChevronLeft}
          variant="ghost"
          size="sm"
          onClick={() => setMonth(addMonths(visibleMonth, -1))}
        />
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
          <select
            aria-label="Month"
            className="max-w-[8.5rem] rounded-lg border border-border bg-background px-2 py-1.5 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            value={visibleMonth.getMonth()}
            onChange={(event) => jumpTo(visibleMonth.getFullYear(), Number(event.target.value))}
          >
            {MONTH_OPTIONS.map((label, index) => (
              <option key={label} value={index}>{label}</option>
            ))}
          </select>
          <select
            aria-label="Year"
            className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            value={visibleMonth.getFullYear()}
            onChange={(event) => jumpTo(Number(event.target.value), visibleMonth.getMonth())}
          >
            {years.map((year) => (
              <option key={year} value={year}>{year}</option>
            ))}
          </select>
        </div>
        <IconButton
          label="Next month"
          icon={ChevronRight}
          variant="ghost"
          size="sm"
          onClick={() => setMonth(addMonths(visibleMonth, 1))}
        />
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {weekdayLabels().map((label) => (
          <span key={label} className="py-1 text-[11px] font-medium tracking-wide text-muted uppercase">
            {label}
          </span>
        ))}
        {cells.map((date, index) => {
          if (!date) return <span key={`empty-${index}`} />
          const selected = rangeMode
            ? isSameDay(date, startValue) || isSameDay(date, endValue)
            : isSameDay(date, value)
          const inRange = rangeMode && isInRange(date, startValue, endValue)
          const isToday = isSameDay(date, today)
          return (
            <button
              key={date.toISOString()}
              type="button"
              onClick={() => onChange?.(date)}
              className={cn(
                'mx-auto flex size-9 items-center justify-center rounded-lg text-sm transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                selected
                  ? 'bg-primary font-medium text-primary-foreground'
                  : inRange
                    ? 'bg-primary/10 text-foreground'
                    : 'text-foreground hover:bg-surface',
                !selected && !inRange && isToday && 'ring-1 ring-primary/40',
              )}
              aria-pressed={selected}
              aria-label={date.toLocaleDateString('en-GB', { dateStyle: 'full' })}
            >
              {date.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}
