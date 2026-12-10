/**
 * Company User management page (`/company/users`).
 * Assigns company-created roles and optional Dashboard / Reports module grants.
 * One department-head per department; one HR and one finance approver per company.
 */
import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DatePicker, EmailInput, Input, PageHeader, PasswordInput, Select, Table } from '../../design-system'
import { api } from '../../lib/api'
import { toISODate, parseISODate } from '../../lib/attendance'
import { dashboardGrantedByRole, reportsGrantedByRole } from '../../lib/moduleAccess'
import { DashboardShell } from '../../components/DashboardShell'

const KIND_TONE = {
  employee: 'neutral',
  hod: 'primary',
  hr: 'accent',
  finance: 'success',
}

/** Org hierarchy for assign-role dropdown — employee always last. */
const KIND_RANK = {
  finance: 0,
  hr: 1,
  hod: 2,
  employee: 9,
}

function kindRank(kind) {
  return Object.prototype.hasOwnProperty.call(KIND_RANK, kind) ? KIND_RANK[kind] : 5
}

const emptyProfile = { name: '', email: '', password: '', jobTitle: '', gender: '', hireDate: null }

const GENDER_OPTIONS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
]

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [departments, setDepartments] = useState([])
  const [roles, setRoles] = useState([])
  const [occupied, setOccupied] = useState({ hr: null, finance: null, hodByDepartment: {} })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [drafts, setDrafts] = useState({})
  const [editingId, setEditingId] = useState('')
  const [profile, setProfile] = useState(emptyProfile)
  const [savingProfile, setSavingProfile] = useState(false)

  const rolesById = useMemo(
    () => Object.fromEntries(roles.map((role) => [role.id, role])),
    [roles],
  )

  function applyUsersPayload(data) {
    setUsers(data.users)
    setDepartments(data.departments)
    setRoles(data.roles || [])
    setOccupied(data.occupied || { hr: null, finance: null, hodByDepartment: {} })
    const next = {}
    for (const user of data.users) {
      const kind = user.customRole?.kind || user.role
      next[user.id] = {
        roleId: user.customRole?.id || '',
        departmentId: user.department?.id || '',
        canAccessReports: reportsGrantedByRole(kind) || Boolean(user.canAccessReports),
        canAccessDashboard: dashboardGrantedByRole(kind) || Boolean(user.canAccessDashboard),
      }
    }
    setDrafts(next)
  }

  async function loadUsers() {
    const data = await api('/api/users')
    applyUsersPayload(data)
  }

  useEffect(() => {
    let active = true
    api('/api/users')
      .then((data) => {
        if (!active) return
        applyUsersPayload(data)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const counts = useMemo(() => {
    const byKind = { employee: 0, hod: 0, hr: 0, finance: 0 }
    for (const user of users) {
      if (byKind[user.role] !== undefined) byKind[user.role] += 1
    }
    return byKind
  }, [users])

  const editingUser = useMemo(
    () => users.find((user) => user.id === editingId) || null,
    [users, editingId],
  )

  function roleOptionsFor(userId) {
    return [...roles]
      .sort((a, b) => {
        const rankA = kindRank(a.kind)
        const rankB = kindRank(b.kind)
        if (rankA !== rankB) return rankA - rankB
        return String(a.name).localeCompare(String(b.name))
      })
      .map((role) => {
        if (role.unique === 'company' && occupied[role.kind] && occupied[role.kind] !== userId) {
          return {
            value: role.id,
            label: `${role.name} (already assigned)`,
            disabled: true,
          }
        }
        return {
          value: role.id,
          label: role.name,
        }
      })
  }

  function draftRole(userId) {
    const roleId = drafts[userId]?.roleId
    return rolesById[roleId] || null
  }

  function updateDraft(userId, field, value) {
    setNotice('')
    setDrafts((current) => ({
      ...current,
      [userId]: {
        ...current[userId],
        [field]: value,
      },
    }))
  }

  function draftKind(userId, fallbackRole) {
    return draftRole(userId)?.kind || fallbackRole
  }

  function isDirty(user) {
    const draft = drafts[user.id]
    if (!draft) return false
    const kind = draftKind(user.id, user.role)
    const effectiveReports = reportsGrantedByRole(kind) || Boolean(user.canAccessReports)
    const effectiveDashboard = dashboardGrantedByRole(kind) || Boolean(user.canAccessDashboard)
    return draft.roleId !== (user.customRole?.id || '')
      || (draft.departmentId || '') !== (user.department?.id || '')
      || Boolean(draft.canAccessReports) !== effectiveReports
      || Boolean(draft.canAccessDashboard) !== effectiveDashboard
  }

  function startEdit(user) {
    setEditingId(user.id)
    setError('')
    setNotice('')
    setProfile({
      name: user.name || '',
      email: user.email || '',
      password: '',
      jobTitle: user.jobTitle || '',
      gender: user.gender || '',
      hireDate: user.hireDate ? parseISODate(user.hireDate) : null,
    })
  }

  function cancelEdit() {
    setEditingId('')
    setProfile(emptyProfile)
  }

  async function saveProfile(event) {
    event.preventDefault()
    if (!editingId || !editingUser) return
    setError('')
    setNotice('')
    setSavingProfile(true)
    try {
      await api(`/api/employees/${editingId}`, {
        method: 'PATCH',
        body: {
          name: profile.name,
          email: profile.email,
          password: profile.password || undefined,
          jobTitle: profile.jobTitle,
          gender: profile.gender || '',
          hireDate: profile.hireDate ? toISODate(profile.hireDate) : null,
          departmentId: drafts[editingId]?.departmentId || editingUser.department?.id || '',
        },
      })
      setNotice(`${profile.name} profile updated.`)
      cancelEdit()
      await loadUsers()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingProfile(false)
    }
  }

  async function saveUser(user) {
    const draft = drafts[user.id]
    if (!draft?.roleId) {
      setError('Choose a role from the list')
      return
    }
    setError('')
    setNotice('')
    setSavingId(user.id)
    try {
      await api(`/api/users/${user.id}`, {
        method: 'PATCH',
        body: {
          roleId: draft.roleId,
          departmentId: draft.departmentId || null,
          canAccessReports: Boolean(draft.canAccessReports),
          canAccessDashboard: Boolean(draft.canAccessDashboard),
        },
      })
      await loadUsers()
      const roleName = rolesById[draft.roleId]?.name || 'role'
      setNotice(`${user.name} updated (role + module access).`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId('')
    }
  }

  return (
    <DashboardShell title="Assign roles">
      <PageHeader
        title="Assign roles"
        description="Assign roles and optionally grant Dashboard or Reports access for users who do not get them by role."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent>
            <p className="text-sm text-muted">Staff</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.employee}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted">Department heads</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.hod}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted">HR approvers</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.hr}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted">Finance approvers</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.finance}</p>
          </CardContent>
        </Card>
      </div>

      {editingUser ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Edit {editingUser.name}</CardTitle>
            <CardDescription>
              Update name, email, password, gender, or hire date. Leave password blank to keep the current one.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 sm:grid-cols-2" onSubmit={saveProfile}>
              <Input
                label="Full name"
                required
                value={profile.name}
                onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))}
              />
              <Input
                label="Job title"
                value={profile.jobTitle}
                onChange={(event) => setProfile((current) => ({ ...current, jobTitle: event.target.value }))}
              />
              <EmailInput
                label="Email"
                required
                value={profile.email}
                onChange={(event) => setProfile((current) => ({ ...current, email: event.target.value }))}
              />
              <PasswordInput
                label="Password"
                autoComplete="new-password"
                hint="Leave blank to keep the current password"
                value={profile.password}
                onChange={(event) => setProfile((current) => ({ ...current, password: event.target.value }))}
              />
              <Select
                label="Gender"
                required
                value={profile.gender}
                onChange={(value) => setProfile((current) => ({ ...current, gender: value }))}
                placeholder="Select gender"
                options={GENDER_OPTIONS}
                hint="Male → paternity · Female → maternity"
              />
              <DatePicker
                label="Hire date"
                value={profile.hireDate}
                onChange={(value) => setProfile((current) => ({ ...current, hireDate: value }))}
                hint="Under 5 years vs 5+ years annual leave band"
              />
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" loading={savingProfile}>Save profile</Button>
                <Button type="button" variant="ghost" onClick={cancelEdit}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Company users</CardTitle>
          <CardDescription>
            Roles come from the Roles page. Use the Modules dropdown to grant Reports and/or Dashboard to staff who do not get them by role (Management / HR / HOD already include both).
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {loading ? <p className="px-5 pb-5 text-sm text-muted">Loading users…</p> : null}
          {!loading ? (
            <Table
              caption="Company users"
              rowKey="id"
              rows={users}
              empty={<p className="px-6 py-10 text-sm text-muted">No users yet. Register people on Add User.</p>}
              columns={[
                {
                  key: 'name',
                  header: 'Name',
                  render: (value, row) => (
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{value}</p>
                      <p className="truncate text-xs text-muted">{row.email}</p>
                    </div>
                  ),
                },
                {
                  key: 'role',
                  header: 'Current role',
                  render: (_, row) => (
                    <Badge tone={KIND_TONE[row.role] || 'neutral'}>
                      {row.roleLabel || row.customRole?.name || row.role}
                      {row.isDepartmentHead ? ' · head' : ''}
                    </Badge>
                  ),
                },
                {
                  key: 'assignRole',
                  header: 'Assign role',
                  sortable: false,
                  render: (_, row) => (
                    <Select
                      aria-label={`Role for ${row.name}`}
                      value={drafts[row.id]?.roleId || row.customRole?.id || ''}
                      onChange={(value) => {
                        const kind = rolesById[value]?.kind || row.role
                        setNotice('')
                        setDrafts((current) => ({
                          ...current,
                          [row.id]: {
                            ...current[row.id],
                            roleId: value,
                            canAccessReports: reportsGrantedByRole(kind)
                              ? true
                              : Boolean(current[row.id]?.canAccessReports),
                            canAccessDashboard: dashboardGrantedByRole(kind)
                              ? true
                              : Boolean(current[row.id]?.canAccessDashboard),
                          },
                        }))
                      }}
                      placeholder="Choose role"
                      options={roleOptionsFor(row.id)}
                    />
                  ),
                },
                {
                  key: 'department',
                  header: 'Department',
                  sortable: false,
                  render: (_, row) => {
                    const selected = draftRole(row.id)
                    const needsDepartment = selected?.requiresDepartment || selected?.kind === 'hod'
                    return (
                      <Select
                        aria-label={`Department for ${row.name}`}
                        value={drafts[row.id]?.departmentId || ''}
                        onChange={(value) => updateDraft(row.id, 'departmentId', value)}
                        placeholder={needsDepartment ? 'Required for this role' : 'No department'}
                        options={departments.map((department) => {
                          const headId = occupied.hodByDepartment?.[department.id] || department.headId
                          const takenByOther = headId && headId !== row.id
                          return {
                            value: department.id,
                            label: takenByOther && needsDepartment
                              ? `${department.name} (has head — will replace)`
                              : department.name,
                          }
                        })}
                      />
                    )
                  },
                },
                {
                  key: 'modules',
                  header: 'Modules',
                  sortable: false,
                  render: (_, row) => {
                    const kind = draftKind(row.id, row.role)
                    const reportsLocked = reportsGrantedByRole(kind)
                    const dashboardLocked = dashboardGrantedByRole(kind)
                    const roleIncludesBoth = reportsLocked && dashboardLocked
                    const draft = drafts[row.id] || {}
                    const moduleValue = roleIncludesBoth
                      ? 'role'
                      : draft.canAccessReports && draft.canAccessDashboard
                        ? 'both'
                        : draft.canAccessReports
                          ? 'reports'
                          : draft.canAccessDashboard
                            ? 'dashboard'
                            : 'none'
                    return (
                      <div className="min-w-[12rem]">
                        <Select
                          aria-label={`Module access for ${row.name}`}
                          value={moduleValue}
                          disabled={roleIncludesBoth}
                          onChange={(value) => {
                            setNotice('')
                            setDrafts((current) => ({
                              ...current,
                              [row.id]: {
                                ...current[row.id],
                                canAccessReports: value === 'reports' || value === 'both',
                                canAccessDashboard: value === 'dashboard' || value === 'both',
                              },
                            }))
                          }}
                          options={roleIncludesBoth
                            ? [{ value: 'role', label: 'Reports & Dashboard · by role' }]
                            : [
                              { value: 'none', label: 'None' },
                              { value: 'reports', label: 'Reports' },
                              { value: 'dashboard', label: 'Dashboard' },
                              { value: 'both', label: 'Reports & Dashboard' },
                            ]}
                        />
                      </div>
                    )
                  },
                },
                {
                  key: 'actions',
                  header: '',
                  sortable: false,
                  render: (_, row) => (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => startEdit(row)}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        disabled={!isDirty(row) || savingId === row.id}
                        loading={savingId === row.id}
                        onClick={() => saveUser(row)}
                      >
                        Save
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          ) : null}
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
