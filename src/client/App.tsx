import { useEffect } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { RequireAuth } from './components/RequireAuth'
import { AuthProvider } from './context/AuthProvider'
import { AdminLayout } from './layouts/AdminLayout'
import { PublicLayout } from './layouts/PublicLayout'
import { BarbershopPublicPage } from './pages/BarbershopPublicPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { AdminBarbershopsPage } from './pages/admin/AdminBarbershopsPage'
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage'
import { BarbershopPanelPage } from './pages/panel/BarbershopPanelPage'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/b/:slug" element={<BarbershopPublicPage />} />
            <Route path="/barbearia/:identifier" element={<BarbershopPublicPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/admin"
            element={
              <RequireAuth role="ADMIN">
                <AdminLayout />
              </RequireAuth>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            <Route path="barbearias" element={<AdminBarbershopsPage />} />
          </Route>

          <Route
            path="/barbearia/painel"
            element={
              <RequireAuth role="BARBERSHOP">
                <BarbershopPanelPage />
              </RequireAuth>
            }
          />
          <Route
            path="/painel"
            element={
              <RequireAuth role="BARBERSHOP">
                <BarbershopPanelPage />
              </RequireAuth>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
