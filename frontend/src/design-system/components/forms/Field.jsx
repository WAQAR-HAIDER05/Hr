import { useId } from 'react'
import { cn } from '../../utils/cn'
import { controlClass, controlErrorClass, errorClass, hintClass, labelClass, successTextClass } from '../../utils/styles'

export function FieldMessage({ id, error, hint, success }) {
  if (!error && !hint && !success) return null
  const message = error || success || hint
  const className = error ? errorClass : success ? successTextClass : hintClass
  return (
    <p id={id} className={className} role={error ? 'alert' : undefined}>
      {message}
    </p>
  )
}

export function FormField({
  label,
  hint,
  error,
  success,
  required,
  htmlFor,
  children,
  className,
}) {
  const messageId = useId()
  return (
    <div className={cn('flex w-full flex-col gap-1.5', className)}>
      {label ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      {children}
      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}

export function Input({
  label,
  hint,
  error,
  success,
  required,
  id,
  leading,
  trailing,
  className,
  ...props
}) {
  const autoId = useId()
  const inputId = id ?? autoId
  const messageId = `${inputId}-message`
  const described = error || hint || success ? messageId : undefined

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label ? (
        <label htmlFor={inputId} className={labelClass}>
          {label}
          {required ? <span className="ml-0.5 text-danger">*</span> : null}
        </label>
      ) : null}
      <div className="relative">
        {leading ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
            {leading}
          </span>
        ) : null}
        <input
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={described}
          className={cn(
            controlClass,
            leading && 'pl-10',
            trailing && 'pr-12',
            error && controlErrorClass,
            className,
          )}
          {...props}
        />
        {trailing ? (
          <span className="absolute inset-y-0 right-1 flex items-center">{trailing}</span>
        ) : null}
      </div>
      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}
