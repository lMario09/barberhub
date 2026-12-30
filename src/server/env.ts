import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Carrega api/.env independentemente do diretório de onde o processo foi iniciado.
dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
  quiet: true,
});

const emptyToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim().length === 0 ? undefined : value;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3333),
  WEB_ORIGIN: z
    .string()
    .default('http://localhost:5173,https://barberhub-psi.vercel.app'),
  DATABASE_URL: z.string().trim().min(1, 'DATABASE_URL não configurada.'),
  DATABASE_SSL: z
    .enum(['true', 'false'], {
      error: 'DATABASE_SSL deve ser "true" ou "false".',
    })
    .default('false')
    .transform((value) => value === 'true'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET deve ter pelo menos 32 caracteres.'),
  // Supabase Storage (opcional em desenvolvimento; obrigatório para uploads de imagens).
  // SUPABASE_SECRET_KEY é a chave recomendada (sb_secret_...). A variável legada
  // SUPABASE_SERVICE_ROLE_KEY é aceita apenas como compatibilidade.
  SUPABASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().trim().url('SUPABASE_URL deve ser uma URL válida.').optional(),
  ),
  SUPABASE_SECRET_KEY: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  SUPABASE_SERVICE_ROLE_KEY: z.preprocess(emptyToUndefined, z.string().trim().min(1).optional()),
  SUPABASE_STORAGE_BUCKET: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^[a-z0-9][a-z0-9-]{1,62}$/, 'SUPABASE_STORAGE_BUCKET inválido.')
      .default('barberhub'),
  ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('\nConfiguração inválida. Verifique .env (use .env.example como base):');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.') || 'env'}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
