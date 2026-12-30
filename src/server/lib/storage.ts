import { randomUUID } from 'node:crypto';
import { env } from '../env.js';
import { AppError } from './errors.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface ImageUpload {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

export const ACCEPTED_IMAGE_MIME_TYPES = Object.keys(MIME_EXTENSIONS);

interface StorageCredentials {
  key: string;
  keySource: 'SUPABASE_SECRET_KEY' | 'SUPABASE_SERVICE_ROLE_KEY';
}

/**
 * Lê a chave de servidor do Supabase Storage.
 * Prioriza SUPABASE_SECRET_KEY (sb_secret_...); aceita SUPABASE_SERVICE_ROLE_KEY
 * apenas como compatibilidade com chaves legadas. Nunca usa chave pública/ANON.
 */
function getStorageCredentials(): StorageCredentials | null {
  if (env.SUPABASE_SECRET_KEY) {
    return { key: env.SUPABASE_SECRET_KEY, keySource: 'SUPABASE_SECRET_KEY' };
  }
  if (env.SUPABASE_SERVICE_ROLE_KEY) {
    return { key: env.SUPABASE_SERVICE_ROLE_KEY, keySource: 'SUPABASE_SERVICE_ROLE_KEY' };
  }
  return null;
}

export function isStorageConfigured(): boolean {
  return Boolean(env.SUPABASE_URL && getStorageCredentials());
}

function isJwtKey(key: string): boolean {
  return key.startsWith('eyJ') && key.split('.').length === 3;
}

/**
 * Monta os cabeçalhos da API REST do Supabase Storage.
 * As chaves novas (sb_secret_...) não são JWT e devem ser enviadas somente no
 * cabeçalho `apikey`; enviar no Authorization causa "Invalid JWT". Já a chave
 * legada service_role é um JWT e também precisa do Authorization: Bearer.
 */
function buildStorageHeaders(key: string, contentType: string): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: key,
    'Content-Type': contentType,
    'cache-control': 'max-age=3600',
    'x-upsert': 'false',
  };

  if (isJwtKey(key)) {
    headers.Authorization = `Bearer ${key}`;
  }

  return headers;
}

interface StorageErrorBody {
  message: string | null;
  error: string | null;
  statusCode: string | null;
  rawBody: string;
}

function parseStorageErrorBody(rawBody: string): StorageErrorBody {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    return { message: null, error: null, statusCode: null, rawBody: '' };
  }

  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const message =
      typeof parsed.message === 'string'
        ? parsed.message
        : typeof parsed.error_description === 'string'
          ? parsed.error_description
          : typeof parsed.msg === 'string'
            ? parsed.msg
            : null;
    const error = typeof parsed.error === 'string' ? parsed.error : null;
    const statusCode =
      typeof parsed.statusCode === 'string' || typeof parsed.statusCode === 'number'
        ? String(parsed.statusCode)
        : null;

    return { message, error, statusCode, rawBody: trimmed.slice(0, 500) };
  } catch {
    return {
      message: trimmed.slice(0, 500),
      error: null,
      statusCode: null,
      rawBody: trimmed.slice(0, 500),
    };
  }
}

function startsWithBytes(buffer: Buffer, bytes: number[], offset = 0): boolean {
  if (buffer.length < offset + bytes.length) return false;
  return bytes.every((byte, index) => buffer[offset + index] === byte);
}

function isValidSvg(buffer: Buffer): boolean {
  const text = buffer.toString('utf8');
  if (!/<svg[\s>]/i.test(text)) return false;
  // SVGs são servidos publicamente; bloqueamos scripts e handlers inline.
  return !/<script[\s>]|on[a-z]+\s*=|javascript:/i.test(text);
}

/**
 * Valida tipo e conteúdo real do arquivo e devolve a extensão a ser usada no Storage.
 * Lança AppError 400/413 com mensagem clara quando o arquivo não é aceito.
 */
export function resolveImageExtension(file: ImageUpload): string {
  const mimetype = file.mimetype.toLowerCase();
  const extension = MIME_EXTENSIONS[mimetype];
  if (!extension) {
    throw new AppError(400, 'Formato inválido. Envie uma imagem PNG, JPG, WEBP ou SVG.');
  }
  if (file.size === 0 || file.buffer.length === 0) {
    throw new AppError(400, 'O arquivo enviado está vazio.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new AppError(413, 'A imagem deve ter no máximo 5 MB.');
  }

  const buffer = file.buffer;
  if (extension === 'png' && !startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    throw new AppError(400, 'Arquivo PNG inválido.');
  }
  if (extension === 'jpg' && !startsWithBytes(buffer, [0xff, 0xd8, 0xff])) {
    throw new AppError(400, 'Arquivo JPG inválido.');
  }
  if (
    extension === 'webp' &&
    !(startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]) && startsWithBytes(buffer, [0x57, 0x45, 0x42, 0x50], 8))
  ) {
    throw new AppError(400, 'Arquivo WEBP inválido.');
  }
  if (extension === 'svg' && !isValidSvg(buffer)) {
    throw new AppError(400, 'Arquivo SVG inválido ou com conteúdo não permitido.');
  }

  return extension;
}

export interface StoredImage {
  path: string;
  url: string;
}

/**
 * Envia a imagem para o bucket público do Supabase Storage via API REST.
 * O bucket precisa existir e ser público (ex.: `barberhub`).
 */
export async function uploadImageToStorage(
  file: ImageUpload,
  folder: string,
): Promise<StoredImage> {
  const extension = resolveImageExtension(file);
  const credentials = getStorageCredentials();

  if (!env.SUPABASE_URL || !credentials) {
    throw new AppError(
      503,
      'Armazenamento de imagens não configurado. Defina SUPABASE_URL e SUPABASE_SECRET_KEY no servidor.',
      'UPLOAD_NOT_CONFIGURED',
    );
  }

  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, '');
  const bucket = env.SUPABASE_STORAGE_BUCKET || 'barberhub';
  const objectPath = `${folder}/${Date.now()}-${randomUUID().slice(0, 8)}.${extension}`;
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const endpoint = `${baseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encodedPath}`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildStorageHeaders(credentials.key, file.mimetype.toLowerCase()),
      body: new Uint8Array(file.buffer),
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error(
      `[storage] erro de rede ao conectar ao Supabase Storage (bucket=${bucket}, path=${objectPath}, keySource=${credentials.keySource}): ${errorMessage}`,
    );
    throw new AppError(502, 'Não foi possível conectar ao armazenamento de imagens. Tente novamente.');
  }

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    const storageError = parseStorageErrorBody(rawBody);
    const supabaseMessage =
      storageError.message ??
      storageError.error ??
      (rawBody.slice(0, 500) || 'sem corpo de resposta');

    console.error(
      `[storage] falha no upload para o Supabase Storage: HTTP ${response.status}; bucket=${bucket}; path=${objectPath}; keySource=${credentials.keySource}; error.message=${supabaseMessage}`,
      {
        status: response.status,
        statusText: response.statusText,
        supabaseStatusCode: storageError.statusCode,
        supabaseError: storageError.error,
        responseBody: storageError.rawBody,
      },
    );
    throw new AppError(502, 'Não foi possível enviar a imagem para o armazenamento. Tente novamente.');
  }

  return {
    path: objectPath,
    url: `${baseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodedPath}`,
  };
}

export function imageFolderForLogo(barbershopId: string): string {
  return `barbershops/${barbershopId}`;
}

export function imageFolderForProduct(
  barbershopId: string,
  productId?: string | null,
): string {
  return productId
    ? `barbershops/${barbershopId}/products/${productId}`
    : `barbershops/${barbershopId}/products`;
}
