import { useId, useRef, useState } from 'react'
import { FileText, Upload, X } from 'lucide-react'
import { cn } from '../../utils/cn'
import { labelClass } from '../../utils/styles'
import { FieldMessage } from './Field'
import { IconButton } from '../buttons/Button'

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function FileUpload({
  label = 'Upload files',
  hint,
  error,
  success,
  accept,
  multiple = true,
  disabled,
  onFiles,
}) {
  const inputId = useId()
  const messageId = `${inputId}-message`
  const inputRef = useRef(null)
  const [files, setFiles] = useState([])
  const [dragging, setDragging] = useState(false)

  const addFiles = (list) => {
    const incoming = [...list]
    const next = multiple ? [...files, ...incoming] : incoming.slice(0, 1)
    setFiles(next)
    onFiles?.(next)
  }

  const removeFile = (index) => {
    const next = files.filter((_, itemIndex) => itemIndex !== index)
    setFiles(next)
    onFiles?.(next)
  }

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label ? (
        <label htmlFor={inputId} className={labelClass}>
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          'rounded-xl border border-dashed border-border bg-surface px-4 py-8 text-center transition-colors',
          dragging && 'border-primary bg-primary-light',
          error && 'border-danger bg-danger-light',
          disabled && 'pointer-events-none opacity-60',
        )}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          if (event.dataTransfer.files?.length) addFiles(event.dataTransfer.files)
        }}
      >
        <Upload className="mx-auto size-5 text-primary" aria-hidden="true" />
        <p className="mt-3 text-sm font-medium text-foreground">Drop files here, or browse</p>
        <p className="mt-1 text-xs text-muted">PDF, images, and documents</p>
        <button
          type="button"
          className="mt-4 inline-flex h-control-sm items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-surface"
          onClick={() => inputRef.current?.click()}
        >
          Browse files
        </button>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="sr-only"
          aria-describedby={error || hint || success ? messageId : undefined}
          onChange={(event) => {
            if (event.target.files?.length) addFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
      {files.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-2"
            >
              <FileText className="size-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-foreground">{file.name}</span>
                <span className="block text-xs text-muted">{formatSize(file.size)}</span>
              </span>
              <IconButton label={`Remove ${file.name}`} icon={X} variant="ghost" size="sm" onClick={() => removeFile(index)} />
            </li>
          ))}
        </ul>
      ) : null}
      <FieldMessage id={messageId} error={error} hint={hint} success={success} />
    </div>
  )
}
