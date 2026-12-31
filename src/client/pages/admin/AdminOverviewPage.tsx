import { ArrowRight, Package, RefreshCw, Scissors, Store, Tags } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../../components/Alert'
import { EmptyState } from '../../components/EmptyState'
import { api, getErrorMessage } from '../../lib/api'
import { pluralize } from '../../lib/format'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import type { AdminOverview } from '../../types'

type OverviewState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; overview: AdminOverview }

interface StatCardProps {
  label: string
  value: number
  hint: string
  icon: ReactNode
}

function StatCard({ label, value, hint, icon }: StatCardProps) {
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-subtle">{label}</p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-subtle">
          {icon}
        </span>
      </div>
      <p className="mt-4 font-mono text-3xl font-semibold tracking-tight tabular-nums text-ink">
        {value}
      </p>
      <p className="mt-1 text-xs text-subtle">{hint}</p>
    </div>
  )
}

export function AdminOverviewPage() {
  const [state, setState] = useState<OverviewState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useDocumentTitle('Visão geral')

  useEffect(() => {
    let cancelled = false

    api<{ overview: AdminOverview }>('/api/admin/overview')
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', overview: data.overview })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: getErrorMessage(error) })
      })

    return () => {
      cancelled = true
    }
  }, [reloadKey])

  function retry() {
    setState({ status: 'loading' })
    setReloadKey((key) => key + 1)
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">Visão geral</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-subtle">
            Resumo do sistema e das barbearias cadastradas.
          </p>
        </div>
        <Link to="/admin/barbearias" className="btn btn-secondary self-start sm:self-auto">
          Gerenciar barbearias
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-7">
        {state.status === 'loading' && (
          <div
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            role="status"
            aria-label="Carregando visão geral"
            aria-busy="true"
          >
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="card animate-pulse p-5">
                <div className="h-4 w-1/2 rounded bg-muted" />
                <div className="mt-4 h-8 w-1/3 rounded bg-muted" />
                <div className="mt-2 h-3 w-2/3 rounded bg-muted" />
              </div>
            ))}
          </div>
        )}

        {state.status === 'error' && (
          <div className="card space-y-4 p-5 sm:p-6">
            <Alert variant="error">{state.message}</Alert>
            <button type="button" className="btn btn-secondary" onClick={retry}>
              <RefreshCw size={15} aria-hidden="true" />
              Tentar novamente
            </button>
          </div>
        )}

        {state.status === 'ready' && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label="Barbearias"
                value={state.overview.barbershops}
                hint="cadastradas no sistema"
                icon={<Store size={16} aria-hidden="true" />}
              />
              <StatCard
                label="Barbearias ativas"
                value={state.overview.activeBarbershops}
                hint="visíveis para os clientes"
                icon={<Store size={16} aria-hidden="true" />}
              />
              <StatCard
                label="Serviços"
                value={state.overview.services}
                hint="cadastrados pelas barbearias"
                icon={<Scissors size={16} aria-hidden="true" />}
              />
              <StatCard
                label="Produtos"
                value={state.overview.products}
                hint="cadastrados pelas barbearias"
                icon={<Package size={16} aria-hidden="true" />}
              />
            </div>

            {state.overview.barbershops === 0 ? (
              <div className="mt-6">
                <EmptyState
                  icon={<Tags size={20} aria-hidden="true" />}
                  title="Nenhuma barbearia cadastrada ainda"
                  description="Cadastre a primeira barbearia e defina as credenciais de acesso. Depois, cada barbearia monta o próprio catálogo e horários."
                  action={
                    <Link to="/admin/barbearias" className="btn btn-primary">
                      Cadastrar primeira barbearia
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="card mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                <div>
                  <h2 className="text-sm font-semibold tracking-tight text-ink">Catálogo do sistema</h2>
                  <p className="mt-1 text-sm leading-relaxed text-subtle">
                    Há {pluralize(state.overview.services, 'serviço cadastrado', 'serviços cadastrados')} e{' '}
                    {pluralize(state.overview.products, 'produto cadastrado', 'produtos cadastrados')} nas
                    barbearias.
                  </p>
                </div>
                <Link
                  to="/admin/barbearias"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-medium text-ink underline-offset-4 hover:underline sm:min-h-0"
                >
                  Ver barbearias
                  <ArrowRight size={14} aria-hidden="true" />
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
