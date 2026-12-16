/**
 * App router: maps auth role + path to the correct page.
 * Dashboard/reports also honor company-admin grants on the user.
 */
import { useEffect, useState } from 'react'
import { ToastProvider } from './design-system'
import { AuthProvider, useAuth } from './lib/auth'
import { canAccessDashboard, canAccessReports } from './lib/moduleAccess'
import { navigate } from './lib/nav'
import LoginPage from './pages/login/LoginPage.jsx'
import AdminPage from './pages/admin/AdminPage.jsx'
import CompanyPage from './pages/company/CompanyPage.jsx'
import AttendancePage from './pages/company/AttendancePage.jsx'
import PolicyPage from './pages/company/PolicyPage.jsx'
import UsersPage from './pages/company/UsersPage.jsx'
import RolesPage from './pages/company/RolesPage.jsx'
import HrPeopleDashboardPage from './pages/company/HrPeopleDashboardPage.jsx'
import HrNotificationsPage from './pages/company/HrNotificationsPage.jsx'
import DepartmentsSectionsPage from './pages/company/DepartmentsSectionsPage.jsx'
import GradesPage from './pages/company/GradesPage.jsx'
import LeaveHistoryPage from './pages/company/LeaveHistoryPage.jsx'
import AttendanceLeaveReportsPage from './pages/company/AttendanceLeaveReportsPage.jsx'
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
    || path === '/company/people'
    || path === '/company/notifications'
    || path === '/company/departments'
    || path === '/company/grades'
    || path === '/company/attendance'
    || path === '/company/attendance/dashboard'
    || path === '/company/policy'
    || path === '/company/users'
    || path === '/company/roles'
    || path === '/company/leave-history'
    || path === '/company/reports/attendance-leave'
}

function employeePathAllowed(user, path) {
  if (path === '/me'
    || path === '/me/leave'
    || path === '/me/overtime'
    || path === '/me/approvals'
    || path === '/me/approvals/history') {
    return true
  }
  if (path === '/me/reports') return canAccessReports(user)
  if (path === '/me/dashboard') return canAccessDashboard(user)
  return false
}

function approverPathAllowed(user, path) {
  const role = user.role
  const home = role === 'hod' ? '/hod' : `/${role}`
  if (path === home || path === `${home}/history`) return true
  if (path === `${home}/reports`) return canAccessReports(user)
  if (path === `${home}/dashboard`) return canAccessDashboard(user)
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
  if (user.role === 'employee') return employeePathAllowed(user, path) ? null : '/me'
  if (user.role === 'hod' || user.role === 'hr' || user.role === 'finance') {
    return approverPathAllowed(user, path) ? null : `/${user.role}`
  }
  return '/login'
}

function isReportsPath(path) {
  return path === '/company/reports/attendance-leave'
    || path === '/hr/reports'
    || path === '/hod/reports'
    || path === '/finance/reports'
    || path === '/me/reports'
}

function isDashboardPath(path) {
  return path === '/company/attendance/dashboard'
    || path === '/hr/dashboard'
    || path === '/hod/dashboard'
    || path === '/finance/dashboard'
    || path === '/me/dashboard'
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

  if (isDashboardPath(path) && canAccessDashboard(user)) {
    return <AttendanceDashboardPage />
  }
  if (isReportsPath(path) && canAccessReports(user)) {
    return <AttendanceLeaveReportsPage />
  }

  if (user.role === 'company') {
    if (path === '/company/people') return <HrPeopleDashboardPage />
    if (path === '/company/notifications') return <HrNotificationsPage />
    if (path === '/company/departments') return <DepartmentsSectionsPage />
    if (path === '/company/grades') return <GradesPage />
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
