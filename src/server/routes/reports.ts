import { Router } from 'express';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import { BUSINESS_TIMEZONE, isValidMonthString } from '../lib/time.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

export const reportsRouter = Router();

reportsRouter.use(authenticate, requireRole('BARBERSHOP'));

reportsRouter.get('/monthly', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const month = typeof req.query.month === 'string' ? req.query.month.trim() : '';

  if (!isValidMonthString(month)) {
    throw new AppError(400, 'Informe o mês no formato YYYY-MM.');
  }

  const result = await pool.query<{
    total_haircuts: number;
    total_revenue_cents: string;
  }>(
    `SELECT
       count(*)::int AS total_haircuts,
       COALESCE(SUM(price_cents), 0)::bigint AS total_revenue_cents
     FROM haircut_records
     WHERE barbershop_id = $1
       AND performed_at >= (($2 || '-01')::date::timestamp AT TIME ZONE '${BUSINESS_TIMEZONE}')
       AND performed_at < ((($2 || '-01')::date + INTERVAL '1 month')::timestamp AT TIME ZONE '${BUSINESS_TIMEZONE}')`,
    [barbershopId, month],
  );

  const row = result.rows[0]!;

  res.json({
    report: {
      month,
      totalHaircuts: Number(row.total_haircuts),
      totalRevenueCents: Number(row.total_revenue_cents),
    },
  });
});
