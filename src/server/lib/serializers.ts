import { BUSINESS_TIMEZONE } from './time.js';

export type UserRole = 'ADMIN' | 'BARBERSHOP';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  barbershopId: string | null;
  barbershopName: string | null;
  barbershopSlug: string | null;
  barbershopLogoUrl: string | null;
}

export interface UserRow {
  id: string;
  email: string;
  role: UserRole;
  barbershop_id: string | null;
  barbershop_name: string | null;
  barbershop_slug: string | null;
  barbershop_logo_url?: string | null;
}

export function serializeAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    barbershopId: row.barbershop_id,
    barbershopName: row.barbershop_name,
    barbershopSlug: row.barbershop_slug,
    barbershopLogoUrl: row.barbershop_logo_url ?? null,
  };
}

export interface ProfileRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  phone_whatsapp: string | null;
  instagram: string | null;
}

export interface BarbershopProfile {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  phoneWhatsapp: string | null;
  instagram: string | null;
}

export function serializeProfile(row: ProfileRow): BarbershopProfile {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    logoUrl: row.logo_url,
    phoneWhatsapp: row.phone_whatsapp,
    instagram: row.instagram,
  };
}

export interface AdminBarbershopRow {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  created_at: Date;
  email: string | null;
  service_count: number;
  product_count: number;
}

export interface AdminBarbershop {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  email: string | null;
  serviceCount: number;
  productCount: number;
  createdAt: string;
}

export function serializeAdminBarbershop(row: AdminBarbershopRow): AdminBarbershop {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    active: row.active,
    email: row.email,
    serviceCount: Number(row.service_count),
    productCount: Number(row.product_count),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export interface CatalogRow {
  id: string;
  name: string;
  price_cents: number;
  image_url?: string | null;
}

export interface CatalogItem {
  id: string;
  name: string;
  priceCents: number;
  imageUrl?: string | null;
}

export function serializeCatalogItem(row: CatalogRow): CatalogItem {
  return {
    id: row.id,
    name: row.name,
    priceCents: row.price_cents,
    ...(row.image_url !== undefined ? { imageUrl: row.image_url } : {}),
  };
}

export interface ScheduleRow {
  day_of_week: number;
  enabled: boolean;
  start_time: string | null;
  end_time: string | null;
}

export interface ScheduleItem {
  dayOfWeek: number;
  enabled: boolean;
  startTime: string | null;
  endTime: string | null;
}

export function serializeSchedule(row: ScheduleRow): ScheduleItem {
  return {
    dayOfWeek: row.day_of_week,
    enabled: row.enabled,
    startTime: row.start_time,
    endTime: row.end_time,
  };
}

export type AppointmentStatus = 'PENDENTE' | 'CONCLUIDO' | 'CANCELADO';

export interface AppointmentRow {
  id: string;
  barbershop_id: string;
  service_id: string | null;
  client_name: string;
  client_phone: string | null;
  scheduled_at: Date;
  local_date: string;
  local_time: string;
  status: AppointmentStatus;
  created_at: Date;
  service_name: string | null;
  service_price_cents: number | null;
  haircut_id: string | null;
}

export interface Appointment {
  id: string;
  serviceId: string | null;
  service: { id: string; name: string; priceCents: number } | null;
  clientName: string;
  clientPhone: string | null;
  scheduledAt: string;
  date: string;
  time: string;
  status: AppointmentStatus;
  createdAt: string;
  haircutId: string | null;
}

export const APPOINTMENT_SELECT = `
  SELECT
    a.id,
    a.barbershop_id,
    a.service_id,
    a.client_name,
    a.client_phone,
    a.scheduled_at,
    to_char(a.scheduled_at AT TIME ZONE '${BUSINESS_TIMEZONE}', 'YYYY-MM-DD') AS local_date,
    to_char(a.scheduled_at AT TIME ZONE '${BUSINESS_TIMEZONE}', 'HH24:MI') AS local_time,
    a.status,
    a.created_at,
    s.name AS service_name,
    s.price_cents AS service_price_cents,
    h.id AS haircut_id
  FROM appointments a
  LEFT JOIN services s ON s.id = a.service_id
  LEFT JOIN haircut_records h ON h.appointment_id = a.id
`;

export function serializeAppointment(row: AppointmentRow): Appointment {
  return {
    id: row.id,
    serviceId: row.service_id,
    service:
      row.service_id && row.service_name !== null && row.service_price_cents !== null
        ? { id: row.service_id, name: row.service_name, priceCents: row.service_price_cents }
        : null,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    scheduledAt: new Date(row.scheduled_at).toISOString(),
    date: row.local_date,
    time: row.local_time,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    haircutId: row.haircut_id,
  };
}

export interface HaircutRow {
  id: string;
  barbershop_id: string;
  appointment_id: string | null;
  service_id: string | null;
  price_cents: number;
  performed_at: Date;
  local_date: string;
  local_time: string;
  notes: string | null;
  created_at: Date;
  service_name: string | null;
}

export interface HaircutRecord {
  id: string;
  appointmentId: string | null;
  serviceId: string | null;
  serviceName: string | null;
  priceCents: number;
  performedAt: string;
  date: string;
  time: string;
  notes: string | null;
  createdAt: string;
}

export const HAIRCUT_SELECT = `
  SELECT
    h.id,
    h.barbershop_id,
    h.appointment_id,
    h.service_id,
    h.price_cents,
    h.performed_at,
    to_char(h.performed_at AT TIME ZONE '${BUSINESS_TIMEZONE}', 'YYYY-MM-DD') AS local_date,
    to_char(h.performed_at AT TIME ZONE '${BUSINESS_TIMEZONE}', 'HH24:MI') AS local_time,
    h.notes,
    h.created_at,
    s.name AS service_name
  FROM haircut_records h
  LEFT JOIN services s ON s.id = h.service_id
`;

export function serializeHaircut(row: HaircutRow): HaircutRecord {
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    serviceId: row.service_id,
    serviceName: row.service_name,
    priceCents: row.price_cents,
    performedAt: new Date(row.performed_at).toISOString(),
    date: row.local_date,
    time: row.local_time,
    notes: row.notes,
    createdAt: new Date(row.created_at).toISOString(),
  };
}
