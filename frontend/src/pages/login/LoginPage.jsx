import { useState } from 'react'
import { Alert, Button, Card, CardContent, EmailInput, PasswordInput } from '../../design-system'
import { useAuth } from '../../lib/auth'

export default function LoginPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email.trim(), password)
    } catch (err) {
      setError(err.message || 'Email or password is incorrect')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
            HR
          </span>
          <span>
            <span className="block text-sm font-semibold text-foreground">New HR</span>
            <span className="block text-xs text-muted">Sign in to continue</span>
          </span>
        </div>
        <Card>
          <CardContent>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome back</h1>
            <p className="mt-2 text-sm leading-6 text-muted">
              Super admins, companies, and employees all sign in here. You will land on the page for your role.
            </p>
            <form className="mt-6 flex flex-col gap-4" onSubmit={onSubmit}>
              {error ? <Alert tone="danger" title="Could not sign in">{error}</Alert> : null}
              <EmailInput
                label="Email"
                required
                value={email}
                autoComplete="username"
                onChange={(event) => setEmail(event.target.value)}
              />
              <PasswordInput
                label="Password"
                required
                value={password}
                autoComplete="current-password"
                onChange={(event) => setPassword(event.target.value)}
              />
              <Button type="submit" fullWidth loading={loading}>
                Sign in
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
