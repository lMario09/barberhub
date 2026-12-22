import { Router } from 'express';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import { isUuid } from '../lib/schemas.js';
import {
  serializeSchedule,
  type CatalogRow,
  type ScheduleRow,
} from '../lib/serializers.js';

interface PublicBarbershopRow {
  id: string;
  name: string;
  slug: string;
  service_count: number;
  product_count: number;
}

interface PublicBarbershopDetailRow {
  id: string;
  name: string;
  slug: string;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const publicRouter = Router();

publicRouter.get('/barbershops', async (_req, res) => {
  const result = await pool.query<PublicBarbershopRow>(
    `SELECT
       b.id,
       b.name,
       b.slug,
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
      serviceCount: Number(row.service_count),
      productCount: Number(row.product_count),
    })),
  });
});

// O parâmetro `:id` aceita tanto o UUID quanto o slug da barbearia.
publicRouter.get('/barbershops/:id', async (req, res) => {
  const identifier = req.params.id.trim();

  let lookupColumn: 'id' | 'slug';
  let lookupValue: string;

  if (isUuid(identifier)) {
    lookupColumn = 'id';
    lookupValue = identifier;
  } else {
    const slug = identifier.toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      throw new AppError(404, 'Barbearia não encontrada.');
    }
    lookupColumn = 'slug';
    lookupValue = slug;
  }

  const shopResult = await pool.query<PublicBarbershopDetailRow>(
    `SELECT id, name, slug
     FROM barbershops
     WHERE ${lookupColumn} = $1 AND active = TRUE
     LIMIT 1`,
    [lookupValue],
  );

  const shop = shopResult.rows[0];
  if (!shop) {
    throw new AppError(404, 'Barbearia não encontrada.');
  }

  const [servicesResult, productsResult, schedulesResult] = await Promise.all([
    pool.query<CatalogRow>(
      `SELECT id, name, price_cents
       FROM services
       WHERE barbershop_id = $1
       ORDER BY lower(name) ASC, name ASC`,
      [shop.id],
    ),
    pool.query<CatalogRow>(
      `SELECT id, name, price_cents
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

  res.json({
    barbershop: {
      id: shop.id,
      name: shop.name,
      slug: shop.slug,
      services: servicesResult.rows.map((row) => ({
        id: row.id,
        name: row.name,
        priceCents: row.price_cents,
      })),
      products: productsResult.rows.map((row) => ({
        id: row.id,
        name: row.name,
        priceCents: row.price_cents,
      })),
      schedules: schedulesResult.rows.map(serializeSchedule),
    },
  });
});
