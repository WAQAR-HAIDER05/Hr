import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { Portal } from '../../utils/Portal'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useScrollLock } from '../../hooks/useScrollLock'
import { cn } from '../../utils/cn'

export function CommandPalette({
  open,
  onOpenChange,
  commands = [],
  placeholder = 'Search commands',
  enableShortcut = false,
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [previousOpen, setPreviousOpen] = useState(open)
  const panelRef = useRef(null)

  if (open !== previousOpen) {
    setPreviousOpen(open)
    setQuery('')
    setActiveIndex(0)
  }

  useScrollLock(open)
  useFocusTrap(open, panelRef)

  useEffect(() => {
    if (!enableShortcut) return undefined
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        onOpenChange?.(!open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enableShortcut, onOpenChange, open])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') onOpenChange?.(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onOpenChange])

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return commands
    return commands.filter((command) =>
      `${command.label} ${command.group ?? ''} ${command.hint ?? ''}`.toLowerCase().includes(needle),
    )
  }, [commands, query])

  if (!open) return null

  const choose = (command) => {
    command.onSelect?.()
    onOpenChange?.(false)
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-[var(--ds-z-command)] flex items-start justify-center px-4 pt-[12vh]">
        <button type="button" aria-label="Close command palette" className="absolute inset-0 bg-overlay" onClick={() => onOpenChange?.(false)} />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          tabIndex={-1}
          className="relative z-[1] w-full max-w-xl overflow-hidden rounded-xl border border-border bg-background shadow-xl outline-none"
        >
          <div className="flex items-center gap-2 border-b border-border px-3">
            <Search className="size-4 text-muted" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              placeholder={placeholder}
              className="h-12 w-full bg-transparent text-sm text-foreground outline-none placeholder:text-disabled"
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActiveIndex((index) => Math.min(index + 1, Math.max(results.length - 1, 0)))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActiveIndex((index) => Math.max(index - 1, 0))
                } else if (event.key === 'Enter' && results[activeIndex]) {
                  event.preventDefault()
                  choose(results[activeIndex])
                }
              }}
            />
          </div>
          <ul className="max-h-80 overflow-y-auto p-2" role="listbox">
            {results.length === 0 ? (
              <li className="px-3 py-8 text-center text-sm text-muted">No matching commands</li>
            ) : (
              results.map((command, index) => {
                const Icon = command.icon
                return (
                  <li key={command.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left',
                        index === activeIndex ? 'bg-primary-light text-primary-dark' : 'text-foreground hover:bg-surface',
                      )}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => choose(command)}
                    >
                      {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{command.label}</span>
                        {command.hint ? <span className="block truncate text-xs text-muted">{command.hint}</span> : null}
                      </span>
                      {command.group ? <span className="text-xs text-muted">{command.group}</span> : null}
                    </button>
                  </li>
                )
              })
            )}
          </ul>
        </div>
      </div>
    </Portal>
  )
}
