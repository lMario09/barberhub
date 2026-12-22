import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import { itemNameSchema, parseInput, priceCentsSchema, uuidSchema } from '../lib/schemas.js';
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

const itemSchema = z.object({
  name: itemNameSchema,
  priceCents: priceCentsSchema,
});

const idParamsSchema = z.object({ id: uuidSchema });

/**
 * CRUD de serviços ou produtos da barbearia autenticada.
 * Toda consulta é limitada ao barbershop_id do token, impedindo acesso entre contas.
 */
export function createCatalogRouter(resource: CatalogResource): Router {
  const router = Router();
  const copy = RESOURCE_COPY[resource];

  router.use(authenticate, requireRole('BARBERSHOP'));

  router.get('/', async (req, res) => {
    const barbershopId = requireBarbershopId(req);
    const result = await pool.query<CatalogRow>(
      `SELECT id, name, price_cents
       FROM ${resource}
       WHERE barbershop_id = $1
       ORDER BY lower(name) ASC, name ASC`,
      [barbershopId],
    );
    res.json({ [resource]: result.rows.map(serializeCatalogItem) });
  });

  router.post('/', async (req, res) => {
    const barbershopId = requireBarbershopId(req);
    const data = parseInput(itemSchema, req.body);

    const result = await pool.query<CatalogRow>(
      `INSERT INTO ${resource} (barbershop_id, name, price_cents)
       VALUES ($1, $2, $3)
       RETURNING id, name, price_cents`,
      [barbershopId, data.name, data.priceCents],
    );

    res.status(201).json({ [resource.slice(0, -1)]: serializeCatalogItem(result.rows[0]!) });
  });

  router.put('/:id', async (req, res) => {
    const barbershopId = requireBarbershopId(req);
    const { id } = parseInput(idParamsSchema, req.params);
    const data = parseInput(itemSchema, req.body);

    const result = await pool.query<CatalogRow>(
      `UPDATE ${resource}
       SET name = $1, price_cents = $2
       WHERE id = $3 AND barbershop_id = $4
       RETURNING id, name, price_cents`,
      [data.name, data.priceCents, id, barbershopId],
    );

    const row = result.rows[0];
    if (!row) {
      throw new AppError(404, copy.notFound);
    }

    res.json({ [resource.slice(0, -1)]: serializeCatalogItem(row) });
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
