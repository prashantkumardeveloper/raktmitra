import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { createRepository } from './db/index.js';
import { NotificationService } from './modules/notifications/notificationService.js';
import { NoopRealtimeBus } from './socket/socketServer.js';
import { WaveOrchestrator } from './queue/waveScheduler.js';

async function startWorker() {
  const repo = await createRepository();
  const realtime = new NoopRealtimeBus();
  const notifications = new NotificationService(repo, realtime);
  const waves = new WaveOrchestrator(repo, notifications, realtime);

  logger.info('RaktMitra background wave worker running', {
    redisConfigured: Boolean(env.effectiveRedisUrl),
  });

  const shutdown = async () => {
    logger.info('Shutting down RaktMitra worker...');
    await waves.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startWorker().catch((err) => {
  logger.error('Failed to start RaktMitra worker', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
