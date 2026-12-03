import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../utils/cn'

export function Accordion({ items = [], type = 'single', defaultOpen, className }) {
  const [openIds, setOpenIds] = useState(() => {
    if (defaultOpen) return Array.isArray(defaultOpen) ? defaultOpen : [defaultOpen]
    return items[0] ? [items[0].id] : []
  })

  const toggle = (id) => {
    setOpenIds((current) => {
      const isOpen = current.includes(id)
      if (type === 'multiple') {
        return isOpen ? current.filter((item) => item !== id) : [...current, id]
      }
      return isOpen ? [] : [id]
    })
  }

  return (
    <div className={cn('divide-y divide-border rounded-xl border border-border bg-background', className)}>
      {items.map((item) => {
        const open = openIds.includes(item.id)
        const panelId = `accordion-${item.id}`
        return (
          <div key={item.id}>
            <h3>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-sm font-medium text-foreground hover:bg-surface"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
              >
                {item.title}
                <ChevronDown className={cn('size-4 text-muted transition-transform', open && 'rotate-180')} aria-hidden="true" />
              </button>
            </h3>
            {open ? (
              <div id={panelId} role="region" className="px-4 pb-4 text-sm leading-6 text-muted">
                {item.content}
              </div>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
