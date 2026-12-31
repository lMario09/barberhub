import { Loader2, Package, Pencil, Plus, RefreshCw, Scissors, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '../../components/Alert'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { SectionLoader } from '../../components/Loading'
import { api, getErrorMessage } from '../../lib/api'
import { CATALOG_COPY, type CatalogKind } from '../../lib/catalog-config'
import { formatPrice } from '../../lib/format'
import type { CatalogItem } from '../../types'
import { CatalogItemFormModal } from './CatalogItemFormModal'

type CatalogResponse = Partial<Record<CatalogKind, CatalogItem[]>>

type FormModalState =
  | { mode: 'create' }
  | { mode: 'edit'; item: CatalogItem }

type Notice = { variant: 'success' | 'error'; message: string }

export function CatalogSection({ kind }: { kind: CatalogKind }) {
  const copy = CATALOG_COPY[kind]

  const [items, setItems] = useState<CatalogItem[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [formModal, setFormModal] = useState<FormModalState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CatalogItem | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    api<CatalogResponse>(`/api/barbershop/${kind}`)
      .then((data) => {
        if (cancelled) return
        const list = data[kind]
        if (!Array.isArray(list)) {
          throw new Error('Resposta inválida do servidor.')
        }
        setItems(list)
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setItems(null)
        setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false)
      })

    return () => {
      cancelled = true
    }
  }, [kind, reloadKey])

  function refresh() {
    if (items !== null) setRefreshing(true)
    setReloadKey((key) => key + 1)
  }

  function retry() {
    setItems(null)
    setLoadError(null)
    refresh()
  }

  function handleSaved(message: string) {
    setFormModal(null)
    setNotice({ variant: 'success', message })
    refresh()
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return

    setDeleting(true)
    setDeleteError(null)

    try {
      await api<void>(`/api/barbershop/${kind}/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      setNotice({ variant: 'success', message: copy.deletedMessage })
      refresh()
    } catch (error) {
      setDeleteError(getErrorMessage(error))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">{copy.title}</h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-subtle">{copy.description}</p>
        </div>
        <div className="flex items-center gap-3 self-start sm:self-auto">
          {refreshing && (
            <span role="status" className="inline-flex items-center gap-1.5 text-xs text-subtle">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              Atualizando...
            </span>
          )}
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setFormModal({ mode: 'create' })}
            disabled={refreshing}
          >
            <Plus size={16} aria-hidden="true" />
            {copy.newButton}
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      {items === null && loadError === null && (
        <SectionLoader label={`Carregando ${copy.title.toLowerCase()}...`} />
      )}

      {items === null && loadError !== null && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{loadError}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {items !== null && items.length === 0 && (
        <EmptyState
          icon={
            kind === 'services' ? (
              <Scissors size={20} aria-hidden="true" />
            ) : (
              <Package size={20} aria-hidden="true" />
            )
          }
          title={copy.emptyTitle}
          description={copy.emptyDescription}
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setFormModal({ mode: 'create' })}
              disabled={refreshing}
            >
              <Plus size={16} aria-hidden="true" />
              {copy.newButton}
            </button>
          }
        />
      )}

      {items !== null && items.length > 0 && (
        <div className="card overflow-hidden" aria-busy={refreshing}>
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30 sm:px-5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {kind === 'products' &&
                    (item.imageUrl ? (
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                        <img
                          src={item.imageUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/50 text-subtle">
                        <Package size={16} aria-hidden="true" />
                      </span>
                    ))}
                  <span className="min-w-0 flex-1 text-sm font-medium break-words text-ink">
                    {item.name}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  <span className="mr-1.5 font-mono text-sm font-medium tabular-nums text-ink sm:mr-3">
                    {formatPrice(item.priceCents)}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setFormModal({ mode: 'edit', item })}
                    aria-label={`Editar ${item.name}`}
                    title="Editar"
                    disabled={refreshing}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    onClick={() => {
                      setDeleteError(null)
                      setDeleteTarget(item)
                    }}
                    aria-label={`Excluir ${item.name}`}
                    title="Excluir"
                    disabled={refreshing}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {formModal && (
        <CatalogItemFormModal
          key={formModal.mode === 'edit' ? formModal.item.id : 'new'}
          kind={kind}
          mode={formModal.mode}
          item={formModal.mode === 'edit' ? formModal.item : null}
          onClose={() => setFormModal(null)}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title={copy.deleteTitle}
        description={deleteTarget ? copy.deletePrompt(deleteTarget.name) : ''}
        loading={deleting}
        error={deleteError}
        onCancel={() => {
          if (!deleting) setDeleteTarget(null)
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  )
}
