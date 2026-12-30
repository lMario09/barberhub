import {
  CalendarDays,
  CheckCircle2,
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
  const [notice, setNotice] = useState<Notice | null>(null)
  const [filter, setFilter] = useState<FilterValue>('TODOS')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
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

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function refresh() {
    setReloadKey((key) => key + 1)
  }

  function retry() {
    setAppointments(null)
    setLoadError(null)
    refresh()
  }

  async function handleConclude(appointment: Appointment) {
    setUpdatingId(appointment.id)
    setNotice(null)

    try {
      await api<{ appointment: Appointment }>(
        `/api/barbershop/appointments/${appointment.id}`,
        { method: 'PATCH', body: { status: 'CONCLUIDO' } },
      )
      setNotice({
        variant: 'success',
        message: 'Agendamento concluído e corte registrado com sucesso.',
      })
      refresh()
    } catch (error) {
      setNotice({ variant: 'error', message: getErrorMessage(error) })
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
        <button type="button" className="btn btn-secondary self-start sm:self-auto" onClick={refresh}>
          <RefreshCw size={15} aria-hidden="true" />
          Atualizar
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
          description="Quando um cliente agendar pela sua página pública, o agendamento aparecerá aqui."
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
                  className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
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
            <div className="card px-5 py-8 text-center text-sm text-subtle">
              Nenhum agendamento com este status.
            </div>
          ) : (
            <div className="card overflow-hidden">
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
                                  className="inline-flex items-center gap-1.5 text-subtle underline-offset-4 transition-colors hover:text-ink hover:underline"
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
                              onClick={() => void handleConclude(appointment)}
                              disabled={updatingId !== null}
                            >
                              <CheckCircle2 size={15} aria-hidden="true" />
                              {isUpdating ? 'Salvando...' : 'Concluir'}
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
