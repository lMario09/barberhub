import { NavLink, Outlet } from 'react-router-dom'
import { AppLayout } from './AppLayout'

const TABS = [
  { to: '/admin', label: 'Visão geral', end: true },
  { to: '/admin/barbearias', label: 'Barbearias', end: false },
] as const

export function AdminLayout() {
  return (
    <AppLayout areaLabel="Administração" homePath="/admin">
      <nav aria-label="Seções da administração" className="mb-8 flex gap-6 border-b border-border">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `-mb-px inline-flex min-h-11 items-center border-b-2 px-0.5 pb-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:min-h-0 ${
                isActive
                  ? 'border-ink text-ink'
                  : 'border-transparent text-subtle hover:text-ink'
              }`
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </AppLayout>
  )
}
