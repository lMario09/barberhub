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

const booleanString = (defaultValue: 'true' | 'false') =>
  z
    .enum(['true', 'false'], {
      error: 'Use "true" ou "false".',
    })
    .default(defaultValue)
    .transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().max(65535).default(3333),
    WEB_ORIGIN: z
      .string()
      .default('http://localhost:5173,https://barberhub-psi.vercel.app'),
    DATABASE_URL: z.string().trim().min(1, 'DATABASE_URL não configurada.'),
    DATABASE_SSL: booleanString('false'),
    DATABASE_SSL_REJECT_UNAUTHORIZED: booleanString('true'),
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
  })
  .superRefine((data, ctx) => {
    const isProduction = data.NODE_ENV === 'production';

    if (isProduction && !data.DATABASE_SSL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_SSL'],
        message: 'DATABASE_SSL deve ser "true" em produção (SSL/TLS obrigatório no PostgreSQL).',
      });
    }

    if (
      isProduction &&
      /[?&]sslmode=(disable|allow|prefer)(?:&|$)/i.test(data.DATABASE_URL)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL não pode desabilitar SSL/TLS em produção.',
      });
    }

    const rawOrigins =
      process.env.WEB_ORIGIN === undefined ? '' : process.env.WEB_ORIGIN.trim();

    if (isProduction && !rawOrigins) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGIN'],
        message: 'WEB_ORIGIN é obrigatório em produção.',
      });
    }

    const origins = data.WEB_ORIGIN.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);

    if (origins.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['WEB_ORIGIN'],
        message: 'Informe ao menos uma origem permitida em WEB_ORIGIN.',
      });
    }

    for (const origin of origins) {
      if (origin.includes('*')) {
        ctx.addIssue({
          code: 'custom',
          path: ['WEB_ORIGIN'],
          message: 'WEB_ORIGIN não aceita curingas (*). Informe domínios exatos.',
        });
        continue;
      }
      try {
        const parsed = new URL(origin);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw new Error('protocolo');
        }
        if (parsed.username || parsed.password) {
          throw new Error('credenciais');
        }
        if (isProduction && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: 'custom',
            path: ['WEB_ORIGIN'],
            message: `A origem "${origin}" deve usar https em produção.`,
          });
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['WEB_ORIGIN'],
          message: `Origem inválida em WEB_ORIGIN: "${origin}".`,
        });
      }
    }

    const hasStorageUrl = Boolean(data.SUPABASE_URL);
    const hasStorageKey = Boolean(data.SUPABASE_SECRET_KEY || data.SUPABASE_SERVICE_ROLE_KEY);
    if (hasStorageUrl !== hasStorageKey) {
      ctx.addIssue({
        code: 'custom',
        path: ['SUPABASE_URL'],
        message:
          'Configure SUPABASE_URL e SUPABASE_SECRET_KEY juntos (ou remova ambos para desabilitar uploads).',
      });
    }

    if (hasStorageUrl) {
      try {
        const parsed = new URL(data.SUPABASE_URL!);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          throw new Error('protocolo');
        }
        if (isProduction && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: 'custom',
            path: ['SUPABASE_URL'],
            message: 'SUPABASE_URL deve usar https em produção.',
          });
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['SUPABASE_URL'],
          message: 'SUPABASE_URL inválida.',
        });
      }
    }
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
