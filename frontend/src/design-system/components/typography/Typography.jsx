import { cn } from '../../utils/cn'

const headings = {
  1: 'text-4xl font-semibold tracking-display sm:text-5xl',
  2: 'text-3xl font-semibold tracking-display',
  3: 'text-2xl font-semibold tracking-tight',
  4: 'text-xl font-semibold',
  5: 'text-lg font-semibold',
  6: 'text-base font-semibold',
}

export function Heading({ level = 1, className, children, ...props }) {
  const Tag = `h${level}`
  return (
    <Tag className={cn(headings[level], 'text-foreground', className)} {...props}>
      {children}
    </Tag>
  )
}

const textSizes = {
  sm: 'text-sm leading-6',
  md: 'text-base leading-body',
  lg: 'text-lg leading-7',
}

const textTones = {
  default: 'text-foreground',
  muted: 'text-muted',
  primary: 'text-primary-dark',
  success: 'text-secondary-dark',
  danger: 'text-danger',
}

export function Text({
  size = 'md',
  tone = 'default',
  as: Tag = 'p',
  className,
  children,
  ...props
}) {
  return (
    <Tag className={cn(textSizes[size], textTones[tone], className)} {...props}>
      {children}
    </Tag>
  )
}

export function Label({ className, children, ...props }) {
  return (
    <label className={cn('text-label font-medium text-foreground', className)} {...props}>
      {children}
    </label>
  )
}

export function Caption({ className, children, ...props }) {
  return (
    <p className={cn('text-caption text-muted', className)} {...props}>
      {children}
    </p>
  )
}
