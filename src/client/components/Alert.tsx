import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import type { ReactNode } from 'react'

type AlertVariant = 'error' | 'success' | 'info'

interface AlertProps {
  variant?: AlertVariant
  children: ReactNode
  onDismiss?: () => void
  className?: string
}

const VARIANT_STYLES: Record<AlertVariant, string> = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  info: 'border-border bg-muted text-ink',
}

const VARIANT_ICONS = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
} as const

export function Alert({ variant = 'info', children, onDismiss, className = '' }: AlertProps) {
  const Icon = VARIANT_ICONS[variant]

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm leading-relaxed ${VARIANT_STYLES[variant]} ${className}`}
    >
      <Icon size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="-my-2.5 -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md transition-colors duration-150 hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"
          aria-label="Fechar aviso"
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
