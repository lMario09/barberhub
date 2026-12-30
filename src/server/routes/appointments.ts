import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction } from '../db.js';
import { AppError } from '../lib/errors.js';
import {
  appointmentStatusSchema,
  parseInput,
  uuidSchema,
} from '../lib/schemas.js';
import {
  APPOINTMENT_SELECT,
  serializeAppointment,
  type AppointmentRow,
} from '../lib/serializers.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

const idParamsSchema = z.object({ id: uuidSchema }).strict();

const updateAppointmentSchema = z
  .object({
    status: appointmentStatusSchema,
  })
  .strict();

export const appointmentsRouter = Router();

appointmentsRouter.use(authenticate, requireRole('BARBERSHOP'));

appointmentsRouter.get('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const result = await pool.query<AppointmentRow>(
    `${APPOINTMENT_SELECT}
     WHERE a.barbershop_id = $1
     ORDER BY a.scheduled_at DESC, a.created_at DESC`,
    [barbershopId],
  );

  res.json({ appointments: result.rows.map(serializeAppointment) });
});

appointmentsRouter.patch('/:id', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const { id } = parseInput(idParamsSchema, req.params);
  const data = parseInput(updateAppointmentSchema, req.body);

  const appointment = await withTransaction(async (client) => {
    const currentResult = await client.query<{
      id: string;
      status: 'PENDENTE' | 'CONCLUIDO' | 'CANCELADO';
      service_id: string | null;
      scheduled_at: Date;
      service_price_cents: number | null;
    }>(
      `SELECT
         a.id,
         a.status,
         a.service_id,
         a.scheduled_at,
         s.price_cents AS service_price_cents
       FROM appointments a
       LEFT JOIN services s ON s.id = a.service_id
       WHERE a.id = $1 AND a.barbershop_id = $2
       FOR UPDATE OF a`,
      [id, barbershopId],
    );

    const current = currentResult.rows[0];
    if (!current) {
      throw new AppError(404, 'Agendamento não encontrado.');
    }

    if (current.status === 'CONCLUIDO' && data.status !== 'CONCLUIDO') {
      throw new AppError(
        400,
        'Um agendamento concluído não pode ter o status alterado.',
      );
    }

    if (data.status === 'CONCLUIDO') {
      const existingHaircut = await client.query<{ id: string }>(
        'SELECT id FROM haircut_records WHERE appointment_id = $1 LIMIT 1',
        [id],
      );

      if (existingHaircut.rowCount === 0) {
        await client.query(
          `INSERT INTO haircut_records
             (barbershop_id, appointment_id, service_id, price_cents, performed_at)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            barbershopId,
            id,
            current.service_id,
            current.service_price_cents ?? 0,
            current.scheduled_at,
          ],
        );
      }
    }

    await client.query(
      `UPDATE appointments
       SET status = $1
       WHERE id = $2 AND barbershop_id = $3`,
      [data.status, id, barbershopId],
    );

    const updatedResult = await client.query<AppointmentRow>(
      `${APPOINTMENT_SELECT}
       WHERE a.id = $1 AND a.barbershop_id = $2
       LIMIT 1`,
      [id, barbershopId],
    );
    return updatedResult.rows[0]!;
  });

  res.json({ appointment: serializeAppointment(appointment) });
});
