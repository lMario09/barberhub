import { CalendarDays, Loader2, Pencil, Plus, RefreshCw, Scissors, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '../../components/Alert'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { SectionLoader } from '../../components/Loading'
import { api, getErrorMessage } from '../../lib/api'
import { formatDateBR } from '../../lib/datetime'
import { formatPrice } from '../../lib/format'
import type { Appointment, CatalogItem, HaircutRecord } from '../../types'
import { HaircutFormModal } from './HaircutFormModal'

type FormModalState =
  | { mode: 'create' }
  | { mode: 'edit'; haircut: HaircutRecord }

type Notice = { variant: 'success' | 'error'; message: string }

export function HaircutsSection() {
  const [haircuts, setHaircuts] = useState<HaircutRecord[] | null>(null)
  const [services, setServices] = useState<CatalogItem[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [formModal, setFormModal] = useState<FormModalState | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<HaircutRecord | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    Promise.all([
      api<{ haircuts: HaircutRecord[] }>('/api/barbershop/haircuts'),
      api<{ services: CatalogItem[] }>('/api/barbershop/services'),
      api<{ appointments: Appointment[] }>('/api/barbershop/appointments'),
    ])
      .then(([haircutsData, servicesData, appointmentsData]) => {
        if (cancelled) return
        if (!Array.isArray(haircutsData.haircuts)) {
          throw new Error('Resposta inválida do servidor.')
        }
        setHaircuts(haircutsData.haircuts)
        setServices(servicesData.services ?? [])
        setAppointments(appointmentsData.appointments ?? [])
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setHaircuts(null)
        setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false)
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function refresh() {
    if (haircuts !== null) setRefreshing(true)
    setReloadKey((key) => key + 1)
  }

  function retry() {
    setHaircuts(null)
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
      await api<void>(`/api/barbershop/haircuts/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      setNotice({ variant: 'success', message: 'Corte excluído com sucesso.' })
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
          <h2 className="text-lg font-semibold tracking-tight text-ink">Cortes</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-subtle">
            Registre os cortes realizados. Ao concluir um agendamento, o corte correspondente é
            gerado automaticamente aqui.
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
            Registrar corte
          </button>
        </div>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      {haircuts === null && loadError === null && <SectionLoader label="Carregando cortes..." />}

      {haircuts === null && loadError !== null && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{loadError}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {haircuts !== null && haircuts.length === 0 && (
        <EmptyState
          icon={<Scissors size={20} aria-hidden="true" />}
          title="Nenhum corte registrado ainda."
          description="Registre manualmente os cortes realizados ou conclua um agendamento para gerar o registro automaticamente."
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setFormModal({ mode: 'create' })}
              disabled={refreshing}
            >
              <Plus size={16} aria-hidden="true" />
              Registrar corte
            </button>
          }
        />
      )}

      {haircuts !== null && haircuts.length > 0 && (
        <div className="card overflow-hidden" aria-busy={refreshing}>
          <ul className="divide-y divide-border">
            {haircuts.map((haircut) => {
              const linkedAppointment = haircut.appointmentId
                ? appointments.find((item) => item.id === haircut.appointmentId)
                : undefined

              return (
                <li
                  key={haircut.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-mono text-sm font-medium tabular-nums text-ink">
                        {formatDateBR(haircut.date)} · {haircut.time}
                      </span>
                      <span className="font-mono text-sm font-medium tabular-nums text-ink">
                        {formatPrice(haircut.priceCents)}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-ink">
                      {haircut.serviceName ?? 'Sem serviço vinculado'}
                    </p>

                    {haircut.notes && (
                      <p className="whitespace-pre-line break-words text-sm leading-relaxed text-subtle">
                        {haircut.notes}
                      </p>
                    )}

                    {haircut.appointmentId && (
                      <p className="flex items-center gap-1.5 text-xs text-subtle">
                        <CalendarDays size={13} aria-hidden="true" />
                        {linkedAppointment
                          ? `Agendamento de ${linkedAppointment.clientName}`
                          : 'Vinculado a um agendamento'}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5 self-end sm:self-start">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setFormModal({ mode: 'edit', haircut })}
                      aria-label={`Editar corte de ${formatDateBR(haircut.date)}`}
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
                        setDeleteTarget(haircut)
                      }}
                      aria-label={`Excluir corte de ${formatDateBR(haircut.date)}`}
                      title="Excluir"
                      disabled={refreshing}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {formModal && (
        <HaircutFormModal
          key={formModal.mode === 'edit' ? formModal.haircut.id : 'new'}
          mode={formModal.mode}
          haircut={formModal.mode === 'edit' ? formModal.haircut : null}
          services={services}
          appointments={appointments}
          onClose={() => setFormModal(null)}
          onSaved={handleSaved}
        />
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Excluir corte"
        description={
          deleteTarget
            ? `Excluir o corte de ${formatDateBR(deleteTarget.date)} no valor de ${formatPrice(deleteTarget.priceCents)}? Esta ação não pode ser desfeita.`
            : ''
        }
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
