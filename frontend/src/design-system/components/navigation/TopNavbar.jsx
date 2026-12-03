import { Bell, Menu, Search } from 'lucide-react'
import { IconButton } from '../buttons/Button'

export function TopNavbar({
  title = 'Dashboard',
  subtitle,
  onMenu,
  showSearch = true,
  searchValue,
  onSearchChange,
  actions,
  user = { name: 'Amina Rahman', role: 'Administrator' },
  className,
}) {
  return (
    <header className={`flex h-navbar items-center gap-3 border-b border-border bg-background px-3 sm:px-4 ${className ?? ''}`}>
      {onMenu ? <IconButton label="Open navigation" icon={Menu} variant="ghost" onClick={onMenu} /> : null}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        {subtitle ? <p className="truncate text-xs text-muted">{subtitle}</p> : null}
      </div>
      <div className="ml-auto flex min-w-0 items-center gap-2">
        {showSearch ? (
          <label className="relative hidden min-w-0 md:block md:w-64 lg:w-80">
            <span className="sr-only">Search</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={searchValue}
              onChange={(event) => onSearchChange?.(event.target.value)}
              placeholder="Search records"
              className="h-control-sm w-full rounded-lg border border-border bg-surface pr-3 pl-9 text-sm text-foreground placeholder:text-disabled focus-visible:border-primary focus-visible:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
            />
          </label>
        ) : null}
        {actions}
        <IconButton label="Notifications" icon={Bell} variant="ghost" />
        <span className="hidden items-center gap-2 sm:flex">
          <span className="flex size-8 items-center justify-center rounded-full bg-accent-light text-xs font-semibold text-accent-dark">
            {user.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
          </span>
          <span className="hidden lg:block">
            <span className="block text-sm font-medium leading-4 text-foreground">{user.name}</span>
            <span className="block text-xs text-muted">{user.role}</span>
          </span>
        </span>
      </div>
    </header>
  )
}
