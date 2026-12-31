import { Loader2, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Alert } from '../../components/Alert'
import { SectionLoader } from '../../components/Loading'
import { api, getErrorMessage } from '../../lib/api'
import { WEEK_DAYS, findSchedule } from '../../lib/schedule'
import type { ScheduleItem } from '../../types'

interface EditableDay {
  dayOfWeek: number
  enabled: boolean
  startTime: string | null
  endTime: string | null
}

type Notice = { variant: 'success' | 'error'; message: string }
type DayErrors = Record<number, string>

function toEditableDays(schedules: ScheduleItem[]): EditableDay[] {
  return WEEK_DAYS.map((weekDay) => {
    const saved = findSchedule(schedules, weekDay.value)
    return {
      dayOfWeek: weekDay.value,
      enabled: saved?.enabled ?? false,
      startTime: saved?.startTime ?? null,
      endTime: saved?.endTime ?? null,
    }
  })
}

function serializeDays(days: EditableDay[]): string {
  return JSON.stringify(
    days.map((day) => ({
      dayOfWeek: day.dayOfWeek,
      enabled: day.enabled,
      startTime: day.startTime,
      endTime: day.endTime,
    })),
  )
}

function validateDays(days: EditableDay[]): DayErrors {
  const errors: DayErrors = {}

  for (const day of days) {
    const label = (WEEK_DAYS.find((item) => item.value === day.dayOfWeek)?.label ?? 'dia').toLowerCase()
    const hasStart = Boolean(day.startTime)
    const hasEnd = Boolean(day.endTime)

    if (day.enabled && (!hasStart || !hasEnd)) {
      errors[day.dayOfWeek] = `Informe o horário de início e de fim de ${label}.`
    } else if (hasStart !== hasEnd) {
      errors[day.dayOfWeek] = `Preencha os dois horários de ${label} ou deixe ambos em branco.`
    } else if (day.startTime && day.endTime && day.startTime >= day.endTime) {
      errors[day.dayOfWeek] = `O horário final de ${label} deve ser depois do horário inicial.`
    }
  }

  return errors
}

export function ScheduleSection() {
  const [days, setDays] = useState<EditableDay[] | null>(null)
  const [baseline, setBaseline] = useState<string | null>(null)
  const [configured, setConfigured] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [dayErrors, setDayErrors] = useState<DayErrors>({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false

    api<{ schedules: ScheduleItem[] }>('/api/barbershop/schedules')
      .then((data) => {
        if (cancelled) return
        const nextDays = toEditableDays(data.schedules)
        setDays(nextDays)
        setBaseline(serializeDays(nextDays))
        setConfigured(data.schedules.length > 0)
        setDayErrors({})
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setDays(null)
        setBaseline(null)
        setLoadError(getErrorMessage(error))
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function retry() {
    setDays(null)
    setBaseline(null)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  function updateDay(dayOfWeek: number, patch: Partial<EditableDay>) {
    setDays((current) =>
      current
        ? current.map((day) => (day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day))
        : current,
    )
    setDayErrors((current) => {
      if (!current[dayOfWeek]) return current
      const next = { ...current }
      delete next[dayOfWeek]
      return next
    })
  }

  async function handleSave() {
    if (!days || saving) return

    const errors = validateDays(days)
    if (Object.keys(errors).length > 0) {
      setNotice(null)
      setDayErrors(errors)
      const firstInvalidDay = days.find((day) => errors[day.dayOfWeek])
      if (firstInvalidDay) {
        document.getElementById(`schedule-start-${firstInvalidDay.dayOfWeek}`)?.focus()
      }
      return
    }

    setDayErrors({})
    setSaving(true)
    setNotice(null)

    try {
      const data = await api<{ schedules: ScheduleItem[] }>('/api/barbershop/schedules', {
        method: 'PUT',
        body: {
          schedules: days.map((day) => ({
            dayOfWeek: day.dayOfWeek,
            enabled: day.enabled,
            startTime: day.startTime || null,
            endTime: day.endTime || null,
          })),
        },
      })
      const nextDays = toEditableDays(data.schedules)
      setDays(nextDays)
      setBaseline(serializeDays(nextDays))
      setConfigured(data.schedules.length > 0)
      setNotice({ variant: 'success', message: 'Horários atualizados com sucesso.' })
    } catch (error) {
      setNotice({ variant: 'error', message: getErrorMessage(error) })
    } finally {
      setSaving(false)
    }
  }

  const isDirty =
    days !== null && baseline !== null && serializeDays(days) !== baseline

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">Horários de atendimento</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-subtle">
          Defina os dias e horários em que a barbearia atende. Os clientes veem essas informações
          na página pública.
        </p>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.message}
        </Alert>
      )}

      {days === null && loadError === null && <SectionLoader label="Carregando horários..." />}

      {days === null && loadError !== null && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{loadError}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {days !== null && (
        <div className="card overflow-hidden">
          {!configured && (
            <div className="border-b border-border bg-muted/60 px-4 py-3 text-sm leading-relaxed text-subtle sm:px-5">
              Nenhum horário cadastrado ainda. Ative os dias em que a barbearia atende e informe os
              horários.
            </div>
          )}

          <ul className="divide-y divide-border px-4 sm:px-5">
            {days.map((day) => {
              const meta = WEEK_DAYS.find((item) => item.value === day.dayOfWeek)
              if (!meta) return null
              const startId = `schedule-start-${day.dayOfWeek}`
              const endId = `schedule-end-${day.dayOfWeek}`
              const errorId = `schedule-error-${day.dayOfWeek}`
              const error = dayErrors[day.dayOfWeek]

              return (
                <li key={day.dayOfWeek} className="py-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center justify-between gap-3 lg:justify-start">
                      <span
                        className={`text-sm font-medium ${
                          day.enabled ? 'text-ink' : 'text-subtle'
                        }`}
                      >
                        {meta.label}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={day.enabled}
                        aria-label={`Atender ${meta.label.toLowerCase()}`}
                        onClick={() => {
                          const hasInvalidTimes =
                            Boolean(day.startTime) !== Boolean(day.endTime) ||
                            Boolean(
                              day.startTime &&
                                day.endTime &&
                                day.startTime >= day.endTime,
                            )
                          if (day.enabled && hasInvalidTimes) {
                            updateDay(day.dayOfWeek, {
                              enabled: false,
                              startTime: null,
                              endTime: null,
                            })
                          } else {
                            updateDay(day.dayOfWeek, { enabled: !day.enabled })
                          }
                        }}
                        disabled={saving}
                        className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            day.enabled ? 'bg-ink' : 'bg-zinc-200'
                          }`}
                          aria-hidden="true"
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                              day.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </span>
                      </button>
                      <span className="text-xs text-subtle lg:hidden">
                        {day.enabled ? 'Aberto' : 'Fechado'}
                      </span>
                    </div>

                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 sm:flex sm:justify-end">
                      <label htmlFor={startId} className="sr-only">
                        Horário de início — {meta.label}
                      </label>
                      <input
                        id={startId}
                        type="time"
                        className="input w-full min-w-0 px-2 font-mono text-[13px] tabular-nums sm:w-[7.25rem] sm:px-2.5"
                        value={day.startTime ?? ''}
                        onChange={(event) =>
                          updateDay(day.dayOfWeek, { startTime: event.target.value || null })
                        }
                        disabled={!day.enabled || saving}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? errorId : undefined}
                      />
                      <span className="text-xs text-subtle">até</span>
                      <label htmlFor={endId} className="sr-only">
                        Horário de fim — {meta.label}
                      </label>
                      <input
                        id={endId}
                        type="time"
                        className="input w-full min-w-0 px-2 font-mono text-[13px] tabular-nums sm:w-[7.25rem] sm:px-2.5"
                        value={day.endTime ?? ''}
                        onChange={(event) =>
                          updateDay(day.dayOfWeek, { endTime: event.target.value || null })
                        }
                        disabled={!day.enabled || saving}
                        aria-invalid={Boolean(error)}
                        aria-describedby={error ? errorId : undefined}
                      />
                    </div>
                  </div>
                  {error && (
                    <p id={errorId} className="mt-2 text-xs text-danger lg:pl-0">
                      {error}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="flex flex-col-reverse gap-3 border-t border-border bg-muted/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs leading-relaxed text-subtle" aria-live="polite">
              {isDirty ? (
                <span className="font-medium text-ink">Há alterações não salvas.</span>
              ) : (
                'Dias desativados aparecem como “Fechado” para os clientes.'
              )}
            </p>
            <button
              type="button"
              className="btn btn-primary self-start sm:self-auto"
              onClick={() => void handleSave()}
              disabled={saving || !isDirty}
            >
              {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {saving ? 'Salvando...' : 'Salvar horários'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
