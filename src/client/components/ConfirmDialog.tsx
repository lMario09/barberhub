import { Loader2 } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Alert } from './Alert'
import { Modal } from './Modal'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
  error?: string | null
  onCancel: () => void
  onConfirm: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Excluir',
  cancelLabel = 'Cancelar',
  loading = false,
  error = null,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const descriptionId = useId()

  return (
    <Modal
      open={open}
      title={title}
      describedBy={descriptionId}
      onClose={onCancel}
      busy={loading}
    >
      <div className="space-y-5">
        <div id={descriptionId} className="text-sm leading-relaxed text-subtle">
          {description}
        </div>
        {error && <Alert variant="error">{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={loading}
            data-autofocus
          >
            {cancelLabel}
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={loading}>
            {loading && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  )
}
