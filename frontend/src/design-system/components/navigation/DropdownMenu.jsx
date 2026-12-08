import { useEffect, useId, useRef, useState } from 'react'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn } from '../../utils/cn'
import { menuClass, scrollableMenuClass } from '../../utils/styles'

export function DropdownMenu({ trigger, items = [], align = 'right', className }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const menuId = useId()

  useClickOutside(ref, () => setOpen(false), open)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <div className={cn('relative inline-flex', className)} ref={ref}>
      <span
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
      >
        {trigger}
      </span>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className={cn(
            menuClass,
            scrollableMenuClass,
            'absolute top-full mt-2 w-52',
            align === 'left' ? 'left-0' : 'right-0',
          )}
        >
          {items.map((item, index) => {
            if (item.type === 'separator') {
              return <div key={`separator-${index}`} role="separator" className="my-1 h-px bg-border" />
            }
            const Icon = item.icon
            return (
              <button
                key={item.id ?? item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm disabled:cursor-not-allowed disabled:text-disabled',
                  item.tone === 'danger'
                    ? 'text-danger hover:bg-danger-light'
                    : 'text-foreground hover:bg-surface',
                )}
                onClick={() => {
                  item.onSelect?.()
                  setOpen(false)
                }}
              >
                {Icon ? <Icon className="size-4" aria-hidden="true" /> : null}
                {item.label}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
