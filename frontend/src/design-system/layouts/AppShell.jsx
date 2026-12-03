import { cn } from '../utils/cn'

export function AppShell({ sidebar, navbar, children, className }) {
  return (
    <div className={cn('flex min-h-screen bg-surface text-foreground', className)}>
      {sidebar}
      <div className="flex min-w-0 flex-1 flex-col">
        {navbar}
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  )
}
