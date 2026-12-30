import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors.js';

const TENANT_KEYS = new Set(['barbershopid', 'tenantid']);

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function containsTenantOverride(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsTenantOverride(item, depth + 1));
  }

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (TENANT_KEYS.has(normalizeKey(key))) return true;
    if (containsTenantOverride(child, depth + 1)) return true;
  }
  return false;
}

/**
 * O barbershop_id vem exclusivamente do token. Qualquer tentativa de enviar
 * barbershop_id/barbershopId (ou tenant) em body, query ou params é rejeitada.
 */
export const rejectTenantOverride: RequestHandler = (req, _res, next) => {
  if (
    containsTenantOverride(req.body) ||
    containsTenantOverride(req.query) ||
    containsTenantOverride(req.params)
  ) {
    next(
      new AppError(
        400,
        'Não é permitido informar outro barbershop_id na requisição.',
        'TENANT_OVERRIDE_REJECTED',
      ),
    );
    return;
  }
  next();
};
