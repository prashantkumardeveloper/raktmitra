import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import type { IRaktMitraRepository } from './db/repository.js';
import {
  errorHandler,
  globalRateLimiter,
  sanitizeBodyMiddleware,
} from './middleware/security.js';
import { createAuthRouter } from './modules/auth/authRoutes.js';
import { createDonorRouter } from './modules/donors/donorRoutes.js';
import { createRequestRouter } from './modules/requests/requestRoutes.js';
import { createAdminRouter, createHospitalRouter } from './modules/admin/adminRoutes.js';
import { createPublicAndSupportRouter } from './modules/public/publicRoutes.js';
import { NotificationService } from './modules/notifications/notificationService.js';
import { WaveOrchestrator, type WaveSchedulerConfig } from './queue/waveScheduler.js';
import type { RealtimeBus } from './socket/socketServer.js';

export interface AppContext {
  app: Express;
  repo: IRaktMitraRepository;
  notifications: NotificationService;
  waves: WaveOrchestrator;
}

export function createApp(options: {
  repo: IRaktMitraRepository;
  realtime: RealtimeBus;
  waveConfig?: WaveSchedulerConfig;
}): AppContext {
  const app = express();
  const notifications = new NotificationService(options.repo, options.realtime);
  const waves = new WaveOrchestrator(
    options.repo,
    notifications,
    options.realtime,
    options.waveConfig,
  );

  app.set('trust proxy', 1);
  const helmetMiddleware =
    typeof helmet === 'function'
      ? helmet
      : (helmet as unknown as { default: () => express.RequestHandler }).default;
  app.use(helmetMiddleware());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.corsOriginList.includes(origin.replace(/\/+$/, ''))) {
          callback(null, true);
        } else {
          callback(new Error('Origin not allowed by CORS'));
        }
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '512kb' }));
  app.use(sanitizeBodyMiddleware);
  app.use(globalRateLimiter);

  app.get('/', (_req, res) => {
    res.json({
      service: 'raktmitra-api',
      status: 'ok',
      health: '/health',
      stats: '/api/public/stats',
    });
  });

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'raktmitra-api',
      timestamp: new Date().toISOString(),
      providers: notifications.getProviderCapabilities(),
      queueMode: env.effectiveRedisUrl ? 'bullmq-redis' : 'db-sweep+in-process',
    });
  });

  app.get('/api/internal/process-waves', async (req, res, next) => {
    try {
      const secret = env.CRON_SECRET;
      if (secret && req.headers.authorization !== `Bearer ${secret}`) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Unauthorized' } });
        return;
      }
      const result = await waves.processDueWaves();
      res.json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/auth', createAuthRouter(options.repo));
  app.use('/api/donors', createDonorRouter(options.repo, options.realtime));
  app.use('/api/requests', createRequestRouter(options.repo, waves, options.realtime));
  app.use('/api/hospitals', createHospitalRouter(options.repo));
  app.use('/api/admin', createAdminRouter(options.repo));
  app.use('/api', createPublicAndSupportRouter(options.repo, notifications));

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint not found' } });
  });

  app.use(errorHandler);

  return { app, repo: options.repo, notifications, waves };
}
