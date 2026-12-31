import {
  AtSign,
  CalendarDays,
  Clock,
  Loader2,
  MessageCircle,
  RefreshCw,
  Scissors,
  ShoppingBag,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '../components/Alert'
import { SectionLoader } from '../components/Loading'
import { api, ApiError, getErrorMessage } from '../lib/api'
import { instagramUrl, normalizeInstagramHandle, whatsappUrl } from '../lib/contact'
import {
  formatDateBR,
  todayInBusinessTimezone,
} from '../lib/datetime'
import { formatPrice } from '../lib/format'
import { WEEK_DAYS, findSchedule } from '../lib/schedule'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type {
  AvailabilityResponse,
  CatalogItem,
  PublicAppointmentConfirmation,
  PublicBarbershopDetail,
} from '../types'

type DetailState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; barbershop: PublicBarbershopDetail }

type Notice = { variant: 'success' | 'error'; message: string } | null

interface BookingFieldErrors {
  serviceId?: string
  date?: string
  time?: string
  clientName?: string
  clientPhone?: string
}

const PHONE_CHARS_REGEX = /^[0-9+\-().\s]+$/

function ServicesSection({ items }: { items: CatalogItem[] }) {
  return (
    <section id="servicos" className="card scroll-mt-6 overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-ink">Serviços</h2>
          <p className="mt-0.5 text-sm text-subtle">Preços atualizados pela barbearia.</p>
        </div>
        <a href="#agendar" className="btn btn-secondary btn-sm">
          <CalendarDays size={15} aria-hidden="true" />
          Agendar
        </a>
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm leading-relaxed text-subtle sm:px-6">
          Nenhum serviço cadastrado ainda. Entre em contato com a barbearia para mais informações.
        </p>
      ) : (
        <ul className="divide-y divide-border px-5 sm:px-6">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3.5">
              <span className="min-w-0 break-words text-sm text-ink">{item.name}</span>
              <span className="shrink-0 font-mono text-sm font-medium tabular-nums text-ink">
                {formatPrice(item.priceCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ProductsSection({ items }: { items: CatalogItem[] }) {
  return (
    <section id="produtos" className="scroll-mt-6">
      <div className="card overflow-hidden">
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <h2 className="text-sm font-semibold tracking-tight text-ink">Produtos</h2>
          <p className="mt-0.5 text-sm text-subtle">Produtos disponíveis para compra na barbearia.</p>
        </div>

        {items.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm leading-relaxed text-subtle sm:px-6">
            Nenhum produto cadastrado ainda. Volte em breve para conferir as novidades.
          </p>
        ) : (
          <ul className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
            {items.map((item) => (
              <li key={item.id} className="overflow-hidden rounded-xl border border-border bg-surface">
                {item.imageUrl ? (
                  <div className="aspect-[4/3] overflow-hidden border-b border-border bg-muted">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 items-center justify-center border-b border-border bg-muted/60 text-subtle">
                    <ShoppingBag size={20} aria-hidden="true" />
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 p-4">
                  <span className="min-w-0 break-words text-sm font-medium text-ink">
                    {item.name}
                  </span>
                  <span className="shrink-0 font-mono text-sm font-medium tabular-nums text-ink">
                    {formatPrice(item.priceCents)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function ScheduleSection({ schedules }: { schedules: PublicBarbershopDetail['schedules'] }) {
  return (
    <section id="horarios" className="card scroll-mt-6 p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Clock size={16} className="text-subtle" aria-hidden="true" />
        <h2 className="text-sm font-semibold tracking-tight text-ink">Horários de atendimento</h2>
      </div>

      {schedules.length === 0 ? (
        <p className="mt-4 rounded-lg bg-muted px-4 py-5 text-center text-sm leading-relaxed text-subtle">
          Horários ainda não cadastrados.
        </p>
      ) : (
        <dl className="mt-3 divide-y divide-border">
          {WEEK_DAYS.map((day) => {
            const schedule = findSchedule(schedules, day.value)
            const isOpen = Boolean(schedule?.enabled && schedule.startTime && schedule.endTime)

            return (
              <div key={day.value} className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-sm text-subtle">{day.label}</dt>
                <dd
                  className={
                    isOpen
                      ? 'font-mono text-[13px] font-medium tabular-nums text-ink'
                      : 'text-sm text-subtle'
                  }
                >
                  {isOpen ? `${schedule?.startTime} – ${schedule?.endTime}` : 'Fechado'}
                </dd>
              </div>
            )
          })}
        </dl>
      )}
    </section>
  )
}

function BookingSection({ slug, services }: { slug: string; services: CatalogItem[] }) {
  const [serviceId, setServiceId] = useState('')
  const [date, setDate] = useState(() => todayInBusinessTimezone())
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null)
  const [availabilityLoading, setAvailabilityLoading] = useState(true)
  const [availabilityError, setAvailabilityError] = useState<string | null>(null)
  const [availabilityReloadKey, setAvailabilityReloadKey] = useState(0)
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [fieldErrors, setFieldErrors] = useState<BookingFieldErrors>({})

  const today = todayInBusinessTimezone()

  useEffect(() => {
    if (!date) return

    let cancelled = false
    api<AvailabilityResponse>(
      `/api/public/b/${encodeURIComponent(slug)}/availability?date=${encodeURIComponent(date)}`,
      { auth: false },
    )
      .then((data) => {
        if (cancelled) return
        setAvailability(data)
        setAvailabilityError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setAvailability(null)
        setAvailabilityError(getErrorMessage(error))
      })
      .finally(() => {
        if (!cancelled) setAvailabilityLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [slug, date, availabilityReloadKey])

  function clearFieldError(field: keyof BookingFieldErrors) {
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  function reloadAvailability() {
    setAvailabilityLoading(true)
    setAvailabilityError(null)
    setAvailabilityReloadKey((key) => key + 1)
  }

  function handleDateChange(nextDate: string) {
    setDate(nextDate)
    setSelectedTime(null)
    setAvailability(null)
    setAvailabilityError(null)
    setAvailabilityLoading(Boolean(nextDate))
    setFieldErrors((current) => {
      if (!current.date && !current.time) return current
      const next = { ...current }
      delete next.date
      delete next.time
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = clientName.trim()
    const trimmedPhone = clientPhone.trim()
    const errors: BookingFieldErrors = {}

    if (!serviceId) errors.serviceId = 'Selecione um serviço.'
    if (!date) errors.date = 'Escolha uma data.'
    if (!selectedTime) errors.time = 'Escolha um horário disponível.'
    if (trimmedName.length < 2) {
      errors.clientName = 'Informe seu nome (pelo menos 2 caracteres).'
    }
    if (trimmedPhone) {
      if (!PHONE_CHARS_REGEX.test(trimmedPhone)) {
        errors.clientPhone =
          'Informe um telefone válido (apenas números, +, parênteses, espaço e hífen).'
      } else {
        const digits = trimmedPhone.replace(/\D/g, '')
        if (digits.length < 8 || digits.length > 15) {
          errors.clientPhone = 'Informe um telefone com DDD (8 a 15 dígitos).'
        }
      }
    }

    if (
      errors.serviceId ||
      errors.date ||
      errors.time ||
      errors.clientName ||
      errors.clientPhone
    ) {
      setFieldErrors(errors)
      setNotice(null)
      if (errors.serviceId) document.getElementById('booking-service')?.focus()
      else if (errors.date) document.getElementById('booking-date')?.focus()
      else if (errors.time) document.getElementById('booking-time')?.focus()
      else if (errors.clientName) document.getElementById('booking-name')?.focus()
      else document.getElementById('booking-phone')?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)
    setNotice(null)

    try {
      const data = await api<{ appointment: PublicAppointmentConfirmation }>(
        `/api/public/b/${encodeURIComponent(slug)}/appointments`,
        {
          method: 'POST',
          auth: false,
          body: {
            serviceId,
            date,
            time: selectedTime,
            clientName: trimmedName,
            clientPhone: trimmedPhone || null,
          },
        },
      )

      const created = data.appointment
      const serviceName =
        services.find((item) => item.id === serviceId)?.name ?? created.service?.name ?? 'Serviço'

      setNotice({
        variant: 'success',
        message: `Horário confirmado para ${formatDateBR(created.date)} às ${created.time} — ${serviceName}. ${created.clientName}, esperamos você!`,
      })
      setServiceId('')
      setSelectedTime(null)
      setClientName('')
      setClientPhone('')
      setFieldErrors({})
      reloadAvailability()
    } catch (error: unknown) {
      setNotice({ variant: 'error', message: getErrorMessage(error) })
      if (error instanceof ApiError && error.status === 409) {
        setSelectedTime(null)
        reloadAvailability()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section id="agendar" className="card scroll-mt-6 overflow-hidden">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Agendar horário</h2>
        <p className="mt-0.5 text-sm text-subtle">
          Escolha o serviço, o dia e um horário disponível. Você não precisa criar conta.
        </p>
      </div>

      {services.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm leading-relaxed text-subtle sm:px-6">
          Agendamento indisponível no momento: nenhum serviço cadastrado. Entre em contato com a
          barbearia para mais informações.
        </p>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-5 p-5 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="booking-service" className="label">
                Serviço <span className="font-normal text-danger" aria-hidden="true">*</span>
              </label>
              <select
                id="booking-service"
                name="serviceId"
                className="input"
                value={serviceId}
                onChange={(event) => {
                  setServiceId(event.target.value)
                  clearFieldError('serviceId')
                }}
                disabled={submitting}
                required
                aria-invalid={Boolean(fieldErrors.serviceId)}
                aria-describedby={fieldErrors.serviceId ? 'booking-service-error' : undefined}
              >
                <option value="">Selecione um serviço</option>
                {services.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} — {formatPrice(service.priceCents)}
                  </option>
                ))}
              </select>
              {fieldErrors.serviceId && (
                <p id="booking-service-error" className="mt-1.5 text-xs text-danger">
                  {fieldErrors.serviceId}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="booking-date" className="label">
                Data <span className="font-normal text-danger" aria-hidden="true">*</span>
              </label>
              <input
                id="booking-date"
                name="date"
                type="date"
                className="input font-mono tabular-nums"
                min={today}
                value={date}
                onChange={(event) => handleDateChange(event.target.value)}
                disabled={submitting}
                required
                aria-invalid={Boolean(fieldErrors.date)}
                aria-describedby={fieldErrors.date ? 'booking-date-error' : undefined}
              />
              {fieldErrors.date && (
                <p id="booking-date-error" className="mt-1.5 text-xs text-danger">
                  {fieldErrors.date}
                </p>
              )}
            </div>
          </div>

          <fieldset
            id="booking-time"
            tabIndex={-1}
            disabled={submitting}
            className="outline-none"
            aria-describedby={fieldErrors.time ? 'booking-time-error' : undefined}
          >
            <legend className="label">
              Horário <span className="font-normal text-danger" aria-hidden="true">*</span>
            </legend>

            {!date && !availabilityLoading && (
              <p className="rounded-lg border border-border bg-muted/50 px-4 py-4 text-sm text-subtle">
                Escolha uma data para ver os horários disponíveis.
              </p>
            )}

            {availabilityLoading && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-4 py-4 text-sm text-subtle"
              >
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                Carregando horários...
              </div>
            )}

            {!availabilityLoading && availabilityError && (
              <div className="space-y-3">
                <Alert variant="error">{availabilityError}</Alert>
                <button type="button" className="btn btn-secondary btn-sm" onClick={reloadAvailability}>
                  <RefreshCw size={14} aria-hidden="true" />
                  Tentar novamente
                </button>
              </div>
            )}

            {!availabilityLoading && !availabilityError && availability && (
              <>
                {availability.closed ? (
                  <p className="rounded-lg border border-border bg-muted/50 px-4 py-4 text-sm text-subtle">
                    A barbearia não atende neste dia. Escolha outra data.
                  </p>
                ) : availability.slots.length === 0 ? (
                  <p className="rounded-lg border border-border bg-muted/50 px-4 py-4 text-sm text-subtle">
                    Nenhum horário disponível para este dia.
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
                      {availability.slots.map((slot) => {
                        const isSelected = selectedTime === slot.time
                        return (
                          <button
                            key={slot.time}
                            type="button"
                            onClick={() => {
                              setSelectedTime(slot.time)
                              clearFieldError('time')
                            }}
                            disabled={!slot.available || submitting}
                            aria-pressed={isSelected}
                            aria-label={
                              slot.available
                                ? `Horário ${slot.time} disponível`
                                : `Horário ${slot.time} indisponível`
                            }
                            title={slot.available ? `Escolher ${slot.time}` : 'Horário indisponível'}
                            className={`min-h-11 rounded-lg border px-2 py-2.5 font-mono text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed ${
                              isSelected
                                ? 'border-ink bg-ink text-white'
                                : slot.available
                                  ? 'border-border bg-surface text-ink hover:border-ink hover:bg-muted'
                                  : 'border-border bg-muted/50 text-zinc-400 line-through'
                            }`}
                          >
                            {slot.time}
                          </button>
                        )
                      })}
                    </div>
                    <p className="mt-2 text-xs text-subtle">
                      Horários indisponíveis já estão reservados ou já passaram.
                    </p>
                  </>
                )}
              </>
            )}
          </fieldset>
          {fieldErrors.time && (
            <p id="booking-time-error" className="-mt-3 text-xs text-danger">
              {fieldErrors.time}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="booking-name" className="label">
                Seu nome <span className="font-normal text-danger" aria-hidden="true">*</span>
              </label>
              <input
                id="booking-name"
                name="clientName"
                type="text"
                autoComplete="name"
                className="input"
                placeholder="Nome completo"
                maxLength={100}
                value={clientName}
                onChange={(event) => {
                  setClientName(event.target.value)
                  clearFieldError('clientName')
                }}
                disabled={submitting}
                required
                aria-invalid={Boolean(fieldErrors.clientName)}
                aria-describedby={fieldErrors.clientName ? 'booking-name-error' : undefined}
              />
              {fieldErrors.clientName && (
                <p id="booking-name-error" className="mt-1.5 text-xs text-danger">
                  {fieldErrors.clientName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="booking-phone" className="label">
                Telefone / WhatsApp <span className="font-normal text-subtle">(opcional)</span>
              </label>
              <input
                id="booking-phone"
                name="clientPhone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                className="input"
                placeholder="(11) 99999-9999"
                maxLength={30}
                value={clientPhone}
                onChange={(event) => {
                  setClientPhone(event.target.value)
                  clearFieldError('clientPhone')
                }}
                disabled={submitting}
                aria-invalid={Boolean(fieldErrors.clientPhone)}
                aria-describedby={fieldErrors.clientPhone ? 'booking-phone-error' : undefined}
              />
              {fieldErrors.clientPhone && (
                <p id="booking-phone-error" className="mt-1.5 text-xs text-danger">
                  {fieldErrors.clientPhone}
                </p>
              )}
            </div>
          </div>

          {notice && (
            <Alert variant={notice.variant} onDismiss={() => setNotice(null)}>
              {notice.message}
            </Alert>
          )}

          <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-subtle">
              Ao confirmar, o horário fica reservado exclusivamente para você.
            </p>
            <button type="submit" className="btn btn-primary shrink-0" disabled={submitting}>
              {submitting ? (
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
              ) : (
                <CalendarDays size={16} aria-hidden="true" />
              )}
              {submitting ? 'Confirmando...' : 'Confirmar agendamento'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

function ContactsSection({
  phoneWhatsapp,
  instagram,
}: {
  phoneWhatsapp: string | null
  instagram: string | null
}) {
  const phoneLink = phoneWhatsapp ? whatsappUrl(phoneWhatsapp) : ''
  const instagramLink = instagram ? instagramUrl(instagram) : ''

  if (!phoneLink && !instagramLink) return null

  return (
    <section id="contatos" className="card scroll-mt-6 overflow-hidden">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h2 className="text-sm font-semibold tracking-tight text-ink">Contatos</h2>
        <p className="mt-0.5 text-sm text-subtle">Fale diretamente com a barbearia.</p>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
        {phoneLink && phoneWhatsapp && (
          <a
            href={phoneLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-ink">
              <MessageCircle size={18} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium tracking-wide text-subtle uppercase">
                WhatsApp
              </span>
              <span className="mt-0.5 block truncate font-mono text-sm font-medium tabular-nums text-ink">
                {phoneWhatsapp}
              </span>
            </span>
          </a>
        )}

        {instagramLink && instagram && (
          <a
            href={instagramLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-ink">
              <AtSign size={18} aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-medium tracking-wide text-subtle uppercase">
                Instagram
              </span>
              <span className="mt-0.5 block truncate text-sm font-medium text-ink">
                @{normalizeInstagramHandle(instagram)}
              </span>
            </span>
          </a>
        )}
      </div>
    </section>
  )
}

export function BarbershopPublicPage() {
  const { slug: slugParam, identifier: identifierParam } = useParams<{
    slug?: string
    identifier?: string
  }>()
  const [state, setState] = useState<DetailState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  const identifier = slugParam ?? identifierParam ?? ''
  const endpoint = slugParam
    ? `/api/public/b/${encodeURIComponent(slugParam)}`
    : `/api/public/barbershops/${encodeURIComponent(identifier)}`

  const barbershop = state.status === 'ready' ? state.barbershop : null

  useDocumentTitle(barbershop ? barbershop.name : 'Barbearia')

  useEffect(() => {
    if (!identifier) {
      Promise.resolve().then(() =>
        setState({ status: 'error', message: 'Barbearia não encontrada.' }),
      )
      return
    }

    let cancelled = false

    api<{ barbershop: PublicBarbershopDetail }>(endpoint, { auth: false })
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', barbershop: data.barbershop })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: getErrorMessage(error) })
      })

    return () => {
      cancelled = true
    }
  }, [identifier, endpoint, reloadKey])

  function retry() {
    setState({ status: 'loading' })
    setReloadKey((key) => key + 1)
  }

  const hasContacts = Boolean(barbershop?.phoneWhatsapp || barbershop?.instagram)

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        to="/"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-subtle transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink sm:min-h-0"
      >
        ← Todas as barbearias
      </Link>

      {state.status === 'loading' && (
        <div className="mt-6">
          <SectionLoader label="Carregando barbearia..." />
        </div>
      )}

      {state.status === 'error' && (
        <div className="card mt-6 space-y-4 p-6">
          <Alert variant="error">{state.message}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {barbershop && (
        <>
          <header className="mt-6 border-b border-border pb-8">
            <div className="flex items-start gap-4 sm:items-center sm:gap-5">
              {barbershop.logoUrl && (
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface p-1.5 sm:h-20 sm:w-20 sm:p-2">
                  <img
                    src={barbershop.logoUrl}
                    alt={`Logo de ${barbershop.name}`}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div className="min-w-0">
                <p className="eyebrow">Barbearia</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
                  {barbershop.name}
                </h1>
                <p className="mt-3 max-w-xl text-base leading-relaxed text-subtle">
                  Confira os serviços, produtos e horários e agende seu atendimento sem precisar
                  criar conta.
                </p>
              </div>
            </div>
          </header>

          <nav
            aria-label="Seções da barbearia"
            className="mt-5 flex gap-5 overflow-x-auto border-b border-border pb-3 text-sm"
          >
            <a
              href="#servicos"
              className="inline-flex min-h-11 shrink-0 items-center text-subtle transition-colors hover:text-ink sm:min-h-0"
            >
              Serviços
            </a>
            <a
              href="#produtos"
              className="inline-flex min-h-11 shrink-0 items-center text-subtle transition-colors hover:text-ink sm:min-h-0"
            >
              Produtos
            </a>
            <a
              href="#horarios"
              className="inline-flex min-h-11 shrink-0 items-center text-subtle transition-colors hover:text-ink sm:min-h-0"
            >
              Horários
            </a>
            <a
              href="#agendar"
              className="inline-flex min-h-11 shrink-0 items-center font-medium text-ink sm:min-h-0"
            >
              Agendar
            </a>
            {hasContacts && (
              <a
                href="#contatos"
                className="inline-flex min-h-11 shrink-0 items-center text-subtle transition-colors hover:text-ink sm:min-h-0"
              >
                Contatos
              </a>
            )}
          </nav>

          <div className="mt-8 space-y-8">
            <ServicesSection items={barbershop.services} />
            <ProductsSection items={barbershop.products} />
            <ScheduleSection schedules={barbershop.schedules} />
            <BookingSection slug={barbershop.slug} services={barbershop.services} />
            {hasContacts && (
              <ContactsSection
                phoneWhatsapp={barbershop.phoneWhatsapp}
                instagram={barbershop.instagram}
              />
            )}
          </div>

          <div className="mt-8 flex items-center gap-2 text-xs text-subtle">
            <Scissors size={14} aria-hidden="true" />
            Agendamento online pela página da barbearia.
          </div>
        </>
      )}
    </div>
  )
}
