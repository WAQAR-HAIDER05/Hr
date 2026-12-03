import { useEffect, useId, useRef, useState } from 'react'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn } from '../../utils/cn'
import { menuClass } from '../../utils/styles'

export function Popover({ trigger, title, children, align = 'left', className }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const panelId = useId()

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
      <span onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls={panelId}>
        {trigger}
      </span>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          className={cn(menuClass, 'absolute top-full z-[var(--ds-z-dropdown)] mt-2 w-72 p-4', align === 'right' ? 'right-0' : 'left-0')}
        >
          {title ? <p className="text-sm font-semibold text-foreground">{title}</p> : null}
          <div className={cn('text-sm leading-6 text-muted', title && 'mt-1')}>{children}</div>
        </div>
      ) : null}
    </div>
  )
}
