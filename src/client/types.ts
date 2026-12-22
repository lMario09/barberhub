export type UserRole = 'ADMIN' | 'BARBERSHOP'

export interface AuthUser {
  id: string
  email: string
  role: UserRole
  barbershopId: string | null
  barbershopName: string | null
  barbershopSlug: string | null
}

export interface PublicBarbershopSummary {
  id: string
  name: string
  slug: string
  serviceCount: number
  productCount: number
}

export interface CatalogItem {
  id: string
  name: string
  priceCents: number
}

export interface ScheduleItem {
  dayOfWeek: number
  enabled: boolean
  startTime: string | null
  endTime: string | null
}

export interface PublicBarbershopDetail {
  id: string
  name: string
  slug: string
  services: CatalogItem[]
  products: CatalogItem[]
  schedules: ScheduleItem[]
}

export interface AdminOverview {
  barbershops: number
  activeBarbershops: number
  services: number
  products: number
}

export interface AdminBarbershop {
  id: string
  name: string
  slug: string
  active: boolean
  email: string | null
  serviceCount: number
  productCount: number
  createdAt: string
}
