/**
 * Placeholder home for HOD / HR / finance after role assignment.
 * Approval queues will replace this content later.
 */
import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from '../design-system'
import { useAuth } from '../lib/auth'
import { DashboardShell } from '../components/DashboardShell'

const COPY = {
  hod: {
    title: 'HOD workspace',
    description: 'You are assigned as a head of department. Leave and overtime approvals will appear here next.',
  },
  hr: {
    title: 'HR workspace',
    description: 'You are assigned as an HR manager. Leave approval queues will appear here next.',
  },
  finance: {
    title: 'Finance workspace',
    description: 'You are assigned as a finance manager. Final leave approvals will appear here next.',
  },
}

export default function RoleHomePage() {
  const { user } = useAuth()
  const copy = COPY[user.role] || {
    title: 'Workspace',
    description: 'Your role dashboard will appear here.',
  }

  return (
    <DashboardShell title={copy.title}>
      <PageHeader title={copy.title} description={copy.description} />
      <Card className="mt-6 max-w-2xl">
        <CardHeader>
          <CardTitle>Role assigned</CardTitle>
          <CardDescription>
            {user.name} · {user.company?.name || 'Company'}
            {user.department?.name ? ` · ${user.department.name}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Alert tone="info">
            Approval workflows are not live yet. Your company admin can change your role anytime from User management.
          </Alert>
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
