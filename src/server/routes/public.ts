import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import {
  parseInput,
  phoneSchema,
  TIME_REGEX,
  uuidSchema,
} from '../lib/schemas.js';
import {
  APPOINTMENT_SELECT,
  serializeAppointment,
  serializeCatalogItem,
  serializeSchedule,
  type AppointmentRow,
  type CatalogRow,
  type ScheduleRow,
} from '../lib/serializers.js';
import {
  BUSINESS_TIMEZONE,
  generateSlots,
  isValidDateString,
} from '../lib/time.js';
import { isUuid } from '../lib/schemas.js';

interface PublicBarbershopSummaryRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  service_count: number;
  product_count: number;
}

interface PublicBarbershopDetailRow {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  phone_whatsapp: string | null;
  instagram: string | null;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const publicAppointmentSchema = z
  .object({
    serviceId: uuidSchema,
    date: z
      .string({ error: 'Informe a data do agendamento.' })
      .trim()
      .refine(isValidDateString, 'Informe uma data válida no formato YYYY-MM-DD.'),
    time: z
      .string({ error: 'Informe o horário do agendamento.' })
      .trim()
      .regex(TIME_REGEX, 'Informe um horário válido no formato HH:MM.')
      .transform((value) => value.slice(0, 5)),
    clientName: z
      .string({ error: 'Informe seu nome.' })
      .trim()
      .min(2, 'Informe seu nome (pelo menos 2 caracteres).')
      .max(100, 'O nome deve ter no máximo 100 caracteres.'),
    clientPhone: phoneSchema.optional(),
  })
  .strict();

const publicBookingLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    error: 'Muitas solicitações de agendamento. Aguarde alguns minutos e tente novamente.',
  },
});

export const publicRouter = Router();

publicRouter.get('/barbershops', async (_req, res) => {
  const result = await pool.query<PublicBarbershopSummaryRow>(
    `SELECT
       b.id,
       b.name,
       b.slug,
       b.logo_url,
       (SELECT count(*)::int FROM services s WHERE s.barbershop_id = b.id) AS service_count,
       (SELECT count(*)::int FROM products p WHERE p.barbershop_id = b.id) AS product_count
     FROM barbershops b
     WHERE b.active = TRUE
     ORDER BY b.name ASC, b.created_at ASC`,
  );

  res.json({
    barbershops: result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      logoUrl: row.logo_url,
      serviceCount: Number(row.service_count),
      productCount: Number(row.product_count),
    })),
  });
});

async function findActiveBarbershop(
  identifier: string,
  allowUuid: boolean,
): Promise<PublicBarbershopDetailRow> {
  const trimmed = identifier.trim();

  let lookupColumn: 'id' | 'slug';
  let lookupValue: string;

  if (allowUuid && isUuid(trimmed)) {
    lookupColumn = 'id';
    lookupValue = trimmed;
  } else {
    const slug = trimmed.toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      throw new AppError(404, 'Barbearia não encontrada.');
    }
    lookupColumn = 'slug';
    lookupValue = slug;
  }

  const shopResult = await pool.query<PublicBarbershopDetailRow>(
    `SELECT id, name, slug, logo_url, phone_whatsapp, instagram
     FROM barbershops
     WHERE ${lookupColumn} = $1 AND active = TRUE
     LIMIT 1`,
    [lookupValue],
  );

  const shop = shopResult.rows[0];
  if (!shop) {
    throw new AppError(404, 'Barbearia não encontrada.');
  }
  return shop;
}

async function loadPublicBarbershopDetail(shop: PublicBarbershopDetailRow) {
  const [servicesResult, productsResult, schedulesResult] = await Promise.all([
    pool.query<CatalogRow>(
      `SELECT id, name, price_cents
       FROM services
       WHERE barbershop_id = $1
       ORDER BY lower(name) ASC, name ASC`,
      [shop.id],
    ),
    pool.query<CatalogRow>(
      `SELECT id, name, price_cents, image_url
       FROM products
       WHERE barbershop_id = $1
       ORDER BY lower(name) ASC, name ASC`,
      [shop.id],
    ),
    pool.query<ScheduleRow>(
      `SELECT
         day_of_week,
         enabled,
         to_char(start_time, 'HH24:MI') AS start_time,
         to_char(end_time, 'HH24:MI') AS end_time
       FROM schedules
       WHERE barbershop_id = $1
       ORDER BY day_of_week ASC`,
      [shop.id],
    ),
  ]);

  return {
    id: shop.id,
    name: shop.name,
    slug: shop.slug,
    logoUrl: shop.logo_url,
    phoneWhatsapp: shop.phone_whatsapp,
    instagram: shop.instagram,
    services: servicesResult.rows.map(serializeCatalogItem),
    products: productsResult.rows.map(serializeCatalogItem),
    schedules: schedulesResult.rows.map(serializeSchedule),
  };
}

// Link próprio da barbearia: /b/:slug (público, sem login).
publicRouter.get('/b/:slug', async (req, res) => {
  const shop = await findActiveBarbershop(req.params.slug, false);
  const barbershop = await loadPublicBarbershopDetail(shop);
  res.json({ barbershop });
});

// Compatibilidade: aceita tanto o UUID quanto o slug da barbearia.
publicRouter.get('/barbershops/:id', async (req, res) => {
  const shop = await findActiveBarbershop(req.params.id, true);
  const barbershop = await loadPublicBarbershopDetail(shop);
  res.json({ barbershop });
});

async function getBusinessNow() {
  const result = await pool.query<{ today: string; current_time: string }>(
    `SELECT
       to_char(NOW() AT TIME ZONE '${BUSINESS_TIMEZONE}', 'YYYY-MM-DD') AS today,
       to_char(NOW() AT TIME ZONE '${BUSINESS_TIMEZONE}', 'HH24:MI') AS current_time`,
  );
  return result.rows[0]!;
}

function dayOfWeekForDate(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay();
}

publicRouter.get('/b/:slug/availability', async (req, res) => {
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  if (!isValidDateString(date)) {
    throw new AppError(400, 'Informe a data no formato YYYY-MM-DD.');
  }

  const shop = await findActiveBarbershop(req.params.slug, false);
  const now = await getBusinessNow();
  if (date < now.today) {
    throw new AppError(400, 'Escolha uma data a partir de hoje.');
  }

  const dayOfWeek = dayOfWeekForDate(date);
  const [scheduleResult, takenResult] = await Promise.all([
    pool.query<ScheduleRow>(
      `SELECT
         day_of_week,
         enabled,
         to_char(start_time, 'HH24:MI') AS start_time,
         to_char(end_time, 'HH24:MI') AS end_time
       FROM schedules
       WHERE barbershop_id = $1 AND day_of_week = $2
       LIMIT 1`,
      [shop.id, dayOfWeek],
    ),
    pool.query<{ time: string }>(
      `SELECT to_char(scheduled_at AT TIME ZONE '${BUSINESS_TIMEZONE}', 'HH24:MI') AS time
       FROM appointments
       WHERE barbershop_id = $1
         AND status <> 'CANCELADO'
         AND (scheduled_at AT TIME ZONE '${BUSINESS_TIMEZONE}')::date = $2::date`,
      [shop.id, date],
    ),
  ]);

  const schedule = scheduleResult.rows[0];
  const isOpen = Boolean(schedule?.enabled && schedule.start_time && schedule.end_time);

  if (!schedule || !isOpen || !schedule.start_time || !schedule.end_time) {
    res.json({
      date,
      dayOfWeek,
      closed: true,
      startTime: null,
      endTime: null,
      slots: [],
    });
    return;
  }

  const taken = new Set(takenResult.rows.map((row) => row.time));
  const isToday = date === now.today;
  const slots = generateSlots(schedule.start_time, schedule.end_time).map((time) => ({
    time,
    available: !taken.has(time) && (!isToday || time > now.current_time),
  }));

  res.json({
    date,
    dayOfWeek,
    closed: false,
    startTime: schedule.start_time,
    endTime: schedule.end_time,
    slots,
  });
});

publicRouter.post('/b/:slug/appointments', publicBookingLimiter, async (req, res) => {
  const data = parseInput(publicAppointmentSchema, req.body);
  const slug = typeof req.params.slug === 'string' ? req.params.slug : '';
  const shop = await findActiveBarbershop(slug, false);

  const serviceResult = await pool.query<{ id: string }>(
    `SELECT id FROM services WHERE id = $1 AND barbershop_id = $2 LIMIT 1`,
    [data.serviceId, shop.id],
  );
  if (serviceResult.rowCount === 0) {
    throw new AppError(404, 'Serviço não encontrado.');
  }

  const now = await getBusinessNow();
  if (data.date < now.today) {
    throw new AppError(400, 'Escolha uma data a partir de hoje.');
  }
  if (data.date === now.today && data.time <= now.current_time) {
    throw new AppError(400, 'Escolha um horário futuro.');
  }

  const dayOfWeek = dayOfWeekForDate(data.date);
  const scheduleResult = await pool.query<ScheduleRow>(
    `SELECT
       day_of_week,
       enabled,
       to_char(start_time, 'HH24:MI') AS start_time,
       to_char(end_time, 'HH24:MI') AS end_time
     FROM schedules
     WHERE barbershop_id = $1 AND day_of_week = $2
     LIMIT 1`,
    [shop.id, dayOfWeek],
  );
  const schedule = scheduleResult.rows[0];
  if (!schedule?.enabled || !schedule.start_time || !schedule.end_time) {
    throw new AppError(400, 'A barbearia não atende nesta data.');
  }

  const validSlots = generateSlots(schedule.start_time, schedule.end_time);
  if (!validSlots.includes(data.time)) {
    throw new AppError(400, 'Horário indisponível para atendimento.');
  }

  let appointmentId: string;
  try {
    const insertResult = await pool.query<{ id: string }>(
      `INSERT INTO appointments (barbershop_id, service_id, client_name, client_phone, scheduled_at)
       VALUES ($1, $2, $3, $4, ($5::date + $6::time) AT TIME ZONE '${BUSINESS_TIMEZONE}')
       RETURNING id`,
      [shop.id, data.serviceId, data.clientName, data.clientPhone ?? null, data.date, data.time],
    );
    appointmentId = insertResult.rows[0]!.id;
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError.code === '23505') {
      throw new AppError(
        409,
        'Este horário acabou de ser reservado. Escolha outro horário.',
        'SLOT_TAKEN',
      );
    }
    throw error;
  }

  const createdResult = await pool.query<AppointmentRow>(
    `${APPOINTMENT_SELECT} WHERE a.id = $1 LIMIT 1`,
    [appointmentId],
  );
  const created = serializeAppointment(createdResult.rows[0]!);

  // Confirmação pública sem dados sensíveis desnecessários (sem telefone/IDs internos extra).
  res.status(201).json({
    appointment: {
      id: created.id,
      serviceId: created.serviceId,
      service: created.service,
      clientName: created.clientName,
      date: created.date,
      time: created.time,
      status: created.status,
    },
  });
});
