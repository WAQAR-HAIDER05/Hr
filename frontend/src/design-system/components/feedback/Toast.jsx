import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { cn } from '../../utils/cn'

const ToastContext = createContext(null)

const tones = {
  info: { icon: Info, iconClass: 'text-primary' },
  success: { icon: CircleCheck, iconClass: 'text-secondary-dark' },
  warning: { icon: TriangleAlert, iconClass: 'text-warning-dark' },
  danger: { icon: CircleAlert, iconClass: 'text-danger' },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const toast = useCallback(
    (options) => {
      const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`
      const next = {
        id,
        title: options.title,
        description: options.description,
        tone: options.tone ?? 'info',
        duration: options.duration ?? 4000,
      }
      setToasts((current) => [...current, next])
      if (next.duration > 0) {
        window.setTimeout(() => dismiss(id), next.duration)
      }
      return id
    },
    [dismiss],
  )

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed right-4 bottom-4 z-[var(--ds-z-toast)] flex w-[min(100%-2rem,22rem)] flex-col gap-2"
        aria-live="polite"
        aria-relevant="additions"
      >
        {toasts.map((item) => {
          const tone = tones[item.tone] ?? tones.info
          const Icon = tone.icon
          return (
            <div
              key={item.id}
              className="pointer-events-auto flex animate-toast-in gap-3 rounded-xl border border-border bg-background p-3 shadow-lg"
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', tone.iconClass)} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{item.title}</p>
                {item.description ? <p className="mt-0.5 text-sm leading-5 text-muted">{item.description}</p> : null}
              </div>
              <button
                type="button"
                className="text-muted hover:text-foreground"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within ToastProvider')
  }
  return context
}
