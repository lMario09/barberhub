import { Loader2 } from 'lucide-react'

export function FullPageLoader({ label = 'Carregando...' }: { label?: string }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-canvas px-4 text-sm text-subtle"
      role="status"
      aria-live="polite"
    >
      <Loader2 size={22} className="animate-spin text-ink" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}

export function SectionLoader({ label = 'Carregando...' }: { label?: string }) {
  return (
    <div
      className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-surface px-4 py-10 text-sm text-subtle"
      role="status"
      aria-live="polite"
    >
      <Loader2 size={20} className="animate-spin text-ink" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
