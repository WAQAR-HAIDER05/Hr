/**
 * Shared dashboard chrome (sidebar + top bar) for every signed-in role.
 * Extra Dashboard / Reports links appear when company admin grants them.
 */
import { useMemo } from 'react'
import { Bell, Building2, CalendarCheck, CalendarDays, ClipboardCheck, Clock3, FileBarChart, History, LayoutDashboard, Layers, Shield, Tags, Users } from 'lucide-react'
import { AppShell, Button, Sidebar } from '../design-system'
import { useAuth } from '../lib/auth'
import { canAccessDashboard, canAccessReports, dashboardPathFor, reportsPathFor } from '../lib/moduleAccess'
import { navigate } from '../lib/nav'
import { NotificationBell } from './NotificationBell'

const ROLE_LABELS = {
  super_admin: 'Super admin',
  company: 'Management',
  employee: 'Employee',
  hod: 'Department manager',
  hr: 'HR manager',
  finance: 'Finance manager',
}

/** Base sidebar links per role (module grants added below). */
const NAV = {
  super_admin: [{ id: '/admin', label: 'Companies', icon: Building2, group: 'Super admin' }],
  company: [
    {
      id: 'nav-users',
      label: 'User management',
      icon: Users,
      group: 'Company',
      children: [
        { id: '/company/people', label: 'Dashboard', icon: LayoutDashboard },
        { id: '/company', label: 'Add User', icon: Users },
        { id: '/company/roles', label: 'Roles', icon: Tags },
        { id: '/company/users', label: 'Assign roles', icon: Shield },
        { id: '/company/grades', label: 'Grades', icon: Layers },
        { id: '/company/departments', label: 'Departments & Sections', icon: Building2 },
        { id: '/company/notifications', label: 'HR Notifications', icon: Bell },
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
        { id: '/company/reports/attendance-leave', label: 'Attendance & leave reports', icon: FileBarChart },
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
    { id: '/hod/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'HOD' },
    { id: '/hod/reports', label: 'Department reports', icon: FileBarChart, group: 'HOD' },
  ],
  hr: [
    { id: '/hr', label: 'Leave approvals', icon: ClipboardCheck, group: 'HR' },
    { id: '/hr/history', label: 'History', icon: History, group: 'HR' },
    { id: '/hr/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'HR' },
    { id: '/hr/reports', label: 'Attendance & leave reports', icon: FileBarChart, group: 'HR' },
  ],
  finance: [
    { id: '/finance', label: 'Leave approvals', icon: ClipboardCheck, group: 'Finance' },
    { id: '/finance/history', label: 'History', icon: History, group: 'Finance' },
  ],
}

function navForUser(user) {
  const base = [...(NAV[user.role] || [])]
  const group = ROLE_LABELS[user.role] || 'App'
  const ids = new Set()

  function collectIds(items) {
    for (const item of items) {
      ids.add(item.id)
      if (item.children) collectIds(item.children)
    }
  }
  collectIds(base)

  const extras = []
  const dashPath = dashboardPathFor(user)
  if (canAccessDashboard(user) && dashPath && !ids.has(dashPath)) {
    extras.push({ id: dashPath, label: 'Dashboard', icon: LayoutDashboard, group })
  }
  const reportsPath = reportsPathFor(user)
  if (canAccessReports(user) && reportsPath && !ids.has(reportsPath)) {
    extras.push({ id: reportsPath, label: 'Attendance & leave reports', icon: FileBarChart, group })
  }

  return [...base, ...extras]
}

export function DashboardShell({ title, children }) {
  const { user, logout } = useAuth()
  const items = useMemo(() => navForUser(user), [user])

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
            {user.role === 'company' ? <NotificationBell /> : null}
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
