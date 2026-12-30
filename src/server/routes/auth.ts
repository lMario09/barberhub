import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db.js';
import { AppError } from '../lib/errors.js';
import { parseInput } from '../lib/schemas.js';
import { signSessionToken } from '../lib/session.js';
import { serializeAuthUser, type UserRow } from '../lib/serializers.js';
import { authenticate } from '../middleware/auth.js';

const loginSchema = z
  .object({
    email: z.string().trim().min(1, 'Informe o e-mail.').max(255, 'E-mail inválido.'),
    password: z.string().min(1, 'Informe a senha.').max(72, 'Senha inválida.'),
  })
  .strict();

// Hash fictício (round 12) usado quando o e-mail não existe, para manter o
// tempo de resposta do bcrypt semelhante e evitar enumeração de contas.
const DUMMY_PASSWORD_HASH =
  '$2b$12$JYaRcsSRGiH02jHP2QpdfukI6YRukC0/MvP3wrmslZpef1A3iV2bm';

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.' },
});

type LoginRow = UserRow & {
  password_hash: string;
  barbershop_active: boolean | null;
  token_version: number;
};

export const authRouter = Router();

authRouter.post('/login', loginLimiter, async (req, res) => {
  const data = parseInput(loginSchema, req.body);
  const email = data.email.toLowerCase();

  const result = await pool.query<LoginRow>(
    `SELECT
       u.id,
       u.email,
       u.password_hash,
       u.role,
       u.barbershop_id,
       b.name AS barbershop_name,
       b.slug AS barbershop_slug,
       b.logo_url AS barbershop_logo_url,
       b.active AS barbershop_active,
       u.token_version
     FROM users u
     LEFT JOIN barbershops b ON b.id = u.barbershop_id
     WHERE u.email = $1
     LIMIT 1`,
    [email],
  );

  const row = result.rows[0];
  const passwordMatches = await bcrypt.compare(
    data.password,
    row?.password_hash ?? DUMMY_PASSWORD_HASH,
  );

  if (!row || !passwordMatches) {
    throw new AppError(401, 'E-mail ou senha inválidos.');
  }

  if (row.role === 'BARBERSHOP') {
    if (!row.barbershop_id || !row.barbershop_name) {
      throw new AppError(401, 'E-mail ou senha inválidos.');
    }
    if (!row.barbershop_active) {
      throw new AppError(403, 'Conta desativada. Fale com o administrador.', 'ACCOUNT_DISABLED');
    }
  }

  const user = serializeAuthUser(row);
  const token = signSessionToken({
    userId: user.id,
    role: user.role,
    tokenVersion: row.token_version,
  });

  res.json({ token, user });
});

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ user: req.auth!.user });
});
