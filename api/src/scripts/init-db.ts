import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../db.js';

const schemaPath = fileURLToPath(new URL('../../../sql/schema.sql', import.meta.url));

async function main() {
  const sql = await readFile(schemaPath, 'utf8');
  await pool.query(sql);
  console.log('Schema aplicado com sucesso. O banco permanece sem dados cadastrados.');
}

main()
  .catch((error: unknown) => {
    console.error('Falha ao aplicar o schema:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
