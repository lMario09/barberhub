import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { env } from '../env.js';
import { AppError } from '../lib/errors.js';
import { isUuid } from '../lib/schemas.js';
import {
  serializeAuthUser,
  type AuthUser,
  type UserRole,
  type UserRow,
} from '../lib/serializers.js';

declare global {
  namespace Express {
    interface Request {
      auth?: {
        user: AuthUser;
      };
    }
  }
}

const USER_QUERY = `
  SELECT
    u.id,
    u.email,
    u.role,
    u.barbershop_id,
    b.name AS barbershop_name,
    b.slug AS barbershop_slug,
    b.logo_url AS barbershop_logo_url,
    b.active AS barbershop_active
  FROM users u
  LEFT JOIN barbershops b ON b.id = u.barbershop_id
  WHERE u.id = $1
  LIMIT 1
`;

const INVALID_SESSION_MESSAGE = 'Sessão expirada. Entre novamente.';

export const authenticate: RequestHandler = async (req, _res, next) => {
  try {
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) {
      throw new AppError(401, INVALID_SESSION_MESSAGE);
    }

    const token = authorization.slice('Bearer '.length).trim();
    if (!token) {
      throw new AppError(401, INVALID_SESSION_MESSAGE);
    }

    let payload: string | jwt.JwtPayload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET);
    } catch {
      throw new AppError(401, INVALID_SESSION_MESSAGE);
    }

    const userId = typeof payload === 'object' ? payload.sub : undefined;
    if (!userId || !isUuid(userId)) {
      throw new AppError(401, INVALID_SESSION_MESSAGE);
    }

    type AuthUserRow = UserRow & { barbershop_active: boolean | null };

    const result = await pool.query<AuthUserRow>(USER_QUERY, [userId]);
    const row = result.rows[0];
    if (!row) {
      throw new AppError(401, INVALID_SESSION_MESSAGE);
    }

    if (row.role === 'BARBERSHOP') {
      if (!row.barbershop_id || !row.barbershop_name) {
        throw new AppError(401, INVALID_SESSION_MESSAGE);
      }
      // Barbearias desativadas perdem acesso imediatamente, mesmo com token válido.
      if (!row.barbershop_active) {
        throw new AppError(403, 'Conta desativada. Fale com o administrador.', 'ACCOUNT_DISABLED');
      }
    }

    req.auth = { user: serializeAuthUser(row) };
    next();
  } catch (error) {
    next(error);
  }
};

export function requireRole(role: UserRole): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new AppError(401, INVALID_SESSION_MESSAGE));
      return;
    }
    if (req.auth.user.role !== role) {
      next(new AppError(403, 'Você não tem permissão para acessar esta área.'));
      return;
    }
    next();
  };
}

export function requireBarbershopId(req: Request): string {
  const barbershopId = req.auth?.user.barbershopId;
  if (!req.auth || req.auth.user.role !== 'BARBERSHOP' || !barbershopId) {
    throw new AppError(403, 'Você não tem permissão para acessar esta área.');
  }
  return barbershopId;
}
