import { useState } from 'react'
import { ChevronDown, PanelLeftClose, PanelLeftOpen, LayoutDashboard, Users, Calendar, Folder, BarChart3, Settings } from 'lucide-react'
import { Button, IconButton } from '../buttons/Button'
import { useControllableState } from '../../hooks/useControllableState'
import { cn } from '../../utils/cn'

export const defaultNavItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Workspace' },
  { id: 'people', label: 'People', icon: Users, group: 'Workspace' },
  { id: 'calendar', label: 'Calendar', icon: Calendar, group: 'Workspace' },
  { id: 'files', label: 'Files', icon: Folder, group: 'Workspace' },
  { id: 'reports', label: 'Reports', icon: BarChart3, group: 'Insights' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Insights' },
]

function itemIsActive(item, activeId) {
  if (!activeId) return false
  if (item.id === activeId) return true
  return (item.children || []).some((child) => child.id === activeId)
}

function sectionHasActiveChild(item, activeId) {
  return (item.children || []).some((child) => child.id === activeId)
}

export function Sidebar({
  items = defaultNavItems,
  activeId,
  onSelect,
  collapsed,
  defaultCollapsed = false,
  onCollapsedChange,
  title = 'New HR',
  className,
}) {
  const [isCollapsed, setCollapsed] = useControllableState({
    value: collapsed,
    defaultValue: defaultCollapsed,
    onChange: onCollapsedChange,
  })
  // undefined = follow active child, true/false = user override
  const [openSections, setOpenSections] = useState({})
  const [prevActiveId, setPrevActiveId] = useState(activeId)

  // When the route changes into a section, re-open that section
  if (activeId !== prevActiveId) {
    setPrevActiveId(activeId)
    const next = { ...openSections }
    let changed = false
    for (const item of items) {
      if (item.children?.length && sectionHasActiveChild(item, activeId) && openSections[item.id] === false) {
        delete next[item.id]
        changed = true
      }
    }
    if (changed) setOpenSections(next)
  }

  const groups = []
  items.forEach((item) => {
    const name = item.group ?? 'Menu'
    const existing = groups.find((group) => group.name === name)
    if (existing) existing.items.push(item)
    else groups.push({ name, items: [item] })
  })

  function isSectionOpen(item) {
    if (openSections[item.id] === false) return false
    if (openSections[item.id] === true) return true
    return sectionHasActiveChild(item, activeId)
  }

  function toggleSection(item) {
    const currentlyOpen = isSectionOpen(item)
    setOpenSections((current) => ({
      ...current,
      [item.id]: !currentlyOpen,
    }))
  }

  function renderLeaf(item, { nested = false } = {}) {
    const Icon = item.icon
    const active = item.id === activeId
    return (
      <button
        type="button"
        title={isCollapsed ? item.label : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={() => onSelect?.(item.id)}
        className={cn(
          'flex h-10 w-full items-center rounded-lg text-sm font-medium transition-colors',
          isCollapsed ? 'justify-center' : 'gap-3 px-3',
          nested && !isCollapsed && 'pl-9',
          active
            ? 'bg-primary-light text-primary-dark'
            : 'text-muted hover:bg-surface hover:text-foreground',
        )}
      >
        {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
        {isCollapsed ? <span className="sr-only">{item.label}</span> : <span className="truncate">{item.label}</span>}
        {!isCollapsed && item.badge ? (
          <span className="ml-auto rounded-full bg-accent-light px-2 py-0.5 text-[11px] font-medium text-accent-dark">
            {item.badge}
          </span>
        ) : null}
      </button>
    )
  }

  function renderItem(item) {
    const children = item.children || []
    if (children.length === 0) {
      return <li key={item.id}>{renderLeaf(item)}</li>
    }

    const Icon = item.icon
    const open = isSectionOpen(item)
    const sectionActive = itemIsActive(item, activeId)

    if (isCollapsed) {
      return (
        <li key={item.id} className="flex flex-col gap-1">
          <button
            type="button"
            title={item.label}
            onClick={() => onSelect?.(children[0]?.id)}
            className={cn(
              'flex h-10 w-full items-center justify-center rounded-lg text-sm font-medium transition-colors',
              sectionActive
                ? 'bg-primary-light text-primary-dark'
                : 'text-muted hover:bg-surface hover:text-foreground',
            )}
          >
            {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
            <span className="sr-only">{item.label}</span>
          </button>
        </li>
      )
    }

    return (
      <li key={item.id}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => toggleSection(item)}
          className={cn(
            'flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
            sectionActive
              ? 'text-primary-dark'
              : 'text-muted hover:bg-surface hover:text-foreground',
          )}
        >
          {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
          <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
          <ChevronDown
            className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
        {open ? (
          <ul className="mt-1 flex flex-col gap-1">
            {children.map((child) => (
              <li key={child.id}>{renderLeaf(child, { nested: true })}</li>
            ))}
          </ul>
        ) : null}
      </li>
    )
  }

  return (
    <aside
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-border bg-background transition-[width] duration-150 ease-standard',
        isCollapsed ? 'w-sidebar-collapsed' : 'w-sidebar',
        className,
      )}
    >
      <div className={cn('flex h-navbar items-center border-b border-border px-3', isCollapsed ? 'justify-center' : 'gap-3 px-4')}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
          HR
        </span>
        {isCollapsed ? null : (
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-foreground">{title}</span>
            <span className="block truncate text-xs text-muted">Workspace</span>
          </span>
        )}
      </div>
      <nav className="flex-1 overflow-y-auto px-2 py-3" aria-label="Sidebar">
        {groups.map((group) => (
          <div key={group.name} className="mb-4">
            {isCollapsed ? null : (
              <p className="px-2 pb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">{group.name}</p>
            )}
            <ul className="flex flex-col gap-1">
              {group.items.map((item) => renderItem(item))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-border p-2">
        {isCollapsed ? (
          <IconButton
            label="Expand sidebar"
            icon={PanelLeftOpen}
            variant="ghost"
            onClick={() => setCollapsed(false)}
          />
        ) : (
          <Button variant="ghost" fullWidth leadingIcon={PanelLeftClose} onClick={() => setCollapsed(true)}>
            Collapse
          </Button>
        )}
      </div>
    </aside>
  )
}
