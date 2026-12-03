import { PanelLeftClose, PanelLeftOpen, LayoutDashboard, Users, Calendar, Folder, BarChart3, Settings } from 'lucide-react'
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

  const groups = []
  items.forEach((item) => {
    const name = item.group ?? 'Menu'
    const existing = groups.find((group) => group.name === name)
    if (existing) existing.items.push(item)
    else groups.push({ name, items: [item] })
  })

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
              {group.items.map((item) => {
                const Icon = item.icon
                const active = item.id === activeId
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      title={isCollapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => onSelect?.(item.id)}
                      className={cn(
                        'flex h-10 w-full items-center rounded-lg text-sm font-medium transition-colors',
                        isCollapsed ? 'justify-center' : 'gap-3 px-3',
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
                  </li>
                )
              })}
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
