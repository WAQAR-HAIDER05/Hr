const seriesColors = [
  'var(--color-primary)',
  'var(--color-secondary)',
  'var(--color-accent)',
  'var(--color-primary-dark)',
  'var(--color-secondary-dark)',
]

function DataTable({ title, data, valueLabel = 'Value' }) {
  return (
    <table className="sr-only">
      <caption>{title}</caption>
      <thead>
        <tr>
          <th>Label</th>
          <th>{valueLabel}</th>
        </tr>
      </thead>
      <tbody>
        {data.map((item) => (
          <tr key={item.label}>
            <td>{item.label}</td>
            <td>{item.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function BarChart({ data = [], title = 'Bar chart', height = 180 }) {
  const max = Math.max(...data.map((item) => item.value), 1)
  return (
    <figure>
      <div className="flex items-end gap-3" style={{ height }}>
        {data.map((item, index) => (
          <div key={item.label} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-2">
            <div
              className="w-full rounded-md"
              style={{
                height: `${Math.max((item.value / max) * 100, 4)}%`,
                backgroundColor: item.color ?? seriesColors[index % seriesColors.length],
              }}
            />
            <span className="truncate text-center text-xs text-muted">{item.label}</span>
          </div>
        ))}
      </div>
      <DataTable title={title} data={data} />
    </figure>
  )
}

export function LineChart({ data = [], title = 'Line chart' }) {
  const max = Math.max(...data.map((item) => item.value), 1)
  const min = Math.min(...data.map((item) => item.value), 0)
  const span = max - min || 1
  const points = data
    .map((item, index) => {
      const x = data.length === 1 ? 0 : (index / (data.length - 1)) * 100
      const y = 36 - ((item.value - min) / span) * 30
      return `${x},${y}`
    })
    .join(' ')

  return (
    <figure>
      <svg viewBox="0 0 100 48" className="h-44 w-full" role="img" aria-label={title}>
        <polyline fill="none" stroke="var(--color-primary)" strokeWidth="1.75" points={points} strokeLinejoin="round" strokeLinecap="round" />
        {data.map((item, index) => {
          const x = data.length === 1 ? 0 : (index / (data.length - 1)) * 100
          const y = 36 - ((item.value - min) / span) * 30
          return <circle key={item.label} cx={x} cy={y} r="1.4" fill="var(--color-primary)" />
        })}
      </svg>
      <div className="mt-2 flex justify-between gap-2 text-xs text-muted">
        {data.map((item) => (
          <span key={item.label} className="truncate">
            {item.label}
          </span>
        ))}
      </div>
      <DataTable title={title} data={data} />
    </figure>
  )
}

export function DonutChart({ data = [], title = 'Donut chart' }) {
  const total = data.reduce((sum, item) => sum + item.value, 0) || 1
  const radius = 16
  const circumference = 2 * Math.PI * radius
  const segments = data.map((item, index) => {
    const length = (item.value / total) * circumference
    const offset = data
      .slice(0, index)
      .reduce((sum, previous) => sum + (previous.value / total) * circumference, 0)
    return {
      key: item.label,
      dash: `${length} ${circumference - length}`,
      offset,
      color: item.color ?? seriesColors[index % seriesColors.length],
    }
  })

  return (
    <figure className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 42 42" className="size-36" role="img" aria-label={title}>
        <circle cx="21" cy="21" r={radius} fill="none" stroke="var(--color-surface)" strokeWidth="6" />
        {segments.map((segment) => (
          <circle
            key={segment.key}
            cx="21"
            cy="21"
            r={radius}
            fill="none"
            stroke={segment.color}
            strokeWidth="6"
            strokeDasharray={segment.dash}
            strokeDashoffset={-segment.offset}
            transform="rotate(-90 21 21)"
          />
        ))}
      </svg>
      <ul className="flex flex-col gap-2 text-sm">
        {data.map((item, index) => (
          <li key={item.label} className="flex items-center gap-2">
            <span
              className="size-2.5 rounded-full"
              style={{ backgroundColor: item.color ?? seriesColors[index % seriesColors.length] }}
            />
            <span className="text-foreground">{item.label}</span>
            <span className="text-muted">{item.value}</span>
          </li>
        ))}
      </ul>
      <DataTable title={title} data={data} />
    </figure>
  )
}
