import { Loader2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Alert } from '../../components/Alert'
import { Modal } from '../../components/Modal'
import { api, getErrorMessage } from '../../lib/api'
import { slugify } from '../../lib/format'
import type { AdminBarbershop } from '../../types'

interface BarbershopFormModalProps {
  mode: 'create' | 'edit'
  barbershop: AdminBarbershop | null
  onClose: () => void
  onSaved: (message: string) => void
}

interface FieldErrors {
  name?: string
  slug?: string
  email?: string
  password?: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function BarbershopFormModal({
  mode,
  barbershop,
  onClose,
  onSaved,
}: BarbershopFormModalProps) {
  const isEdit = mode === 'edit'
  const nameRef = useRef<HTMLInputElement>(null)
  const slugRef = useRef<HTMLInputElement>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState(barbershop?.name ?? '')
  const [slug, setSlug] = useState(barbershop?.slug ?? '')
  const [slugTouched, setSlugTouched] = useState(isEdit)
  const [email, setEmail] = useState(barbershop?.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)

  const previewSlug = slugify(slug) || slugify(name) || '...'

  function handleNameChange(value: string) {
    setName(value)
    if (!slugTouched) setSlug(slugify(value))
    if (fieldErrors.name) {
      setFieldErrors((current) => ({ ...current, name: undefined }))
    }
  }

  function handleSlugChange(value: string) {
    setSlug(value)
    setSlugTouched(true)
    if (fieldErrors.slug) {
      setFieldErrors((current) => ({ ...current, slug: undefined }))
    }
  }

  function handleSlugBlur() {
    const normalized = slugify(slug)
    if (!normalized) {
      setSlugTouched(false)
      setSlug(slugify(name))
      return
    }
    setSlug(normalized)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = name.trim()
    const normalizedSlug = slugify(slug) || slugify(trimmedName)
    const trimmedEmail = email.trim().toLowerCase()
    const nextErrors: FieldErrors = {}

    if (trimmedName.length < 2) {
      nextErrors.name = 'O nome da barbearia deve ter pelo menos 2 caracteres.'
    } else if (trimmedName.length > 100) {
      nextErrors.name = 'O nome da barbearia deve ter no máximo 100 caracteres.'
    }

    if (slugTouched && slug.trim() && !slugify(slug)) {
      nextErrors.slug = 'Informe um endereço válido usando letras, números e hífens.'
    } else if (normalizedSlug.length > 100) {
      nextErrors.slug = 'O endereço público deve ter no máximo 100 caracteres.'
    }

    if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Informe um e-mail válido.'
    }

    const requiresPassword = !isEdit
    if (requiresPassword && password.length < 8) {
      nextErrors.password = 'A senha deve ter pelo menos 8 caracteres.'
    } else if (isEdit && password.length > 0 && password.length < 8) {
      nextErrors.password = 'A nova senha deve ter pelo menos 8 caracteres.'
    } else if (password.length > 72) {
      nextErrors.password = 'A senha deve ter no máximo 72 caracteres.'
    }

    if (
      nextErrors.name ||
      nextErrors.slug ||
      nextErrors.email ||
      nextErrors.password
    ) {
      setFieldErrors(nextErrors)
      setError(null)
      if (nextErrors.name) nameRef.current?.focus()
      else if (nextErrors.slug) slugRef.current?.focus()
      else if (nextErrors.email) emailRef.current?.focus()
      else passwordRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSaving(true)
    setError(null)

    try {
      if (isEdit && barbershop) {
        const payload: Record<string, unknown> = {
          name: trimmedName,
          slug: normalizedSlug,
          email: trimmedEmail,
        }
        if (password.length > 0) payload.password = password

        await api<{ barbershop: AdminBarbershop }>(`/api/admin/barbershops/${barbershop.id}`, {
          method: 'PUT',
          body: payload,
        })
        onSaved('Barbearia atualizada com sucesso.')
      } else {
        await api<{ barbershop: AdminBarbershop }>('/api/admin/barbershops', {
          method: 'POST',
          body: {
            name: trimmedName,
            slug: normalizedSlug,
            email: trimmedEmail,
            password,
          },
        })
        onSaved('Barbearia cadastrada com sucesso.')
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
      title={isEdit ? 'Editar barbearia' : 'Nova barbearia'}
      description={
        isEdit
          ? 'Atualize os dados da barbearia e, se precisar, as credenciais de acesso.'
          : 'Cadastre a barbearia e defina o login de acesso dela.'
      }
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
          <label htmlFor="shop-name" className="label">
            Nome da barbearia <span className="font-normal text-danger" aria-hidden="true">*</span>
          </label>
          <input
            ref={nameRef}
            id="shop-name"
            name="name"
            type="text"
            className="input"
            placeholder="Ex.: Barbearia Central"
            value={name}
            onChange={(event) => handleNameChange(event.target.value)}
            maxLength={100}
            disabled={saving}
            autoFocus
            required
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'shop-name-error' : undefined}
          />
          {fieldErrors.name && (
            <p id="shop-name-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="shop-slug" className="label">
            Slug <span className="font-normal text-subtle">(opcional)</span>
          </label>
          <input
            ref={slugRef}
            id="shop-slug"
            name="slug"
            type="text"
            className="input font-mono text-[13px]"
            placeholder="barbearia-central"
            value={slug}
            onChange={(event) => handleSlugChange(event.target.value)}
            onBlur={handleSlugBlur}
            maxLength={100}
            disabled={saving}
            aria-invalid={Boolean(fieldErrors.slug)}
            aria-describedby={fieldErrors.slug ? 'shop-slug-error' : 'shop-slug-hint'}
          />
          {fieldErrors.slug ? (
            <p id="shop-slug-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.slug}
            </p>
          ) : (
            <p id="shop-slug-hint" className="mt-1.5 text-xs leading-relaxed text-subtle">
              Endereço público:{' '}
              <span className="font-mono text-ink">/b/{previewSlug}</span>
            </p>
          )}
        </div>

        <div className="border-t border-border pt-5">
          <p className="text-sm font-medium text-ink">Credenciais de acesso</p>
          <p className="mt-0.5 text-xs text-subtle">Usadas pela barbearia para entrar no painel.</p>
        </div>

        <div>
          <label htmlFor="shop-email" className="label">
            E-mail <span className="font-normal text-danger" aria-hidden="true">*</span>
          </label>
          <input
            ref={emailRef}
            id="shop-email"
            name="email"
            type="email"
            className="input"
            placeholder="acesso@barbearia.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              if (fieldErrors.email) {
                setFieldErrors((current) => ({ ...current, email: undefined }))
              }
            }}
            maxLength={255}
            autoComplete="off"
            disabled={saving}
            required
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? 'shop-email-error' : undefined}
          />
          {fieldErrors.email && (
            <p id="shop-email-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="shop-password" className="label">
            {isEdit ? 'Nova senha (opcional)' : 'Senha'}{' '}
            {!isEdit && <span className="font-normal text-danger" aria-hidden="true">*</span>}
          </label>
          <input
            ref={passwordRef}
            id="shop-password"
            name="password"
            type="password"
            className="input"
            placeholder={isEdit ? 'Deixe em branco para manter a atual' : 'Mínimo de 8 caracteres'}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              if (fieldErrors.password) {
                setFieldErrors((current) => ({ ...current, password: undefined }))
              }
            }}
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            disabled={saving}
            required={!isEdit}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? 'shop-password-error' : 'shop-password-hint'}
          />
          {fieldErrors.password ? (
            <p id="shop-password-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.password}
            </p>
          ) : (
            <p id="shop-password-hint" className="mt-1.5 text-xs text-subtle">
              {isEdit
                ? 'Preencha apenas se quiser definir uma nova senha.'
                : 'Mínimo de 8 caracteres.'}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {saving ? 'Salvando...' : isEdit ? 'Salvar alterações' : 'Cadastrar barbearia'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
