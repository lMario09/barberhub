import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { AppError } from '../lib/errors.js';
import {
  imageUrlSchema,
  parseInput,
  phoneSchema,
} from '../lib/schemas.js';
import {
  serializeProfile,
  type ProfileRow,
} from '../lib/serializers.js';
import { slugify } from '../lib/slug.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

const PROFILE_COLUMNS = 'id, name, slug, logo_url, phone_whatsapp, instagram';

const slugInputSchema = z
  .string({ error: 'Informe um link válido.' })
  .trim()
  .min(1, 'Informe o link da barbearia.')
  .max(100, 'O link deve ter no máximo 100 caracteres.');

const nullableInstagramSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z
    .string()
    .trim()
    .max(200, 'O Instagram deve ter no máximo 200 caracteres.')
    .nullable(),
);

const updateProfileSchema = z
  .object({
    logo_url: imageUrlSchema.optional(),
    phone_whatsapp: phoneSchema.optional(),
    instagram: nullableInstagramSchema.optional(),
    slug: slugInputSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Nenhuma alteração informada.',
  });

function normalizeInstagram(value: string | null): string | null {
  if (value === null) return null;

  const raw = value.trim();
  if (/^http:\/\//i.test(raw)) {
    throw new AppError(
      400,
      'Use uma URL https:// do Instagram ou informe apenas o @usuário.',
    );
  }

  let candidate = raw
    .replace(/^https:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^(www\.)?instagram\.com\//i, '');

  // Se ainda houver protocolo/host (outro domínio), considera inválido.
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate) || candidate.includes('://')) {
    throw new AppError(
      400,
      'Informe um Instagram válido (ex.: @suabarbearia ou https://instagram.com/suabarbearia).',
    );
  }

  const handle = candidate
    .split(/[?#]/)[0]!
    .replace(/\/+$/, '')
    .replace(/^@+/, '')
    .trim();

  if (!handle) return null;

  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) {
    throw new AppError(
      400,
      'Informe um Instagram válido (ex.: @suabarbearia ou https://instagram.com/suabarbearia).',
    );
  }

  return handle;
}

export const profileRouter = Router();

profileRouter.use(authenticate, requireRole('BARBERSHOP'));

profileRouter.get('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const result = await pool.query<ProfileRow>(
    `SELECT ${PROFILE_COLUMNS}
     FROM barbershops
     WHERE id = $1
     LIMIT 1`,
    [barbershopId],
  );

  const profile = result.rows[0];
  if (!profile) {
    throw new AppError(404, 'Barbearia não encontrada.');
  }

  res.json({ profile: serializeProfile(profile) });
});

profileRouter.patch('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const data = parseInput(updateProfileSchema, req.body);

  const profile = await withTransaction(async (client) => {
    const currentResult = await client.query<ProfileRow>(
      `SELECT ${PROFILE_COLUMNS}
       FROM barbershops
       WHERE id = $1
       FOR UPDATE`,
      [barbershopId],
    );

    const current = currentResult.rows[0];
    if (!current) {
      throw new AppError(404, 'Barbearia não encontrada.');
    }

    const nextSlug = data.slug !== undefined ? slugify(data.slug) : current.slug;
    if (!nextSlug) {
      throw new AppError(400, 'Não foi possível gerar um link válido. Informe outro valor.');
    }

    const nextLogoUrl = data.logo_url !== undefined ? data.logo_url : current.logo_url;
    const nextPhone =
      data.phone_whatsapp !== undefined ? data.phone_whatsapp : current.phone_whatsapp;
    const nextInstagram =
      data.instagram !== undefined ? normalizeInstagram(data.instagram) : current.instagram;

    const updatedResult = await client.query<ProfileRow>(
      `UPDATE barbershops
       SET logo_url = $1,
           phone_whatsapp = $2,
           instagram = $3,
           slug = $4
       WHERE id = $5
       RETURNING ${PROFILE_COLUMNS}`,
      [nextLogoUrl, nextPhone, nextInstagram, nextSlug, barbershopId],
    );

    return updatedResult.rows[0]!;
  });

  res.json({ profile: serializeProfile(profile) });
});
