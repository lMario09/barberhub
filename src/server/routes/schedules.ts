import { Router } from 'express';
import { z } from 'zod';
import { pool, withTransaction, type DbClient } from '../db.js';
import { TIME_REGEX, parseInput } from '../lib/schemas.js';
import {
  serializeSchedule,
  type ScheduleRow,
} from '../lib/serializers.js';
import { authenticate, requireBarbershopId, requireRole } from '../middleware/auth.js';

const nullableTimeSchema = z.union([
  z
    .string()
    .regex(TIME_REGEX, 'Horário inválido. Use o formato HH:MM.')
    .transform((value) => value.slice(0, 5)),
  z.null(),
]);

const scheduleItemSchema = z
  .object({
    dayOfWeek: z
      .number({ error: 'Dia da semana inválido.' })
      .int('Dia da semana inválido.')
      .min(0, 'Dia da semana inválido.')
      .max(6, 'Dia da semana inválido.'),
    enabled: z.boolean({ error: 'Informe se o dia está ativo.' }),
    startTime: nullableTimeSchema,
    endTime: nullableTimeSchema,
  })
  .strict()
  .superRefine((item, ctx) => {
    if (item.startTime === null && item.endTime === null) {
      if (item.enabled) {
        ctx.addIssue({
          code: 'custom',
          message: 'Informe o horário de início e de fim dos dias ativos.',
        });
      }
      return;
    }

    if (item.startTime === null || item.endTime === null) {
      ctx.addIssue({
        code: 'custom',
        message: 'Preencha os dois horários ou deixe ambos em branco.',
      });
      return;
    }

    if (item.endTime <= item.startTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'O horário final deve ser depois do horário inicial.',
      });
    }
  });

const schedulesPayloadSchema = z
  .object({
    schedules: z
      .array(scheduleItemSchema)
      .length(7, 'Envie os horários dos 7 dias da semana.'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const uniqueDays = new Set(data.schedules.map((item) => item.dayOfWeek));
    if (uniqueDays.size !== 7) {
      ctx.addIssue({
        code: 'custom',
        message: 'Envie exatamente um horário para cada dia da semana.',
      });
    }
  });

const SCHEDULES_QUERY = `
  SELECT
    day_of_week,
    enabled,
    to_char(start_time, 'HH24:MI') AS start_time,
    to_char(end_time, 'HH24:MI') AS end_time
  FROM schedules
  WHERE barbershop_id = $1
  ORDER BY day_of_week ASC
`;

async function fetchSchedules(db: Pick<DbClient, 'query'>, barbershopId: string) {
  const result = await db.query<ScheduleRow>(SCHEDULES_QUERY, [barbershopId]);
  return result.rows.map(serializeSchedule);
}

export const schedulesRouter = Router();

schedulesRouter.use(authenticate, requireRole('BARBERSHOP'));

schedulesRouter.get('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const schedules = await fetchSchedules(pool, barbershopId);
  res.json({ schedules });
});

schedulesRouter.put('/', async (req, res) => {
  const barbershopId = requireBarbershopId(req);
  const data = parseInput(schedulesPayloadSchema, req.body);

  const schedules = await withTransaction(async (client) => {
    for (const day of data.schedules) {
      await client.query(
        `INSERT INTO schedules (barbershop_id, day_of_week, start_time, end_time, enabled)
         VALUES ($1, $2, $3::time, $4::time, $5)
         ON CONFLICT (barbershop_id, day_of_week)
         DO UPDATE SET
           start_time = EXCLUDED.start_time,
           end_time = EXCLUDED.end_time,
           enabled = EXCLUDED.enabled`,
        [barbershopId, day.dayOfWeek, day.startTime, day.endTime, day.enabled],
      );
    }
    return fetchSchedules(client, barbershopId);
  });

  res.json({ schedules });
});
