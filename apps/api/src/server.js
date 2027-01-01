import { env } from './core/env.js';
import { logger } from './core/logger.js';
import { initDb, closeDb } from './db/index.js';
import { seedDemoData } from './db/seed.js';
import { createApp } from './app.js';

async function main() {
  if (env.USING_DEFAULT_SECRETS && env.NODE_ENV === 'development') {
    logger.warn(
      'Using built-in dev fallback JWT/encryption secrets. Set JWT_SECRET and TOKEN_ENCRYPTION_KEY in .env for production.',
    );
  }

  await initDb();
  if (env.AUTO_SEED_DEMO) {
    await seedDemoData();
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`BusinessLens API listening on http://localhost:${env.PORT}`);
    logger.info(
      `Daraz mode: ${env.HAS_LIVE_DARAZ_CREDENTIALS ? 'LIVE Open Platform OAuth' : 'SANDBOX DEMO'}`,
    );
  });

  const shutdown = async (signal) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error('Failed to start BusinessLens API:', { message: err.message, stack: err.stack });
  process.exit(1);
});
