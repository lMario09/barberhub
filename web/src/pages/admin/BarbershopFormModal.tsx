import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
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

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function BarbershopFormModal({
  mode,
  barbershop,
  onClose,
  onSaved,
}: BarbershopFormModalProps) {
  const isEdit = mode === 'edit'

  const [name, setName] = useState(barbershop?.name ?? '')
  const [slug, setSlug] = useState(barbershop?.slug ?? '')
  const [slugTouched, setSlugTouched] = useState(isEdit)
  const [email, setEmail] = useState(barbershop?.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const previewSlug = slugify(slug) || slugify(name) || '...'

  function handleNameChange(value: string) {
    setName(value)
    if (!slugTouched) setSlug(slugify(value))
  }

  function handleSlugChange(value: string) {
    setSlug(value)
    setSlugTouched(true)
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

    if (trimmedName.length < 2) {
      setError('O nome da barbearia deve ter pelo menos 2 caracteres.')
      return
    }
    if (trimmedName.length > 100) {
      setError('O nome da barbearia deve ter no máximo 100 caracteres.')
      return
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Informe um e-mail válido.')
      return
    }
    if (!isEdit && password.length < 8) {
      setError('A senha deve ter pelo menos 8 caracteres.')
      return
    }
    if (isEdit && password.length > 0 && password.length < 8) {
      setError('A nova senha deve ter pelo menos 8 caracteres.')
      return
    }
    if (password.length > 72) {
      setError('A senha deve ter no máximo 72 caracteres.')
      return
    }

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
            Nome da barbearia
          </label>
          <input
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
          />
        </div>

        <div>
          <label htmlFor="shop-slug" className="label">
            Slug <span className="font-normal text-subtle">(opcional)</span>
          </label>
          <input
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
          />
          <p className="mt-1.5 text-xs leading-relaxed text-subtle">
            Endereço público:{' '}
            <span className="font-mono text-ink">/barbearia/{previewSlug}</span>
          </p>
        </div>

        <div className="border-t border-border pt-5">
          <p className="text-sm font-medium text-ink">Credenciais de acesso</p>
          <p className="mt-0.5 text-xs text-subtle">Usadas pela barbearia para entrar no painel.</p>
        </div>

        <div>
          <label htmlFor="shop-email" className="label">
            E-mail
          </label>
          <input
            id="shop-email"
            name="email"
            type="email"
            className="input"
            placeholder="acesso@barbearia.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            maxLength={255}
            autoComplete="off"
            disabled={saving}
            required
          />
        </div>

        <div>
          <label htmlFor="shop-password" className="label">
            {isEdit ? 'Nova senha (opcional)' : 'Senha'}
          </label>
          <input
            id="shop-password"
            name="password"
            type="password"
            className="input"
            placeholder={isEdit ? 'Deixe em branco para manter a atual' : 'Mínimo de 8 caracteres'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            disabled={saving}
            required={!isEdit}
          />
          <p className="mt-1.5 text-xs text-subtle">
            {isEdit
              ? 'Preencha apenas se quiser definir uma nova senha.'
              : 'Mínimo de 8 caracteres.'}
          </p>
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
