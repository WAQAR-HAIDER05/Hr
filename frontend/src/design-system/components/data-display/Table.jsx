import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { cn } from '../../utils/cn'
import { EmptyState } from './EmptyState'

function compare(a, b) {
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
}

export function Table({
  columns = [],
  rows = [],
  rowKey = 'id',
  sortable = false,
  caption,
  empty,
  className,
  rowClassName,
}) {
  const [sort, setSort] = useState(null)

  const sortedRows = useMemo(() => {
    if (!sortable || !sort) return rows
    const column = columns.find((item) => item.key === sort.key)
    const next = [...rows]
    next.sort((left, right) => {
      const a = column?.sortValue ? column.sortValue(left) : left[sort.key]
      const b = column?.sortValue ? column.sortValue(right) : right[sort.key]
      const result = compare(a, b)
      return sort.direction === 'asc' ? result : -result
    })
    return next
  }, [columns, rows, sort, sortable])

  const toggleSort = (key) => {
    setSort((current) => {
      if (!current || current.key !== key) return { key, direction: 'asc' }
      if (current.direction === 'asc') return { key, direction: 'desc' }
      return null
    })
  }

  return (
    <div className={cn('overflow-x-auto rounded-xl border border-border bg-background', className)}>
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-surface text-xs tracking-wide text-muted uppercase">
          <tr>
            {columns.map((column) => {
              const canSort = sortable && column.sortable !== false
              const active = sort?.key === column.key
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : canSort ? 'none' : undefined}
                  className={cn('px-4 py-3 font-medium', column.align === 'right' && 'text-right')}
                >
                  {canSort ? (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 uppercase hover:text-foreground"
                      onClick={() => toggleSort(column.key)}
                    >
                      {column.header}
                      {active ? (
                        sort.direction === 'asc' ? (
                          <ArrowUp className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ArrowDown className="size-3.5" aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown className="size-3.5 opacity-60" aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {sortedRows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>
                {empty ?? <EmptyState title="No records" description="Try another filter or add a record." />}
              </td>
            </tr>
          ) : (
            sortedRows.map((row) => {
              const extraRowClass = typeof rowClassName === 'function' ? rowClassName(row) : rowClassName
              return (
                <tr
                  key={row[rowKey]}
                  className={cn(
                    'border-t border-border',
                    extraRowClass || 'text-foreground hover:bg-surface/80',
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn('px-4 py-3', column.align === 'right' && 'text-right')}
                    >
                      {column.render ? column.render(row[column.key], row) : row[column.key]}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
