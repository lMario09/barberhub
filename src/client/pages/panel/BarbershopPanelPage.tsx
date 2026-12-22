import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../../context/auth-context'
import { AppLayout } from '../../layouts/AppLayout'
import { CatalogSection } from './CatalogSection'
import { ScheduleSection } from './ScheduleSection'

type PanelTab = 'services' | 'products' | 'schedules'

const TABS: ReadonlyArray<{ id: PanelTab; label: string }> = [
  { id: 'services', label: 'Serviços' },
  { id: 'products', label: 'Produtos' },
  { id: 'schedules', label: 'Horários' },
]

export function BarbershopPanelPage() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState<PanelTab>('services')

  if (!user || !user.barbershopId) return null

  const publicPath = user.barbershopSlug
    ? `/barbearia/${encodeURIComponent(user.barbershopSlug)}`
    : null

  return (
    <AppLayout
      areaLabel="Painel da barbearia"
      homePath="/painel"
      headerAction={
        publicPath ? (
          <a
            href={publicPath}
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost btn-sm"
            title="Ver página pública"
          >
            <ExternalLink size={15} aria-hidden="true" />
            <span className="hidden sm:inline">Ver página pública</span>
            <span className="sr-only sm:hidden">Ver página pública</span>
          </a>
        ) : undefined
      }
    >
      <div>
        <p className="eyebrow">Painel da barbearia</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {user.barbershopName}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-subtle">
          Gerencie os serviços, produtos e horários exibidos aos clientes.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Seções do painel"
        className="mt-8 flex gap-6 border-b border-border"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              id={`panel-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-content-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`-mb-px border-b-2 px-0.5 pb-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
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
      </div>
    </AppLayout>
  )
}
