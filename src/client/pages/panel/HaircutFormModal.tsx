import { Loader2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Alert } from '../../components/Alert'
import { Modal } from '../../components/Modal'
import { api, getErrorMessage } from '../../lib/api'
import { formatDateBR, nowInBusinessTimezoneInput } from '../../lib/datetime'
import { formatPriceInput, parsePriceToCents } from '../../lib/format'
import type { Appointment, CatalogItem, HaircutRecord } from '../../types'

interface HaircutFormModalProps {
  mode: 'create' | 'edit'
  haircut: HaircutRecord | null
  services: CatalogItem[]
  appointments: Appointment[]
  onClose: () => void
  onSaved: (message: string) => void
}

interface HaircutPayload {
  serviceId: string | null
  priceCents: number
  performedAt: string
  notes: string | null
  appointmentId: string | null
}

interface FieldErrors {
  price?: string
  performedAt?: string
  notes?: string
}

const PERFORMED_AT_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

export function HaircutFormModal({
  mode,
  haircut,
  services,
  appointments,
  onClose,
  onSaved,
}: HaircutFormModalProps) {
  const isEdit = mode === 'edit'
  const priceRef = useRef<HTMLInputElement>(null)
  const performedAtRef = useRef<HTMLInputElement>(null)
  const notesRef = useRef<HTMLTextAreaElement>(null)

  const [serviceId, setServiceId] = useState(haircut?.serviceId ?? '')
  const [price, setPrice] = useState(haircut ? formatPriceInput(haircut.priceCents) : '')
  const [priceTouched, setPriceTouched] = useState(Boolean(haircut))
  const [performedAt, setPerformedAt] = useState(
    haircut ? `${haircut.date}T${haircut.time}` : nowInBusinessTimezoneInput(),
  )
  const [notes, setNotes] = useState(haircut?.notes ?? '')
  const [appointmentId, setAppointmentId] = useState(haircut?.appointmentId ?? '')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)

  const appointmentOptions = appointments.filter(
    (appointment) =>
      appointment.id === haircut?.appointmentId || appointment.haircutId === null,
  )

  function handleServiceChange(nextServiceId: string) {
    setServiceId(nextServiceId)
    const service = services.find((item) => item.id === nextServiceId)
    if (service && !priceTouched) setPrice(formatPriceInput(service.priceCents))
  }

  function handleAppointmentChange(nextAppointmentId: string) {
    setAppointmentId(nextAppointmentId)
    if (!nextAppointmentId || isEdit) return

    const appointment = appointments.find((item) => item.id === nextAppointmentId)
    if (!appointment) return

    if (appointment.serviceId && services.some((item) => item.id === appointment.serviceId)) {
      setServiceId(appointment.serviceId)
    }
    if (appointment.service && !priceTouched) {
      setPrice(formatPriceInput(appointment.service.priceCents))
    }
    setPerformedAt(`${appointment.date}T${appointment.time}`)
  }

  function handlePriceBlur() {
    const cents = parsePriceToCents(price)
    if (cents !== null) setPrice(formatPriceInput(cents))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const priceCents = parsePriceToCents(price)
    const performedAtError = !PERFORMED_AT_REGEX.test(performedAt)
      ? 'Informe a data e hora do corte.'
      : undefined
    const notesError =
      notes.trim().length > 500 ? 'A observação deve ter no máximo 500 caracteres.' : undefined

    if (priceCents === null || performedAtError || notesError) {
      setFieldErrors({
        price: priceCents === null ? 'Informe um valor válido, por exemplo 35,00.' : undefined,
        performedAt: performedAtError,
        notes: notesError,
      })
      setError(null)
      if (priceCents === null) priceRef.current?.focus()
      else if (performedAtError) performedAtRef.current?.focus()
      else notesRef.current?.focus()
      return
    }

    setFieldErrors({})
    const payload: HaircutPayload = {
      serviceId: serviceId || null,
      priceCents,
      performedAt: performedAt.slice(0, 16),
      notes: notes.trim() || null,
      appointmentId: appointmentId || null,
    }

    setSaving(true)
    setError(null)

    try {
      if (isEdit && haircut) {
        await api<{ haircut: HaircutRecord }>(`/api/barbershop/haircuts/${haircut.id}`, {
          method: 'PATCH',
          body: payload,
        })
        onSaved('Corte atualizado com sucesso.')
      } else {
        await api<{ haircut: HaircutRecord }>('/api/barbershop/haircuts', {
          method: 'POST',
          body: payload,
        })
        onSaved('Corte registrado com sucesso.')
      }
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title={isEdit ? 'Editar corte' : 'Registrar corte'}
      onClose={onClose}
      busy={saving}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {error && (
          <Alert variant="error" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <div>
          <label htmlFor="haircut-service" className="label">
            Serviço <span className="font-normal text-subtle">(opcional)</span>
          </label>
          <select
            id="haircut-service"
            name="serviceId"
            className="input"
            value={serviceId}
            onChange={(event) => handleServiceChange(event.target.value)}
            disabled={saving}
          >
            <option value="">Sem serviço</option>
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="haircut-price" className="label">
            Valor <span className="font-normal text-danger" aria-hidden="true">*</span>
          </label>
          <div className="relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-subtle"
              aria-hidden="true"
            >
              R$
            </span>
            <input
              ref={priceRef}
              id="haircut-price"
              name="price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="input pl-10 font-mono tabular-nums"
              placeholder="0,00"
              value={price}
              onChange={(event) => {
                setPrice(event.target.value)
                setPriceTouched(true)
                if (fieldErrors.price) {
                  setFieldErrors((current) => ({ ...current, price: undefined }))
                }
              }}
              onBlur={handlePriceBlur}
              disabled={saving}
              required
              aria-invalid={Boolean(fieldErrors.price)}
              aria-describedby={fieldErrors.price ? 'haircut-price-error' : 'haircut-price-hint'}
            />
          </div>
          {fieldErrors.price ? (
            <p id="haircut-price-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.price}
            </p>
          ) : (
            <p id="haircut-price-hint" className="mt-1.5 text-xs text-subtle">
              Use vírgula para centavos, por exemplo 35,00.
            </p>
          )}
        </div>

        <div>
          <label htmlFor="haircut-performed-at" className="label">
            Data e hora <span className="font-normal text-danger" aria-hidden="true">*</span>
          </label>
          <input
            ref={performedAtRef}
            id="haircut-performed-at"
            name="performedAt"
            type="datetime-local"
            className="input font-mono tabular-nums"
            value={performedAt}
            onChange={(event) => {
              setPerformedAt(event.target.value)
              if (fieldErrors.performedAt) {
                setFieldErrors((current) => ({ ...current, performedAt: undefined }))
              }
            }}
            disabled={saving}
            required
            aria-invalid={Boolean(fieldErrors.performedAt)}
            aria-describedby={fieldErrors.performedAt ? 'haircut-performed-at-error' : undefined}
          />
          {fieldErrors.performedAt && (
            <p id="haircut-performed-at-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.performedAt}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="haircut-appointment" className="label">
            Agendamento vinculado <span className="font-normal text-subtle">(opcional)</span>
          </label>
          <select
            id="haircut-appointment"
            name="appointmentId"
            className="input"
            value={appointmentId}
            onChange={(event) => handleAppointmentChange(event.target.value)}
            disabled={saving}
          >
            <option value="">Sem vínculo com agendamento</option>
            {appointmentOptions.map((appointment) => (
              <option key={appointment.id} value={appointment.id}>
                {formatDateBR(appointment.date)} às {appointment.time} — {appointment.clientName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="haircut-notes" className="label">
            Observação <span className="font-normal text-subtle">(opcional)</span>
          </label>
          <textarea
            ref={notesRef}
            id="haircut-notes"
            name="notes"
            rows={3}
            className="input resize-y"
            placeholder="Detalhes do atendimento, se necessário."
            maxLength={500}
            value={notes}
            onChange={(event) => {
              setNotes(event.target.value)
              if (fieldErrors.notes) {
                setFieldErrors((current) => ({ ...current, notes: undefined }))
              }
            }}
            disabled={saving}
            aria-invalid={Boolean(fieldErrors.notes)}
            aria-describedby={fieldErrors.notes ? 'haircut-notes-error' : undefined}
          />
          {fieldErrors.notes && (
            <p id="haircut-notes-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.notes}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {saving ? 'Salvando...' : isEdit ? 'Salvar alterações' : 'Registrar corte'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
