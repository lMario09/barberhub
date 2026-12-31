import { ArrowRight, ChevronRight, RefreshCw, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Alert } from '../components/Alert'
import { EmptyState } from '../components/EmptyState'
import { api, getErrorMessage } from '../lib/api'
import { pluralize } from '../lib/format'
import { useDocumentTitle } from '../lib/useDocumentTitle'
import type { PublicBarbershopSummary } from '../types'

type HomeState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; barbershops: PublicBarbershopSummary[] }

export function HomePage() {
  const [state, setState] = useState<HomeState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useDocumentTitle('Início')

  useEffect(() => {
    let cancelled = false

    api<{ barbershops: PublicBarbershopSummary[] }>('/api/public/barbershops')
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', barbershops: data.barbershops })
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
    <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">
      <section className="border-b border-border py-12 sm:py-16">
        <p className="eyebrow">Diretório</p>
        <h1 className="mt-3 max-w-xl text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
          Escolha sua barbearia
        </h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-subtle">
          Veja serviços, produtos e horários de atendimento de cada barbearia cadastrada.
        </p>
      </section>

      <section className="py-10 sm:py-12" aria-labelledby="lista-barbearias">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <h2 id="lista-barbearias" className="text-lg font-semibold tracking-tight text-ink">
              Barbearias
            </h2>
            {state.status === 'ready' && state.barbershops.length > 0 && (
              <p className="mt-1 text-sm text-subtle">
                {pluralize(state.barbershops.length, 'barbearia disponível', 'barbearias disponíveis')}
              </p>
            )}
          </div>
        </div>

        {state.status === 'loading' && (
          <div className="grid gap-3 sm:grid-cols-2" aria-busy="true" aria-label="Carregando barbearias">
            {[0, 1].map((item) => (
              <div key={item} className="card animate-pulse p-5">
                <div className="h-5 w-1/2 rounded bg-muted" />
                <div className="mt-3 h-4 w-2/3 rounded bg-muted" />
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

        {state.status === 'ready' && state.barbershops.length === 0 && (
          <EmptyState
            icon={<Store size={20} aria-hidden="true" />}
            title="Nenhuma barbearia cadastrada ainda"
            description="Assim que uma barbearia for cadastrada, ela aparecerá aqui com seus serviços, produtos e horários."
          />
        )}

        {state.status === 'ready' && state.barbershops.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {state.barbershops.map((barbershop) => (
              <li key={barbershop.id}>
                <Link
                  to={`/b/${encodeURIComponent(barbershop.slug)}`}
                  className="card group flex h-full items-center justify-between gap-4 p-5 transition-colors hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {barbershop.logoUrl && (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface p-1">
                        <img
                          src={barbershop.logoUrl}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-contain"
                        />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-medium tracking-tight text-ink">
                        {barbershop.name}
                      </h3>
                      <p className="mt-1 text-sm text-subtle">
                        {pluralize(barbershop.serviceCount, 'serviço', 'serviços')}
                        <span className="mx-1.5 text-zinc-300" aria-hidden="true">
                          ·
                        </span>
                        {pluralize(barbershop.productCount, 'produto', 'produtos')}
                      </p>
                    </div>
                  </div>
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border text-subtle transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-white"
                    aria-hidden="true"
                  >
                    <ArrowRight size={16} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="pb-12">
        <Link
          to="/login"
          className="inline-flex min-h-11 items-center gap-1 text-sm text-subtle hover:text-ink sm:min-h-0"
        >
          É proprietário de uma barbearia? Acessar painel
          <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </div>
    </div>
  )
}
