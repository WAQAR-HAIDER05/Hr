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
  /** `sheet` = Excel-like grid cells with full borders */
  variant = 'default',
}) {
  const [sort, setSort] = useState(null)
  const sheet = variant === 'sheet'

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
    <div
      className={cn(
        'overflow-x-auto bg-background',
        sheet ? 'rounded-md border border-[#c5c9d0] shadow-xs' : 'rounded-xl border border-border',
        className,
      )}
    >
      <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className={cn(sheet ? 'bg-[#f3f4f6] text-xs font-semibold text-foreground' : 'bg-surface text-xs tracking-wide text-muted uppercase')}>
          <tr>
            {columns.map((column) => {
              const canSort = sortable && column.sortable !== false
              const active = sort?.key === column.key
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : canSort ? 'none' : undefined}
                  className={cn(
                    'font-medium',
                    sheet
                      ? 'border border-[#c5c9d0] px-3 py-2.5'
                      : 'border-b border-border px-4 py-3',
                    column.align === 'right' && 'text-right',
                    column.widthClass,
                  )}
                >
                  {canSort ? (
                    <button
                      type="button"
                      className={cn(
                        'inline-flex items-center gap-1.5 hover:text-foreground',
                        !sheet && 'uppercase',
                      )}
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
              <td
                colSpan={columns.length}
                className={sheet ? 'border border-[#c5c9d0]' : undefined}
              >
                {empty ?? <EmptyState title="No records" description="Try another filter or add a record." />}
              </td>
            </tr>
          ) : (
            sortedRows.map((row, rowIndex) => {
              const extraRowClass = typeof rowClassName === 'function' ? rowClassName(row) : rowClassName
              const trailingKeep = row.isDepartmentTotal && row.departmentMergeTrailing != null
                ? Math.max(0, Number(row.departmentMergeTrailing))
                : null
              const mergeCount = trailingKeep != null
                ? Math.max(1, columns.length - trailingKeep)
                : (row.isDepartmentTotal && row.departmentMergeAll ? columns.length : 0)
              const mergeLabel = row.department?.name || row.name || row.employeeName || ''

              return (
                <tr
                  key={row[rowKey]}
                  className={cn(
                    !sheet && 'border-t border-border',
                    extraRowClass || (sheet
                      ? 'bg-background text-foreground odd:bg-white even:bg-[#fafbfc] hover:bg-[#eef5ff]'
                      : 'text-foreground hover:bg-surface/80'),
                  )}
                >
                  {mergeCount > 0 ? (
                    <>
                      <td
                        colSpan={mergeCount}
                        className={cn(
                          'align-middle font-semibold text-primary',
                          sheet
                            ? 'border border-[#c5c9d0] px-3 py-2'
                            : 'border-t border-border px-4 py-3',
                        )}
                      >
                        {mergeLabel}
                      </td>
                      {columns.slice(mergeCount).map((column) => (
                        <td
                          key={column.key}
                          className={cn(
                            'align-middle',
                            sheet
                              ? 'border border-[#c5c9d0] px-3 py-2'
                              : 'border-t border-border px-4 py-3',
                            column.align === 'right' && 'text-right',
                            column.widthClass,
                          )}
                        >
                          {column.render ? column.render(row[column.key], row, rowIndex) : row[column.key]}
                        </td>
                      ))}
                    </>
                  ) : (
                    columns.map((column) => (
                      <td
                        key={column.key}
                        className={cn(
                          'align-middle',
                          sheet
                            ? 'border border-[#c5c9d0] px-3 py-2'
                            : 'border-t border-border px-4 py-3',
                          column.align === 'right' && 'text-right',
                          column.widthClass,
                        )}
                      >
                        {column.render ? column.render(row[column.key], row, rowIndex) : row[column.key]}
                      </td>
                    ))
                  )}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
