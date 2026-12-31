import {
  AtSign,
  Check,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Loader2,
  Phone,
  RefreshCw,
  Upload,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Alert } from '../../components/Alert'
import { SectionLoader } from '../../components/Loading'
import { useAuth } from '../../context/auth-context'
import { api, getErrorMessage } from '../../lib/api'
import { normalizeInstagramHandle } from '../../lib/contact'
import { slugify } from '../../lib/format'
import {
  IMAGE_ACCEPT_ATTRIBUTE,
  uploadImage,
  validateImageFile,
} from '../../lib/upload'
import type { BarbershopProfile } from '../../types'

interface ProfileFieldErrors {
  slug?: string
  phone?: string
  instagram?: string
}

const PHONE_CHARS_REGEX = /^[0-9+\-().\s]+$/

export function LinkContactsSection() {
  const { refreshUser } = useAuth()
  const slugRef = useRef<HTMLInputElement>(null)
  const phoneRef = useRef<HTMLInputElement>(null)
  const instagramRef = useRef<HTMLInputElement>(null)

  const [profile, setProfile] = useState<BarbershopProfile | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [slug, setSlug] = useState('')
  const [phone, setPhone] = useState('')
  const [instagram, setInstagram] = useState('')

  const [copyError, setCopyError] = useState<string | null>(null)
  const [logoNotice, setLogoNotice] = useState<string | null>(null)
  const [profileNotice, setProfileNotice] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({})
  const [savingProfile, setSavingProfile] = useState(false)

  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const [logoUploading, setLogoUploading] = useState(false)

  const [copied, setCopied] = useState(false)

  const logoObjectUrl = useMemo(
    () => (logoFile ? URL.createObjectURL(logoFile) : null),
    [logoFile],
  )

  useEffect(() => {
    return () => {
      if (logoObjectUrl) URL.revokeObjectURL(logoObjectUrl)
    }
  }, [logoObjectUrl])

  useEffect(() => {
    if (!copied) return
    const timeout = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timeout)
  }, [copied])

  useEffect(() => {
    let cancelled = false

    api<{ profile: BarbershopProfile }>('/api/barbershop/profile')
      .then((data) => {
        if (cancelled) return
        const loaded = data.profile
        setProfile(loaded)
        setSlug(loaded.slug)
        setPhone(loaded.phoneWhatsapp ?? '')
        setInstagram(loaded.instagram ? `@${loaded.instagram}` : '')
        setLoadError(null)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setProfile(null)
        setLoadError(getErrorMessage(error))
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function applyProfile(next: BarbershopProfile) {
    setProfile(next)
    setSlug(next.slug)
    setPhone(next.phoneWhatsapp ?? '')
    setInstagram(next.instagram ? `@${next.instagram}` : '')
    setCopied(false)
  }

  async function syncHeaderUser() {
    try {
      await refreshUser()
    } catch {
      // O perfil já foi salvo; a atualização do cabeçalho pode ser tentada no próximo acesso.
    }
  }

  function retry() {
    setProfile(null)
    setLoadError(null)
    setReloadKey((key) => key + 1)
  }

  async function handleCopyLink() {
    if (!profile) return
    setCopyError(null)
    const publicUrl = `${window.location.origin}/b/${encodeURIComponent(profile.slug)}`

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(publicUrl)
      } else {
        const textarea = document.createElement('textarea')
        textarea.value = publicUrl
        textarea.style.position = 'fixed'
        textarea.style.opacity = '0'
        document.body.appendChild(textarea)
        textarea.select()
        const copiedWithFallback = document.execCommand('copy')
        textarea.remove()
        if (!copiedWithFallback) throw new Error('copy failed')
      }
      setCopied(true)
    } catch {
      setCopyError(
        'Não foi possível copiar o link automaticamente. Selecione e copie o endereço acima.',
      )
    }
  }

  async function handleLogoUpload() {
    if (!logoFile) {
      setLogoError('Selecione uma imagem para enviar.')
      return
    }
    const validation = validateImageFile(logoFile)
    if (validation) {
      setLogoError(validation)
      return
    }

    setLogoUploading(true)
    setLogoError(null)
    setLogoNotice(null)

    try {
      const data = await uploadImage('/api/barbershop/uploads/logo', logoFile)
      if (data.profile) applyProfile(data.profile)
      setLogoFile(null)
      await syncHeaderUser()
      setLogoNotice('Logo atualizada com sucesso.')
    } catch (error) {
      setLogoError(getErrorMessage(error))
    } finally {
      setLogoUploading(false)
    }
  }

  async function handleRemoveLogo() {
    setLogoUploading(true)
    setLogoError(null)
    setLogoNotice(null)

    try {
      const data = await api<{ profile: BarbershopProfile }>('/api/barbershop/profile', {
        method: 'PATCH',
        body: { logo_url: null },
      })
      applyProfile(data.profile)
      setLogoFile(null)
      await syncHeaderUser()
      setLogoNotice('Logo removida com sucesso.')
    } catch (error) {
      setLogoError(getErrorMessage(error))
    } finally {
      setLogoUploading(false)
    }
  }

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const normalizedSlug = slugify(slug)
    const trimmedPhone = phone.trim()
    const trimmedInstagram = instagram.trim()
    const nextErrors: ProfileFieldErrors = {}

    if (!normalizedSlug) {
      nextErrors.slug = 'Informe um endereço válido usando letras, números e hífens.'
    }
    if (trimmedPhone) {
      if (!PHONE_CHARS_REGEX.test(trimmedPhone)) {
        nextErrors.phone =
          'Informe um telefone válido (apenas números, +, parênteses, espaço e hífen).'
      } else {
        const digits = trimmedPhone.replace(/\D/g, '')
        if (digits.length < 8 || digits.length > 15) {
          nextErrors.phone = 'Informe um telefone com DDD (8 a 15 dígitos).'
        }
      }
    }
    if (trimmedInstagram && !normalizeInstagramHandle(trimmedInstagram)) {
      nextErrors.instagram = 'Informe um @ válido ou o link completo do perfil.'
    }

    if (nextErrors.slug || nextErrors.phone || nextErrors.instagram) {
      setFieldErrors(nextErrors)
      setFormError(null)
      setProfileNotice(null)
      if (nextErrors.slug) slugRef.current?.focus()
      else if (nextErrors.phone) phoneRef.current?.focus()
      else instagramRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSavingProfile(true)
    setFormError(null)
    setProfileNotice(null)

    try {
      const data = await api<{ profile: BarbershopProfile }>('/api/barbershop/profile', {
        method: 'PATCH',
        body: {
          slug: normalizedSlug,
          phone_whatsapp: trimmedPhone || null,
          instagram: trimmedInstagram || null,
        },
      })
      applyProfile(data.profile)
      await syncHeaderUser()
      setProfileNotice('Link e contatos atualizados com sucesso.')
    } catch (error) {
      setFormError(getErrorMessage(error))
    } finally {
      setSavingProfile(false)
    }
  }

  const logoPreview = logoObjectUrl ?? profile?.logoUrl ?? null
  const publicUrl = profile
    ? `${window.location.origin}/b/${encodeURIComponent(profile.slug)}`
    : ''

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">Link &amp; Contatos</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-subtle">
          Divulgue o link próprio da sua barbearia, envie a logo e cadastre os contatos exibidos na
          página pública.
        </p>
      </div>

      {profile === null && loadError === null && <SectionLoader label="Carregando perfil..." />}

      {profile === null && loadError !== null && (
        <div className="card space-y-4 p-5 sm:p-6">
          <Alert variant="error">{loadError}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {profile && (
        <>
          <section className="card overflow-hidden">
            <div className="border-b border-border px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                <Link2 size={16} className="text-subtle" aria-hidden="true" />
                <h3 className="text-sm font-semibold tracking-tight text-ink">Link próprio</h3>
              </div>
              <p className="mt-1 text-sm text-subtle">
                Compartilhe este endereço com seus clientes. A página abre direto, sem login.
              </p>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <p className="rounded-lg border border-border bg-muted/50 px-3.5 py-3 font-mono text-xs break-all text-ink sm:text-sm">
                {publicUrl}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleCopyLink()}>
                  {copied ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <Copy size={15} aria-hidden="true" />
                  )}
                  {copied ? 'Link copiado!' : 'Copiar link'}
                </button>
                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  Abrir página pública
                </a>
              </div>
              {copyError && (
                <Alert variant="error" onDismiss={() => setCopyError(null)}>
                  {copyError}
                </Alert>
              )}
              <p className="text-xs text-subtle" aria-live="polite">
                {copied ? 'O link foi copiado para a área de transferência.' : ' '}
              </p>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="border-b border-border px-5 py-4 sm:px-6">
              <h3 className="text-sm font-semibold tracking-tight text-ink">Logo da barbearia</h3>
              <p className="mt-1 text-sm text-subtle">
                Aparece no cabeçalho do painel, na identidade da unidade e na página pública.
              </p>
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {logoNotice && (
                <Alert variant="success" onDismiss={() => setLogoNotice(null)}>
                  {logoNotice}
                </Alert>
              )}
              {logoError && (
                <Alert variant="error" onDismiss={() => setLogoError(null)}>
                  {logoError}
                </Alert>
              )}

              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface p-2">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt="Prévia da logo da barbearia"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <ImageIcon size={24} className="text-subtle" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-3">
                  <div>
                    <label htmlFor="barbershop-logo-file" className="label">
                      Selecionar imagem
                    </label>
                    <input
                      id="barbershop-logo-file"
                      name="logo"
                      type="file"
                      accept={IMAGE_ACCEPT_ATTRIBUTE}
                      onChange={(event) => {
                        const file = event.target.files?.[0] ?? null
                        event.target.value = ''
                        if (!file) {
                          setLogoFile(null)
                          return
                        }
                        const validation = validateImageFile(file)
                        if (validation) {
                          setLogoError(validation)
                          return
                        }
                        setLogoError(null)
                        setLogoNotice(null)
                        setLogoFile(file)
                      }}
                      disabled={logoUploading}
                      className="block w-full text-sm text-subtle file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-ink file:px-3.5 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <p className="mt-1.5 text-xs text-subtle">
                      {logoFile
                        ? `${logoFile.name} — prévia local; clique em “Enviar logo” para publicar.`
                        : 'PNG, JPG ou WEBP, até 5 MB.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void handleLogoUpload()}
                      disabled={!logoFile || logoUploading}
                    >
                      {logoUploading ? (
                        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload size={15} aria-hidden="true" />
                      )}
                      {logoUploading ? 'Enviando...' : 'Enviar logo'}
                    </button>

                    {logoFile ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setLogoFile(null)
                          setLogoError(null)
                        }}
                        disabled={logoUploading}
                      >
                        Cancelar seleção
                      </button>
                    ) : profile.logoUrl ? (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm text-danger hover:bg-red-50 hover:text-danger"
                        onClick={() => void handleRemoveLogo()}
                        disabled={logoUploading}
                      >
                        Remover logo
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="card overflow-hidden">
            <div className="border-b border-border px-5 py-4 sm:px-6">
              <h3 className="text-sm font-semibold tracking-tight text-ink">Contatos e endereço</h3>
              <p className="mt-1 text-sm text-subtle">
                Campos vazios não aparecem na página pública.
              </p>
            </div>

            <form onSubmit={handleSaveProfile} noValidate className="space-y-5 p-5 sm:p-6">
              <div>
                <label htmlFor="profile-slug" className="label">
                  Endereço do link (slug) <span className="font-normal text-danger" aria-hidden="true">*</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-sm text-subtle" aria-hidden="true">
                    /b/
                  </span>
                  <input
                    ref={slugRef}
                    id="profile-slug"
                    name="slug"
                    type="text"
                    autoComplete="off"
                    className="input font-mono"
                    placeholder="minha-barbearia"
                    maxLength={100}
                    value={slug}
                    onChange={(event) => {
                      setSlug(event.target.value)
                      if (fieldErrors.slug) {
                        setFieldErrors((current) => ({ ...current, slug: undefined }))
                      }
                    }}
                    onBlur={() => {
                      const normalized = slugify(slug)
                      if (normalized) setSlug(normalized)
                    }}
                    disabled={savingProfile}
                    required
                    aria-invalid={Boolean(fieldErrors.slug)}
                    aria-describedby={fieldErrors.slug ? 'profile-slug-error' : 'profile-slug-hint'}
                  />
                </div>
                {fieldErrors.slug ? (
                  <p id="profile-slug-error" className="mt-1.5 text-xs text-danger">
                    {fieldErrors.slug}
                  </p>
                ) : (
                  <p id="profile-slug-hint" className="mt-1.5 text-xs text-subtle">
                    Use letras, números e hífens. O endereço final fica no formato /b/seu-link.
                  </p>
                )}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-phone" className="label">
                    Telefone / WhatsApp
                  </label>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-subtle"
                      aria-hidden="true"
                    >
                      <Phone size={15} />
                    </span>
                    <input
                      ref={phoneRef}
                      id="profile-phone"
                      name="phone_whatsapp"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      className="input pl-9 font-mono tabular-nums"
                      placeholder="(11) 99999-9999"
                      maxLength={30}
                      value={phone}
                      onChange={(event) => {
                        setPhone(event.target.value)
                        if (fieldErrors.phone) {
                          setFieldErrors((current) => ({ ...current, phone: undefined }))
                        }
                      }}
                      disabled={savingProfile}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? 'profile-phone-error' : 'profile-phone-hint'}
                    />
                  </div>
                  {fieldErrors.phone ? (
                    <p id="profile-phone-error" className="mt-1.5 text-xs text-danger">
                      {fieldErrors.phone}
                    </p>
                  ) : (
                    <p id="profile-phone-hint" className="mt-1.5 text-xs text-subtle">
                      Exibido como link direto do WhatsApp.
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="profile-instagram" className="label">
                    Instagram
                  </label>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-subtle"
                      aria-hidden="true"
                    >
                      <AtSign size={15} />
                    </span>
                    <input
                      ref={instagramRef}
                      id="profile-instagram"
                      name="instagram"
                      type="text"
                      autoComplete="off"
                      className="input pl-9"
                      placeholder="@suabarbearia"
                      maxLength={200}
                      value={instagram}
                      onChange={(event) => {
                        setInstagram(event.target.value)
                        if (fieldErrors.instagram) {
                          setFieldErrors((current) => ({ ...current, instagram: undefined }))
                        }
                      }}
                      disabled={savingProfile}
                      aria-invalid={Boolean(fieldErrors.instagram)}
                      aria-describedby={
                        fieldErrors.instagram ? 'profile-instagram-error' : 'profile-instagram-hint'
                      }
                    />
                  </div>
                  {fieldErrors.instagram ? (
                    <p id="profile-instagram-error" className="mt-1.5 text-xs text-danger">
                      {fieldErrors.instagram}
                    </p>
                  ) : (
                    <p id="profile-instagram-hint" className="mt-1.5 text-xs text-subtle">
                      Informe o @ ou o link completo do perfil.
                    </p>
                  )}
                </div>
              </div>

              {formError && (
                <Alert variant="error" onDismiss={() => setFormError(null)}>
                  {formError}
                </Alert>
              )}
              {profileNotice && (
                <Alert variant="success" onDismiss={() => setProfileNotice(null)}>
                  {profileNotice}
                </Alert>
              )}

              <div className="flex justify-end border-t border-border pt-5">
                <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                  {savingProfile && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
                  {savingProfile ? 'Salvando...' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  )
}
