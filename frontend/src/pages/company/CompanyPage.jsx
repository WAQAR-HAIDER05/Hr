import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ConfirmDialog, DatePicker, EmailInput, Input, PageHeader, PasswordInput, Select, Table } from '../../design-system'
import { api } from '../../lib/api'
import { parseISODate, toISODate } from '../../lib/attendance'
import { DashboardShell } from '../../components/DashboardShell'

const emptyForm = { name: '', email: '', password: '', jobTitle: '', departmentId: '', gender: '', hireDate: null }

const ROLE_LABEL = {
  employee: 'Employee',
  hod: 'HOD',
  hr: 'HR',
  finance: 'Finance',
}

const ROLE_TONE = {
  employee: 'neutral',
  hod: 'primary',
  hr: 'accent',
  finance: 'success',
}

export default function CompanyPage() {
  const [employees, setEmployees] = useState([])
  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingEmployeeId, setEditingEmployeeId] = useState('')
  const [departmentName, setDepartmentName] = useState('')
  const [editingDepartmentId, setEditingDepartmentId] = useState('')
  const [editingDepartmentName, setEditingDepartmentName] = useState('')
  const [pendingDelete, setPendingDelete] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [departmentNotice, setDepartmentNotice] = useState('')
  const [loadingPeople, setLoadingPeople] = useState(true)
  const [loadingDepartments, setLoadingDepartments] = useState(true)
  const [saving, setSaving] = useState(false)
  const [addingDepartment, setAddingDepartment] = useState(false)
  const [savingDepartment, setSavingDepartment] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function loadEmployees() {
    const data = await api('/api/employees')
    setEmployees(data.employees)
  }

  async function loadDepartments() {
    const data = await api('/api/departments')
    setDepartments(data.departments)
  }

  useEffect(() => {
    let active = true
    api('/api/employees')
      .then((data) => {
        if (active) setEmployees(data.employees)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoadingPeople(false)
      })
    api('/api/departments')
      .then((data) => {
        if (active) setDepartments(data.departments)
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoadingDepartments(false)
      })
    return () => {
      active = false
    }
  }, [])

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  /** Fill the register form with an existing employee for editing. */
  function startEditEmployee(employee) {
    setEditingEmployeeId(employee.id)
    setError('')
    setNotice('')
    setDepartmentNotice('')
    setForm({
      name: employee.name || '',
      email: employee.email || '',
      password: '',
      jobTitle: employee.jobTitle || '',
      departmentId: employee.department?.id || '',
      gender: employee.gender || '',
      hireDate: employee.hireDate ? parseISODate(employee.hireDate) : null,
    })
  }

  function cancelEditEmployee() {
    setEditingEmployeeId('')
    setForm(emptyForm)
    setError('')
    setNotice('')
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setDepartmentNotice('')
    setSaving(true)
    try {
      const body = {
        ...form,
        hireDate: form.hireDate ? toISODate(form.hireDate) : null,
      }
      if (editingEmployeeId) {
        // Password optional on edit — omit blank so current password stays
        await api(`/api/employees/${editingEmployeeId}`, {
          method: 'PATCH',
          body: {
            ...body,
            password: form.password || undefined,
          },
        })
        setNotice('Employee updated.')
        cancelEditEmployee()
      } else {
        await api('/api/employees', {
          method: 'POST',
          body,
        })
        setForm(emptyForm)
        setNotice('Employee registered. They can sign in and view their attendance.')
      }
      await loadEmployees()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function onAddDepartment(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setDepartmentNotice('')
    setAddingDepartment(true)
    try {
      await api('/api/departments', { method: 'POST', body: { name: departmentName } })
      setDepartmentName('')
      setDepartmentNotice('Department added.')
      await loadDepartments()
    } catch (err) {
      setError(err.message)
    } finally {
      setAddingDepartment(false)
    }
  }

  function startRename(department) {
    setEditingDepartmentId(department.id)
    setEditingDepartmentName(department.name)
  }

  async function onRename(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setDepartmentNotice('')
    setSavingDepartment(true)
    try {
      await api(`/api/departments/${editingDepartmentId}`, { method: 'PATCH', body: { name: editingDepartmentName } })
      setEditingDepartmentId('')
      setEditingDepartmentName('')
      setDepartmentNotice('Department renamed.')
      await loadDepartments()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingDepartment(false)
    }
  }

  async function onDelete() {
    if (!pendingDelete) return
    setError('')
    setNotice('')
    setDepartmentNotice('')
    setDeleting(true)
    try {
      await api(`/api/departments/${pendingDelete.id}`, { method: 'DELETE' })
      setForm((current) => (
        current.departmentId === pendingDelete.id ? { ...current, departmentId: '' } : current
      ))
      setPendingDelete(null)
      setDepartmentNotice('Department deleted. Employees in it are no longer assigned.')
      await Promise.all([loadDepartments(), loadEmployees()])
    } catch (err) {
      setError(err.message)
      setPendingDelete(null)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <DashboardShell title="Team">
      <PageHeader
        title="Team"
        description="Register and edit employees. Mark their month on the attendance sheet."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{editingEmployeeId ? 'Edit employee' : 'Register employee'}</CardTitle>
              <CardDescription>
                {editingEmployeeId
                  ? 'Update their details. Leave password blank to keep the current one.'
                  : 'They sign in with this email and password to see their own attendance.'}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form className="flex flex-col gap-4" onSubmit={onSubmit}>
                {notice ? (
                  <Alert tone="success" title={editingEmployeeId ? 'Saved' : 'Employee created'}>
                    {notice}
                  </Alert>
                ) : null}
                <Input label="Full name" required value={form.name} onChange={update('name')} />
                <Input label="Job title" value={form.jobTitle} onChange={update('jobTitle')} />
                <Select
                  label="Department"
                  value={form.departmentId}
                  onChange={(value) => setForm((current) => ({ ...current, departmentId: value }))}
                  placeholder="No department"
                  options={departments.map((department) => ({ value: department.id, label: department.name }))}
                />
                <Select
                  label="Gender"
                  value={form.gender}
                  onChange={(value) => setForm((current) => ({ ...current, gender: value }))}
                  placeholder="Not set"
                  options={[
                    { value: 'female', label: 'Female' },
                    { value: 'male', label: 'Male' },
                  ]}
                />
                <DatePicker
                  label="Hire date"
                  value={form.hireDate}
                  onChange={(value) => setForm((current) => ({ ...current, hireDate: value }))}
                  hint="Used for annual leave entitlement (14 or 21 days)"
                />
                <EmailInput label="Email" required value={form.email} onChange={update('email')} />
                <PasswordInput
                  label="Password"
                  required={!editingEmployeeId}
                  autoComplete="new-password"
                  hint={editingEmployeeId ? 'Leave blank to keep the current password' : 'At least 8 characters'}
                  value={form.password}
                  onChange={update('password')}
                />
                {editingEmployeeId ? (
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" loading={saving}>Save changes</Button>
                    <Button type="button" variant="ghost" onClick={cancelEditEmployee}>Cancel</Button>
                  </div>
                ) : (
                  <Button type="submit" loading={saving}>Register employee</Button>
                )}
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Departments</CardTitle>
              <CardDescription>Add a department, then choose it when you register an employee.</CardDescription>
            </CardHeader>
            <CardContent>
              {departmentNotice ? <Alert className="mb-4" tone="success">{departmentNotice}</Alert> : null}
              <form className="flex items-end gap-2" onSubmit={onAddDepartment}>
                <div className="min-w-0 flex-1">
                  <Input
                    label="Name"
                    required
                    value={departmentName}
                    onChange={(event) => setDepartmentName(event.target.value)}
                  />
                </div>
                <Button type="submit" loading={addingDepartment}>Add</Button>
              </form>
              {loadingDepartments ? <p className="mt-4 text-sm text-muted">Loading departments…</p> : null}
              {!loadingDepartments && departments.length === 0 ? (
                <p className="mt-4 text-sm text-muted">No departments yet.</p>
              ) : null}
              {departments.length > 0 ? (
                <ul className="mt-4 flex flex-col gap-2">
                  {departments.map((department) => (
                    <li key={department.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2">
                      {editingDepartmentId === department.id ? (
                        <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2" onSubmit={onRename}>
                          <Input
                            aria-label={`Rename ${department.name}`}
                            required
                            value={editingDepartmentName}
                            onChange={(event) => setEditingDepartmentName(event.target.value)}
                          />
                          <Button type="submit" size="sm" loading={savingDepartment}>Save</Button>
                          <Button type="button" size="sm" variant="ghost" onClick={() => setEditingDepartmentId('')}>Cancel</Button>
                        </form>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 truncate text-sm text-foreground">{department.name}</span>
                          <Button type="button" size="sm" variant="outline" onClick={() => startRename(department)}>Rename</Button>
                          <Button type="button" size="sm" variant="danger" onClick={() => setPendingDelete(department)}>Delete</Button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>
        </div>
        <Table
          caption="Employees"
          sortable
          rowKey="id"
          rows={employees}
          empty={loadingPeople ? <p className="px-6 py-10 text-sm text-muted">Loading employees…</p> : undefined}
          columns={[
            { key: 'name', header: 'Name', sortable: true },
            { key: 'jobTitle', header: 'Job title', sortable: true, render: (value) => value || '—' },
            {
              key: 'role',
              header: 'Role',
              sortable: true,
              render: (value) => (
                <Badge tone={ROLE_TONE[value] || 'neutral'}>
                  {ROLE_LABEL[value] || value}
                </Badge>
              ),
            },
            {
              key: 'department',
              header: 'Department',
              sortable: true,
              sortValue: (row) => row.department?.name || '',
              render: (department) => department?.name || '—',
            },
            {
              key: 'gender',
              header: 'Gender',
              sortable: true,
              render: (value) => (value === 'female' || value === 'male' ? value : '—'),
            },
            {
              key: 'hireDate',
              header: 'Hire date',
              sortable: true,
              render: (value) => value || '—',
            },
            { key: 'email', header: 'Email', sortable: true },
            {
              key: 'actions',
              header: '',
              sortable: false,
              render: (_, row) => (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => startEditEmployee(row)}
                >
                  Edit
                </Button>
              ),
            },
          ]}
        />
      </div>
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => {
          if (!deleting) setPendingDelete(null)
        }}
        onConfirm={onDelete}
        title="Delete department"
        description={pendingDelete ? `Delete ${pendingDelete.name}? Employees in this department will be unassigned.` : ''}
        confirmLabel="Delete"
        tone="danger"
        loading={deleting}
      />
    </DashboardShell>
  )
}
