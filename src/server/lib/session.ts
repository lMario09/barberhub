import jwt from 'jsonwebtoken';
import { env } from '../env.js';
import { isUuid } from './schemas.js';
import type { UserRole } from './serializers.js';

const JWT_ALGORITHM = 'HS256';
const JWT_ISSUER = 'barberhub-api';
const JWT_AUDIENCE = 'barberhub-web';
/** Sessão curta: o usuário precisa autenticar novamente após esse período. */
export const SESSION_TTL = '1h';

export interface SessionClaims {
  userId: string;
  role: UserRole;
  tokenVersion: number;
}

function isUserRole(value: unknown): value is UserRole {
  return value === 'ADMIN' || value === 'BARBERSHOP';
}

export function signSessionToken(claims: SessionClaims): string {
  return jwt.sign(
    {
      role: claims.role,
      tv: claims.tokenVersion,
    },
    env.JWT_SECRET,
    {
      algorithm: JWT_ALGORITHM,
      subject: claims.userId,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: SESSION_TTL,
    },
  );
}

/**
 * Valida algoritmo, emissor, audiência, expiração e formato dos claims.
 * Retorna null para qualquer token inválido, expirado ou com payload inesperado.
 */
export function verifySessionToken(token: string): SessionClaims | null {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      clockTolerance: 5,
    });
  } catch {
    return null;
  }

  if (typeof payload !== 'object' || payload === null) return null;

  const { sub, role, tv } = payload;
  if (typeof sub !== 'string' || !isUuid(sub)) return null;
  if (!isUserRole(role)) return null;
  if (typeof tv !== 'number' || !Number.isInteger(tv) || tv < 0) return null;

  return { userId: sub, role, tokenVersion: tv };
}
