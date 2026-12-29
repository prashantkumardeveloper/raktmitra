import { Queue, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import {
  RuleBasedDonorRanker,
  formatBloodGroup,
  getCompatibleDonorGroups,
} from '@raktmitra/shared';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { IRaktMitraRepository } from '../db/repository.js';
import type { NotificationService } from '../modules/notifications/notificationService.js';
import type { RealtimeBus } from '../socket/socketServer.js';

export type WaveJobType = 'WAVE_2' | 'ESCALATE' | 'EXPIRE';

export interface WaveJobData {
  requestId: string;
  jobType: WaveJobType;
}

export interface WaveSchedulerConfig {
  wave1WaitMs: number;
  wave2WaitMs: number;
  requestExpiryMs: number;
  wave1RadiusKm: number;
  wave2RadiusKm: number;
  escalationRadiusKm: number;
}

export const defaultWaveConfig: WaveSchedulerConfig = {
  wave1WaitMs: env.WAVE1_WAIT_MS,
  wave2WaitMs: env.WAVE2_WAIT_MS,
  requestExpiryMs: env.REQUEST_EXPIRY_MS,
  wave1RadiusKm: env.WAVE1_RADIUS_KM,
  wave2RadiusKm: env.WAVE2_RADIUS_KM,
  escalationRadiusKm: env.ESCALATION_RADIUS_KM,
};

export interface IWaveJobBackend {
  schedule(data: WaveJobData, delayMs: number): Promise<void>;
  cancelAllForRequest(requestId: string): Promise<void>;
  close(): Promise<void>;
}

export class InProcessTimerWaveBackend implements IWaveJobBackend {
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(private readonly handler: (data: WaveJobData) => Promise<void>) {}

  async schedule(data: WaveJobData, delayMs: number): Promise<void> {
    const key = `${data.requestId}:${data.jobType}`;
    const existing = this.timers.get(key);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      this.timers.delete(key);
      void this.handler(data);
    }, delayMs);

    this.timers.set(key, timer);
  }

  async cancelAllForRequest(requestId: string): Promise<void> {
    for (const [key, timer] of this.timers.entries()) {
      if (key.startsWith(`${requestId}:`)) {
        clearTimeout(timer);
        this.timers.delete(key);
      }
    }
  }

  async close(): Promise<void> {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }
}

export class BullMQWaveBackend implements IWaveJobBackend {
  private readonly connection: Redis;
  private readonly queue: Queue<WaveJobData>;
  private readonly worker: Worker<WaveJobData>;

  constructor(
    redisUrl: string,
    private readonly handler: (data: WaveJobData) => Promise<void>,
  ) {
    const isTls = redisUrl.startsWith('rediss://');
    this.connection = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      ...(isTls ? { tls: { rejectUnauthorized: false } } : {}),
    });
    this.connection.on('error', (err) => {
      logger.warn('Redis connection error in BullMQ backend', { error: err.message });
    });
    this.queue = new Queue<WaveJobData>('raktmitra-notification-waves', {
      connection: this.connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 200,
        removeOnFail: 500,
      },
    });

    this.worker = new Worker<WaveJobData>(
      'raktmitra-notification-waves',
      async (job: Job<WaveJobData>) => {
        await this.handler(job.data);
      },
      { connection: this.connection },
    );

    this.worker.on('failed', (job, err) => {
      logger.error('BullMQ wave job failed', {
        jobId: job?.id,
        error: err.message,
      });
    });
  }

  async schedule(data: WaveJobData, delayMs: number): Promise<void> {
    const jobId = `${data.requestId}:${data.jobType}`;
    await this.queue.add(data.jobType, data, { jobId, delay: delayMs });
  }

  async cancelAllForRequest(requestId: string): Promise<void> {
    const types: WaveJobType[] = ['WAVE_2', 'ESCALATE', 'EXPIRE'];
    for (const t of types) {
      const job = await this.queue.getJob(`${requestId}:${t}`);
      if (job) {
        try {
          await job.remove();
        } catch {
          // Job might already be active or completed
        }
      }
    }
  }

  async close(): Promise<void> {
    await this.worker.close();
    await this.queue.close();
    await this.connection.quit();
  }
}

export class WaveOrchestrator {
  private readonly ranker = new RuleBasedDonorRanker();
  private backend: IWaveJobBackend;

  constructor(
    private readonly repo: IRaktMitraRepository,
    private readonly notifications: NotificationService,
    private readonly realtime: RealtimeBus,
    private readonly config: WaveSchedulerConfig = defaultWaveConfig,
    customBackend?: IWaveJobBackend,
  ) {
    if (customBackend) {
      this.backend = customBackend;
    } else if (env.effectiveRedisUrl && env.NODE_ENV !== 'test') {
      try {
        this.backend = new BullMQWaveBackend(env.effectiveRedisUrl, (job) =>
          this.handleWaveJob(job),
        );
        logger.info('BullMQ wave scheduler connected to Redis');
      } catch (err) {
        logger.warn('Redis unavailable for BullMQ; falling back to in-process timer backend', {
          error: err instanceof Error ? err.message : String(err),
        });
        this.backend = new InProcessTimerWaveBackend((job) => this.handleWaveJob(job));
      }
    } else {
      this.backend = new InProcessTimerWaveBackend((job) => this.handleWaveJob(job));
    }
  }

  /**
   * Database-backed idempotent sweep for serverless environments (e.g. Vercel Cron/Schedules)
   * ensuring wave escalations & expirations run reliably even if instances scale to zero.
   */
  async processDueWaves(): Promise<{ processed: number }> {
    const active = await this.repo.listBloodRequests({
      status: ['OPEN', 'WAVE_1', 'WAVE_2', 'ESCALATED', 'MATCHED'],
    });
    const now = Date.now();
    let processed = 0;

    for (const req of active) {
      const ageMs = now - req.createdAt.getTime();
      if (now >= req.expiresAt.getTime()) {
        await this.handleWaveJob({ requestId: req.id, jobType: 'EXPIRE' });
        processed += 1;
      } else if (req.currentWave < 3 && ageMs >= this.config.wave1WaitMs + this.config.wave2WaitMs) {
        await this.handleWaveJob({ requestId: req.id, jobType: 'ESCALATE' });
        processed += 1;
      } else if (req.currentWave < 2 && ageMs >= this.config.wave1WaitMs) {
        await this.handleWaveJob({ requestId: req.id, jobType: 'WAVE_2' });
        processed += 1;
      }
    }
    return { processed };
  }

  async startRequestWaves(requestId: string): Promise<{ notifiedCount: number }> {
    const result = await this.dispatchWave(requestId, 1, this.config.wave1RadiusKm);

    await Promise.all([
      this.backend.schedule({ requestId, jobType: 'WAVE_2' }, this.config.wave1WaitMs),
      this.backend.schedule(
        { requestId, jobType: 'ESCALATE' },
        this.config.wave1WaitMs + this.config.wave2WaitMs,
      ),
      this.backend.schedule({ requestId, jobType: 'EXPIRE' }, this.config.requestExpiryMs),
    ]);

    return result;
  }

  async cancelRequestWaves(requestId: string): Promise<void> {
    await this.backend.cancelAllForRequest(requestId);
  }

  async handleWaveJob(job: WaveJobData): Promise<void> {
    const req = await this.repo.findBloodRequestById(job.requestId);
    if (!req) return;
    if (['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(req.status)) {
      return;
    }

    const matches = await this.repo.listMatchesForRequest(req.id);
    const committedUnits = matches.filter(
      (m) => m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY' || m.status === 'COMPLETED',
    ).length;

    if (job.jobType === 'EXPIRE') {
      await this.repo.updateBloodRequestState(req.id, { status: 'EXPIRED' });
      for (const m of matches) {
        if (m.status === 'NOTIFIED') {
          await this.repo.updateDonorMatchStatus(m.id, { status: 'EXPIRED' });
        }
      }
      this.realtime.emitToRequest(req.id, 'request:expired', { requestId: req.id });
      this.realtime.emitToUser(req.requesterId, 'request:expired', { requestId: req.id });
      return;
    }

    // Stop escalating if enough donors already accepted
    if (committedUnits >= req.unitsRequired) {
      return;
    }

    if (job.jobType === 'WAVE_2') {
      await this.repo.updateBloodRequestState(req.id, {
        status: 'WAVE_2',
        currentWave: 2,
        searchRadiusKm: this.config.wave2RadiusKm,
      });
      const res = await this.dispatchWave(req.id, 2, this.config.wave2RadiusKm);
      this.realtime.emitToRequest(req.id, 'request:escalated', {
        requestId: req.id,
        wave: 2,
        radiusKm: this.config.wave2RadiusKm,
        newlyNotified: res.notifiedCount,
      });
      this.realtime.emitToUser(req.requesterId, 'request:escalated', {
        requestId: req.id,
        wave: 2,
        radiusKm: this.config.wave2RadiusKm,
        newlyNotified: res.notifiedCount,
      });
      return;
    }

    if (job.jobType === 'ESCALATE') {
      await this.repo.updateBloodRequestState(req.id, {
        status: 'ESCALATED',
        currentWave: 3,
        searchRadiusKm: this.config.escalationRadiusKm,
      });
      const res = await this.dispatchWave(req.id, 3, this.config.escalationRadiusKm);
      this.realtime.emitToRequest(req.id, 'request:escalated', {
        requestId: req.id,
        wave: 3,
        radiusKm: this.config.escalationRadiusKm,
        newlyNotified: res.notifiedCount,
        finalEscalation: true,
      });
      this.realtime.emitToUser(req.requesterId, 'request:escalated', {
        requestId: req.id,
        wave: 3,
        radiusKm: this.config.escalationRadiusKm,
        newlyNotified: res.notifiedCount,
        finalEscalation: true,
      });
    }
  }

  async dispatchWave(
    requestId: string,
    waveNumber: number,
    radiusKm: number,
  ): Promise<{ notifiedCount: number }> {
    const req = await this.repo.findBloodRequestById(requestId);
    if (!req) return { notifiedCount: 0 };

    const existingMatches = await this.repo.listMatchesForRequest(requestId);
    const alreadyNotifiedIds = existingMatches.map((m) => m.donorProfileId);
    const compatibleGroups = [...getCompatibleDonorGroups(req.bloodGroup, req.component)];

    const nearby = await this.repo.findEligibleNearbyDonors({
      compatibleGroups,
      latitude: req.latitude,
      longitude: req.longitude,
      radiusKm,
      excludeDonorProfileIds: alreadyNotifiedIds,
    });

    const currentHour = new Date().getHours();
    const ranked = nearby
      .map((candidate) => {
        const result = this.ranker.scoreWithBreakdown({
          donorId: candidate.donorProfile.id,
          distanceKm: candidate.distanceKm,
          isAvailable: candidate.donorProfile.isAvailable,
          isExactBloodMatch: candidate.donorProfile.bloodGroup === req.bloodGroup,
          historicalResponseRate: candidate.donorProfile.historicalResponseRate,
          recentDeclinesCount: 0,
          hourOfDay: currentHour,
        });
        return { candidate, ranked: result };
      })
      .sort((a, b) => b.ranked.score - a.ranked.score)
      .slice(0, waveNumber === 1 ? 15 : 30);

    let notifiedCount = 0;
    const bloodLabel = formatBloodGroup(req.bloodGroup);

    for (const item of ranked) {
      const { candidate, ranked: scoreInfo } = item;
      await this.repo.upsertDonorMatch({
        requestId: req.id,
        donorProfileId: candidate.donorProfile.id,
        waveNumber,
        distanceKm: candidate.distanceKm,
        rankingScore: scoreInfo.score,
        rankingModel: scoreInfo.modelName,
      });

      await this.notifications.notifyUser({
        userId: candidate.user.id,
        email: candidate.user.email,
        phone: candidate.user.phone,
        pushSubscriptionJson: candidate.donorProfile.pushSubscriptionJson,
        requestId: req.id,
        waveNumber,
        title: `${req.urgency} ${bloodLabel} Blood Needed (~${candidate.distanceKm} km)`,
        body: `${req.hospitalName}, ${req.city} requires ${req.unitsRequired} unit(s) of ${bloodLabel} (${req.component}). Open RaktMitra to respond.`,
        channels: ['IN_APP', 'EMAIL', 'SMS', 'PUSH'],
      });

      notifiedCount += 1;
    }

    return { notifiedCount };
  }

  async close(): Promise<void> {
    await this.backend.close();
  }
}
