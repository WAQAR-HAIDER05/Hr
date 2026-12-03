import { useEffect, useState } from 'react'
import { Alert, Badge, Card, CardContent, Container, buttonClasses } from '../../design-system'

export default function HomePage() {
  const [health, setHealth] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`API responded with ${res.status}`)
        return res.json()
      })
      .then((data) => setHealth(data))
      .catch((err) => setError(err.message))
  }, [])

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border bg-background">
        <Container className="flex h-navbar items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
              HR
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">New HR</span>
              <span className="block text-xs text-muted">Human resources</span>
            </span>
          </div>
          <a href="/design-system" className={buttonClasses({ size: 'sm' })}>
            Design system
          </a>
        </Container>
      </header>
      <Container className="py-16 sm:py-24">
        <div className="mx-auto max-w-xl">
          <Badge tone="secondary">Workspace</Badge>
          <h1 className="mt-4 text-4xl font-semibold tracking-display text-foreground">Human resources</h1>
          <p className="mt-3 text-base leading-7 text-muted">
            Vite, React, and Tailwind are connected to the Express API.
          </p>
          <Card className="mt-8">
            <CardContent>
              {health ? <Alert tone="success" title="API connected">{health.message}</Alert> : null}
              {error ? <Alert tone="danger" title="API unavailable">{error}</Alert> : null}
              {!health && !error ? <p className="text-sm text-muted">Checking API…</p> : null}
            </CardContent>
          </Card>
        </div>
      </Container>
    </div>
  )
}
