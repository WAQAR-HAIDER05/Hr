import {
  Baby,
  Bandage,
  Briefcase,
  CalendarOff,
  CircleCheck,
  CircleMinus,
  Clock,
  Coffee,
  Flag,
  Laptop,
  Presentation,
  Siren,
  Thermometer,
  TreePalm,
  UserX,
} from 'lucide-react'

export const WEEKDAYS = [
  { id: 0, label: 'Sunday', short: 'Su' },
  { id: 1, label: 'Monday', short: 'Mo' },
  { id: 2, label: 'Tuesday', short: 'Tu' },
  { id: 3, label: 'Wednesday', short: 'We' },
  { id: 4, label: 'Thursday', short: 'Th' },
  { id: 5, label: 'Friday', short: 'Fr' },
  { id: 6, label: 'Saturday', short: 'Sa' },
]

const CODE_LOOK = {
  P: { tone: 'success', className: 'bg-success text-white' },
  O: { tone: 'warning', className: 'bg-warning-light text-warning-dark' },
  OW: { tone: 'accent', className: 'bg-accent text-white' },
  OT: { tone: 'warning', className: 'bg-warning-light text-warning-dark' },
  U: { tone: 'danger', className: 'bg-danger-light text-danger-dark' },
  V: { tone: 'primary', className: 'bg-primary-light text-primary-dark' },
  PH: { tone: 'warning', className: 'bg-warning-light text-warning-dark' },
  PW: { tone: 'accent', className: 'bg-accent-light text-accent-dark' },
  PT: { tone: 'warning', className: 'bg-warning-light text-warning-dark' },
  S: { tone: 'warning', className: 'bg-warning-light text-warning-dark' },
  M: { tone: 'accent', className: 'bg-accent-light text-accent-dark' },
  PF: { tone: 'accent', className: 'bg-accent-light text-accent-dark' },
  W: { tone: 'success', className: 'bg-success-light text-success-dark' },
  OVL: { tone: 'warning', className: 'bg-warning-light text-warning-dark' },
  E: { tone: 'primary', className: 'bg-primary-light text-primary-dark' },
  I: { tone: 'danger', className: 'bg-danger-light text-danger-dark' },
  Ab: { tone: 'danger', className: 'bg-danger text-white' },
  WR: { tone: 'success', className: 'bg-success-light text-success-dark' },
}

const CODE_ICONS = {
  P: CircleCheck,
  O: Coffee,
  OW: Briefcase,
  OT: CalendarOff,
  U: CircleMinus,
  V: TreePalm,
  PH: Flag,
  PW: Briefcase,
  PT: CalendarOff,
  S: Thermometer,
  M: Baby,
  PF: Baby,
  W: Presentation,
  OVL: Clock,
  E: Siren,
  I: Bandage,
  Ab: UserX,
  WR: Laptop,
}

const CODE_LABELS = {
  P: 'Present',
  O: 'Off day',
  OW: 'Worked off day',
  OT: 'Compensatory off',
  U: 'Unpaid leave',
  V: 'Annual leave',
  PH: 'Public holiday',
  PW: 'Worked holiday',
  PT: 'Public Taken',
  S: 'Sick leave',
  M: 'Maternity',
  PF: 'Paternity',
  W: 'Workshop',
  OVL: 'Overtime leave',
  E: 'Emergency leave',
  I: 'Work injury',
  Ab: 'Absence',
  WR: 'Work remotely',
}

export function codeLook(code) {
  return CODE_LOOK[code] || { tone: 'neutral', className: 'bg-surface text-foreground' }
}

export function codeIcon(code) {
  return CODE_ICONS[code] || null
}

export function codeLabel(code) {
  return CODE_LABELS[code] || code
}

export function codeTitle(code, source) {
  if (!code) return 'Not marked'
  const label = codeLabel(code)
  if (source === 'default') return `${code} ${label} (automatic)`
  return `${code} ${label}`
}

export function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function monthDate(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1)
}

export function shiftMonth(month, amount) {
  const next = new Date(monthDate(month).getFullYear(), monthDate(month).getMonth() + amount, 1)
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
}

export function parseISODate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function toISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function todayISO() {
  return toISODate(new Date())
}

export function dayKind(isoDate, weekendDays, holidayDates) {
  if (weekendDays.includes(parseISODate(isoDate).getDay())) return 'off'
  if (holidayDates.has(isoDate)) return 'holiday'
  return 'work'
}
