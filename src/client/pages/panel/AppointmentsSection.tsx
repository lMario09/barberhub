import {
  CalendarDays,
  CheckCircle2,
  Loader2,
  MessageCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '../../components/Alert'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EmptyState } from '../../components/EmptyState'
import { SectionLoader } from '../../components/Loading'
import { api, getErrorMessage } from '../../lib/api'
import { whatsappUrl } from '../../lib/contact'
import { formatDateBR } from '../../lib/datetime'
import { formatPrice } from '../../lib/format'
import type { Appointment, AppointmentStatus } from '../../types'

type FilterValue = 'TODOS' | AppointmentStatus
type Notice = { variant: 'success' | 'error'; message: string }

const STATUS_LABELS: Record<AppointmentStatus, string> = {
  PENDENTE: 'Pendente',
  CONCLUIDO: 'Concluído',
  CANCELADO: 'Cancelado',
}

const STATUS_STYLES: Record<AppointmentStatus, string> = {
  PENDENTE: 'border-zinc-300 bg-muted text-ink',
  CONCLUIDO: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  CANCELADO: 'border-red-200 bg-red-50 text-red-800',
}

const FILTERS: ReadonlyArray<{ value: FilterValue; label: string }> = [
  { value: 'TODOS', label: 'Todos' },
  { value: 'PENDENTE', label: 'Pendentes' },
  { value: 'CONCLUIDO', label: 'Concluídos' },
  { value: 'CANCELADO', label: 'Cancelados' },
]

export function AppointmentsSection() {
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [filter, setFilter] = useState<FilterValue>('TODOS')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [concludeTarget, setConcludeTarget] = useState<Appointment | null>(null)
  const [concludeError, setConcludeError] = useState<string | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    api<{ appointments: Appointment[] }>('/api/barbershop/appointments')
      .then((data) => {
        if (cancelled) return
        if (!Array.isArray(data.appointments)) {
          throw new Error('Resposta inválida do servidor.')
        }
        setAppointments(data.appointments)
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setAppointments(null)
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
    if (appointments !== null) setRefreshing(true)
    setReloadKey((key) => key + 1)
  }

  function retry() {
    setAppointments(null)
    setLoadError(null)
    setRefreshing(false)
    refresh()
  }

  async function handleConfirmConclude() {
    if (!concludeTarget) return

    setUpdatingId(concludeTarget.id)
    setConcludeError(null)

    try {
      await api<{ appointment: Appointment }>(
        `/api/barbershop/appointments/${concludeTarget.id}`,
        { method: 'PATCH', body: { status: 'CONCLUIDO' } },
      )
      setConcludeTarget(null)
      setNotice({
        variant: 'success',
        message: 'Agendamento concluído e corte registrado com sucesso.',
      })
      refresh()
    } catch (error) {
      setConcludeError(getErrorMessage(error))
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return

    setUpdatingId(cancelTarget.id)
    setCancelError(null)

    try {
      await api<{ appointment: Appointment }>(
        `/api/barbershop/appointments/${cancelTarget.id}`,
        { method: 'PATCH', body: { status: 'CANCELADO' } },
      )
      setCancelTarget(null)
      setNotice({ variant: 'success', message: 'Agendamento cancelado com sucesso.' })
      refresh()
    } catch (error) {
      setCancelError(getErrorMessage(error))
    } finally {
      setUpdatingId(null)
    }
  }

  const filtered =
    appointments === null
      ? []
      : filter === 'TODOS'
        ? appointments
        : appointments.filter((item) => item.status === filter)

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Agendamentos</h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-subtle">
            Acompanhe os agendamentos feitos pela sua página pública e marque como concluídos ou
            cancelados.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary self-start sm:self-auto"
          onClick={refresh}
          disabled={refreshing}
          aria-busy={refreshing}
        >
          {refreshing ? (
            <Loader2 size={15} className="animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw size={15} aria-hidden="true" />
          )}
          {refreshing ? 'Atualizando...' : 'Atualizar'}
        </button>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      {appointments === null && loadError === null && (
        <SectionLoader label="Carregando agendamentos..." />
      )}

      {appointments === null && loadError !== null && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{loadError}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {appointments !== null && appointments.length === 0 && (
        <EmptyState
          icon={<CalendarDays size={20} aria-hidden="true" />}
          title="Nenhum agendamento ainda."
          description="Compartilhe o link da sua página pública na aba Link & Contatos. Quando um cliente agendar, o agendamento aparecerá aqui."
        />
      )}

      {appointments !== null && appointments.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar agendamentos">
            {FILTERS.map((item) => {
              const isActive = filter === item.value
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setFilter(item.value)}
                  className={`inline-flex min-h-11 items-center rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:min-h-0 ${
                    isActive
                      ? 'border-ink bg-ink text-white'
                      : 'border-border bg-surface text-subtle hover:border-ink hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              )
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 px-5 py-8 text-center text-sm text-subtle">
              <p>Nenhum agendamento com este status.</p>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setFilter('TODOS')}
              >
                Ver todos
              </button>
            </div>
          ) : (
            <div className="card overflow-hidden" aria-busy={refreshing}>
              <ul className="divide-y divide-border">
                {filtered.map((appointment) => {
                  const isUpdating = updatingId === appointment.id
                  const phoneLink = appointment.clientPhone
                    ? whatsappUrl(appointment.clientPhone)
                    : ''

                  return (
                    <li key={appointment.id} className="p-4 sm:p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-medium tabular-nums text-ink">
                              {formatDateBR(appointment.date)} · {appointment.time}
                            </span>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[appointment.status]}`}
                            >
                              {STATUS_LABELS[appointment.status]}
                            </span>
                          </div>

                          <p className="text-sm font-medium text-ink">{appointment.clientName}</p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-subtle">
                            <span>
                              {appointment.service
                                ? `${appointment.service.name} — ${formatPrice(appointment.service.priceCents)}`
                                : 'Serviço indisponível'}
                            </span>
                            {appointment.clientPhone &&
                              (phoneLink ? (
                                <a
                                  href={phoneLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-11 items-center gap-1.5 text-subtle underline-offset-4 transition-colors hover:text-ink hover:underline sm:min-h-0"
                                >
                                  <MessageCircle size={14} aria-hidden="true" />
                                  {appointment.clientPhone}
                                </a>
                              ) : (
                                <span>{appointment.clientPhone}</span>
                              ))}
                          </div>
                        </div>

                        {appointment.status === 'PENDENTE' && (
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => {
                                setConcludeError(null)
                                setConcludeTarget(appointment)
                              }}
                              disabled={updatingId !== null}
                            >
                              <CheckCircle2 size={15} aria-hidden="true" />
                              {isUpdating && concludeTarget?.id === appointment.id
                                ? 'Salvando...'
                                : 'Concluir'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm text-danger hover:bg-red-50 hover:text-danger"
                              onClick={() => {
                                setCancelError(null)
                                setCancelTarget(appointment)
                              }}
                              disabled={updatingId !== null}
                            >
                              <XCircle size={15} aria-hidden="true" />
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={concludeTarget !== null}
        title="Concluir agendamento"
        confirmLabel="Concluir agendamento"
        description={
          concludeTarget
            ? `Concluir o agendamento de ${concludeTarget.clientName} em ${formatDateBR(concludeTarget.date)} às ${concludeTarget.time}? Um corte será registrado automaticamente para este atendimento.`
            : ''
        }
        loading={concludeTarget !== null && updatingId === concludeTarget.id}
        error={concludeError}
        onCancel={() => {
          if (updatingId === null) setConcludeTarget(null)
        }}
        onConfirm={() => void handleConfirmConclude()}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Cancelar agendamento"
        confirmLabel="Cancelar agendamento"
        description={
          cancelTarget
            ? `Cancelar o agendamento de ${cancelTarget.clientName} em ${formatDateBR(cancelTarget.date)} às ${cancelTarget.time}? O horário voltará a ficar disponível na página pública.`
            : ''
        }
        loading={cancelTarget !== null && updatingId === cancelTarget.id}
        error={cancelError}
        onCancel={() => {
          if (updatingId === null) setCancelTarget(null)
        }}
        onConfirm={() => void handleConfirmCancel()}
      />
    </div>
  )
}
