import { cn } from '../utils/cn'

const widths = {
  sm: 'max-w-3xl',
  md: 'max-w-5xl',
  lg: 'max-w-6xl',
  xl: 'max-w-7xl',
}

export function Container({ size = 'lg', className, children }) {
  return <div className={cn('mx-auto w-full px-4 sm:px-6', widths[size], className)}>{children}</div>
}
