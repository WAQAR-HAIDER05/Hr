/**
 * Company Grades — job designation / hierarchy levels (not System Access).
 */
import { useEffect, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Input,
  PageHeader,
  Table,
} from '../../design-system'
import { api } from '../../lib/api'
import { DashboardShell } from '../../components/DashboardShell'

const emptyForm = { name: '', level: '' }

export default function GradesPage() {
  const [grades, setGrades] = useState([])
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

  async function loadGrades() {
    const data = await api('/api/grades')
    setGrades(data.grades || [])
  }

  useEffect(() => {
    let active = true
    api('/api/grades')
      .then((data) => {
        if (active) setGrades(data.grades || [])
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

  async function createGrade(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    try {
      await api('/api/grades', {
        method: 'POST',
        body: {
          name: form.name,
          level: form.level === '' ? undefined : Number(form.level),
        },
      })
      setForm(emptyForm)
      setNotice('Grade created.')
      await loadGrades()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function startEdit(grade) {
    setEditingId(grade.id)
    setEditForm({ name: grade.name, level: String(grade.level) })
    setError('')
    setNotice('')
  }

  function cancelEdit() {
    setEditingId('')
    setEditForm(emptyForm)
  }

  async function saveEdit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavingEdit(true)
    try {
      await api(`/api/grades/${editingId}`, {
        method: 'PATCH',
        body: {
          name: editForm.name,
          level: Number(editForm.level),
        },
      })
      setEditingId('')
      setEditForm(emptyForm)
      setNotice('Grade updated.')
      await loadGrades()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingEdit(false)
    }
  }

  async function toggleActive(grade) {
    setError('')
    setNotice('')
    try {
      await api(`/api/grades/${grade.id}`, {
        method: 'PATCH',
        body: { active: !grade.active },
      })
      setNotice(grade.active ? 'Grade deactivated.' : 'Grade activated.')
      await loadGrades()
    } catch (err) {
      setError(err.message)
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return
    setDeleting(true)
    setError('')
    try {
      await api(`/api/grades/${pendingDelete.id}`, { method: 'DELETE' })
      setPendingDelete(null)
      setNotice('Grade deleted.')
      await loadGrades()
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <DashboardShell title="Grades">
      <PageHeader
        title="Grades"
        description="Job designation / hierarchy levels. Separate from System Access roles — used for promotions and reporting structure."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-6" tone="success">{notice}</Alert> : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Add grade</CardTitle>
          <CardDescription>Leave level empty to auto-assign the next number.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={createGrade}>
            <div className="min-w-0 flex-1">
              <Input
                label="Grade name"
                required
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="e.g. Senior Staff"
              />
            </div>
            <div className="w-full sm:w-32">
              <Input
                label="Level"
                type="number"
                min={1}
                max={99}
                value={form.level}
                onChange={(event) => setForm((current) => ({ ...current, level: event.target.value }))}
                placeholder="Auto"
              />
            </div>
            <Button type="submit" loading={saving}>Add grade</Button>
          </form>
        </CardContent>
      </Card>

      {editingId ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Edit grade</CardTitle>
            <CardDescription>Rename or change the numeric level.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4 sm:flex-row sm:items-end" onSubmit={saveEdit}>
              <div className="min-w-0 flex-1">
                <Input
                  label="Grade name"
                  required
                  value={editForm.name}
                  onChange={(event) => setEditForm((current) => ({ ...current, name: event.target.value }))}
                />
              </div>
              <div className="w-full sm:w-32">
                <Input
                  label="Level"
                  type="number"
                  min={1}
                  max={99}
                  required
                  value={editForm.level}
                  onChange={(event) => setEditForm((current) => ({ ...current, level: event.target.value }))}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={savingEdit}>Save grade</Button>
                <Button type="button" variant="ghost" onClick={cancelEdit}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Company grades</CardTitle>
          <CardDescription>
            Default ladder: Staff (1) → … → General Manager (8). Assign on Add User later.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {loading ? <p className="px-5 pb-5 text-sm text-muted">Loading grades…</p> : null}
          {!loading ? (
            <Table
              caption="Company grades"
              rowKey="id"
              rows={grades}
              empty={<p className="px-6 py-10 text-sm text-muted">No grades yet.</p>}
              columns={[
                {
                  key: 'level',
                  header: 'Level',
                  render: (value) => (
                    <span className="tabular-nums text-sm font-semibold text-foreground">
                      {value}
                    </span>
                  ),
                },
                {
                  key: 'name',
                  header: 'Designation',
                  render: (value) => (
                    <p className="truncate text-sm font-medium text-foreground">{value}</p>
                  ),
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
        title="Delete grade?"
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
