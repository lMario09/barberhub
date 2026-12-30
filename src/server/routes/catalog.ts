import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import {
  imageUrlSchema,
  itemNameSchema,
  parseInput,
  priceCentsSchema,
  uuidSchema,
} from '../lib/schemas.js';
import {
  serializeCatalogItem,
  type CatalogRow,
} from '../lib/serializers.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

type CatalogResource = 'services' | 'products';

const RESOURCE_COPY: Record<CatalogResource, { singular: string; notFound: string }> = {
  services: { singular: 'Serviço', notFound: 'Serviço não encontrado.' },
  products: { singular: 'Produto', notFound: 'Produto não encontrado.' },
};

const baseItemSchema = z
  .object({
    name: itemNameSchema,
    priceCents: priceCentsSchema,
  })
  .strict();

const productItemSchema = z
  .object({
    name: itemNameSchema,
    priceCents: priceCentsSchema,
    imageUrl: imageUrlSchema.optional(),
  })
  .strict();

const idParamsSchema = z.object({ id: uuidSchema }).strict();

/**
 * CRUD de serviços ou produtos da barbearia autenticada.
 * Toda consulta é limitada ao barbershop_id do token, impedindo acesso entre contas.
 */
export function createCatalogRouter(resource: CatalogResource): Router {
  const router = Router();
  const copy = RESOURCE_COPY[resource];
  const isProduct = resource === 'products';
  const columns = isProduct ? 'id, name, price_cents, image_url' : 'id, name, price_cents';

  router.use(authenticate, requireRole('BARBERSHOP'));

  router.get('/', async (req, res) => {
    const barbershopId = requireBarbershopId(req);
    const result = await pool.query<CatalogRow>(
      `SELECT ${columns}
       FROM ${resource}
       WHERE barbershop_id = $1
       ORDER BY lower(name) ASC, name ASC`,
      [barbershopId],
    );
    res.json({ [resource]: result.rows.map(serializeCatalogItem) });
  });

  router.post('/', async (req, res) => {
    const barbershopId = requireBarbershopId(req);

    if (isProduct) {
      const data = parseInput(productItemSchema, req.body);
      const result = await pool.query<CatalogRow>(
        `INSERT INTO products (barbershop_id, name, price_cents, image_url)
         VALUES ($1, $2, $3, $4)
         RETURNING ${columns}`,
        [barbershopId, data.name, data.priceCents, data.imageUrl ?? null],
      );
      res.status(201).json({ product: serializeCatalogItem(result.rows[0]!) });
      return;
    }

    const data = parseInput(baseItemSchema, req.body);
    const result = await pool.query<CatalogRow>(
      `INSERT INTO services (barbershop_id, name, price_cents)
       VALUES ($1, $2, $3)
       RETURNING ${columns}`,
      [barbershopId, data.name, data.priceCents],
    );
    res.status(201).json({ service: serializeCatalogItem(result.rows[0]!) });
  });

  router.put('/:id', async (req, res) => {
    const barbershopId = requireBarbershopId(req);
    const { id } = parseInput(idParamsSchema, req.params);

    if (isProduct) {
      const data = parseInput(productItemSchema, req.body);
      const hasImageUrl = Object.prototype.hasOwnProperty.call(data, 'imageUrl');

      const result = hasImageUrl
        ? await pool.query<CatalogRow>(
            `UPDATE products
             SET name = $1, price_cents = $2, image_url = $3
             WHERE id = $4 AND barbershop_id = $5
             RETURNING ${columns}`,
            [data.name, data.priceCents, data.imageUrl ?? null, id, barbershopId],
          )
        : await pool.query<CatalogRow>(
            `UPDATE products
             SET name = $1, price_cents = $2
             WHERE id = $3 AND barbershop_id = $4
             RETURNING ${columns}`,
            [data.name, data.priceCents, id, barbershopId],
          );

      const row = result.rows[0];
      if (!row) throw new AppError(404, copy.notFound);
      res.json({ product: serializeCatalogItem(row) });
      return;
    }

    const data = parseInput(baseItemSchema, req.body);
    const result = await pool.query<CatalogRow>(
      `UPDATE services
       SET name = $1, price_cents = $2
       WHERE id = $3 AND barbershop_id = $4
       RETURNING ${columns}`,
      [data.name, data.priceCents, id, barbershopId],
    );

    const row = result.rows[0];
    if (!row) {
      throw new AppError(404, copy.notFound);
    }

    res.json({ service: serializeCatalogItem(row) });
  });

  router.delete('/:id', async (req, res) => {
    const barbershopId = requireBarbershopId(req);
    const { id } = parseInput(idParamsSchema, req.params);

    const result = await pool.query(
      `DELETE FROM ${resource}
       WHERE id = $1 AND barbershop_id = $2
       RETURNING id`,
      [id, barbershopId],
    );

    if (result.rowCount === 0) {
      throw new AppError(404, copy.notFound);
    }

    res.status(204).send();
  });

  return router;
}
