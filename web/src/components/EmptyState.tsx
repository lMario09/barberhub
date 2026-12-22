import type { ReactNode } from 'react'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description?: string
  action?: ReactNode
  compact?: boolean
}

export function EmptyState({ icon, title, description, action, compact = false }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-border bg-surface px-6 text-center ${
        compact ? 'py-8' : 'py-12 sm:py-14'
      }`}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-muted text-subtle">
        {icon}
      </span>
      <h3 className="mt-4 text-base font-medium tracking-tight text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-subtle">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
