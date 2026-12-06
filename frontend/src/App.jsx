/**
 * App router: maps auth role + path to the correct page.
 * Attendance dashboard is company-admin only.
 */
import { useEffect, useState } from 'react'
import { ToastProvider } from './design-system'
import { AuthProvider, useAuth } from './lib/auth'
import { navigate } from './lib/nav'
import LoginPage from './pages/login/LoginPage.jsx'
import AdminPage from './pages/admin/AdminPage.jsx'
import CompanyPage from './pages/company/CompanyPage.jsx'
import AttendancePage from './pages/company/AttendancePage.jsx'
import PolicyPage from './pages/company/PolicyPage.jsx'
import UsersPage from './pages/company/UsersPage.jsx'
import RolesPage from './pages/company/RolesPage.jsx'
import LeaveHistoryPage from './pages/company/LeaveHistoryPage.jsx'
import EmployeePage from './pages/employee/EmployeePage.jsx'
import LeaveRequestPage from './pages/employee/LeaveRequestPage.jsx'
import OvertimeRequestPage from './pages/employee/OvertimeRequestPage.jsx'
import LeaveApprovalsPage from './pages/LeaveApprovalsPage.jsx'
import AttendanceDashboardPage from './pages/AttendanceDashboardPage.jsx'
import DesignSystemPage from './pages/design-system/index.jsx'

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface text-sm text-muted">
      Loading…
    </div>
  )
}

/** Paths company admins are allowed to stay on. */
function companyPathAllowed(path) {
  return path === '/company'
    || path === '/company/attendance'
    || path === '/company/attendance/dashboard'
    || path === '/company/policy'
    || path === '/company/users'
    || path === '/company/roles'
    || path === '/company/leave-history'
}

/** Paths employees may open. */
function employeePathAllowed(path) {
  return path === '/me'
    || path === '/me/leave'
    || path === '/me/overtime'
    || path === '/me/approvals'
    || path === '/me/approvals/history'
}

/** Approver home + history paths (no attendance dashboard). */
function approverPathAllowed(role, path) {
  if (role === 'hod') {
    return path === '/hod' || path === '/hod/history'
  }
  if (role === 'hr') {
    return path === '/hr' || path === '/hr/history'
  }
  if (role === 'finance') {
    return path === '/finance' || path === '/finance/history'
  }
  return false
}

/**
 * Returns a redirect path when the current path is not allowed for this user.
 * Returns null when the user may stay on `path`.
 */
function destination(user, path) {
  if (!user) return path === '/login' ? null : '/login'
  if (user.role === 'super_admin') return path === '/admin' ? null : '/admin'
  if (user.role === 'company') return companyPathAllowed(path) ? null : '/company'
  if (user.role === 'employee') return employeePathAllowed(path) ? null : '/me'
  if (user.role === 'hod' || user.role === 'hr' || user.role === 'finance') {
    return approverPathAllowed(user.role, path) ? null : `/${user.role === 'hod' ? 'hod' : user.role}`
  }
  return '/login'
}

function Router() {
  const { user, ready } = useAuth()
  const [path, setPath] = useState(() => window.location.pathname)

  useEffect(() => {
    const sync = () => setPath(window.location.pathname)
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const isDesign = path === '/design-system' || path.startsWith('/design-system/')

  useEffect(() => {
    if (!ready || isDesign) return
    const target = destination(user, path)
    if (target) navigate(target)
  }, [ready, user, path, isDesign])

  if (isDesign) return <DesignSystemPage />
  if (!ready) return <LoadingScreen />
  if (!user) return <LoginPage />
  if (user.role === 'super_admin') return <AdminPage />
  if (user.role === 'company') {
    if (path === '/company/attendance/dashboard') return <AttendanceDashboardPage />
    if (path === '/company/attendance') return <AttendancePage />
    if (path === '/company/policy') return <PolicyPage />
    if (path === '/company/users') return <UsersPage />
    if (path === '/company/roles') return <RolesPage />
    if (path === '/company/leave-history') return <LeaveHistoryPage />
    return <CompanyPage />
  }
  if (user.role === 'employee') {
    if (path === '/me/leave') return <LeaveRequestPage />
    if (path === '/me/overtime') return <OvertimeRequestPage />
    if (path === '/me/approvals' || path === '/me/approvals/history') {
      return <LeaveApprovalsPage initialTab={path.endsWith('/history') ? 'history' : 'queue'} />
    }
    return <EmployeePage />
  }
  if (user.role === 'hod' || user.role === 'hr' || user.role === 'finance') {
    const historyPath = path.endsWith('/history')
    return <LeaveApprovalsPage initialTab={historyPath ? 'history' : 'queue'} />
  }
  return <LoginPage />
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Router />
      </AuthProvider>
    </ToastProvider>
  )
}
