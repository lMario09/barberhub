import { createApp } from './app.js';
import { pool } from './db.js';
import { env } from './env.js';

async function start() {
  try {
    await pool.query('SELECT 1');
  } catch (error) {
    console.error(
      'Não foi possível conectar ao PostgreSQL. Verifique DATABASE_URL e DATABASE_SSL em api/.env.',
    );
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`API disponível em http://localhost:${env.PORT}`);
  });

  let shuttingDown = false;
  async function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n${signal} recebido. Encerrando API...`);

    const forceExit = setTimeout(() => process.exit(1), 10_000);
    forceExit.unref();

    server.close(async () => {
      await pool.end().catch(() => undefined);
      process.exit(0);
    });
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void start();
