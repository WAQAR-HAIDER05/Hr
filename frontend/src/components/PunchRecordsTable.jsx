/**
 * Attendance punch log: date, weekday, clock-in/out times.
 * Used on employee home and company Attendance portal.
 */
import { Badge, Table } from '../design-system'
import { parseISODate, WEEKDAYS } from '../lib/attendance'
import { formatDate } from '../design-system/utils/date'

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return `${formatDate(date)} ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

function formatTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function weekdayOf(isoDate) {
  if (!isoDate) return null
  return parseISODate(isoDate).getDay()
}

export function PunchRecordsTable({
  punches,
  loading = false,
  showEmployee = false,
  emptyText = 'No clock records this month.',
}) {
  if (loading) {
    return <p className="px-6 py-8 text-sm text-muted">Loading time records…</p>
  }

  const columns = [
    ...(showEmployee
      ? [{
        key: 'employee',
        header: 'Employee',
        sortable: true,
        sortValue: (row) => row.employee?.name || '',
        render: (_, row) => (
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">{row.employee?.name || '—'}</p>
            <p className="truncate text-xs text-muted">
              {[row.employee?.department?.name, row.employee?.jobTitle || row.employee?.email].filter(Boolean).join(' · ') || '—'}
            </p>
          </div>
        ),
      }]
      : []),
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (value) => {
        const day = weekdayOf(value)
        return (
          <div className="min-w-0">
            <p className="whitespace-nowrap text-sm text-foreground">{value ? formatDate(parseISODate(value)) : '—'}</p>
            <p className="text-xs text-muted">{day == null ? '' : WEEKDAYS[day].label}</p>
          </div>
        )
      },
    },
    {
      key: 'weekday',
      header: 'Day',
      sortable: true,
      sortValue: (row) => weekdayOf(row.date) ?? -1,
      render: (_, row) => {
        const day = weekdayOf(row.date)
        return day == null ? '—' : WEEKDAYS[day].short
      },
    },
    {
      key: 'code',
      header: 'Sheet',
      sortable: true,
      render: (value) => (value ? <Badge tone="neutral">{value}</Badge> : '—'),
    },
    {
      key: 'clockIn',
      header: 'Clock in',
      sortable: true,
      render: (value) => (
        <span className="whitespace-nowrap text-sm text-foreground" title={formatDateTime(value)}>
          {formatTime(value)}
        </span>
      ),
    },
    {
      key: 'clockOut',
      header: 'Clock out',
      sortable: true,
      render: (value) => (
        value
          ? (
            <span className="whitespace-nowrap text-sm text-foreground" title={formatDateTime(value)}>
              {formatTime(value)}
            </span>
          )
          : <Badge tone="warning">Open</Badge>
      ),
    },
    {
      key: 'hours',
      header: 'Hours',
      sortable: true,
      render: (value) => (
        <span className="text-sm text-foreground">
          {value != null ? `${value}h` : '—'}
        </span>
      ),
    },
  ]

  return (
    <Table
      caption="Attendance time records"
      sortable
      rowKey="id"
      rows={punches}
      columns={columns}
      empty={<p className="px-6 py-8 text-sm text-muted">{emptyText}</p>}
    />
  )
}
