/** Client-side navigation helpers (no React Router). */

export function navigate(path) {
  if (window.location.pathname === path) return
  window.history.pushState({}, '', path)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

/** Default landing path after login for each role. */
export function homeFor(role) {
  if (role === 'super_admin') return '/admin'
  if (role === 'company') return '/company'
  if (role === 'employee') return '/me'
  if (role === 'hod') return '/hod'
  if (role === 'hr') return '/hr'
  if (role === 'finance') return '/finance'
  return '/login'
}
