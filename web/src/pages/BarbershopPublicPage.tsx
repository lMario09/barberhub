import { ArrowLeft, Clock, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Alert } from '../components/Alert'
import { SectionLoader } from '../components/Loading'
import { api, getErrorMessage } from '../lib/api'
import { formatPrice } from '../lib/format'
import { WEEK_DAYS, findSchedule } from '../lib/schedule'
import type { CatalogItem, PublicBarbershopDetail } from '../types'

type DetailState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; barbershop: PublicBarbershopDetail }

interface CatalogSectionProps {
  title: string
  subtitle: string
  items: CatalogItem[]
  emptyMessage: string
}

function CatalogSection({ title, subtitle, items, emptyMessage }: CatalogSectionProps) {
  return (
    <section className="card overflow-hidden">
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
        <p className="mt-0.5 text-sm text-subtle">{subtitle}</p>
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-subtle sm:px-6">{emptyMessage}</p>
      ) : (
        <ul className="divide-y divide-border px-5 sm:px-6">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 py-3.5">
              <span className="min-w-0 break-words text-sm text-ink">{item.name}</span>
              <span className="shrink-0 font-mono text-sm font-medium tabular-nums text-ink">
                {formatPrice(item.priceCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function BarbershopPublicPage() {
  const { identifier = '' } = useParams<{ identifier: string }>()
  const [state, setState] = useState<DetailState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    api<{ barbershop: PublicBarbershopDetail }>(
      `/api/public/barbershops/${encodeURIComponent(identifier)}`,
    )
      .then((data) => {
        if (!cancelled) setState({ status: 'ready', barbershop: data.barbershop })
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ status: 'error', message: getErrorMessage(error) })
      })

    return () => {
      cancelled = true
    }
  }, [identifier, reloadKey])

  function retry() {
    setState({ status: 'loading' })
    setReloadKey((key) => key + 1)
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 rounded-md text-sm text-subtle transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
      >
        <ArrowLeft size={15} aria-hidden="true" />
        Todas as barbearias
      </Link>

      {state.status === 'loading' && (
        <div className="mt-6">
          <SectionLoader label="Carregando barbearia..." />
        </div>
      )}

      {state.status === 'error' && (
        <div className="card mt-6 space-y-4 p-6">
          <Alert variant="error">{state.message}</Alert>
          <button type="button" className="btn btn-secondary" onClick={retry}>
            <RefreshCw size={15} aria-hidden="true" />
            Tentar novamente
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <header className="mt-6 border-b border-border pb-8">
            <p className="eyebrow">Barbearia</p>
            <h1 className="mt-2.5 text-3xl font-semibold tracking-tight text-balance text-ink sm:text-4xl">
              {state.barbershop.name}
            </h1>
            <p className="mt-3 max-w-xl text-base leading-relaxed text-subtle">
              Confira os serviços, produtos e horários de atendimento.
            </p>
          </header>

          <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-6">
              <CatalogSection
                title="Serviços"
                subtitle="Preços atualizados pela barbearia."
                items={state.barbershop.services}
                emptyMessage="Nenhum serviço cadastrado ainda."
              />
              <CatalogSection
                title="Produtos"
                subtitle="Produtos disponíveis para compra na barbearia."
                items={state.barbershop.products}
                emptyMessage="Nenhum produto cadastrado ainda."
              />
            </div>

            <aside className="card p-5 sm:p-6 lg:sticky lg:top-6">
              <div className="flex items-center gap-2">
                <Clock size={16} className="text-subtle" aria-hidden="true" />
                <h2 className="text-sm font-semibold tracking-tight text-ink">Horários de atendimento</h2>
              </div>

              {state.barbershop.schedules.length === 0 ? (
                <p className="mt-4 rounded-lg bg-muted px-4 py-5 text-center text-sm leading-relaxed text-subtle">
                  Horários ainda não cadastrados.
                </p>
              ) : (
                <dl className="mt-3 divide-y divide-border">
                  {WEEK_DAYS.map((day) => {
                    const schedule = findSchedule(state.barbershop.schedules, day.value)
                    const isOpen = Boolean(schedule?.enabled && schedule.startTime && schedule.endTime)

                    return (
                      <div key={day.value} className="flex items-center justify-between gap-3 py-2.5">
                        <dt className="text-sm text-subtle">{day.label}</dt>
                        <dd
                          className={
                            isOpen
                              ? 'font-mono text-[13px] font-medium tabular-nums text-ink'
                              : 'text-sm text-subtle'
                          }
                        >
                          {isOpen ? `${schedule?.startTime} – ${schedule?.endTime}` : 'Fechado'}
                        </dd>
                      </div>
                    )
                  })}
                </dl>
              )}
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
