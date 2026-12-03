import { useEffect } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function useFocusTrap(active, ref) {
  useEffect(() => {
    if (!active || !ref.current) return undefined

    const node = ref.current
    const previouslyFocused = document.activeElement

    const focusable = () =>
      [...node.querySelectorAll(FOCUSABLE)].filter((element) => element.tabIndex !== -1)

    const initial = focusable()
    ;(initial[0] ?? node).focus()

    const onKeyDown = (event) => {
      if (event.key !== 'Tab') return
      const items = focusable()
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    node.addEventListener('keydown', onKeyDown)
    return () => {
      node.removeEventListener('keydown', onKeyDown)
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus()
    }
  }, [active, ref])
}
