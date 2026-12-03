import { useMemo, useState } from 'react'
import { SearchInput } from '../forms/TextInputs'
import { cn } from '../../utils/cn'
import { EmptyState } from '../data-display/EmptyState'

export function SearchableList({
  items = [],
  placeholder = 'Search the list',
  onSelect,
  emptyTitle = 'No matches',
  emptyDescription = 'Try a different name or keyword.',
}) {
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState(null)

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return items
    return items.filter((item) =>
      `${item.title} ${item.description ?? ''} ${item.meta ?? ''}`.toLowerCase().includes(needle),
    )
  }, [items, query])

  return (
    <div>
      <SearchInput value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} label="Search" />
      {visible.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <ul className="mt-3 overflow-hidden rounded-xl border border-border">
          {visible.map((item) => {
            const selected = item.id === selectedId
            return (
              <li key={item.id} className="border-b border-border last:border-b-0">
                <button
                  type="button"
                  className={cn(
                    'flex w-full items-start gap-3 px-4 py-3 text-left',
                    selected ? 'bg-primary-light' : 'bg-background hover:bg-surface',
                  )}
                  onClick={() => {
                    setSelectedId(item.id)
                    onSelect?.(item)
                  }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-foreground">{item.title}</span>
                    {item.description ? <span className="mt-0.5 block text-sm text-muted">{item.description}</span> : null}
                  </span>
                  {item.meta ? <span className="shrink-0 text-xs text-muted">{item.meta}</span> : null}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
