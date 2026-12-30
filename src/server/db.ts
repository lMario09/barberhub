import pg from 'pg';
import { env } from './env.js';

const { Pool } = pg;

export type DbClient = pg.PoolClient;

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  ssl: env.DATABASE_SSL
    ? {
        rejectUnauthorized: env.DATABASE_SSL_CA
          ? env.DATABASE_SSL_REJECT_UNAUTHORIZED
          : false,
        ca: env.DATABASE_SSL_CA,
      }
    : undefined,
  max: 1,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
  allowExitOnIdle: true,
});

pool.on('error', (error) => {
  console.error('[db] erro inesperado em conexão ociosa:', error.message);
});

export async function withTransaction<T>(callback: (client: DbClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
