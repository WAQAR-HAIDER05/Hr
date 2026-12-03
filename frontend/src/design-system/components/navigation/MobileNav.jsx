import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { defaultNavItems } from './Sidebar'
import { IconButton } from '../buttons/Button'
import { useScrollLock } from '../../hooks/useScrollLock'
import { cn } from '../../utils/cn'

export function MobileNav({
  items = defaultNavItems,
  activeId,
  onSelect,
  title = 'New HR',
  contained = false,
  children,
}) {
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState(activeId ?? items[0]?.id)
  const selected = activeId ?? current

  useScrollLock(open && !contained)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  const choose = (id) => {
    if (activeId === undefined) setCurrent(id)
    onSelect?.(id)
    setOpen(false)
  }

  return (
    <div className={cn(contained && 'relative h-full min-h-[28rem] overflow-hidden bg-surface')}>
      <header
        className={cn(
          'flex h-navbar items-center gap-2 border-b border-border bg-background px-3',
          contained ? 'absolute inset-x-0 top-0 z-[var(--ds-z-sticky)]' : 'sticky top-0 z-[var(--ds-z-sticky)]',
        )}
      >
        <IconButton label="Open menu" icon={Menu} variant="ghost" onClick={() => setOpen(true)} />
        <span className="text-sm font-semibold text-foreground">{title}</span>
      </header>
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          className={cn('bg-overlay', contained ? 'absolute inset-0 z-[var(--ds-z-overlay)]' : 'fixed inset-0 z-[var(--ds-z-overlay)]')}
          onClick={() => setOpen(false)}
        />
      ) : null}
      <aside
        className={cn(
          'flex w-72 flex-col bg-background shadow-lg transition-transform duration-150 ease-standard',
          contained ? 'absolute inset-y-0 left-0 z-[var(--ds-z-modal)]' : 'fixed inset-y-0 left-0 z-[var(--ds-z-modal)]',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-hidden={!open}
        inert={open ? undefined : true}
      >
        <div className="flex h-navbar items-center justify-between border-b border-border px-4">
          <span className="text-sm font-semibold">{title}</span>
          <IconButton label="Close menu" icon={X} variant="ghost" size="sm" onClick={() => setOpen(false)} />
        </div>
        <nav className="flex flex-col gap-1 p-3" aria-label="Mobile">
          {items.map((item) => {
            const Icon = item.icon
            const active = item.id === selected
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => choose(item.id)}
                className={cn(
                  'flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium',
                  active ? 'bg-primary-light text-primary-dark' : 'text-foreground hover:bg-surface',
                )}
              >
                {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
                {item.label}
              </button>
            )
          })}
        </nav>
      </aside>
      <div className={cn(contained && 'h-full overflow-auto pt-navbar')}>{children}</div>
    </div>
  )
}
