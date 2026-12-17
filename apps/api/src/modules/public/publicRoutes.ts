import { Router } from 'express';
import { createReportSchema, supportFeedbackSchema } from '@raktmitra/shared';
import { z } from 'zod';
import type { IRaktMitraRepository } from '../../db/repository.js';
import { requireAuth, validateBody } from '../../middleware/security.js';
import type { NotificationService } from '../notifications/notificationService.js';

export function createPublicAndSupportRouter(
  repo: IRaktMitraRepository,
  notifications: NotificationService,
): Router {
  const router = Router();

  router.get('/public/stats', async (_req, res, next) => {
    try {
      const stats = await repo.getPlatformStats();
      res.json({
        stats,
        providers: notifications.getProviderCapabilities(),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/public/support', validateBody(supportFeedbackSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof supportFeedbackSchema>;
      const ticket = await repo.createSupportTicket(body);
      res.status(201).json({
        ticketId: ticket.id,
        message: 'Thank you. Your feedback has been recorded for review.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reports', requireAuth, validateBody(createReportSchema), async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof createReportSchema>;
      const report = await repo.createReport({
        reporterId: req.auth!.userId,
        targetUserId: body.targetUserId,
        requestId: body.requestId,
        category: body.category,
        description: body.description,
      });

      await repo.createAuditLog({
        actorUserId: req.auth!.userId,
        action: 'ABUSE_REPORT_SUBMITTED',
        entityType: 'Report',
        entityId: report.id,
        metadata: { category: body.category },
        ipAddress: req.ip,
      });

      res.status(201).json({ report });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
