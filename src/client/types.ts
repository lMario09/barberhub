export type UserRole = 'ADMIN' | 'BARBERSHOP'

export interface AuthUser {
  id: string
  email: string
  role: UserRole
  barbershopId: string | null
  barbershopName: string | null
  barbershopSlug: string | null
  barbershopLogoUrl: string | null
}

export interface PublicBarbershopSummary {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  serviceCount: number
  productCount: number
}

export interface CatalogItem {
  id: string
  name: string
  priceCents: number
  imageUrl?: string | null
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
  logoUrl: string | null
  phoneWhatsapp: string | null
  instagram: string | null
  services: CatalogItem[]
  products: CatalogItem[]
  schedules: ScheduleItem[]
}

export interface AvailabilitySlot {
  time: string
  available: boolean
}

export interface AvailabilityResponse {
  date: string
  dayOfWeek: number
  closed: boolean
  startTime: string | null
  endTime: string | null
  slots: AvailabilitySlot[]
}

export type AppointmentStatus = 'PENDENTE' | 'CONCLUIDO' | 'CANCELADO'

export interface Appointment {
  id: string
  serviceId: string | null
  service: { id: string; name: string; priceCents: number } | null
  clientName: string
  clientPhone: string | null
  scheduledAt: string
  date: string
  time: string
  status: AppointmentStatus
  createdAt: string
  haircutId: string | null
}

export interface PublicAppointmentConfirmation {
  id: string
  serviceId: string | null
  service: { id: string; name: string; priceCents: number } | null
  clientName: string
  date: string
  time: string
  status: AppointmentStatus
}

export interface HaircutRecord {
  id: string
  appointmentId: string | null
  serviceId: string | null
  serviceName: string | null
  priceCents: number
  performedAt: string
  date: string
  time: string
  notes: string | null
  createdAt: string
}

export interface MonthlyReport {
  month: string
  totalHaircuts: number
  totalRevenueCents: number
}

export interface BarbershopProfile {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  phoneWhatsapp: string | null
  instagram: string | null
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
