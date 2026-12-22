import { z } from 'zod';
import { AppError } from './errors.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError(400, result.error.issues[0]?.message ?? 'Dados inválidos.');
  }
  return result.data;
}

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export const uuidSchema = z
  .string()
  .regex(UUID_REGEX, 'Identificador inválido.');

export const emailSchema = z
  .string()
  .trim()
  .max(255, 'O e-mail deve ter no máximo 255 caracteres.')
  .regex(EMAIL_REGEX, 'Informe um e-mail válido.')
  .transform((value) => value.toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.');

export const barbershopNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome da barbearia deve ter pelo menos 2 caracteres.')
  .max(100, 'O nome da barbearia deve ter no máximo 100 caracteres.');

export const itemNameSchema = z
  .string()
  .trim()
  .min(1, 'Informe o nome.')
  .max(100, 'O nome deve ter no máximo 100 caracteres.');

export const priceCentsSchema = z
  .number({ error: 'Informe um preço válido.' })
  .int('Informe um preço válido.')
  .min(0, 'O preço não pode ser negativo.')
  .max(99_999_999, 'O preço informado é muito alto.');
