import { cn } from '../../utils/cn'
import { Spinner } from '../feedback/Spinner'

const variants = {
  primary: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover',
  secondary: 'bg-secondary-hover text-secondary-foreground shadow-xs hover:bg-secondary-dark',
  accent: 'bg-accent text-accent-foreground shadow-xs hover:bg-accent-hover',
  outline: 'border border-border bg-background text-foreground shadow-xs hover:bg-surface',
  ghost: 'bg-transparent text-foreground hover:bg-surface',
  danger: 'bg-danger text-danger-foreground shadow-xs hover:bg-danger-hover',
  success: 'bg-secondary-hover text-secondary-foreground shadow-xs hover:bg-secondary-dark',
}

const sizes = {
  sm: 'h-control-sm gap-1.5 px-3 text-xs',
  md: 'h-control-md gap-2 px-3.5 text-sm',
  lg: 'h-control-lg gap-2 px-4 text-base',
}

const iconOnlySizes = {
  sm: 'size-control-sm',
  md: 'size-control-md',
  lg: 'size-control-lg',
}

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  iconOnly = false,
  fullWidth = false,
  className,
} = {}) {
  return cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg font-medium transition-colors duration-150 ease-standard',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
    'disabled:pointer-events-none disabled:border-transparent disabled:bg-surface disabled:text-disabled disabled:shadow-none',
    iconOnly ? 'p-0' : 'whitespace-nowrap',
    variants[variant] ?? variants.primary,
    iconOnly ? iconOnlySizes[size] : sizes[size],
    fullWidth && 'w-full',
    className,
  )
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  iconOnly = false,
  fullWidth = false,
  leadingIcon: LeadingIcon,
  trailingIcon: TrailingIcon,
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, iconOnly, fullWidth, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <Spinner size="sm" label="Loading" />
      ) : (
        <>
          {LeadingIcon ? <LeadingIcon className="size-4" aria-hidden="true" /> : null}
          {children}
          {TrailingIcon ? <TrailingIcon className="size-4" aria-hidden="true" /> : null}
        </>
      )}
    </button>
  )
}

export function IconButton({ label, icon: Icon, children, ...props }) {
  return (
    <Button iconOnly aria-label={label} {...props}>
      {Icon ? <Icon className="size-4" aria-hidden="true" /> : children}
    </Button>
  )
}
