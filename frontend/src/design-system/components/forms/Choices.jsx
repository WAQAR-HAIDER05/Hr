import { useId, useState } from 'react'
import { cn } from '../../utils/cn'
import { useControllableState } from '../../hooks/useControllableState'

export function Checkbox({
  label,
  description,
  checked,
  defaultChecked = false,
  onChange,
  disabled,
  id,
  name,
}) {
  const autoId = useId()
  const inputId = id ?? autoId
  const [internal, setInternal] = useState(defaultChecked)
  const isControlled = checked !== undefined
  const current = isControlled ? checked : internal

  return (
    <label
      htmlFor={inputId}
      className={cn('flex items-start gap-3', disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer')}
    >
      <input
        id={inputId}
        name={name}
        type="checkbox"
        className="mt-0.5 size-4 rounded border-border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        checked={current}
        disabled={disabled}
        onChange={(event) => {
          if (!isControlled) setInternal(event.target.checked)
          onChange?.(event.target.checked, event)
        }}
      />
      {label || description ? (
        <span>
          {label ? <span className="block text-sm font-medium text-foreground">{label}</span> : null}
          {description ? <span className="mt-0.5 block text-xs leading-5 text-muted">{description}</span> : null}
        </span>
      ) : null}
    </label>
  )
}

export function RadioGroup({
  label,
  name,
  options = [],
  value,
  defaultValue,
  onChange,
  disabled,
}) {
  const autoName = useId()
  const groupName = name ?? autoName
  const [internal, setInternal] = useState(defaultValue ?? options[0]?.value)
  const current = value !== undefined ? value : internal

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      {label ? <legend className="mb-1 text-sm font-medium text-foreground">{label}</legend> : null}
      {options.map((option) => (
        <label key={option.value} className="flex cursor-pointer items-start gap-3">
          <input
            type="radio"
            name={groupName}
            value={option.value}
            checked={current === option.value}
            disabled={option.disabled}
            className="mt-0.5 size-4 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            onChange={() => {
              if (value === undefined) setInternal(option.value)
              onChange?.(option.value)
            }}
          />
          <span>
            <span className="block text-sm font-medium text-foreground">{option.label}</span>
            {option.description ? (
              <span className="mt-0.5 block text-xs leading-5 text-muted">{option.description}</span>
            ) : null}
          </span>
        </label>
      ))}
    </fieldset>
  )
}

export function Switch({
  label,
  description,
  checked,
  defaultChecked = false,
  onChange,
  disabled,
  id,
}) {
  const autoId = useId()
  const switchId = id ?? autoId
  const [on, setOn] = useControllableState({
    value: checked,
    defaultValue: defaultChecked,
    onChange,
  })

  return (
    <div className={cn('flex items-start justify-between gap-4', disabled && 'opacity-60')}>
      {label || description ? (
        <label htmlFor={switchId} className="min-w-0">
          {label ? <span className="block text-sm font-medium text-foreground">{label}</span> : null}
          {description ? <span className="mt-0.5 block text-xs leading-5 text-muted">{description}</span> : null}
        </label>
      ) : null}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={disabled}
        onClick={() => setOn(!on)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ease-standard',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2',
          on ? 'bg-primary' : 'bg-border',
          disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-sm transition-transform duration-150 ease-standard',
            on && 'translate-x-5',
          )}
        />
      </button>
    </div>
  )
}
