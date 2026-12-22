import bcrypt from 'bcryptjs';
import { pool } from '../db.js';
import { emailSchema, passwordSchema } from '../lib/schemas.js';

const BCRYPT_ROUNDS = 12;

async function main() {
  const emailResult = emailSchema.safeParse(process.env.ADMIN_EMAIL);
  if (!emailResult.success) {
    console.error(
      'ADMIN_EMAIL ausente ou inválido. Defina a variável com o e-mail do administrador.',
    );
    process.exitCode = 1;
    return;
  }

  const passwordResult = passwordSchema.safeParse(process.env.ADMIN_PASSWORD);
  if (!passwordResult.success) {
    console.error(
      `ADMIN_PASSWORD ausente ou inválido: ${passwordResult.error.issues[0]?.message ?? 'verifique a senha.'}`,
    );
    process.exitCode = 1;
    return;
  }

  const existingAdmin = await pool.query(
    `SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1`,
  );
  if (existingAdmin.rowCount && existingAdmin.rowCount > 0) {
    console.error(
      'Já existe um administrador cadastrado. Este script cria apenas o primeiro administrador.',
    );
    process.exitCode = 1;
    return;
  }

  const passwordHash = await bcrypt.hash(passwordResult.data, BCRYPT_ROUNDS);

  try {
    await pool.query(
      `INSERT INTO users (email, password_hash, role, barbershop_id)
       VALUES ($1, $2, 'ADMIN', NULL)`,
      [emailResult.data, passwordHash],
    );
    console.log(`Administrador criado com sucesso: ${emailResult.data}`);
    console.log('Remova ADMIN_PASSWORD do ambiente após a criação.');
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
      'Falha ao criar administrador:',
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
