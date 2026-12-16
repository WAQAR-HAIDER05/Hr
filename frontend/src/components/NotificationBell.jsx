/**
 * In-app notification bell for company admin portal.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Bell } from 'lucide-react'
import { Badge, Button, cn } from '../design-system'
import { api } from '../lib/api'
import { navigate } from '../lib/nav'

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const rootRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api('/api/notifications')
      setItems(data.notifications || [])
      setUnreadCount(data.unreadCount || 0)
    } catch {
      // keep prior list
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 60_000)
    return () => window.clearInterval(timer)
  }, [load])

  useEffect(() => {
    if (!open) return undefined
    function onDocClick(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  async function markRead(id) {
    try {
      await api(`/api/notifications/${id}/read`, { method: 'POST' })
      setItems((current) => current.map((item) => (
        item.id === id ? { ...item, read: true } : item
      )))
      setUnreadCount((count) => Math.max(0, count - 1))
    } catch {
      // ignore
    }
  }

  async function markAllRead() {
    try {
      await api('/api/notifications/read-all', { method: 'POST' })
      setItems((current) => current.map((item) => ({ ...item, read: true })))
      setUnreadCount(0)
    } catch {
      // ignore
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className={cn(
          'relative inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-foreground transition hover:bg-surface',
          open && 'bg-surface',
        )}
        aria-label="Notifications"
        onClick={() => {
          setOpen((value) => !value)
          if (!open) load()
        }}
      >
        <Bell className="size-4" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-border bg-background shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <p className="text-sm font-semibold text-foreground">Notifications</p>
            <div className="flex items-center gap-1">
              {unreadCount > 0 ? (
                <Button type="button" size="sm" variant="ghost" onClick={markAllRead}>
                  Mark all read
                </Button>
              ) : null}
              <Badge tone={unreadCount ? 'danger' : 'primary'}>{unreadCount}</Badge>
            </div>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {loading && !items.length ? (
              <p className="px-3 py-4 text-sm text-muted">Loading…</p>
            ) : null}
            {!loading && !items.length ? (
              <p className="px-3 py-4 text-sm text-muted">
                No in-app alerts yet. Due-today reminders appear here for company admins.
              </p>
            ) : null}
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cn(
                  'block w-full border-b border-border/70 px-3 py-3 text-left transition hover:bg-surface',
                  !item.read && 'bg-primary-light/30',
                )}
                onClick={() => {
                  if (!item.read) markRead(item.id)
                  setOpen(false)
                  navigate(item.link || '/company/notifications')
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  {!item.read ? <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" /> : null}
                </div>
                {item.body ? <p className="mt-1 text-xs text-muted">{item.body}</p> : null}
              </button>
            ))}
          </div>
          <div className="border-t border-border px-3 py-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => {
                setOpen(false)
                navigate('/company/notifications')
              }}
            >
              Open reminder schedule
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
