/**
 * Company Roles page — create named roles (HOD, Manager, …). No type picker.
 */
import { useEffect, useState } from 'react'
import { Alert, Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, ConfirmDialog, Input, PageHeader, Table } from '../../design-system'
import { api } from '../../lib/api'
import { DashboardShell } from '../../components/DashboardShell'

const emptyForm = { name: '' }

export default function RolesPage() {
  const [roles, setRoles] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState('')
  const [editForm, setEditForm] = useState(emptyForm)
  const [pendingDelete, setPendingDelete] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function loadRoles() {
    const data = await api('/api/roles')
    setRoles(data.roles)
  }

  useEffect(() => {
    let active = true
    api('/api/roles')
      .then((data) => {
        if (!active) return
        setRoles(data.roles)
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

  async function createRole(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    try {
      await api('/api/roles', {
        method: 'POST',
        body: { name: form.name },
      })
      setForm(emptyForm)
      setNotice('Role created.')
      await loadRoles()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function startEdit(role) {
    setEditingId(role.id)
    setEditForm({ name: role.name })
    setError('')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId('')
    setEditForm(emptyForm)
  }

  async function saveEdit(event) {
    event.preventDefault()
    if (!editingId) return
    setError('')
    setNotice('')
    setSavingEdit(true)
    try {
      await api(`/api/roles/${editingId}`, {
        method: 'PATCH',
        body: { name: editForm.name },
      })
      setNotice('Role updated.')
      cancelEdit()
      await loadRoles()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingEdit(false)
    }
  }

  async function toggleActive(role) {
    setError('')
    setNotice('')
    try {
      await api(`/api/roles/${role.id}`, {
        method: 'PATCH',
        body: { active: !role.active },
      })
      setNotice(role.active ? `${role.name} deactivated.` : `${role.name} activated.`)
      await loadRoles()
    } catch (err) {
      setError(err.message)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    setError('')
    setNotice('')
    try {
      await api(`/api/roles/${pendingDelete.id}`, { method: 'DELETE' })
      setNotice(`${pendingDelete.name} deleted.`)
      setPendingDelete(null)
      await loadRoles()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <DashboardShell title="Roles">
      <PageHeader
        title="Roles"
        description="System Access roles (permissions & approvals) — separate from Grades. Defaults: Employee, Department Admin, Head of Department, HR Admin, HR Manager, Pay Master, Finance Manager, PRO Access. Assign under Assign roles."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Create role</CardTitle>
          <CardDescription>Optional extras beyond the 8 System Access defaults. Name only — leave/OT routing is inferred until the permission matrix is set.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={createRole}>
            <div className="min-w-0 flex-1">
              <Input
                label="Role name"
                required
                value={form.name}
                onChange={(event) => setForm({ name: event.target.value })}
                placeholder="e.g. HOD, Manager"
              />
            </div>
            <Button type="submit" loading={saving}>Create role</Button>
          </form>
        </CardContent>
      </Card>

      {editingId ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Edit role</CardTitle>
            <CardDescription>Rename this role.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={saveEdit}>
              <div className="min-w-0 flex-1">
                <Input
                  label="Role name"
                  required
                  value={editForm.name}
                  onChange={(event) => setEditForm({ name: event.target.value })}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={savingEdit}>Save role</Button>
                <Button type="button" variant="ghost" onClick={cancelEdit}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>System Access roles</CardTitle>
          <CardDescription>Not the same as Grades. Open this page once to seed defaults if missing, then assign under Assign roles.</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {loading ? <p className="px-5 pb-5 text-sm text-muted">Loading roles…</p> : null}
          {!loading ? (
            <Table
              caption="Company roles"
              rowKey="id"
              rows={roles}
              empty={<p className="px-6 py-10 text-sm text-muted">No roles yet.</p>}
              columns={[
                {
                  key: 'name',
                  header: 'Name',
                  render: (value) => (
                    <p className="truncate text-sm font-medium text-foreground">{value}</p>
                  ),
                },
                {
                  key: 'userCount',
                  header: 'People',
                  render: (value) => <span className="text-sm text-foreground">{value}</span>,
                },
                {
                  key: 'active',
                  header: 'Status',
                  render: (value) => (
                    <Badge tone={value ? 'success' : 'neutral'}>{value ? 'Active' : 'Inactive'}</Badge>
                  ),
                },
                {
                  key: 'actions',
                  header: '',
                  sortable: false,
                  render: (_, row) => (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="outline" onClick={() => startEdit(row)}>
                        Edit
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => toggleActive(row)}>
                        {row.active ? 'Deactivate' : 'Activate'}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setPendingDelete(row)}
                        disabled={row.userCount > 0}
                      >
                        Delete
                      </Button>
                    </div>
                  ),
                },
              ]}
            />
          ) : null}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete role?"
        description={pendingDelete ? `Delete “${pendingDelete.name}”? This cannot be undone.` : ''}
        confirmLabel="Delete"
        tone="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </DashboardShell>
  )
}
