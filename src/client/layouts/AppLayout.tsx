import { LogOut } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { SkipLink } from '../components/SkipLink'
import { useAuth } from '../context/auth-context'

interface AppLayoutProps {
  areaLabel: string
  homePath: string
  headerAction?: ReactNode
  children: ReactNode
}

export function AppLayout({ areaLabel, homePath, headerAction, children }: AppLayoutProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const isBarbershop = user?.role === 'BARBERSHOP'
  const identityLabel = isBarbershop && user?.barbershopName ? user.barbershopName : areaLabel

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Brand to={homePath} />
            <span className="hidden h-5 w-px bg-border sm:block" aria-hidden="true" />
            {isBarbershop && user?.barbershopLogoUrl && (
              <img
                src={user.barbershopLogoUrl}
                alt=""
                className="h-7 w-7 shrink-0 rounded-md border border-border bg-surface object-contain p-0.5"
              />
            )}
            <span
              className="hidden max-w-40 truncate text-sm text-subtle sm:block md:max-w-56"
              title={identityLabel}
            >
              {identityLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {headerAction}
            {user && (
              <span className="hidden max-w-56 truncate text-sm text-subtle md:inline" title={user.email}>
                {user.email}
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="btn btn-ghost btn-sm min-w-11 px-3.5"
              aria-label="Sair"
              title="Sair"
            >
              <LogOut size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main
        id="conteudo-principal"
        tabIndex={-1}
        className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 outline-none sm:px-6 sm:py-10"
      >
        {children}
      </main>
    </div>
  )
}
