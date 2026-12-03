import { useId } from 'react'
import { cn } from '../../utils/cn'
import { controlClass, controlErrorClass, labelClass } from '../../utils/styles'
import { FieldMessage } from './Field'

export function Textarea({
  label,
  hint,
  error,
  success,
  required,
  id,
  className,
  rows = 4,
  ...props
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
      <textarea
        id={inputId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint || success ? messageId : undefined}
        className={cn(
          controlClass,
          'h-auto min-h-28 resize-y py-2.5 leading-6',
          error && controlErrorClass,
          className,
        )}
        {...props}
      />
      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}
