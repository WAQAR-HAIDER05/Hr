import { useId, useRef, useState } from 'react'
import { Calendar as CalendarIcon, X } from 'lucide-react'
import { Calendar } from '../advanced/Calendar'
import { IconButton } from '../buttons/Button'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn } from '../../utils/cn'
import { formatDate } from '../../utils/date'
import { controlClass, controlErrorClass, labelClass, menuClass } from '../../utils/styles'
import { FieldMessage } from './Field'

export function DatePicker({
  label,
  hint,
  error,
  success,
  required,
  value,
  defaultValue = null,
  onChange,
  placeholder = 'Choose a date',
  disabled,
  id,
}) {
  const autoId = useId()
  const inputId = id ?? autoId
  const messageId = `${inputId}-message`
  const [internal, setInternal] = useState(defaultValue)
  const selected = value !== undefined ? value : internal
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useClickOutside(ref, () => setOpen(false), open)

  const commit = (next) => {
    if (value === undefined) setInternal(next)
    onChange?.(next)
    if (next) setOpen(false)
  }

  return (
    <div className="relative flex w-full flex-col gap-1.5" ref={ref}>
      {label ? (
        <label htmlFor={inputId} className={labelClass}>
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      <div className="relative">
        <button
          id={inputId}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint || success ? messageId : undefined}
          onClick={() => setOpen((current) => !current)}
          className={cn(controlClass, 'flex items-center justify-between text-left', error && controlErrorClass)}
        >
          <span className={cn(!selected && 'text-disabled')}>{selected ? formatDate(selected) : placeholder}</span>
          <CalendarIcon className="size-4 text-muted" aria-hidden="true" />
        </button>
        {selected ? (
          <span className="absolute inset-y-0 right-9 flex items-center">
            <IconButton label="Clear date" icon={X} variant="ghost" size="sm" onClick={() => commit(null)} />
          </span>
        ) : null}
      </div>
      {open ? (
        <div className={cn(menuClass, 'absolute top-full left-0 z-[var(--ds-z-dropdown)] mt-2 w-[20rem] p-3')} role="dialog" aria-label={label || 'Choose a date'}>
          <Calendar value={selected} onChange={commit} />
        </div>
      ) : null}
      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}
