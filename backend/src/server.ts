import { createApp } from './app.js';
import { getEnv, maskDatabaseUrl } from './config/env.js';
import { disconnectPrisma } from './database/prisma.js';
import { logger } from './lib/logger.js';

const env = getEnv();
const app = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(
    {
      host: env.HOST,
      port: env.PORT,
      nodeEnv: env.NODE_ENV,
      databaseConfigured: Boolean(env.DATABASE_URL),
      databaseTarget: maskDatabaseUrl(env.DATABASE_URL),
    },
    'SalonSys SaaS Platform Backend listening (Step 1 Infrastructure Mode)'
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Shutdown signal received. Closing HTTP server...');
  server.close(async () => {
    await disconnectPrisma();
    logger.info('HTTP server closed cleanly.');
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
