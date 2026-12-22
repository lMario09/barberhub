import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Carrega api/.env independentemente do diretório de onde o processo foi iniciado.
dotenv.config({
  path: fileURLToPath(new URL('../../.env', import.meta.url)),
  quiet: true,
});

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
