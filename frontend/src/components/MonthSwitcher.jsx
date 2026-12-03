import { ChevronLeft, ChevronRight } from 'lucide-react'
import { formatMonth, IconButton } from '../design-system'
import { monthDate, shiftMonth } from '../lib/attendance'

export function MonthSwitcher({ month, onChange }) {
  return (
    <div className="flex items-center gap-2">
      <IconButton
        label="Previous month"
        icon={ChevronLeft}
        variant="outline"
        size="sm"
        onClick={() => onChange(shiftMonth(month, -1))}
      />
      <span className="min-w-36 text-center text-sm font-medium text-foreground">
        {formatMonth(monthDate(month))}
      </span>
      <IconButton
        label="Next month"
        icon={ChevronRight}
        variant="outline"
        size="sm"
        onClick={() => onChange(shiftMonth(month, 1))}
      />
    </div>
  )
}
