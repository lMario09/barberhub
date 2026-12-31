import { Loader2, Pencil, Plus, Power, PowerOff, RefreshCw, Store, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Alert } from '../../components/Alert'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { SectionLoader } from '../../components/Loading'
import { api, getErrorMessage } from '../../lib/api'
import { formatDate, pluralize } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import type { AdminBarbershop } from '../../types'
import { BarbershopFormModal } from './BarbershopFormModal'

type ListState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; barbershops: AdminBarbershop[] }

type FormModalState =
  | { mode: 'create' }
  | { mode: 'edit'; barbershop: AdminBarbershop }

type Notice = { variant: 'success' | 'error'; message: string }

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${
        active
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-border bg-muted text-subtle'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-success' : 'bg-zinc-400'}`}
        aria-hidden="true"
      />
      {active ? 'Ativa' : 'Inativa'}
    </span>
  )
}

export function AdminBarbershopsPage() {
  const [state, setState] = useState<ListState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [formModal, setFormModal] = useState<FormModalState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminBarbershop | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  useDocumentTitle('Barbearias')

  useEffect(() => {
    let cancelled = false

    api<{ barbershops: AdminBarbershop[] }>('/api/admin/barbershops')
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', barbershops: data.barbershops })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: getErrorMessage(error) })
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function refresh() {
    if (state.status === 'ready') setRefreshing(true)
    setReloadKey((key) => key + 1)
  }

  function retry() {
    setRefreshing(false)
    setState({ status: 'loading' })
    refresh()
  }

  function handleSaved(message: string) {
    setFormModal(null)
    setNotice({ variant: 'success', message })
    refresh()
  }

  async function handleToggle(barbershop: AdminBarbershop) {
    setTogglingId(barbershop.id)
    setNotice(null)

    try {
      await api<{ barbershop: AdminBarbershop }>(`/api/admin/barbershops/${barbershop.id}`, {
        method: 'PUT',
        body: { active: !barbershop.active },
      })
      setNotice({
        variant: 'success',
        message: barbershop.active
          ? `"${barbershop.name}" foi desativada e não aparece mais para os clientes.`
          : `"${barbershop.name}" foi ativada e já está visível para os clientes.`,
      })
      refresh()
    } catch (error) {
      setNotice({ variant: 'error', message: getErrorMessage(error) })
    } finally {
      setTogglingId(null)
    }
  }

  function openDeleteDialog(barbershop: AdminBarbershop) {
    setDeleteError(null)
    setDeleteTarget(barbershop)
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return

    setDeleting(true)
    setDeleteError(null)

    try {
      await api<void>(`/api/admin/barbershops/${deleteTarget.id}`, { method: 'DELETE' })
      setNotice({
        variant: 'success',
        message: `"${deleteTarget.name}" foi excluída, junto com o catálogo, os horários e o acesso.`,
      })
      setDeleteTarget(null)
      refresh()
    } catch (error) {
      setDeleteError(getErrorMessage(error))
    } finally {
      setDeleting(false)
    }
  }

  function renderActions(barbershop: AdminBarbershop): ReactNode {
    const isToggling = togglingId === barbershop.id
    const toggleLabel = barbershop.active
      ? `Desativar ${barbershop.name}`
      : `Ativar ${barbershop.name}`

    return (
      <>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setFormModal({ mode: 'edit', barbershop })}
          aria-label={`Editar ${barbershop.name}`}
          title="Editar"
          disabled={refreshing || togglingId !== null}
        >
          <Pencil size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => void handleToggle(barbershop)}
          disabled={refreshing || togglingId !== null}
          aria-label={toggleLabel}
          title={barbershop.active ? 'Desativar' : 'Ativar'}
        >
          {isToggling ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : barbershop.active ? (
            <PowerOff size={16} aria-hidden="true" />
          ) : (
            <Power size={16} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-danger"
          onClick={() => openDeleteDialog(barbershop)}
          aria-label={`Excluir ${barbershop.name}`}
          title="Excluir"
          disabled={refreshing || togglingId !== null}
        >
          <Trash2 size={16} aria-hidden="true" />
        </button>
      </>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Barbearias</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-subtle">
            Cadastre, edite, ative, desative ou exclua barbearias e suas credenciais de acesso.
          </p>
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
            Nova barbearia
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      {state.status === 'loading' && <SectionLoader label="Carregando barbearias..." />}

      {state.status === 'error' && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{state.message}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {state.status === 'ready' && state.barbershops.length === 0 && (
        <EmptyState
          icon={<Store size={20} aria-hidden="true" />}
          title="Nenhuma barbearia cadastrada ainda"
          description="Cadastre a primeira barbearia para criar o acesso e começar a montar o catálogo dela."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setFormModal({ mode: 'create' })}
              disabled={refreshing}
            >
              <Plus size={16} aria-hidden="true" />
              Cadastrar barbearia
            </button>
          }
        />
      )}

      {state.status === 'ready' && state.barbershops.length > 0 && (
        <>
          {/* Tabela em telas grandes */}
          <div className="card hidden overflow-hidden lg:block" aria-busy={refreshing}>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/60 text-xs tracking-wider text-subtle uppercase">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Barbearia
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Acesso
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Catálogo
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    Ações
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {state.barbershops.map((barbershop) => (
                  <tr key={barbershop.id} className="align-middle transition-colors hover:bg-muted/30">
                    <td className="px-5 py-4">
                      <p className="font-medium text-ink">{barbershop.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-subtle">/{barbershop.slug}</p>
                      <p className="mt-1 text-xs text-subtle">Desde {formatDate(barbershop.createdAt)}</p>
                    </td>
                    <td className="max-w-52 px-5 py-4 break-words text-subtle">
                      {barbershop.email ?? '—'}
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-xs text-subtle">
                        {pluralize(barbershop.serviceCount, 'serviço', 'serviços')}
                      </p>
                      <p className="mt-0.5 text-xs text-subtle">
                        {pluralize(barbershop.productCount, 'produto', 'produtos')}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge active={barbershop.active} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-0.5">{renderActions(barbershop)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cartões no mobile e em tablets */}
          <ul className="grid gap-3 md:grid-cols-2 lg:hidden" aria-busy={refreshing}>
            {state.barbershops.map((barbershop) => (
              <li key={barbershop.id} className="card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-medium text-ink">{barbershop.name}</h3>
                    <p className="mt-0.5 truncate font-mono text-xs text-subtle">/{barbershop.slug}</p>
                  </div>
                  <StatusBadge active={barbershop.active} />
                </div>

                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-subtle">Acesso</dt>
                    <dd className="min-w-0 truncate text-right text-ink">{barbershop.email ?? '—'}</dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-subtle">Catálogo</dt>
                    <dd className="text-right text-ink">
                      {pluralize(barbershop.serviceCount, 'serviço', 'serviços')}
                      <span className="mx-1.5 text-zinc-300" aria-hidden="true">
                        ·
                      </span>
                      {pluralize(barbershop.productCount, 'produto', 'produtos')}
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="shrink-0 text-subtle">Cadastro</dt>
                    <dd className="text-right text-ink">{formatDate(barbershop.createdAt)}</dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-center justify-end gap-1 border-t border-border pt-3">
                  {renderActions(barbershop)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {formModal && (
        <BarbershopFormModal
          key={formModal.mode === 'edit' ? formModal.barbershop.id : 'new'}
          mode={formModal.mode}
          barbershop={formModal.mode === 'edit' ? formModal.barbershop : null}
          onClose={() => setFormModal(null)}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir barbearia"
        description={
          deleteTarget
            ? `Excluir "${deleteTarget.name}"? Os serviços, produtos, horários e o acesso da barbearia também serão removidos. Esta ação não pode ser desfeita.`
            : ''
        }
        confirmLabel="Excluir barbearia"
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
