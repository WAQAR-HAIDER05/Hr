import { useEffect, useMemo, useState } from 'react'
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ConfirmDialog, DatePicker, EmailInput, Input, PageHeader, PasswordInput, Select, Table } from '../../design-system'
import { api } from '../../lib/api'
import { parseISODate, toISODate } from '../../lib/attendance'
import { DashboardShell } from '../../components/DashboardShell'

const emptyForm = {
  name: '',
  email: '',
  password: '',
  jobTitle: '',
  departmentId: '',
  roleId: '',
  gender: '',
  hireDate: null,
  dailyLeaveCost: '0',
  leaveApprovalChain: [],
}

/** Org hierarchy for role dropdown — employee always last. */
const ROLE_KIND_RANK = {
  finance: 0,
  hr: 1,
  hod: 2,
  employee: 9,
}

function roleKindRank(kind) {
  return Object.prototype.hasOwnProperty.call(ROLE_KIND_RANK, kind) ? ROLE_KIND_RANK[kind] : 5
}

const MAX_APPROVERS = 8

const ROLE_LABEL = {
  employee: 'Employee',
  hod: 'HOD',
  hr: 'HR manager',
  finance: 'Finance manager',
}

function approverLabel(person) {
  if (!person) return ''
  const roleBit = person.roleLabel
    || person.customRole?.name
    || ROLE_LABEL[person.role]
    || person.jobTitle
    || person.role
    || ''
  return roleBit ? `${person.name} (${roleBit})` : person.name
}

/** Org hierarchy for leave-approver picker — employee always last. */
const APPROVER_ROLE_RANK = {
  finance: 0,
  hr: 1,
  hod: 2,
  employee: 9,
}

function displayRole(employee) {
  return employee.roleLabel || employee.customRole?.name || ROLE_LABEL[employee.role] || employee.role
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
  const [roles, setRoles] = useState([])
  const [approverCandidates, setApproverCandidates] = useState([])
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

  function defaultEmployeeRoleId(list) {
    const items = list || []
    const employeeRole = items.find((role) => role.kind === 'employee')
    return employeeRole?.id || items[items.length - 1]?.id || ''
  }

  function blankForm(roleList = roles) {
    return { ...emptyForm, roleId: defaultEmployeeRoleId(roleList) }
  }

  function applyEmployeesPayload(data) {
    const nextRoles = Array.isArray(data.roles) ? data.roles : []
    setEmployees(data.employees || [])
    setRoles(nextRoles)
    setApproverCandidates(Array.isArray(data.leaveApproverCandidates) ? data.leaveApproverCandidates : [])
  }

  useEffect(() => {
    if (editingEmployeeId || form.roleId || roles.length === 0) return undefined
    setForm((current) => ({ ...current, roleId: defaultEmployeeRoleId(roles) }))
    return undefined
  }, [roles, editingEmployeeId, form.roleId])

  const roleOptions = useMemo(
    () => [...roles]
      .sort((a, b) => {
        const rankA = roleKindRank(a.kind)
        const rankB = roleKindRank(b.kind)
        if (rankA !== rankB) return rankA - rankB
        return String(a.name).localeCompare(String(b.name))
      })
      .map((role) => ({ value: role.id, label: role.name })),
    [roles],
  )

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === form.roleId) || null,
    [roles, form.roleId],
  )

  /** Table order: Finance → HR → HOD → other roles → Employee last. */
  const employeesByHierarchy = useMemo(() => {
    function roleSortParts(person) {
      const kind = person.customRole?.kind || person.role
      const label = displayRole(person)
      const bareEmployee = kind === 'employee' && /^employee$/i.test(String(label).trim())
      return {
        kindRank: roleKindRank(kind),
        labelRank: bareEmployee ? 1 : 0,
        label: String(label || ''),
        name: String(person.name || ''),
      }
    }
    return [...employees].sort((a, b) => {
      const left = roleSortParts(a)
      const right = roleSortParts(b)
      if (left.kindRank !== right.kindRank) return left.kindRank - right.kindRank
      if (left.labelRank !== right.labelRank) return left.labelRank - right.labelRank
      if (left.label !== right.label) return left.label.localeCompare(right.label)
      return left.name.localeCompare(right.name)
    })
  }, [employees])

  async function loadEmployees() {
    const data = await api('/api/employees')
    applyEmployeesPayload(data)
  }

  async function loadDepartments() {
    const data = await api('/api/departments')
    setDepartments(data.departments)
  }

  useEffect(() => {
    let active = true
    api('/api/employees')
      .then((data) => {
        if (active) applyEmployeesPayload(data)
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

  const missingApproverCount = employees.filter((employee) => !employee.leaveApproverConfigured).length

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  function addApproverRow() {
    setForm((current) => {
      if (current.leaveApprovalChain.length >= MAX_APPROVERS) return current
      return {
        ...current,
        leaveApprovalChain: [...current.leaveApprovalChain, ''],
      }
    })
  }

  const approverById = useMemo(() => {
    const byId = new Map()
    for (const person of employees) {
      if (!person?.id) continue
      byId.set(String(person.id), person)
    }
    for (const person of approverCandidates) {
      if (!person?.id) continue
      byId.set(String(person.id), { ...(byId.get(String(person.id)) || {}), ...person })
    }
    return byId
  }, [employees, approverCandidates])

  function updateApproverRow(index, value) {
    setForm((current) => {
      const next = [...current.leaveApprovalChain]
      next[index] = value
      return { ...current, leaveApprovalChain: next }
    })
  }

  function removeApproverRow(index) {
    setForm((current) => ({
      ...current,
      leaveApprovalChain: current.leaveApprovalChain.filter((_, i) => i !== index),
    }))
  }

  function candidateOptionsFor(index) {
    const selected = new Set(
      form.leaveApprovalChain
        .filter((id, i) => id && i !== index)
        .map(String),
    )
    // Merge API candidates with the team list so finance / HR / HOD never drop out of the picker
    const byId = new Map()
    for (const person of employees) {
      if (!person?.id) continue
      byId.set(String(person.id), {
        id: String(person.id),
        name: person.name || '',
        role: person.role || '',
        roleLabel: person.roleLabel || person.customRole?.name || ROLE_LABEL[person.role] || '',
        customRole: person.customRole || null,
        jobTitle: person.jobTitle || '',
      })
    }
    for (const person of approverCandidates) {
      if (!person?.id) continue
      const id = String(person.id)
      byId.set(id, {
        ...(byId.get(id) || {}),
        ...person,
        id,
        roleLabel: person.roleLabel || byId.get(id)?.roleLabel || ROLE_LABEL[person.role] || '',
      })
    }

    return [...byId.values()]
      .filter((person) => !editingEmployeeId || person.id !== editingEmployeeId)
      .sort((a, b) => {
        const rankA = Object.prototype.hasOwnProperty.call(APPROVER_ROLE_RANK, a.role)
          ? APPROVER_ROLE_RANK[a.role]
          : 5
        const rankB = Object.prototype.hasOwnProperty.call(APPROVER_ROLE_RANK, b.role)
          ? APPROVER_ROLE_RANK[b.role]
          : 5
        if (rankA !== rankB) return rankA - rankB
        return String(a.name).localeCompare(String(b.name))
      })
      .map((person) => ({
        value: person.id,
        label: approverLabel(person),
        disabled: selected.has(person.id),
      }))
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
      roleId: employee.customRole?.id || defaultEmployeeRoleId(roles),
      gender: employee.gender || '',
      hireDate: employee.hireDate ? parseISODate(employee.hireDate) : null,
      dailyLeaveCost: String(employee.dailyLeaveCost ?? 0),
      leaveApprovalChain: Array.isArray(employee.leaveApprovalChain)
        ? employee.leaveApprovalChain.map(String)
        : [],
    })
  }

  function cancelEditEmployee() {
    setEditingEmployeeId('')
    setForm(blankForm())
    setError('')
    setNotice('')
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setDepartmentNotice('')

    const chain = form.leaveApprovalChain.map((id) => String(id || '').trim()).filter(Boolean)
    if (chain.length === 0) {
      setError('Add at least one leave approver.')
      return
    }
    if (!form.roleId) {
      setError('Choose a role from the list.')
      return
    }
    if (selectedRole?.requiresDepartment && !form.departmentId) {
      setError('Assign a department for this role.')
      return
    }

    setSaving(true)
    try {
      const body = {
        name: form.name,
        email: form.email,
        password: form.password,
        jobTitle: form.jobTitle,
        departmentId: form.departmentId,
        roleId: form.roleId,
        gender: form.gender,
        hireDate: form.hireDate ? toISODate(form.hireDate) : null,
        dailyLeaveCost: Number(form.dailyLeaveCost) || 0,
        leaveApprovalChain: chain,
      }
      if (editingEmployeeId) {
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
        setForm(blankForm())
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
    <DashboardShell title="Add User">
      <PageHeader
        title="Add User"
        description="Add and edit users. Mark their month on the attendance sheet."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {!loadingPeople && missingApproverCount > 0 ? (
        <Alert className="mt-6" tone="warning" title="Existing users need leave approvers">
          {missingApproverCount} user{missingApproverCount === 1 ? '' : 's'} have no leave approvers yet.
          Edit each person and add at least one approver (Manager, HOD, HR, or anyone on staff).
        </Alert>
      ) : null}
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{editingEmployeeId ? 'Edit user' : 'Add user'}</CardTitle>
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
                  label="Role"
                  required
                  value={form.roleId}
                  onChange={(value) => setForm((current) => ({ ...current, roleId: value }))}
                  placeholder={roles.length ? 'Choose role' : 'Create roles first'}
                  options={roleOptions}
                  hint="Ordered by hierarchy · Employee is last"
                />
                <Select
                  label="Department"
                  required={Boolean(selectedRole?.requiresDepartment)}
                  value={form.departmentId}
                  onChange={(value) => setForm((current) => ({ ...current, departmentId: value }))}
                  placeholder={selectedRole?.requiresDepartment ? 'Required for this role' : 'No department'}
                  options={departments.map((department) => ({ value: department.id, label: department.name }))}
                />
                <Select
                  label="Gender"
                  required
                  value={form.gender}
                  onChange={(value) => setForm((current) => ({ ...current, gender: value }))}
                  placeholder="Select gender"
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
                <Input
                  label="Daily leave cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.dailyLeaveCost}
                  onChange={update('dailyLeaveCost')}
                  hint="Optional daily salary rate · leave value = days × rate; OT hourly = rate ÷ standard day hours"
                />
                <div className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium text-foreground">Leave approvers</p>
                  <p className="mt-1 text-xs text-muted">
                    Add people in the order leave should be approved (for example HOD → HR → Finance).
                  </p>
                  {form.leaveApprovalChain.some(Boolean) ? (
                    <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-surface px-3 py-2">
                      {form.leaveApprovalChain.map((userId, index) => {
                        const person = approverById.get(String(userId))
                        if (!userId) return null
                        return (
                          <span key={`preview-${index}`} className="inline-flex items-center gap-1.5 text-xs">
                            {index > 0 ? <span className="text-muted" aria-hidden="true">→</span> : null}
                            <span className="rounded-md border border-border bg-background px-2 py-1 font-medium text-foreground">
                              {person ? approverLabel(person) : 'Selected person'}
                            </span>
                          </span>
                        )
                      })}
                    </div>
                  ) : null}
                  <div className="mt-3 flex flex-col gap-3">
                    {form.leaveApprovalChain.length === 0 ? (
                      <p className="text-xs text-muted">No approvers yet.</p>
                    ) : null}
                    {form.leaveApprovalChain.map((userId, index) => (
                      <div key={`approver-${index}`} className="flex items-end gap-2">
                        <div className="min-w-0 flex-1">
                          <Select
                            label={index === 0 ? 'First approver' : index === form.leaveApprovalChain.length - 1 && index > 0 ? 'Final approver' : `Next approver`}
                            required
                            value={userId}
                            onChange={(value) => updateApproverRow(index, value)}
                            placeholder="Select person"
                            options={candidateOptionsFor(index)}
                          />
                        </div>
                        <Button type="button" size="sm" variant="ghost" onClick={() => removeApproverRow(index)}>
                          Remove
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={form.leaveApprovalChain.length >= MAX_APPROVERS || approverCandidates.length === 0}
                      onClick={addApproverRow}
                    >
                      Add approver
                    </Button>
                  </div>
                </div>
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
                  <Button type="submit" loading={saving}>{editingEmployeeId ? 'Save user' : 'Add user'}</Button>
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
          rows={employeesByHierarchy}
          empty={loadingPeople ? <p className="px-6 py-10 text-sm text-muted">Loading employees…</p> : undefined}
          columns={[
            { key: 'name', header: 'Name', sortable: true },
            { key: 'jobTitle', header: 'Job title', sortable: true, render: (value) => value || '—' },
            {
              key: 'role',
              header: 'Role',
              sortable: true,
              sortValue: (row) => {
                const kind = row.customRole?.kind || row.role
                const label = displayRole(row)
                const bareEmployee = kind === 'employee' && /^employee$/i.test(String(label).trim())
                return `${String(roleKindRank(kind)).padStart(2, '0')}-${bareEmployee ? 1 : 0}-${label}`
              },
              render: (value, row) => (
                <Badge tone={ROLE_TONE[value] || 'neutral'}>
                  {displayRole(row)}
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
              key: 'leaveApproverPeople',
              header: 'Leave approvers',
              sortable: false,
              render: (people) => {
                const list = Array.isArray(people) ? people : []
                if (!list.length) {
                  return <span className="text-muted">Not set</span>
                }
                return (
                  <div className="flex max-w-md flex-wrap items-center gap-1.5">
                    {list.map((person, index) => (
                      <span key={`${person.id || person.name}-${index}`} className="inline-flex items-center gap-1.5">
                        {index > 0 ? (
                          <span className="text-muted" aria-hidden="true">→</span>
                        ) : null}
                        <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-xs">
                          <span className="font-medium text-foreground">{person.name}</span>
                          {person.roleLabel ? (
                            <span className="text-muted">{person.roleLabel}</span>
                          ) : null}
                        </span>
                      </span>
                    ))}
                  </div>
                )
              },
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
