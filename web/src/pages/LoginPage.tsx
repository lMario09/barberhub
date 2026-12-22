import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Alert } from '../components/Alert'
import { Brand } from '../components/Brand'
import { FullPageLoader } from '../components/Loading'
import { useAuth } from '../context/auth-context'
import { getErrorMessage } from '../lib/api'
import { roleHome } from '../lib/routes'
import type { AuthUser } from '../types'

export function LoginPage() {
  const { user, loading, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Informe seu e-mail e sua senha.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const loggedUser = await login(email.trim(), password)
      navigate(destinationFor(loggedUser), { replace: true })
    } catch (submitError) {
      setError(getErrorMessage(submitError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
          <Brand />
          <Link to="/" className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} aria-hidden="true" />
            Voltar ao início
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-sm">
          <div className="mb-6">
            <p className="eyebrow">Acesso restrito</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Entrar</h1>
            <p className="mt-2 text-sm leading-relaxed text-subtle">
              Acesse o painel da sua barbearia ou a área administrativa.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="card space-y-5 p-5 sm:p-6">
            {error && (
              <Alert variant="error" onDismiss={() => setError(null)}>
                {error}
              </Alert>
            )}

            <div>
              <label htmlFor="email" className="label">
                E-mail
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                className="input"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={submitting}
                autoFocus
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="label">
                Senha
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="input pr-11"
                  placeholder="Sua senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={submitting}
                  required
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
