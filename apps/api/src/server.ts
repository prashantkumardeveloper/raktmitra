import { createServer } from 'node:http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createRepository } from './db/index.js';
import { SocketIORealtimeBus } from './socket/socketServer.js';
import { createApp } from './appFactory.js';

async function bootstrap() {
  const repo = await createRepository();
  const httpServer = createServer();
  const realtime = new SocketIORealtimeBus(httpServer);

  const { app, waves } = createApp({ repo, realtime });
  httpServer.on('request', app);

  httpServer.listen(env.PORT, () => {
    logger.info(`RaktMitra API listening on port ${env.PORT}`, {
      env: env.NODE_ENV,
      storage: env.STORAGE_DRIVER,
    });
  });

  const shutdown = async () => {
    logger.info('Shutting down RaktMitra API...');
    await waves.close();
    await realtime.close();
    httpServer.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  logger.error('Failed to start RaktMitra API', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
