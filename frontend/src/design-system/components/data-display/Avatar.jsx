import { cn } from '../../utils/cn'

const sizes = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-base',
}

const statusColors = {
  online: 'bg-secondary',
  busy: 'bg-danger',
  away: 'bg-warning',
  offline: 'bg-disabled',
}

export function Avatar({ name = '', src, alt = '', size = 'md', status, className }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      {src ? (
        <img src={src} alt={alt || name} className={cn('rounded-full object-cover', sizes[size])} />
      ) : (
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full bg-primary-light font-semibold text-primary-dark',
            sizes[size],
          )}
          aria-hidden={alt === ''}
        >
          {initials || '?'}
        </span>
      )}
      {status ? (
        <span
          className={cn('absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-background', statusColors[status])}
          aria-label={status}
        />
      ) : null}
    </span>
  )
}

export function AvatarGroup({ people = [], max = 4, size = 'sm' }) {
  const visible = people.slice(0, max)
  const extra = people.length - visible.length
  return (
    <div className="flex items-center">
      {visible.map((person, index) => (
        <Avatar
          key={person.name}
          {...person}
          size={size}
          className={cn(index > 0 && '-ml-2 ring-2 ring-background')}
        />
      ))}
      {extra > 0 ? (
        <span className="ml-2 text-xs font-medium text-muted">+{extra}</span>
      ) : null}
    </div>
  )
}
