import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/auth-context'
import { roleHome } from '../lib/routes'
import type { UserRole } from '../types'
import { FullPageLoader } from './Loading'

interface RequireAuthProps {
  role: UserRole
  children: ReactNode
}

export function RequireAuth({ role, children }: RequireAuthProps) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <FullPageLoader label="Verificando acesso..." />

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (user.role !== role) {
    return <Navigate to={roleHome(user.role)} replace />
  }

  return <>{children}</>
}
