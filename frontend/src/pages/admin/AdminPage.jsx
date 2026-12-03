/**
 * Super-admin Companies page.
 * Register companies and edit company name / admin login details.
 */
import { useEffect, useState } from 'react'
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmailInput, Input, PageHeader, PasswordInput, Table } from '../../design-system'
import { formatDate } from '../../design-system/utils/date'
import { api } from '../../lib/api'
import { DashboardShell } from '../../components/DashboardShell'

const emptyForm = { name: '', adminName: '', email: '', password: '' }

export default function AdminPage() {
  const [companies, setCompanies] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  async function loadCompanies() {
    const data = await api('/api/companies')
    setCompanies(data.companies)
  }

  useEffect(() => {
    let active = true
    api('/api/companies')
      .then((data) => {
        if (active) setCompanies(data.companies)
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

  function update(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  }

  function startEdit(company) {
    setEditingId(company.id)
    setError('')
    setNotice('')
    setForm({
      name: company.name || '',
      adminName: company.admin?.name || '',
      email: company.admin?.email || '',
      password: '',
    })
  }

  function cancelEdit() {
    setEditingId('')
    setForm(emptyForm)
    setError('')
    setNotice('')
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    try {
      if (editingId) {
        // Edit existing company + admin (password optional)
        await api(`/api/companies/${editingId}`, {
          method: 'PATCH',
          body: {
            name: form.name,
            adminName: form.adminName,
            email: form.email,
            password: form.password || undefined,
          },
        })
        setNotice('Company updated.')
        cancelEdit()
      } else {
        await api('/api/companies', {
          method: 'POST',
          body: {
            name: form.name,
            adminName: form.adminName,
            email: form.email,
            password: form.password,
          },
        })
        setForm(emptyForm)
        setNotice('Company registered. They can sign in with the email and password you set.')
      }
      await loadCompanies()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardShell title="Companies">
      <PageHeader
        title="Companies"
        description="Register a company and the account its admin will use to add employees and mark attendance."
      />
      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? 'Edit company' : 'Register company'}</CardTitle>
            <CardDescription>
              {editingId
                ? 'Update the company name or admin login. Leave password blank to keep the current one.'
                : 'This creates the company login. Share the email and password with them.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex flex-col gap-4" onSubmit={onSubmit}>
              {error ? <Alert tone="danger">{error}</Alert> : null}
              {notice ? <Alert tone="success" title={editingId ? 'Saved' : 'Company created'}>{notice}</Alert> : null}
              <Input label="Company name" required value={form.name} onChange={update('name')} />
              <Input label="Admin name" required value={form.adminName} onChange={update('adminName')} />
              <EmailInput label="Admin email" required value={form.email} onChange={update('email')} />
              <PasswordInput
                label={editingId ? 'New admin password' : 'Admin password'}
                required={!editingId}
                autoComplete="new-password"
                hint={editingId ? 'Optional — leave blank to keep the current password' : 'At least 8 characters'}
                value={form.password}
                onChange={update('password')}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="submit" loading={saving}>
                  {editingId ? 'Save changes' : 'Register company'}
                </Button>
                {editingId ? (
                  <Button type="button" variant="ghost" disabled={saving} onClick={cancelEdit}>
                    Cancel
                  </Button>
                ) : null}
              </div>
            </form>
          </CardContent>
        </Card>
        <Table
          caption="Registered companies"
          sortable
          rowKey="id"
          rows={companies}
          empty={loading ? <p className="px-6 py-10 text-sm text-muted">Loading companies…</p> : undefined}
          columns={[
            { key: 'name', header: 'Company', sortable: true },
            {
              key: 'admin',
              header: 'Admin',
              sortable: true,
              sortValue: (row) => row.admin?.name || '',
              render: (admin) => admin?.name || '—',
            },
            {
              key: 'email',
              header: 'Email',
              sortable: true,
              sortValue: (row) => row.admin?.email || '',
              render: (_, row) => row.admin?.email || '—',
            },
            { key: 'employeeCount', header: 'Employees', sortable: true },
            {
              key: 'createdAt',
              header: 'Registered',
              sortable: true,
              render: (value) => (value ? formatDate(new Date(value)) : '—'),
            },
            {
              key: 'actions',
              header: '',
              sortable: false,
              render: (_, row) => (
                <Button
                  type="button"
                  size="sm"
                  variant={editingId === row.id ? 'primary' : 'outline'}
                  onClick={() => startEdit(row)}
                >
                  Edit
                </Button>
              ),
            },
          ]}
        />
      </div>
    </DashboardShell>
  )
}
