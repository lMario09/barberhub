import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { emailSchema, passwordSchema } from '../lib/schemas.js';

const BCRYPT_ROUNDS = 12;

async function main() {
  const rawEmail = process.env.ADMIN_EMAIL?.trim();
  const rawPassword = process.env.ADMIN_PASSWORD;
  const hasEmail = Boolean(rawEmail);
  const hasPassword = Boolean(rawPassword);

  if (!hasEmail && !hasPassword) {
    console.error(
      'Informe ADMIN_EMAIL e/ou ADMIN_PASSWORD com os novos dados do administrador.',
    );
    process.exitCode = 1;
    return;
  }

  let newEmail: string | undefined;
  if (hasEmail) {
    const emailResult = emailSchema.safeParse(rawEmail);
    if (!emailResult.success) {
      console.error('ADMIN_EMAIL inválido. Defina a variável com um e-mail válido.');
      process.exitCode = 1;
      return;
    }
    newEmail = emailResult.data;
  }

  let newPasswordHash: string | null = null;
  if (hasPassword) {
    const passwordResult = passwordSchema.safeParse(rawPassword);
    if (!passwordResult.success) {
      console.error(
        `ADMIN_PASSWORD inválido: ${passwordResult.error.issues[0]?.message ?? 'verifique a senha.'}`,
      );
      process.exitCode = 1;
      return;
    }
    newPasswordHash = await bcrypt.hash(passwordResult.data, BCRYPT_ROUNDS);
  }

  const adminResult = await pool.query<{ id: string; email: string }>(
    `SELECT id, email
     FROM users
     WHERE role = 'ADMIN'
     ORDER BY created_at ASC
     LIMIT 1`,
  );
  const admin = adminResult.rows[0];
  if (!admin) {
    console.error(
      'Nenhum administrador cadastrado. Use "npm run create-admin" para criar o primeiro administrador.',
    );
    process.exitCode = 1;
    return;
  }

  const nextEmail = newEmail ?? admin.email;

  try {
    await pool.query(
      `UPDATE users
       SET email = $1,
           password_hash = COALESCE($2, password_hash),
           token_version = token_version + 1
       WHERE id = $3`,
      [nextEmail, newPasswordHash, admin.id],
    );
    console.log(`Administrador atualizado com sucesso: ${nextEmail}`);
    if (newPasswordHash) {
      console.log('A senha do administrador foi alterada.');
    }
    console.log('Sessões abertas anteriormente foram revogadas automaticamente.');
    console.log('Novos logins usam tokens de curta duração (1 hora).');
  } catch (error) {
    const pgError = error as { code?: string };
    if (pgError.code === '23505') {
      console.error('Já existe uma conta com este e-mail.');
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

main()
  .catch((error: unknown) => {
    console.error(
      'Falha ao atualizar administrador:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
