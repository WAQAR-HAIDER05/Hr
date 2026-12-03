/**
 * Company User management page (`/company/users`).
 * Lets company admins assign employee / HOD / HR / finance roles,
 * and edit name / email / password for any staff member.
 * HOD also requires a department and becomes that department's head.
 */
import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, DatePicker, EmailInput, Input, PageHeader, PasswordInput, Select, Table } from '../../design-system'
import { api } from '../../lib/api'
import { toISODate, parseISODate } from '../../lib/attendance'
import { DashboardShell } from '../../components/DashboardShell'

const ROLE_OPTIONS = [
  { value: 'employee', label: 'Employee' },
  { value: 'hod', label: 'HOD' },
  { value: 'hr', label: 'HR manager' },
  { value: 'finance', label: 'Finance manager' },
]

const ROLE_TONE = {
  employee: 'neutral',
  hod: 'primary',
  hr: 'accent',
  finance: 'success',
}

const ROLE_LABEL = Object.fromEntries(ROLE_OPTIONS.map((item) => [item.value, item.label]))

const emptyProfile = { name: '', email: '', password: '', jobTitle: '', gender: '', hireDate: null }

const GENDER_OPTIONS = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
]

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [departments, setDepartments] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  // Local unsaved role/department edits keyed by user id
  const [drafts, setDrafts] = useState({})
  // Profile edit (name / email / password) for one selected user
  const [editingId, setEditingId] = useState('')
  const [profile, setProfile] = useState(emptyProfile)
  const [savingProfile, setSavingProfile] = useState(false)

  /** Load users and reset drafts to match saved server state. */
  async function loadUsers() {
    const data = await api('/api/users')
    setUsers(data.users)
    setDepartments(data.departments)
    const next = {}
    for (const user of data.users) {
      next[user.id] = {
        role: user.role,
        departmentId: user.department?.id || '',
      }
    }
    setDrafts(next)
  }

  useEffect(() => {
    let active = true
    api('/api/users')
      .then((data) => {
        if (!active) return
        setUsers(data.users)
        setDepartments(data.departments)
        const next = {}
        for (const user of data.users) {
          next[user.id] = {
            role: user.role,
            departmentId: user.department?.id || '',
          }
        }
        setDrafts(next)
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

  const counts = useMemo(() => ({
    employee: users.filter((user) => user.role === 'employee').length,
    hod: users.filter((user) => user.role === 'hod').length,
    hr: users.filter((user) => user.role === 'hr').length,
    finance: users.filter((user) => user.role === 'finance').length,
  }), [users])

  const editingUser = useMemo(
    () => users.find((user) => user.id === editingId) || null,
    [users, editingId],
  )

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

  /** True when draft role/department differs from saved user. */
  function isDirty(user) {
    const draft = drafts[user.id]
    if (!draft) return false
    return draft.role !== user.role || (draft.departmentId || '') !== (user.department?.id || '')
  }

  /** Open profile edit form for name / email / password / gender / hire date. */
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

  /** Persist profile fields (incl. gender + hire date) via Team employees API. */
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

  /** Persist role + department for one user. */
  async function saveUser(user) {
    const draft = drafts[user.id]
    if (!draft) return
    setError('')
    setNotice('')
    setSavingId(user.id)
    try {
      await api(`/api/users/${user.id}`, {
        method: 'PATCH',
        body: {
          role: draft.role,
          departmentId: draft.departmentId || null,
        },
      })
      await loadUsers()
      setNotice(`${user.name} updated to ${ROLE_LABEL[draft.role] || draft.role}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingId('')
    }
  }

  return (
    <DashboardShell title="User management">
      <PageHeader
        title="User management"
        description="Assign HOD, HR, and finance roles. Edit login details, or promote people registered on Team."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      {/* Role counts */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent>
            <p className="text-sm text-muted">Employees</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.employee}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted">HODs</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.hod}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted">HR managers</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{counts.hr}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent>
            <p className="text-sm text-muted">Finance managers</p>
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
                value={profile.gender}
                onChange={(value) => setProfile((current) => ({ ...current, gender: value }))}
                placeholder="Not set"
                options={GENDER_OPTIONS}
                hint="Male → paternity · Female → maternity · Not set → both"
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
          <CardDescription>Change role and department, then save. Use Edit for name, email, gender, hire date, or password.</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {loading ? <p className="px-5 pb-5 text-sm text-muted">Loading users…</p> : null}
          {!loading ? (
            <Table
              caption="Company users"
              rowKey="id"
              rows={users}
              empty={<p className="px-6 py-10 text-sm text-muted">No users yet. Register employees on Team.</p>}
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
                    <Badge tone={ROLE_TONE[row.role] || 'neutral'}>
                      {ROLE_LABEL[row.role] || row.role}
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
                      value={drafts[row.id]?.role || row.role}
                      onChange={(value) => updateDraft(row.id, 'role', value)}
                      options={ROLE_OPTIONS}
                    />
                  ),
                },
                {
                  key: 'department',
                  header: 'Department',
                  sortable: false,
                  render: (_, row) => (
                    <Select
                      aria-label={`Department for ${row.name}`}
                      value={drafts[row.id]?.departmentId || ''}
                      onChange={(value) => updateDraft(row.id, 'departmentId', value)}
                      placeholder={drafts[row.id]?.role === 'hod' ? 'Required for HOD' : 'No department'}
                      options={departments.map((department) => ({
                        value: department.id,
                        label: department.name,
                      }))}
                    />
                  ),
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
                        Save role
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
