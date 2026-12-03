/**
 * Company admin leave history — all decided / in-progress leave with approval trail.
 */
import { useEffect, useState } from 'react'
import { Alert, Card, CardContent, CardDescription, CardHeader, CardTitle, PageHeader } from '../../design-system'
import { api } from '../../lib/api'
import { DashboardShell } from '../../components/DashboardShell'
import { LeaveHistoryList } from '../../components/LeaveHistoryList'

export default function LeaveHistoryPage() {
  const [requests, setRequests] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    api('/api/leaves/history')
      .then((data) => {
        if (active) setRequests(data.requests)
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

  return (
    <DashboardShell title="Leave history">
      <PageHeader
        title="Leave history"
        description="Company-wide leave requests and the HOD → HR → finance approval trail."
      />
      {error ? <Alert className="mt-6" tone="danger">{error}</Alert> : null}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>All leave activity</CardTitle>
          <CardDescription>Includes approved, rejected, and requests still moving through approval.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? <p className="text-sm text-muted">Loading history…</p> : (
            <LeaveHistoryList requests={requests} />
          )}
        </CardContent>
      </Card>
    </DashboardShell>
  )
}
