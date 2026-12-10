import { useEffect, useState } from 'react'
import { Alert, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '../design-system'
import { api } from '../lib/api'

function formatTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function TimeClockCard({ onChanged }) {
  const [today, setToday] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(() => Date.now())

  async function load() {
    setLoading(true)
    setError('')
    try {
      const data = await api('/api/timeclock/today')
      setToday(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    if (!today?.open) return undefined
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [today?.open])

  async function clockIn() {
    setBusy(true)
    setError('')
    try {
      const data = await api('/api/timeclock/clock-in', { method: 'POST' })
      setToday(data)
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function clockOut() {
    setBusy(true)
    setError('')
    try {
      const data = await api('/api/timeclock/clock-out', { method: 'POST' })
      setToday(data)
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const open = today?.open
  const elapsed = open ? now - new Date(open.clockIn).getTime() : 0
  const openFromPriorDay = open && today?.date && open.date && open.date !== today.date
  const status = loading
    ? 'Checking today’s punches…'
    : open
      ? openFromPriorDay
        ? `Still clocked in from ${open.date} · since ${formatTime(open.clockIn)}`
        : `Clocked in since ${formatTime(open.clockIn)}`
      : today?.hours > 0
        ? `Done for today · ${today.hours}h`
        : 'Not clocked in'

  return (
    <Card>
      <CardHeader>
        <CardTitle>Time clock</CardTitle>
        <CardDescription>Clock in when you start, clock out when you finish. Hours sync to your attendance sheet.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted">{status}</p>
            {open ? (
              <p className="mt-2 font-mono text-3xl font-semibold tracking-tight text-foreground">{formatElapsed(elapsed)}</p>
            ) : (
              <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">
                {today?.hours != null ? `${today.hours}h` : '—'}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            {open ? (
              <Button variant="primary" loading={busy} onClick={clockOut}>Clock out</Button>
            ) : (
              <Button variant="primary" loading={busy || loading} onClick={clockIn}>Clock in</Button>
            )}
          </div>
        </div>
        {today?.punches?.length ? (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {today.punches.map((punch) => (
              <li key={punch.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="text-foreground">
                  {formatTime(punch.clockIn)}
                  <span className="text-muted"> → </span>
                  {punch.clockOut ? formatTime(punch.clockOut) : 'now'}
                </span>
                <span className="text-muted">{punch.clockOut ? `${punch.hours}h` : 'Open'}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  )
}
