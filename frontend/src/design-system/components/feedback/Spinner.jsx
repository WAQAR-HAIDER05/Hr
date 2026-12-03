import { cn } from '../../utils/cn'

const sizes = {
  sm: 'size-3.5',
  md: 'size-4',
  lg: 'size-6',
  xl: 'size-8',
}

export function Spinner({ size = 'md', label = 'Loading', className }) {
  return (
    <span role="status" className={cn('inline-flex shrink-0', className)}>
      <svg
        className={cn('animate-spin', sizes[size])}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" className="opacity-25" />
        <path
          d="M21 12a9 9 0 0 0-9-9"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  )
}
