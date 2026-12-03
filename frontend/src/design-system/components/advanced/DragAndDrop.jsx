import { useState } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { IconButton } from '../buttons/Button'
import { cn } from '../../utils/cn'

export function DragAndDrop({ items = [], onReorder, getId = (item) => item.id, renderItem }) {
  const [dragId, setDragId] = useState(null)
  const [overId, setOverId] = useState(null)

  const move = (fromId, toId) => {
    if (!fromId || !toId || fromId === toId) return
    const next = [...items]
    const from = next.findIndex((item) => getId(item) === fromId)
    const to = next.findIndex((item) => getId(item) === toId)
    if (from < 0 || to < 0) return
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onReorder?.(next)
  }

  const moveBy = (index, direction) => {
    const target = index + direction
    if (target < 0 || target >= items.length) return
    move(getId(items[index]), getId(items[target]))
  }

  return (
    <ul className="flex flex-col gap-2">
      {items.map((item, index) => {
        const id = getId(item)
        return (
          <li
            key={id}
            draggable
            onDragStart={() => setDragId(id)}
            onDragOver={(event) => {
              event.preventDefault()
              setOverId(id)
            }}
            onDrop={(event) => {
              event.preventDefault()
              move(dragId, id)
              setDragId(null)
              setOverId(null)
            }}
            onDragEnd={() => {
              setDragId(null)
              setOverId(null)
            }}
            className={cn(
              'flex items-center gap-2 rounded-lg border border-border bg-background px-2 py-2 shadow-xs',
              overId === id && dragId !== id && 'border-primary bg-primary-light',
              dragId === id && 'opacity-60',
            )}
          >
            <span className="cursor-grab px-1 text-muted" aria-hidden="true">
              <GripVertical className="size-4" />
            </span>
            <div className="min-w-0 flex-1 text-sm text-foreground">{renderItem ? renderItem(item) : item.label}</div>
            <IconButton label={`Move ${item.label ?? 'item'} up`} icon={ArrowUp} variant="ghost" size="sm" disabled={index === 0} onClick={() => moveBy(index, -1)} />
            <IconButton label={`Move ${item.label ?? 'item'} down`} icon={ArrowDown} variant="ghost" size="sm" disabled={index === items.length - 1} onClick={() => moveBy(index, 1)} />
          </li>
        )
      })}
    </ul>
  )
}
