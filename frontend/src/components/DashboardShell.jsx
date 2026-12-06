/**
 * Shared dashboard chrome (sidebar + top bar) for every signed-in role.
 * Attendance dashboard is company-admin only.
 */
import { Building2, CalendarCheck, CalendarDays, ClipboardCheck, Clock3, History, LayoutDashboard, Shield, Tags, Users } from 'lucide-react'
import { AppShell, Button, Sidebar } from '../design-system'
import { useAuth } from '../lib/auth'
import { navigate } from '../lib/nav'

const ROLE_LABELS = {
  super_admin: 'Super admin',
  company: 'Company',
  employee: 'Employee',
  hod: 'HOD',
  hr: 'HR manager',
  finance: 'Finance manager',
}

/** Sidebar links per role. */
const NAV = {
  super_admin: [{ id: '/admin', label: 'Companies', icon: Building2, group: 'Super admin' }],
  company: [
    {
      id: 'nav-users',
      label: 'User management',
      icon: Users,
      group: 'Company',
      children: [
        { id: '/company', label: 'Add User', icon: Users },
        { id: '/company/roles', label: 'Roles', icon: Tags },
        { id: '/company/users', label: 'Assign roles', icon: Shield },
      ],
    },
    {
      id: 'nav-attendance-leave',
      label: 'Attendance & leave',
      icon: CalendarDays,
      group: 'Company',
      children: [
        { id: '/company/attendance/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: '/company/attendance', label: 'Attendance', icon: CalendarDays },
        { id: '/company/policy', label: 'OT & leave policy', icon: Clock3 },
        { id: '/company/leave-history', label: 'Leave history', icon: History },
      ],
    },
  ],
  employee: [
    { id: '/me', label: 'My attendance', icon: CalendarCheck, group: 'Employee' },
    { id: '/me/leave', label: 'Request leave', icon: ClipboardCheck, group: 'Employee' },
    { id: '/me/overtime', label: 'My overtime', icon: Clock3, group: 'Employee' },
    { id: '/me/approvals', label: 'Leave approvals', icon: ClipboardCheck, group: 'Employee' },
  ],
  hod: [
    { id: '/hod', label: 'Approvals', icon: ClipboardCheck, group: 'HOD' },
    { id: '/hod/history', label: 'History', icon: History, group: 'HOD' },
  ],
  hr: [
    { id: '/hr', label: 'Leave approvals', icon: ClipboardCheck, group: 'HR' },
    { id: '/hr/history', label: 'History', icon: History, group: 'HR' },
  ],
  finance: [
    { id: '/finance', label: 'Leave approvals', icon: ClipboardCheck, group: 'Finance' },
    { id: '/finance/history', label: 'History', icon: History, group: 'Finance' },
  ],
}

export function DashboardShell({ title, children }) {
  const { user, logout } = useAuth()
  const items = NAV[user.role] ?? []

  return (
    <AppShell
      sidebar={(
        <Sidebar
          className="sticky top-0 h-screen"
          title="New HR"
          items={items}
          activeId={window.location.pathname}
          onSelect={(id) => navigate(id)}
        />
      )}
      navbar={(
        <header className="flex h-navbar items-center gap-3 border-b border-border bg-background px-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{title}</p>
            {user.company?.name ? <p className="truncate text-xs text-muted">{user.company.name}</p> : null}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={logout}>Log out</Button>
            <span className="hidden items-center gap-2 sm:flex">
              <span className="flex size-8 items-center justify-center rounded-full bg-accent-light text-xs font-semibold text-accent-dark">
                {user.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}
              </span>
              <span className="hidden lg:block">
                <span className="block text-sm font-medium leading-4 text-foreground">{user.name}</span>
                <span className="block text-xs text-muted">{user.roleLabel || ROLE_LABELS[user.role] || user.role}</span>
              </span>
            </span>
          </div>
        </header>
      )}
    >
      {children}
    </AppShell>
  )
}
