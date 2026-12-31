import { Image as ImageIcon, Loader2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert } from '../../components/Alert'
import { Modal } from '../../components/Modal'
import { api, getErrorMessage } from '../../lib/api'
import { CATALOG_COPY, type CatalogKind } from '../../lib/catalog-config'
import { formatPriceInput, parsePriceToCents } from '../../lib/format'
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  uploadImage,
  validateImageFile,
} from '../../lib/upload'
import type { CatalogItem } from '../../types'

interface CatalogItemFormModalProps {
  kind: CatalogKind
  mode: 'create' | 'edit'
  item: CatalogItem | null
  onClose: () => void
  onSaved: (message: string) => void
}

interface CatalogPayload {
  name: string
  priceCents: number
  imageUrl?: string | null
}

interface FieldErrors {
  name?: string
  price?: string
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
  const isProduct = kind === 'products'
  const nameRef = useRef<HTMLInputElement>(null)
  const priceRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState(item?.name ?? '')
  const [price, setPrice] = useState(item ? formatPriceInput(item.priceCents) : '')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)

  const objectUrl = useMemo(
    () => (imageFile ? URL.createObjectURL(imageFile) : null),
    [imageFile],
  )

  useEffect(() => {
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [objectUrl])

  const previewUrl = objectUrl ?? (removeImage ? null : (item?.imageUrl ?? null))

  function handleImageChange(file: File | null) {
    if (!file) {
      setImageFile(null)
      return
    }
    const validation = validateImageFile(file)
    if (validation) {
      setError(validation)
      return
    }
    setError(null)
    setImageFile(file)
    setRemoveImage(false)
  }

  function handlePriceBlur() {
    const cents = parsePriceToCents(price)
    if (cents !== null) setPrice(formatPriceInput(cents))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = name.trim()
    const priceCents = parsePriceToCents(price)
    const nameError = !trimmedName
      ? 'Informe o nome.'
      : trimmedName.length > 100
        ? 'O nome deve ter no máximo 100 caracteres.'
        : undefined
    const priceError =
      priceCents === null ? 'Informe um preço válido, por exemplo 35,00.' : undefined

    if (nameError || priceCents === null) {
      setFieldErrors({ name: nameError, price: priceError })
      setError(null)
      if (nameError) nameRef.current?.focus()
      else priceRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSaving(true)
    setError(null)

    try {
      let uploadedImageUrl: string | undefined
      if (isProduct && imageFile) {
        const uploaded = await uploadImage('/api/barbershop/uploads/product-image', imageFile)
        uploadedImageUrl = uploaded.url
      }

      const payload: CatalogPayload = { name: trimmedName, priceCents }
      if (isProduct) {
        if (uploadedImageUrl) payload.imageUrl = uploadedImageUrl
        else if (isEdit && removeImage) payload.imageUrl = null
      }

      if (isEdit && item) {
        await api<{ service?: CatalogItem; product?: CatalogItem }>(
          `/api/barbershop/${kind}/${item.id}`,
          { method: 'PUT', body: payload },
        )
        onSaved(copy.updatedMessage)
      } else {
        await api<{ service?: CatalogItem; product?: CatalogItem }>(`/api/barbershop/${kind}`, {
          method: 'POST',
          body: payload,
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
            Nome <span className="font-normal text-danger" aria-hidden="true">*</span>
          </label>
          <input
            ref={nameRef}
            id="catalog-name"
            name="name"
            type="text"
            className="input"
            placeholder={kind === 'services' ? 'Ex.: Corte masculino' : 'Ex.: Pomada modeladora'}
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (fieldErrors.name) {
                setFieldErrors((current) => ({ ...current, name: undefined }))
              }
            }}
            maxLength={100}
            disabled={saving}
            autoFocus
            required
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'catalog-name-error' : undefined}
          />
          {fieldErrors.name && (
            <p id="catalog-name-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.name}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="catalog-price" className="label">
            Preço <span className="font-normal text-danger" aria-hidden="true">*</span>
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
              id="catalog-price"
              name="price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className="input pl-10 font-mono tabular-nums"
              placeholder="0,00"
              value={price}
              onChange={(event) => {
                setPrice(event.target.value)
                if (fieldErrors.price) {
                  setFieldErrors((current) => ({ ...current, price: undefined }))
                }
              }}
              onBlur={handlePriceBlur}
              disabled={saving}
              required
              aria-invalid={Boolean(fieldErrors.price)}
              aria-describedby={fieldErrors.price ? 'catalog-price-error' : 'catalog-price-hint'}
            />
          </div>
          {fieldErrors.price ? (
            <p id="catalog-price-error" className="mt-1.5 text-xs text-danger">
              {fieldErrors.price}
            </p>
          ) : (
            <p id="catalog-price-hint" className="mt-1.5 text-xs text-subtle">
              Use vírgula para centavos, por exemplo 35,00.
            </p>
          )}
        </div>

        {isProduct && (
          <div>
            <label htmlFor="product-image" className="label">
              Foto do produto <span className="font-normal text-subtle">(opcional)</span>
            </label>

            {previewUrl ? (
              <div className="relative mb-3 overflow-hidden rounded-lg border border-border bg-muted">
                <img
                  src={previewUrl}
                  alt="Prévia do produto"
                  className="aspect-video w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => {
                    setImageFile(null)
                    setRemoveImage(true)
                  }}
                  disabled={saving}
                  className="absolute top-2 right-2 inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface/95 text-subtle transition-colors hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50 sm:h-8 sm:w-8"
                  aria-label="Remover foto do produto"
                  title="Remover foto"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="mb-3 flex h-24 items-center justify-center rounded-lg border border-dashed border-border bg-muted/40 text-subtle">
                <ImageIcon size={22} aria-hidden="true" />
              </div>
            )}

            <input
              id="product-image"
              name="productImage"
              type="file"
              accept={IMAGE_ACCEPT_ATTRIBUTE}
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null
                event.target.value = ''
                handleImageChange(file)
              }}
              disabled={saving}
              className="block w-full text-sm text-subtle file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-ink file:px-3.5 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <p className="mt-1.5 text-xs text-subtle">
              {imageFile ? imageFile.name : 'PNG, JPG ou WEBP, até 5 MB.'}
            </p>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {saving
              ? 'Salvando...'
              : isEdit
                ? 'Salvar alterações'
                : `Adicionar ${kind === 'services' ? 'serviço' : 'produto'}`}
          </button>
        </div>
      </form>
    </Modal>
  )
}
