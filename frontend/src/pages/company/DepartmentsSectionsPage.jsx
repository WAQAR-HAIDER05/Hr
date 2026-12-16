/**
 * Company — Departments & Sections (configure org before Add User).
 * Fallback: if a department has no sections, section options use the department name.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  PageHeader,
  Select,
} from '../../design-system'
import { api } from '../../lib/api'
import { DashboardShell } from '../../components/DashboardShell'

export default function DepartmentsSectionsPage() {
  const [departments, setDepartments] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [newDept, setNewDept] = useState('')
  const [newSection, setNewSection] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [savingDept, setSavingDept] = useState(false)
  const [savingSection, setSavingSection] = useState(false)
  const [removingSection, setRemovingSection] = useState('')

  async function loadDepartments() {
    const data = await api('/api/departments')
    setDepartments(data.departments || [])
    return data.departments || []
  }

  useEffect(() => {
    let active = true
    api('/api/departments')
      .then((data) => {
        if (!active) return
        const list = data.departments || []
        setDepartments(list)
        if (list.length && !selectedId) setSelectedId(list[0].id)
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

  const selected = useMemo(
    () => departments.find((item) => item.id === selectedId) || null,
    [departments, selectedId],
  )

  const configuredSections = selected?.sections || []
  const displaySections = configuredSections.length
    ? configuredSections
    : (selected?.name ? [selected.name] : [])

  async function createDepartment(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSavingDept(true)
    try {
      const data = await api('/api/departments', {
        method: 'POST',
        body: { name: newDept },
      })
      setNewDept('')
      setNotice('Department created.')
      const list = await loadDepartments()
      if (data.department?.id) setSelectedId(data.department.id)
      else if (list[0]) setSelectedId(list[0].id)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingDept(false)
    }
  }

  async function createSection(event) {
    event.preventDefault()
    if (!selectedId) return
    setError('')
    setNotice('')
    setSavingSection(true)
    try {
      await api(`/api/departments/${selectedId}/sections`, {
        method: 'POST',
        body: { name: newSection },
      })
      setNewSection('')
      setNotice('Section created.')
      await loadDepartments()
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingSection(false)
    }
  }

  async function removeSection(name) {
    if (!selectedId) return
    setError('')
    setNotice('')
    setRemovingSection(name)
    try {
      await api(`/api/departments/${selectedId}/sections/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      })
      setNotice('Section removed.')
      await loadDepartments()
    } catch (err) {
      setError(err.message)
    } finally {
      setRemovingSection('')
    }
  }

  return (
    <DashboardShell title="Departments & Sections">
      <PageHeader
        title="Departments & Sections"
        description="Configure organizational units before employee onboarding. Order: Company → Department → Section → Position."
      />

      {error ? <Alert className="mt-4" tone="danger">{error}</Alert> : null}
      {notice ? <Alert className="mt-4" tone="success">{notice}</Alert> : null}
      {loading ? <p className="mt-4 text-sm text-muted">Loading…</p> : null}

      {!loading ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Departments</CardTitle>
              <CardDescription>Create departments used on Add User.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <ul className="divide-y divide-border">
                {departments.length === 0 ? (
                  <li className="py-3 text-sm text-muted">No departments yet.</li>
                ) : (
                  departments.map((dept) => (
                    <li key={dept.id} className="flex items-center justify-between gap-3 py-3">
                      <button
                        type="button"
                        className="min-w-0 text-left"
                        onClick={() => setSelectedId(dept.id)}
                      >
                        <p className={`truncate text-sm font-medium ${selectedId === dept.id ? 'text-primary' : 'text-foreground'}`}>
                          {dept.name}
                        </p>
                        <p className="text-xs text-muted">
                          {(dept.sections || []).length
                            ? `${dept.sections.length} section${dept.sections.length === 1 ? '' : 's'}`
                            : 'Uses department name as section'}
                        </p>
                      </button>
                      {selectedId === dept.id ? <Badge tone="primary">Selected</Badge> : null}
                    </li>
                  ))
                )}
              </ul>

              <form onSubmit={createDepartment} className="flex flex-col gap-3 border-t border-border pt-4">
                <Input
                  label="New department"
                  value={newDept}
                  onChange={(event) => setNewDept(event.target.value)}
                  placeholder="Department name"
                />
                <Button type="submit" disabled={savingDept || !newDept.trim()}>
                  {savingDept ? 'Adding…' : '+ Add department'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sections</CardTitle>
              <CardDescription>
                Sub-divide a department (e.g. Sales & Marketing → Outside Sales, Telesales).
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Select
                label="Department"
                value={selectedId}
                onChange={setSelectedId}
                options={departments.map((dept) => ({ value: dept.id, label: dept.name }))}
                placeholder={departments.length ? 'Select department' : 'Add a department first'}
                disabled={!departments.length}
              />

              {!selected ? (
                <p className="text-sm text-muted">Select a department to manage sections.</p>
              ) : (
                <>
                  <ul className="divide-y divide-border">
                    {displaySections.map((name) => {
                      const isFallback = !configuredSections.length
                      return (
                        <li key={name} className="flex items-center justify-between gap-3 py-3">
                          <div>
                            <p className="text-sm font-medium text-foreground">{name}</p>
                            <p className="text-xs text-muted">
                              {isFallback ? 'Department fallback' : 'Configured'}
                            </p>
                          </div>
                          {!isFallback ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={removingSection === name}
                              onClick={() => removeSection(name)}
                            >
                              {removingSection === name ? 'Removing…' : 'Remove'}
                            </Button>
                          ) : null}
                        </li>
                      )
                    })}
                  </ul>

                  <form onSubmit={createSection} className="flex flex-col gap-3 border-t border-border pt-4">
                    <Input
                      label="New section"
                      value={newSection}
                      onChange={(event) => setNewSection(event.target.value)}
                      placeholder="Section name"
                    />
                    <Button type="submit" disabled={savingSection || !newSection.trim()}>
                      {savingSection ? 'Adding…' : '+ Add section'}
                    </Button>
                  </form>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </DashboardShell>
  )
}
