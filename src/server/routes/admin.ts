import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { AppError } from '../lib/errors.js';
import {
  barbershopNameSchema,
  emailSchema,
  parseInput,
  passwordSchema,
  uuidSchema,
} from '../lib/schemas.js';
import {
  serializeAdminBarbershop,
  type AdminBarbershopRow,
} from '../lib/serializers.js';
import { slugify } from '../lib/slug.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const BCRYPT_ROUNDS = 12;
const MAX_SLUG_INPUT_LENGTH = 100;

const ADMIN_BARBERSHOP_SELECT = `
  SELECT
    b.id,
    b.name,
    b.slug,
    b.active,
    b.created_at,
    u.email,
    (SELECT count(*)::int FROM services s WHERE s.barbershop_id = b.id) AS service_count,
    (SELECT count(*)::int FROM products p WHERE p.barbershop_id = b.id) AS product_count
  FROM barbershops b
  LEFT JOIN users u ON u.barbershop_id = b.id
`;

const idParamsSchema = z.object({ id: uuidSchema }).strict();

const slugInputSchema = z
  .string({ error: 'Slug inválido.' })
  .trim()
  .max(MAX_SLUG_INPUT_LENGTH, 'O slug deve ter no máximo 100 caracteres.');

const createBarbershopSchema = z
  .object({
    name: barbershopNameSchema,
    slug: slugInputSchema.optional(),
    email: emailSchema,
    password: passwordSchema,
    active: z.boolean().optional().default(true),
  })
  .strict();

const updateBarbershopSchema = z
  .object({
    name: barbershopNameSchema.optional(),
    slug: slugInputSchema.optional(),
    active: z.boolean().optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Nenhuma alteração informada.',
  });

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('ADMIN'));

adminRouter.get('/overview', async (_req, res) => {
  const result = await pool.query<{
    barbershops: number;
    active_barbershops: number;
    services: number;
    products: number;
  }>(
    `SELECT
       (SELECT count(*)::int FROM barbershops) AS barbershops,
       (SELECT count(*)::int FROM barbershops WHERE active = TRUE) AS active_barbershops,
       (SELECT count(*)::int FROM services) AS services,
       (SELECT count(*)::int FROM products) AS products`,
  );

  const row = result.rows[0]!;
  res.json({
    overview: {
      barbershops: Number(row.barbershops),
      activeBarbershops: Number(row.active_barbershops),
      services: Number(row.services),
      products: Number(row.products),
    },
  });
});

adminRouter.get('/barbershops', async (_req, res) => {
  const result = await pool.query<AdminBarbershopRow>(
    `${ADMIN_BARBERSHOP_SELECT}
     ORDER BY b.created_at DESC, b.name ASC`,
  );

  res.json({ barbershops: result.rows.map(serializeAdminBarbershop) });
});

adminRouter.post('/barbershops', async (req, res) => {
  const data = parseInput(createBarbershopSchema, req.body);

  const slugSource = data.slug && data.slug.length > 0 ? data.slug : data.name;
  const slug = slugify(slugSource);
  if (!slug) {
    throw new AppError(400, 'Não foi possível gerar um slug válido. Informe um slug manualmente.');
  }

  const passwordHash = await bcrypt.hash(data.password, BCRYPT_ROUNDS);

  const barbershop = await withTransaction(async (client) => {
    const shopResult = await client.query<{ id: string }>(
      `INSERT INTO barbershops (name, slug, active)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [data.name, slug, data.active],
    );
    const shopId = shopResult.rows[0]!.id;

    await client.query(
      `INSERT INTO users (email, password_hash, role, barbershop_id)
       VALUES ($1, $2, 'BARBERSHOP', $3)`,
      [data.email, passwordHash, shopId],
    );

    const createdResult = await client.query<AdminBarbershopRow>(
      `${ADMIN_BARBERSHOP_SELECT} WHERE b.id = $1`,
      [shopId],
    );
    return createdResult.rows[0]!;
  });

  res.status(201).json({ barbershop: serializeAdminBarbershop(barbershop) });
});

adminRouter.put('/barbershops/:id', async (req, res) => {
  const { id } = parseInput(idParamsSchema, req.params);
  const data = parseInput(updateBarbershopSchema, req.body);

  const passwordHash = data.password
    ? await bcrypt.hash(data.password, BCRYPT_ROUNDS)
    : null;

  const barbershop = await withTransaction(async (client) => {
    const currentResult = await client.query<{ name: string; slug: string; active: boolean }>(
      `SELECT name, slug, active
       FROM barbershops
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );
    const current = currentResult.rows[0];
    if (!current) {
      throw new AppError(404, 'Barbearia não encontrada.');
    }

    const nextName = data.name ?? current.name;
    let nextSlug = current.slug;

    if (data.slug !== undefined) {
      const slugSource = data.slug.length > 0 ? data.slug : nextName;
      nextSlug = slugify(slugSource);
      if (!nextSlug) {
        throw new AppError(400, 'Não foi possível gerar um slug válido. Informe um slug manualmente.');
      }
    }

    const nextActive = data.active ?? current.active;

    await client.query(
      `UPDATE barbershops
       SET name = $1, slug = $2, active = $3
       WHERE id = $4`,
      [nextName, nextSlug, nextActive, id],
    );

    if (data.email !== undefined) {
      const emailResult = await client.query(
        `UPDATE users
         SET email = $1, token_version = token_version + 1
         WHERE barbershop_id = $2`,
        [data.email, id],
      );
      if (emailResult.rowCount === 0) {
        throw new AppError(404, 'Conta de acesso da barbearia não encontrada.');
      }
    }

    if (passwordHash) {
      const passwordResult = await client.query(
        `UPDATE users
         SET password_hash = $1, token_version = token_version + 1
         WHERE barbershop_id = $2`,
        [passwordHash, id],
      );
      if (passwordResult.rowCount === 0) {
        throw new AppError(404, 'Conta de acesso da barbearia não encontrada.');
      }
    }

    const updatedResult = await client.query<AdminBarbershopRow>(
      `${ADMIN_BARBERSHOP_SELECT} WHERE b.id = $1`,
      [id],
    );
    return updatedResult.rows[0]!;
  });

  res.json({ barbershop: serializeAdminBarbershop(barbershop) });
});

adminRouter.delete('/barbershops/:id', async (req, res) => {
  const { id } = parseInput(idParamsSchema, req.params);

  const result = await pool.query(
    'DELETE FROM barbershops WHERE id = $1 RETURNING id',
    [id],
  );

  if (result.rowCount === 0) {
    throw new AppError(404, 'Barbearia não encontrada.');
  }

  res.status(204).send();
});
