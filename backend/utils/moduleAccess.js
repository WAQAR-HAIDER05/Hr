/**
 * Module access: role defaults + company-admin grants on the user.
 * Reports by role: company (management), hr, hod.
 * Dashboard by role: company (management), hr, hod.
 * Flags canAccessReports / canAccessDashboard grant extras to employee/finance/etc.
 */

function truthyFlag(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function canAccessReports(user) {
  if (!user) return false;
  if (user.role === 'company' || user.role === 'hr' || user.role === 'hod') return true;
  return truthyFlag(user.canAccessReports);
}

function canAccessDashboard(user) {
  if (!user) return false;
  if (user.role === 'company' || user.role === 'hr' || user.role === 'hod') return true;
  return truthyFlag(user.canAccessDashboard);
}

/** Reports always-on for these roles (UI locks the dropdown). */
function reportsGrantedByRole(role) {
  return role === 'company' || role === 'hr' || role === 'hod';
}

/** Dashboard always-on for management, HR, and HOD. */
function dashboardGrantedByRole(role) {
  return role === 'company' || role === 'hr' || role === 'hod';
}

function requireReportsAccess(req, res, next) {
  if (!canAccessReports(req.user)) {
    return res.status(403).json({ success: false, message: 'You do not have access to reports' });
  }
  return next();
}

function requireDashboardAccess(req, res, next) {
  if (!canAccessDashboard(req.user)) {
    return res.status(403).json({ success: false, message: 'You do not have access to the dashboard' });
  }
  return next();
}

module.exports = {
  canAccessReports,
  canAccessDashboard,
  reportsGrantedByRole,
  dashboardGrantedByRole,
  requireReportsAccess,
  requireDashboardAccess,
  truthyFlag,
};
