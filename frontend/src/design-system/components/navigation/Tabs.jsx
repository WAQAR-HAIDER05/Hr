import { useRef } from 'react'
import { useControllableState } from '../../hooks/useControllableState'
import { cn } from '../../utils/cn'

export function Tabs({ tabs = [], value, defaultValue, onChange, className }) {
  const [current, setCurrent] = useControllableState({
    value,
    defaultValue: defaultValue ?? tabs[0]?.id,
    onChange,
  })
  const listRef = useRef(null)
  const active = tabs.find((tab) => tab.id === current) ?? tabs[0]

  const onKeyDown = (event) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const index = tabs.findIndex((tab) => tab.id === current)
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = tabs.length - 1
    setCurrent(tabs[next].id)
    const buttons = listRef.current?.querySelectorAll('[role="tab"]')
    buttons?.[next]?.focus()
  }

  return (
    <div className={className}>
      <div
        ref={listRef}
        role="tablist"
        aria-orientation="horizontal"
        className="flex gap-1 overflow-x-auto border-b border-border"
        onKeyDown={onKeyDown}
      >
        {tabs.map((tab) => {
          const selected = tab.id === active?.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setCurrent(tab.id)}
              className={cn(
                'shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                selected
                  ? 'border-primary text-primary-dark'
                  : 'border-transparent text-muted hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
      {active ? (
        <div
          role="tabpanel"
          id={`panel-${active.id}`}
          aria-labelledby={`tab-${active.id}`}
          className="pt-4 text-sm leading-6 text-foreground"
        >
          {active.content}
        </div>
      ) : null}
    </div>
  )
}
