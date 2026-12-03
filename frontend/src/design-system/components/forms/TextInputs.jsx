import { useState } from 'react'
import { Eye, EyeOff, Minus, Plus, Search } from 'lucide-react'
import { IconButton } from '../buttons/Button'
import { Input } from './Field'
import { cn } from '../../utils/cn'

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false)

  return (
    <Input
      autoComplete="current-password"
      {...props}
      type={visible ? 'text' : 'password'}
      trailing={
        <IconButton
          label={visible ? 'Hide password' : 'Show password'}
          icon={visible ? EyeOff : Eye}
          variant="ghost"
          size="sm"
          onClick={() => setVisible((value) => !value)}
        />
      }
    />
  )
}

export function EmailInput(props) {
  return <Input autoComplete="email" inputMode="email" {...props} type="email" />
}

export function NumberInput({
  value,
  defaultValue,
  onChange,
  min,
  max,
  step = 1,
  ...props
}) {
  const [internal, setInternal] = useState(defaultValue ?? '')
  const current = value !== undefined ? value : internal

  const commit = (next) => {
    if (next === '' || next === null || Number.isNaN(next)) {
      if (value === undefined) setInternal('')
      onChange?.('')
      return
    }
    let resolved = Number(next)
    if (min !== undefined && resolved < Number(min)) resolved = Number(min)
    if (max !== undefined && resolved > Number(max)) resolved = Number(max)
    if (value === undefined) setInternal(resolved)
    onChange?.(resolved)
  }

  const numeric = current === '' || current === undefined ? null : Number(current)

  return (
    <Input
      {...props}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={current}
      onChange={(event) => commit(event.target.value === '' ? '' : Number(event.target.value))}
      trailing={
        <span className="mr-1 flex flex-col overflow-hidden rounded-md border border-border">
          <button
            type="button"
            className="flex h-4 w-6 items-center justify-center text-muted hover:bg-surface hover:text-foreground"
            aria-label="Increase value"
            onClick={() => commit((numeric ?? 0) + Number(step))}
          >
            <Plus className="size-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={cn(
              'flex h-4 w-6 items-center justify-center border-t border-border text-muted hover:bg-surface hover:text-foreground',
            )}
            aria-label="Decrease value"
            onClick={() => commit((numeric ?? 0) - Number(step))}
          >
            <Minus className="size-3" aria-hidden="true" />
          </button>
        </span>
      }
    />
  )
}

export function SearchInput(props) {
  return (
    <Input
      type="search"
      placeholder="Search"
      {...props}
      leading={props.leading ?? <Search className="size-4" aria-hidden="true" />}
    />
  )
}
