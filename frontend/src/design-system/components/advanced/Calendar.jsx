import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { IconButton } from '../buttons/Button'
import { addMonths, buildMonthGrid, formatMonth, isSameDay, startOfDay, weekdayLabels } from '../../utils/date'
import { cn } from '../../utils/cn'

function isInRange(date, start, end) {
  if (!date || !start || !end) return false
  const time = startOfDay(date).getTime()
  const from = startOfDay(start).getTime()
  const to = startOfDay(end).getTime()
  const min = Math.min(from, to)
  const max = Math.max(from, to)
  return time > min && time < max
}

export function Calendar({
  value,
  onChange,
  startValue,
  endValue,
  month,
  onMonthChange,
  className,
}) {
  const rangeMode = startValue !== undefined || endValue !== undefined
  const [internalMonth, setInternalMonth] = useState(() => (
    month ?? endValue ?? startValue ?? value ?? new Date()
  ))
  const [today] = useState(() => new Date())
  const visibleMonth = month ?? internalMonth
  const cells = buildMonthGrid(visibleMonth)

  const setMonth = (next) => {
    if (month === undefined) setInternalMonth(next)
    onMonthChange?.(next)
  }

  return (
    <div className={cn('w-full max-w-sm', className)}>
      <div className="mb-3 flex items-center justify-between">
        <IconButton
          label="Previous month"
          icon={ChevronLeft}
          variant="ghost"
          size="sm"
          onClick={() => setMonth(addMonths(visibleMonth, -1))}
        />
        <p className="text-sm font-semibold text-foreground">{formatMonth(visibleMonth)}</p>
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
