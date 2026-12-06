/**
 * Attendance punch log.
 * Under 5h after clock-out: solid red row, white text, clear code chips.
 */
import { cn, Table } from '../design-system'
import { codeLook, parseISODate, WEEKDAYS } from '../lib/attendance'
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

function underFiveHours(row) {
  return Boolean(row.clockOut) && row.hours != null && Number(row.hours) < 5
}

function CodeMark({ code, danger = false, title }) {
  if (!code) {
    return <span className={cn('text-sm font-medium', danger ? 'text-white' : 'text-muted')}>—</span>
  }
  const look = codeLook(code)
  return (
    <span
      title={title}
      className={cn(
        'inline-flex h-6 min-w-6 items-center justify-center border px-1.5 text-[11px] font-semibold',
        danger
          ? 'border-white bg-white text-danger'
          : cn('border-border', look.className),
      )}
    >
      {code}
    </span>
  )
}

function CellText({ danger, muted = false, className, children, title }) {
  return (
    <span
      title={title}
      className={cn(
        muted ? 'text-xs' : 'text-sm',
        danger ? (muted ? 'text-white/90' : 'text-white') : (muted ? 'text-muted' : 'text-foreground'),
        className,
      )}
    >
      {children}
    </span>
  )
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
        render: (_, row) => {
          const danger = underFiveHours(row)
          return (
            <div className="min-w-0">
              <p className={cn('truncate text-sm font-medium', danger ? 'text-white' : 'text-foreground')}>
                {row.employee?.name || '—'}
              </p>
              <p className={cn('truncate text-xs', danger ? 'text-white/90' : 'text-muted')}>
                {[row.employee?.department?.name, row.employee?.jobTitle || row.employee?.email].filter(Boolean).join(' · ') || '—'}
              </p>
            </div>
          )
        },
      }]
      : []),
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (value, row) => {
        const day = weekdayOf(value)
        const danger = underFiveHours(row)
        return (
          <div className="min-w-0">
            <p className={cn('whitespace-nowrap text-sm', danger ? 'text-white' : 'text-foreground')}>
              {value ? formatDate(parseISODate(value)) : '—'}
            </p>
            <p className={cn('text-xs', danger ? 'text-white/90' : 'text-muted')}>
              {day == null ? '' : WEEKDAYS[day].label}
            </p>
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
        return (
          <CellText danger={underFiveHours(row)}>
            {day == null ? '—' : WEEKDAYS[day].short}
          </CellText>
        )
      },
    },
    {
      key: 'code',
      header: 'Sheet',
      sortable: true,
      render: (value, row) => (
        <CodeMark
          code={value}
          danger={underFiveHours(row)}
          title={row.hours != null ? `${value || '—'} · ${row.hours}h` : value || undefined}
        />
      ),
    },
    {
      key: 'clockIn',
      header: 'Clock in',
      sortable: true,
      render: (value, row) => (
        <CellText danger={underFiveHours(row)} className="whitespace-nowrap" title={formatDateTime(value)}>
          {formatTime(value)}
        </CellText>
      ),
    },
    {
      key: 'clockOut',
      header: 'Clock out',
      sortable: true,
      render: (value, row) => {
        const danger = underFiveHours(row)
        if (!value) {
          return (
            <span className={cn('text-sm font-medium', danger ? 'text-white' : 'text-warning-dark')}>
              Open
            </span>
          )
        }
        return (
          <CellText danger={danger} className="whitespace-nowrap" title={formatDateTime(value)}>
            {formatTime(value)}
          </CellText>
        )
      },
    },
    {
      key: 'hours',
      header: 'Hours',
      sortable: true,
      render: (value, row) => {
        const code = row.code || (value != null ? 'P' : null)
        const danger = underFiveHours(row)
        return (
          <div className="flex items-center gap-2">
            <CodeMark
              code={code}
              danger={danger}
              title={value != null ? `${value}h${danger ? ' (under 5h)' : ''}` : undefined}
            />
            {value != null ? (
              <CellText danger={danger} className="whitespace-nowrap font-medium">
                {value}h
              </CellText>
            ) : null}
          </div>
        )
      },
    },
  ]

  return (
    <Table
      caption="Attendance time records"
      sortable
      rowKey="id"
      rows={punches}
      columns={columns}
      rowClassName={(row) => (
        underFiveHours(row) ? 'bg-danger text-white' : undefined
      )}
      empty={<p className="px-6 py-8 text-sm text-muted">{emptyText}</p>}
    />
  )
}
