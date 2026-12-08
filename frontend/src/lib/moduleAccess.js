/** Frontend helpers for role defaults + admin-granted module access. */

export function canAccessReports(user) {
  if (!user) return false
  if (user.role === 'company' || user.role === 'hr' || user.role === 'hod') return true
  return Boolean(user.canAccessReports)
}

export function canAccessDashboard(user) {
  if (!user) return false
  if (user.role === 'company' || user.role === 'hr' || user.role === 'hod') return true
  return Boolean(user.canAccessDashboard)
}

export function reportsPathFor(user) {
  if (!user || !canAccessReports(user)) return null
  if (user.role === 'company') return '/company/reports/attendance-leave'
  if (user.role === 'hr') return '/hr/reports'
  if (user.role === 'hod') return '/hod/reports'
  if (user.role === 'finance') return '/finance/reports'
  if (user.role === 'employee') return '/me/reports'
  return null
}

export function dashboardPathFor(user) {
  if (!user || !canAccessDashboard(user)) return null
  if (user.role === 'company') return '/company/attendance/dashboard'
  if (user.role === 'hr') return '/hr/dashboard'
  if (user.role === 'hod') return '/hod/dashboard'
  if (user.role === 'finance') return '/finance/dashboard'
  if (user.role === 'employee') return '/me/dashboard'
  return null
}

export function reportsGrantedByRole(role) {
  return role === 'company' || role === 'hr' || role === 'hod'
}

export function dashboardGrantedByRole(role) {
  return role === 'company' || role === 'hr' || role === 'hod'
}
