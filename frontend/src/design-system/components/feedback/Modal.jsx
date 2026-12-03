import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'
import { Portal } from '../../utils/Portal'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useScrollLock } from '../../hooks/useScrollLock'
import { cn } from '../../utils/cn'
import { IconButton } from '../buttons/Button'

const sizes = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnOverlay = true,
}) {
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useRef(null)

  useScrollLock(open)
  useFocusTrap(open, panelRef)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <Portal>
      <div className="fixed inset-0 z-[var(--ds-z-modal)] flex items-end justify-center p-4 sm:items-center">
        <button
          type="button"
          aria-label="Close dialog"
          className="absolute inset-0 animate-overlay-in bg-overlay"
          onClick={() => {
            if (closeOnOverlay) onClose?.()
          }}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-describedby={description ? descriptionId : undefined}
          tabIndex={-1}
          className={cn(
            'relative z-[1] flex max-h-[min(90vh,40rem)] w-full flex-col rounded-xl border border-border bg-background shadow-xl outline-none',
            sizes[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5">
            <div>
              {title ? (
                <h2 id={titleId} className="text-lg font-semibold text-foreground">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p id={descriptionId} className="mt-1 text-sm leading-6 text-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <IconButton label="Close" icon={X} variant="ghost" size="sm" onClick={onClose} />
          </div>
          <div className="overflow-y-auto px-5 py-4 text-sm leading-6 text-foreground">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-4">{footer}</div> : null}
        </div>
      </div>
    </Portal>
  )
}
