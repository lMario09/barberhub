import { ExternalLink } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/auth-context'
import { AppLayout } from '../../layouts/AppLayout'
import { useDocumentTitle } from '../../lib/useDocumentTitle'
import { AppointmentsSection } from './AppointmentsSection'
import { CatalogSection } from './CatalogSection'
import { HaircutsSection } from './HaircutsSection'
import { LinkContactsSection } from './LinkContactsSection'
import { ReportSection } from './ReportSection'
import { ScheduleSection } from './ScheduleSection'

type PanelTab =
  | 'services'
  | 'products'
  | 'schedules'
  | 'appointments'
  | 'haircuts'
  | 'report'
  | 'link'

const TABS: ReadonlyArray<{ id: PanelTab; label: string }> = [
  { id: 'services', label: 'Serviços' },
  { id: 'products', label: 'Produtos' },
  { id: 'schedules', label: 'Horários' },
  { id: 'appointments', label: 'Agendamentos' },
  { id: 'haircuts', label: 'Cortes' },
  { id: 'report', label: 'Relatório Mensal' },
  { id: 'link', label: 'Link & Contatos' },
]

const TAB_IDS = TABS.map((tab) => tab.id)

function isPanelTab(value: string | null): value is PanelTab {
  return value !== null && (TAB_IDS as string[]).includes(value)
}

export function BarbershopPanelPage() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  useDocumentTitle(user?.barbershopName ?? 'Painel da barbearia')

  const requestedTab = searchParams.get('aba')
  const activeTab: PanelTab = isPanelTab(requestedTab) ? requestedTab : 'services'

  if (!user || !user.barbershopId) return null

  const publicPath = user.barbershopSlug
    ? `/b/${encodeURIComponent(user.barbershopSlug)}`
    : null

  function setActiveTab(tab: PanelTab) {
    const next = new URLSearchParams(searchParams)
    if (tab === 'services') next.delete('aba')
    else next.set('aba', tab)
    setSearchParams(next, { replace: true })
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null

    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = TABS.length - 1

    if (nextIndex === null) return

    event.preventDefault()
    const nextTab = TABS[nextIndex]!
    setActiveTab(nextTab.id)
    document.getElementById(`panel-tab-${nextTab.id}`)?.focus()
  }

  return (
    <AppLayout
      areaLabel="Painel da barbearia"
      homePath="/barbearia/painel"
      headerAction={
        publicPath ? (
          <a
            href={publicPath}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm min-w-11 px-3.5"
            title="Ver página pública"
          >
            <ExternalLink size={15} aria-hidden="true" />
            <span className="hidden sm:inline">Ver página pública</span>
            <span className="sr-only sm:hidden">Ver página pública</span>
          </a>
        ) : undefined
      }
    >
      <div className="flex items-start gap-4">
        {user.barbershopLogoUrl && (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface p-1.5 sm:h-16 sm:w-16 sm:p-2">
            <img
              src={user.barbershopLogoUrl}
              alt={`Logo de ${user.barbershopName ?? 'sua barbearia'}`}
              className="h-full w-full object-contain"
            />
          </div>
        )}
        <div className="min-w-0">
          <p className="eyebrow">Painel da barbearia</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            {user.barbershopName}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-subtle">
            Gerencie serviços, produtos, horários, agendamentos, cortes, relatório mensal e o link
            público da sua barbearia.
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Seções do painel"
        className="mt-8 flex gap-6 overflow-x-auto border-b border-border"
      >
        {TABS.map((tab, index) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              id={`panel-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-content-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`-mb-px inline-flex min-h-11 shrink-0 items-center border-b-2 px-0.5 pb-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:min-h-0 ${
                isActive
                  ? 'border-ink text-ink'
                  : 'border-transparent text-subtle hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div
        id={`panel-content-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`panel-tab-${activeTab}`}
        className="mt-7"
      >
        {activeTab === 'services' && <CatalogSection key="services" kind="services" />}
        {activeTab === 'products' && <CatalogSection key="products" kind="products" />}
        {activeTab === 'schedules' && <ScheduleSection key="schedules" />}
        {activeTab === 'appointments' && <AppointmentsSection key="appointments" />}
        {activeTab === 'haircuts' && <HaircutsSection key="haircuts" />}
        {activeTab === 'report' && <ReportSection key="report" />}
        {activeTab === 'link' && <LinkContactsSection key="link" />}
      </div>
    </AppLayout>
  )
}
