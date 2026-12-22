export type UserRole = 'ADMIN' | 'BARBERSHOP';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  barbershopId: string | null;
  barbershopName: string | null;
  barbershopSlug: string | null;
}

export interface UserRow {
  id: string;
  email: string;
  role: UserRole;
  barbershop_id: string | null;
  barbershop_name: string | null;
  barbershop_slug: string | null;
}

export function serializeAuthUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    barbershopId: row.barbershop_id,
    barbershopName: row.barbershop_name,
    barbershopSlug: row.barbershop_slug,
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
}

export interface CatalogItem {
  id: string;
  name: string;
  priceCents: number;
}

export function serializeCatalogItem(row: CatalogRow): CatalogItem {
  return {
    id: row.id,
    name: row.name,
    priceCents: row.price_cents,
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
