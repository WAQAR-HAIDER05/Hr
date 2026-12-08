import { useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn } from '../../utils/cn'
import { controlClass, controlErrorClass, labelClass, menuClass, scrollableMenuClass } from '../../utils/styles'
import { FieldMessage } from './Field'

export function Select({
  label,
  hint,
  error,
  success,
  required,
  id,
  options = [],
  placeholder = 'Select an option',
  className,
  value,
  defaultValue,
  onChange,
  disabled,
  name,
}) {
  const autoId = useId()
  const inputId = id ?? autoId
  const messageId = `${inputId}-message`

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label ? (
        <label htmlFor={inputId} className={labelClass}>
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      <div className="relative">
        <select
          id={inputId}
          name={name}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint || success ? messageId : undefined}
          onChange={(event) => onChange?.(event.target.value, event)}
          {...(value !== undefined ? { value } : { defaultValue: defaultValue ?? '' })}
          className={cn(
            controlClass,
            'appearance-none pr-10',
            error && controlErrorClass,
            className,
          )}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>
      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}

export function MultiSelect({
  label,
  hint,
  error,
  success,
  required,
  options = [],
  value,
  defaultValue = [],
  onChange,
  placeholder = 'Select options',
  disabled,
  showSelectedCards = true,
}) {
  const [internal, setInternal] = useState(defaultValue)
  const selected = value ?? internal
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const autoId = useId()
  const messageId = `${autoId}-message`

  useClickOutside(ref, () => setOpen(false), open)

  const setSelected = (next) => {
    if (value === undefined) setInternal(next)
    onChange?.(next)
  }

  const toggle = (optionValue) => {
    const next = selected.includes(optionValue)
      ? selected.filter((item) => item !== optionValue)
      : [...selected, optionValue]
    setSelected(next)
  }

  const remove = (optionValue) => {
    setSelected(selected.filter((item) => item !== optionValue))
  }

  const selectedOptions = useMemo(() => {
    const byValue = new Map(options.map((option) => [option.value, option]))
    return selected
      .map((item) => byValue.get(item) || { value: item, label: String(item) })
      .filter(Boolean)
  }, [options, selected])

  const allSelected = options.length > 0 && selectedOptions.length >= options.length
  const cardsToShow = allSelected ? [] : selectedOptions

  const triggerLabel = selectedOptions.length === 0 || allSelected
    ? placeholder
    : selectedOptions.length === 1
      ? selectedOptions[0].label
      : `${selectedOptions.length} selected`

  return (
    <div className="flex w-full flex-col gap-1.5" ref={ref}>
      {label ? (
        <span id={autoId} className={labelClass}>
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </span>
      ) : null}
      <div className="relative">
        <button
          type="button"
          className={cn(controlClass, 'flex items-center justify-between gap-2 text-left', error && controlErrorClass)}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-labelledby={label ? autoId : undefined}
          aria-describedby={error || hint || success ? messageId : undefined}
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
        >
          <span className={cn('truncate', selectedOptions.length === 0 && 'text-disabled')}>
            {triggerLabel}
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
        </button>
        {open ? (
          <div
            className={cn(menuClass, scrollableMenuClass, 'absolute top-full right-0 left-0 z-[var(--ds-z-dropdown)] mt-2')}
            role="listbox"
            aria-multiselectable="true"
          >
            {options.map((option) => {
              const active = selected.includes(option.value)
              return (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-foreground hover:bg-surface"
                  onClick={() => toggle(option.value)}
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded border',
                      active ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background',
                    )}
                  >
                    {active ? <Check className="size-3" aria-hidden="true" /> : null}
                  </span>
                  <span className="min-w-0 truncate">{option.label}</span>
                </button>
              )
            })}
          </div>
        ) : null}
      </div>

      {showSelectedCards && cardsToShow.length > 0 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {cardsToShow.map((option) => (
            <div
              key={option.value}
              className="flex items-start justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5"
            >
              <div className="min-w-0">
                {label ? <p className="text-[11px] uppercase tracking-wide text-muted">{label}</p> : null}
                <p className="mt-0.5 truncate text-sm font-semibold text-foreground">{option.label}</p>
              </div>
              <button
                type="button"
                className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted hover:bg-background hover:text-foreground"
                aria-label={`Remove ${option.label}`}
                disabled={disabled}
                onClick={() => remove(option.value)}
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}
