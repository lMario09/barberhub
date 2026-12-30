import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction, type DbClient } from '../db.js';
import { AppError } from '../lib/errors.js';
import {
  notesSchema,
  parseInput,
  priceCentsSchema,
  uuidSchema,
} from '../lib/schemas.js';
import {
  HAIRCUT_SELECT,
  serializeHaircut,
  type HaircutRow,
} from '../lib/serializers.js';
import { BUSINESS_TIMEZONE, parseLocalDateTime } from '../lib/time.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

const idParamsSchema = z.object({ id: uuidSchema }).strict();

const nullableUuidSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  uuidSchema.nullable(),
);

const localDateTimeSchema = z
  .string({ error: 'Informe a data e hora do corte.' })
  .trim()
  .refine(
    (value) => parseLocalDateTime(value) !== null,
    'Informe uma data e hora válidas.',
  );

const createHaircutSchema = z
  .object({
    serviceId: nullableUuidSchema.optional(),
    priceCents: priceCentsSchema,
    performedAt: localDateTimeSchema,
    notes: notesSchema.optional(),
    appointmentId: nullableUuidSchema.optional(),
  })
  .strict();

const updateHaircutSchema = z
  .object({
    serviceId: nullableUuidSchema.optional(),
    priceCents: priceCentsSchema.optional(),
    performedAt: localDateTimeSchema.optional(),
    notes: notesSchema.optional(),
    appointmentId: nullableUuidSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Nenhuma alteração informada.',
  });

async function assertServiceBelongsToBarbershop(
  db: Pick<DbClient, 'query'>,
  barbershopId: string,
  serviceId: string | null | undefined,
) {
  if (!serviceId) return;
  const result = await db.query(
    'SELECT id FROM services WHERE id = $1 AND barbershop_id = $2 LIMIT 1',
    [serviceId, barbershopId],
  );
  if (result.rowCount === 0) {
    throw new AppError(400, 'Serviço não encontrado nesta barbearia.');
  }
}

async function assertAppointmentBelongsToBarbershop(
  db: Pick<DbClient, 'query'>,
  barbershopId: string,
  appointmentId: string | null | undefined,
  ignoreHaircutId?: string,
) {
  if (!appointmentId) return;

  const appointmentResult = await db.query(
    'SELECT id FROM appointments WHERE id = $1 AND barbershop_id = $2 LIMIT 1',
    [appointmentId, barbershopId],
  );
  if (appointmentResult.rowCount === 0) {
    throw new AppError(400, 'Agendamento não encontrado nesta barbearia.');
  }

  const existingResult = await db.query<{ id: string }>(
    `SELECT id
     FROM haircut_records
     WHERE appointment_id = $1 AND ($2::uuid IS NULL OR id <> $2::uuid)
     LIMIT 1`,
    [appointmentId, ignoreHaircutId ?? null],
  );
  if ((existingResult.rowCount ?? 0) > 0) {
    throw new AppError(409, 'Já existe um corte registrado para este agendamento.');
  }
}

function toPerformedAt(value: string): { date: string; time: string } {
  const parsed = parseLocalDateTime(value);
  if (!parsed) {
    throw new AppError(400, 'Informe uma data e hora válidas.');
  }
  return { date: parsed.date, time: parsed.time };
}

export const haircutsRouter = Router();

haircutsRouter.use(authenticate, requireRole('BARBERSHOP'));

haircutsRouter.get('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const result = await pool.query<HaircutRow>(
    `${HAIRCUT_SELECT}
     WHERE h.barbershop_id = $1
     ORDER BY h.performed_at DESC, h.created_at DESC`,
    [barbershopId],
  );

  res.json({ haircuts: result.rows.map(serializeHaircut) });
});

haircutsRouter.post('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const data = parseInput(createHaircutSchema, req.body);
  const performedAt = toPerformedAt(data.performedAt);

  const haircut = await withTransaction(async (client) => {
    await assertServiceBelongsToBarbershop(client, barbershopId, data.serviceId);
    await assertAppointmentBelongsToBarbershop(client, barbershopId, data.appointmentId);

    const insertResult = await client.query<{ id: string }>(
      `INSERT INTO haircut_records
         (barbershop_id, appointment_id, service_id, price_cents, performed_at, notes)
       VALUES
         ($1, $2, $3, $4, ($5::date + $6::time) AT TIME ZONE '${BUSINESS_TIMEZONE}', $7)
       RETURNING id`,
      [
        barbershopId,
        data.appointmentId ?? null,
        data.serviceId ?? null,
        data.priceCents,
        performedAt.date,
        performedAt.time,
        data.notes ?? null,
      ],
    );

    const createdResult = await client.query<HaircutRow>(
      `${HAIRCUT_SELECT}
       WHERE h.id = $1 AND h.barbershop_id = $2
       LIMIT 1`,
      [insertResult.rows[0]!.id, barbershopId],
    );
    return createdResult.rows[0]!;
  });

  res.status(201).json({ haircut: serializeHaircut(haircut) });
});

haircutsRouter.patch('/:id', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const { id } = parseInput(idParamsSchema, req.params);
  const data = parseInput(updateHaircutSchema, req.body);

  const haircut = await withTransaction(async (client) => {
    const currentResult = await client.query<{
      id: string;
      appointment_id: string | null;
      service_id: string | null;
      price_cents: number;
      performed_at: Date;
      notes: string | null;
    }>(
      `SELECT id, appointment_id, service_id, price_cents, performed_at, notes
       FROM haircut_records
       WHERE id = $1 AND barbershop_id = $2
       FOR UPDATE`,
      [id, barbershopId],
    );

    const current = currentResult.rows[0];
    if (!current) {
      throw new AppError(404, 'Corte não encontrado.');
    }

    const nextServiceId =
      data.serviceId !== undefined ? data.serviceId : current.service_id;
    const nextAppointmentId =
      data.appointmentId !== undefined ? data.appointmentId : current.appointment_id;
    const nextPriceCents = data.priceCents ?? current.price_cents;
    const nextNotes = data.notes !== undefined ? data.notes : current.notes;

    if (data.serviceId !== undefined) {
      await assertServiceBelongsToBarbershop(client, barbershopId, nextServiceId);
    }
    if (data.appointmentId !== undefined) {
      await assertAppointmentBelongsToBarbershop(
        client,
        barbershopId,
        nextAppointmentId,
        id,
      );
    }

    if (data.performedAt !== undefined) {
      const performedAt = toPerformedAt(data.performedAt);
      await client.query(
        `UPDATE haircut_records
         SET appointment_id = $1,
             service_id = $2,
             price_cents = $3,
             performed_at = ($4::date + $5::time) AT TIME ZONE '${BUSINESS_TIMEZONE}',
             notes = $6
         WHERE id = $7 AND barbershop_id = $8`,
        [
          nextAppointmentId,
          nextServiceId,
          nextPriceCents,
          performedAt.date,
          performedAt.time,
          nextNotes,
          id,
          barbershopId,
        ],
      );
    } else {
      await client.query(
        `UPDATE haircut_records
         SET appointment_id = $1,
             service_id = $2,
             price_cents = $3,
             notes = $4
         WHERE id = $5 AND barbershop_id = $6`,
        [nextAppointmentId, nextServiceId, nextPriceCents, nextNotes, id, barbershopId],
      );
    }

    const updatedResult = await client.query<HaircutRow>(
      `${HAIRCUT_SELECT}
       WHERE h.id = $1 AND h.barbershop_id = $2
       LIMIT 1`,
      [id, barbershopId],
    );
    return updatedResult.rows[0]!;
  });

  res.json({ haircut: serializeHaircut(haircut) });
});

haircutsRouter.delete('/:id', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const { id } = parseInput(idParamsSchema, req.params);

  const result = await pool.query(
    'DELETE FROM haircut_records WHERE id = $1 AND barbershop_id = $2 RETURNING id',
    [id, barbershopId],
  );

  if (result.rowCount === 0) {
    throw new AppError(404, 'Corte não encontrado.');
  }

  res.status(204).send();
});
