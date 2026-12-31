import { Link, Outlet } from 'react-router-dom'
import { Brand } from '../components/Brand'
import { SkipLink } from '../components/SkipLink'
import { useAuth } from '../context/auth-context'
import { roleHome } from '../lib/routes'

export function PublicLayout() {
  const { user } = useAuth()

  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <Brand />
          {user ? (
            <Link to={roleHome(user.role)} className="btn btn-ghost btn-sm">
              {user.role === 'ADMIN' ? 'Administração' : 'Painel'}
            </Link>
          ) : (
            <Link to="/login" className="btn btn-ghost btn-sm">
              Entrar
            </Link>
          )}
        </div>
      </header>

      <main id="conteudo-principal" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto max-w-4xl px-4 text-xs text-subtle sm:px-6">
          Serviços, produtos e horários das barbearias cadastradas.
        </div>
      </footer>
    </div>
  )
}
