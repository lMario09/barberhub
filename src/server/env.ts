import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Carrega .env local quando existir (dev/scripts). Em produção (Vercel) as
// variáveis vêm de process.env e a ausência do arquivo é normal.
try {
  dotenv.config({
    path: fileURLToPath(new URL('../../.env', import.meta.url)),
    quiet: true,
  });
} catch {
  // Sem .env: segue com as variáveis já presentes no ambiente.
}

export const PRODUCTION_ORIGIN = 'https://barberhub-psi.vercel.app';

const warnings: string[] = [];
const errors: string[] = [];

function warn(message: string): void {
  warnings.push(message);
  console.warn(`[env] ${message}`);
}

function error(message: string): void {
  errors.push(message);
  console.error(`[env] ERRO: ${message}`);
}

function parseBoolean(value: string | undefined, fallback: boolean, name: string): boolean {
  if (value === undefined || value.trim() === '') return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  warn(`${name} com valor inválido (use "true" ou "false"); usando ${String(fallback)}.`);
  return fallback;
}

/**
 * Normaliza WEB_ORIGIN sem derrubar a inicialização:
 * - aceita barra final, espaços e vírgulas extras;
 * - remove curingas e credenciais;
 * - em produção mantém apenas origens https e usa o domínio oficial como fallback.
 */
function sanitizeWebOrigin(rawValue: string | undefined, isProduction: boolean): string {
  const fallback = isProduction
    ? PRODUCTION_ORIGIN
    : `http://localhost:5173,${PRODUCTION_ORIGIN}`;
  const source = rawValue?.trim() ? rawValue : fallback;

  if (!rawValue?.trim() && isProduction) {
    warn(`WEB_ORIGIN não definido em produção; usando apenas ${PRODUCTION_ORIGIN}.`);
  }

  const origins: string[] = [];
  const segments = source.split(',');
  for (const segment of segments) {
    const candidate = segment.trim();
    if (!candidate) continue;
    if (candidate.includes('*')) {
      warn(`Origem com curinga ignorada em WEB_ORIGIN: "${candidate}".`);
      continue;
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.username || parsed.password) {
        warn(`Origem com credenciais ignorada em WEB_ORIGIN: "${candidate}".`);
        continue;
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        warn(`Origem com protocolo inválido ignorada em WEB_ORIGIN: "${candidate}".`);
        continue;
      }
      if (isProduction && parsed.protocol !== 'https:') {
        warn(`Origem sem https ignorada em WEB_ORIGIN em produção: "${candidate}".`);
        continue;
      }
      origins.push(parsed.origin);
    } catch {
      warn(`Origem inválida ignorada em WEB_ORIGIN: "${candidate}".`);
    }
  }

  const unique = [...new Set(origins)];
  if (unique.length === 0) {
    warn(`Nenhuma origem válida em WEB_ORIGIN; usando ${fallback}.`);
    return fallback;
  }
  if (unique.length < segments.filter((part) => part.trim()).length) {
    warn('Algumas origens inválidas de WEB_ORIGIN foram descartadas.');
  }
  return unique.join(',');
}

const rawSchema = z.object({
  NODE_ENV: z.string().optional(),
  PORT: z.string().optional(),
  WEB_ORIGIN: z.string().optional(),
  DATABASE_URL: z.string().optional(),
  DATABASE_SSL: z.string().optional(),
  DATABASE_SSL_REJECT_UNAUTHORIZED: z.string().optional(),
  DATABASE_SSL_CA: z.string().optional(),
  JWT_SECRET: z.string().optional(),
  SUPABASE_URL: z.string().optional(),
  SUPABASE_SECRET_KEY: z.string().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  SUPABASE_STORAGE_BUCKET: z.string().optional(),
});

const raw = rawSchema.parse(process.env);

const nodeEnvValue = raw.NODE_ENV?.trim();
const NODE_ENV: 'development' | 'test' | 'production' =
  nodeEnvValue === 'production' || nodeEnvValue === 'test' || nodeEnvValue === 'development'
    ? nodeEnvValue
    : 'development';
const isProduction = NODE_ENV === 'production';

const parsedPort = Number.parseInt(raw.PORT ?? '', 10);
const PORT =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 3333;

const WEB_ORIGIN = sanitizeWebOrigin(raw.WEB_ORIGIN, isProduction);

// DATABASE_URL é obrigatória para qualquer rota que use o banco.
let DATABASE_URL = raw.DATABASE_URL?.trim() ?? '';
if (!DATABASE_URL) {
  error('DATABASE_URL não configurada.');
} else {
  try {
    const parsedUrl = new URL(DATABASE_URL);
    if (parsedUrl.protocol !== 'postgres:' && parsedUrl.protocol !== 'postgresql:') {
      error('DATABASE_URL deve usar protocolo postgresql:// ou postgres://.');
    }
    if (parsedUrl.searchParams.has('sslmode')) {
      parsedUrl.searchParams.delete('sslmode');
      DATABASE_URL = parsedUrl.toString();
      warn('sslmode removido de DATABASE_URL; TLS será controlado por DATABASE_SSL.');
    }
  } catch {
    error('DATABASE_URL inválida.');
  }
}

// Em produção o TLS é obrigatório. Nunca derruba o processo: força SSL e avisa.
const DATABASE_SSL_REQUESTED = parseBoolean(raw.DATABASE_SSL, isProduction, 'DATABASE_SSL');
const DATABASE_SSL = isProduction ? true : DATABASE_SSL_REQUESTED;
if (isProduction && !DATABASE_SSL_REQUESTED) {
  warn('DATABASE_SSL diferente de "true" em produção; SSL/TLS será forçado.');
}

if (isProduction && DATABASE_URL) {
  const forced = DATABASE_URL.replace(
    /([?&])sslmode=(disable|allow|prefer)(?=&|$)/i,
    '$1sslmode=require',
  );
  if (forced !== DATABASE_URL) {
    DATABASE_URL = forced;
    warn('sslmode inseguro em DATABASE_URL foi substituído por sslmode=require em produção.');
  }
}

const DATABASE_SSL_REJECT_UNAUTHORIZED = parseBoolean(
  raw.DATABASE_SSL_REJECT_UNAUTHORIZED,
  true,
  'DATABASE_SSL_REJECT_UNAUTHORIZED',
);

const DATABASE_SSL_CA = raw.DATABASE_SSL_CA?.trim()
  ? raw.DATABASE_SSL_CA.replace(/\\n/g, '\n')
  : undefined;

const JWT_SECRET = raw.JWT_SECRET?.trim() ?? '';
const JWT_CONFIGURED = JWT_SECRET.length >= 32;
if (!JWT_CONFIGURED) {
  error('JWT_SECRET ausente ou com menos de 32 caracteres; login/autenticação ficará indisponível.');
}

// Supabase Storage é opcional: configuração parcial/inválida apenas desabilita uploads.
let SUPABASE_URL = raw.SUPABASE_URL?.trim() || undefined;
let SUPABASE_SECRET_KEY = raw.SUPABASE_SECRET_KEY?.trim() || undefined;
let SUPABASE_SERVICE_ROLE_KEY = raw.SUPABASE_SERVICE_ROLE_KEY?.trim() || undefined;

const hasStorageUrl = Boolean(SUPABASE_URL);
const hasStorageKey = Boolean(SUPABASE_SECRET_KEY || SUPABASE_SERVICE_ROLE_KEY);
if (hasStorageUrl !== hasStorageKey) {
  warn(
    'SUPABASE_URL e chave secreta devem ser configurados juntos; uploads de imagens foram desabilitados.',
  );
  SUPABASE_URL = undefined;
  SUPABASE_SECRET_KEY = undefined;
  SUPABASE_SERVICE_ROLE_KEY = undefined;
} else if (SUPABASE_URL) {
  try {
    const parsedUrl = new URL(SUPABASE_URL);
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      throw new Error('protocolo');
    }
    if (isProduction && parsedUrl.protocol !== 'https:') {
      throw new Error('https obrigatório em produção');
    }
    SUPABASE_URL = parsedUrl.origin;
  } catch {
    warn('SUPABASE_URL inválida; uploads de imagens foram desabilitados.');
    SUPABASE_URL = undefined;
    SUPABASE_SECRET_KEY = undefined;
    SUPABASE_SERVICE_ROLE_KEY = undefined;
  }
}

let SUPABASE_STORAGE_BUCKET = raw.SUPABASE_STORAGE_BUCKET?.trim() || 'barberhub';
if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(SUPABASE_STORAGE_BUCKET)) {
  warn('SUPABASE_STORAGE_BUCKET inválido; usando "barberhub".');
  SUPABASE_STORAGE_BUCKET = 'barberhub';
}

export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  WEB_ORIGIN: string;
  DATABASE_URL: string;
  DATABASE_SSL: boolean;
  DATABASE_SSL_REJECT_UNAUTHORIZED: boolean;
  DATABASE_SSL_CA: string | undefined;
  JWT_SECRET: string;
  JWT_CONFIGURED: boolean;
  SUPABASE_URL: string | undefined;
  SUPABASE_SECRET_KEY: string | undefined;
  SUPABASE_SERVICE_ROLE_KEY: string | undefined;
  SUPABASE_STORAGE_BUCKET: string;
}

export const env: Env = {
  NODE_ENV,
  PORT,
  WEB_ORIGIN,
  DATABASE_URL,
  DATABASE_SSL,
  DATABASE_SSL_REJECT_UNAUTHORIZED,
  DATABASE_SSL_CA,
  JWT_SECRET,
  JWT_CONFIGURED,
  SUPABASE_URL,
  SUPABASE_SECRET_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  SUPABASE_STORAGE_BUCKET,
};

export const envDiagnostics = {
  warnings: [...warnings],
  errors: [...errors],
};

if (!DATABASE_URL) {
  // Sem banco nenhuma rota de dados funciona; falha com mensagem clara nos logs.
  throw new Error('Configuração inválida: DATABASE_URL não configurada.');
}

if (errors.length > 0) {
  console.error('[env] A API continuará com funcionalidades limitadas. Corrija as variáveis acima.');
}
