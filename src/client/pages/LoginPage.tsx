import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '../components/Alert'
import { Brand } from '../components/Brand'
import { FullPageLoader } from '../components/Loading'
import { SkipLink } from '../components/SkipLink'
import { useAuth } from '../context/auth-context'
import { getErrorMessage, SESSION_EXPIRED_STORAGE_KEY } from '../lib/api'
import { roleHome } from '../lib/routes'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type { AuthUser } from '../types'

interface FieldErrors {
  email?: string
  password?: string
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginPage() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const emailRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [sessionExpired, setSessionExpired] = useState(() => {
    try {
      return Boolean(window.sessionStorage.getItem(SESSION_EXPIRED_STORAGE_KEY))
    } catch {
      return false
    }
  })

  useDocumentTitle('Entrar')

  useEffect(() => {
    try {
      window.sessionStorage.removeItem(SESSION_EXPIRED_STORAGE_KEY)
    } catch {
      // Sem acesso ao sessionStorage, segue sem o aviso.
    }
  }, [])

  const requestedPath = (location.state as { from?: unknown } | null)?.from
  const fromPath = typeof requestedPath === 'string' ? requestedPath : null

  function destinationFor(loggedUser: AuthUser): string {
    const home = roleHome(loggedUser.role)
    if (fromPath === home || fromPath?.startsWith(`${home}/`)) return fromPath
    return home
  }

  if (loading) return <FullPageLoader label="Verificando sessão..." />

  if (user) {
    return <Navigate to={destinationFor(user)} replace />
  }

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((current) => {
      if (!current[field]) return current
      const next = { ...current }
      delete next[field]
      return next
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedEmail = email.trim()
    const nextErrors: FieldErrors = {}

    if (!trimmedEmail) {
      nextErrors.email = 'Informe seu e-mail.'
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Informe um e-mail válido, por exemplo voce@exemplo.com.'
    }
    if (!password) {
      nextErrors.password = 'Informe sua senha.'
    }

    if (nextErrors.email || nextErrors.password) {
      setFieldErrors(nextErrors)
      setError(null)
      if (nextErrors.email) emailRef.current?.focus()
      else passwordRef.current?.focus()
      return
    }

    setFieldErrors({})
    setSubmitting(true)
    setError(null)
    setSessionExpired(false)

    try {
      const loggedUser = await login(trimmedEmail, password)
      navigate(destinationFor(loggedUser), { replace: true })
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Brand />
          <Link to="/" className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} aria-hidden="true" />
            Voltar ao início
          </Link>
        </div>
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="flex flex-1 items-center justify-center px-4 py-10 outline-none sm:py-16"
      >
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <p className="eyebrow">Acesso restrito</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Entrar</h1>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              Acesse o painel da sua barbearia ou a área administrativa.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="card space-y-5 p-5 sm:p-6">
            {sessionExpired && !error && (
              <Alert variant="info">Sua sessão expirou. Entre novamente para continuar.</Alert>
            )}
            {error && (
              <Alert variant="error" onDismiss={() => setError(null)}>
                {error}
              </Alert>
            )}

            <div>
              <label htmlFor="email" className="label">
                E-mail <span className="font-normal text-danger" aria-hidden="true">*</span>
              </label>
              <input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                className="input"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  clearFieldError('email')
                }}
                disabled={submitting}
                autoFocus
                required
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? 'email-error' : undefined}
              />
              {fieldErrors.email && (
                <p id="email-error" className="mt-1.5 text-xs text-danger">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="password" className="label">
                Senha <span className="font-normal text-danger" aria-hidden="true">*</span>
              </label>
              <div className="relative">
                <input
                  ref={passwordRef}
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input pr-11"
                  placeholder="Sua senha"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    clearFieldError('password')
                  }}
                  disabled={submitting}
                  required
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? 'password-error' : undefined}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-subtle transition-colors hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  disabled={submitting}
                >
                  {showPassword ? (
                    <EyeOff size={17} aria-hidden="true" />
                  ) : (
                    <Eye size={17} aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="password-error" className="mt-1.5 text-xs text-danger">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button type="submit" className="btn btn-primary w-full" disabled={submitting}>
              {submitting && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-subtle">
            É cliente?{' '}
            <Link to="/" className="font-medium text-ink underline-offset-4 hover:underline">
              Ver barbearias
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
