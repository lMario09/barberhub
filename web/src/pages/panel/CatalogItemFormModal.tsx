import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Alert } from '../../components/Alert'
import { Modal } from '../../components/Modal'
import { api, getErrorMessage } from '../../lib/api'
import { CATALOG_COPY, type CatalogKind } from '../../lib/catalog-config'
import { formatPriceInput, parsePriceToCents } from '../../lib/format'
import type { CatalogItem } from '../../types'

interface CatalogItemFormModalProps {
  kind: CatalogKind
  mode: 'create' | 'edit'
  item: CatalogItem | null
  onClose: () => void
  onSaved: (message: string) => void
}

export function CatalogItemFormModal({
  kind,
  mode,
  item,
  onClose,
  onSaved,
}: CatalogItemFormModalProps) {
  const copy = CATALOG_COPY[kind]
  const isEdit = mode === 'edit'

  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(item ? formatPriceInput(item.priceCents) : '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Informe o nome.')
      return
    }
    if (trimmedName.length > 100) {
      setError('O nome deve ter no máximo 100 caracteres.')
      return
    }

    const priceCents = parsePriceToCents(price)
    if (priceCents === null) {
      setError('Informe um preço válido, por exemplo 35,00.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      if (isEdit && item) {
        await api<{ service?: CatalogItem; product?: CatalogItem }>(
          `/api/barbershop/${kind}/${item.id}`,
          { method: 'PUT', body: { name: trimmedName, priceCents } },
        )
        onSaved(copy.updatedMessage)
      } else {
        await api<{ service?: CatalogItem; product?: CatalogItem }>(`/api/barbershop/${kind}`, {
          method: 'POST',
          body: { name: trimmedName, priceCents },
        })
        onSaved(copy.createdMessage)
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
      title={isEdit ? copy.formTitleEdit : copy.formTitleCreate}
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
          <label htmlFor="catalog-name" className="label">
            Nome
          </label>
          <input
            id="catalog-name"
            name="name"
            type="text"
            className="input"
            placeholder={kind === 'services' ? 'Ex.: Corte masculino' : 'Ex.: Pomada modeladora'}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            disabled={saving}
            autoFocus
            required
          />
        </div>

        <div>
          <label htmlFor="catalog-price" className="label">
            Preço
          </label>
          <div className="relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-sm text-subtle"
              aria-hidden="true"
            >
              R$
            </span>
            <input
              id="catalog-price"
              name="price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="input pl-10 font-mono tabular-nums"
              placeholder="0,00"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              disabled={saving}
              required
            />
          </div>
          <p className="mt-1.5 text-xs text-subtle">
            Use vírgula para centavos, por exemplo 35,00.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {saving ? 'Salvando...' : isEdit ? 'Salvar alterações' : `Adicionar ${kind === 'services' ? 'serviço' : 'produto'}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
