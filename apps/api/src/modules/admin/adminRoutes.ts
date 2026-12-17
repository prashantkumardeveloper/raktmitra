import { Router } from 'express';
import { z } from 'zod';
import {
  eligibilityRuleSchema,
} from '@raktmitra/shared';
import { evaluateDonorEligibility } from '@raktmitra/shared';
import type { IRaktMitraRepository } from '../../db/repository.js';
import {
  AppError,
  requireAuth,
  requireRole,
  validateBody,
} from '../../middleware/security.js';

const verifyHospitalSchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED', 'SUSPENDED', 'PENDING']),
});

const blockUserSchema = z.object({
  isBlocked: z.boolean(),
  reason: z.string().trim().max(240).nullable().optional(),
});

const reportActionSchema = z.object({
  status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']),
  adminNotes: z.string().trim().max(500).optional(),
});

export function createHospitalRouter(repo: IRaktMitraRepository): Router {
  const router = Router();

  router.get('/verified', async (_req, res, next) => {
    try {
      const hospitals = await repo.listHospitals();
      res.json({
        hospitals: hospitals
          .filter((h) => h.verificationStatus === 'VERIFIED')
          .map((h) => ({
            id: h.id,
            hospitalName: h.hospitalName,
            address: h.address,
            city: h.city,
            latitude: h.latitude,
            longitude: h.longitude,
            verificationStatus: h.verificationStatus,
          })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, requireRole('HOSPITAL'), async (req, res, next) => {
    try {
      const hospital = await repo.findHospitalByUserId(req.auth!.userId);
      if (!hospital) throw new AppError(404, 'Hospital profile not found', 'NOT_FOUND');

      const requests = await repo.listBloodRequests({ hospitalId: hospital.id });
      const enriched = await Promise.all(
        requests.map(async (r) => {
          const matches = await repo.listMatchesForRequest(r.id);
          return {
            ...r,
            matchesCount: matches.length,
            acceptedCount: matches.filter(
              (m) => m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY' || m.status === 'COMPLETED',
            ).length,
            matches: matches.map((m) => ({
              id: m.id,
              status: m.status,
              distanceKm: m.distanceKm,
              waveNumber: m.waveNumber,
              donorName:
                m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY'
                  ? m.donorProfile.user.fullName
                  : 'Protected until accepted',
              donorPhone:
                m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY'
                  ? m.donorProfile.user.phone
                  : null,
              bloodGroup: m.donorProfile.bloodGroup,
            })),
          };
        }),
      );

      res.json({ hospital, requests: enriched });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export function createAdminRouter(repo: IRaktMitraRepository): Router {
  const router = Router();
  router.use(requireAuth, requireRole('ADMIN'));

  router.get('/overview', async (_req, res, next) => {
    try {
      const [stats, hospitals, donors, requests, reports, rules, auditLogs] = await Promise.all([
        repo.getPlatformStats(),
        repo.listHospitals(),
        repo.listAllDonorProfiles(),
        repo.listBloodRequests(),
        repo.listReports(),
        repo.listEligibilityRules(),
        repo.listAuditLogs(80),
      ]);

      res.json({
        stats,
        hospitals: hospitals.map((h) => ({
          ...h,
          user: { id: h.user.id, email: h.user.email, fullName: h.user.fullName, isBlocked: h.user.isBlocked },
        })),
        donors: donors.map((d) => ({
          id: d.id,
          userId: d.userId,
          fullName: d.user.fullName,
          email: d.user.email,
          bloodGroup: d.bloodGroup,
          city: d.city,
          areaLabel: d.areaLabel,
          isAvailable: d.isAvailable,
          eligibilityStatus: d.eligibilityStatus,
          eligibilityRuleVersion: d.eligibilityRuleVersion,
          isBlocked: d.user.isBlocked,
          totalDonationsCount: d.totalDonationsCount,
        })),
        requests,
        reports,
        eligibilityRules: rules,
        auditLogs,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/hospitals/:id/verify',
    validateBody(verifyHospitalSchema),
    async (req, res, next) => {
      try {
        const hospitalId = String(req.params.id);
        const { status } = req.body as z.infer<typeof verifyHospitalSchema>;
        const updated = await repo.verifyHospital(hospitalId, status, req.auth!.userId);
        await repo.createAuditLog({
          actorUserId: req.auth!.userId,
          action: `HOSPITAL_VERIFICATION_${status}`,
          entityType: 'Hospital',
          entityId: updated.id,
          ipAddress: req.ip,
        });
        res.json({ hospital: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch('/users/:id/block', validateBody(blockUserSchema), async (req, res, next) => {
    try {
      const userId = String(req.params.id);
      const { isBlocked, reason } = req.body as z.infer<typeof blockUserSchema>;
      if (userId === req.auth!.userId) {
        throw new AppError(400, 'Admin cannot block own account', 'INVALID_ACTION');
      }
      const updated = await repo.updateUserBlockStatus(userId, isBlocked, reason ?? null);
      await repo.createAuditLog({
        actorUserId: req.auth!.userId,
        action: isBlocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED',
        entityType: 'User',
        entityId: updated.id,
        metadata: { reason: reason ?? null },
        ipAddress: req.ip,
      });
      res.json({
        user: {
          id: updated.id,
          email: updated.email,
          isBlocked: updated.isBlocked,
          blockedReason: updated.blockedReason,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/eligibility-rules', async (_req, res, next) => {
    try {
      const rules = await repo.listEligibilityRules();
      res.json({ rules });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/eligibility-rules',
    validateBody(eligibilityRuleSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof eligibilityRuleSchema>;
        if (body.maxAgeYears <= body.minAgeYears) {
          throw new AppError(400, 'maxAgeYears must be greater than minAgeYears', 'INVALID_RULE');
        }
        const created = await repo.createEligibilityRule({
          ...body,
          createdByAdminId: req.auth!.userId,
        });

        // Re-evaluate all donors against new rule version if active
        if (created.isActive) {
          const allDonors = await repo.listAllDonorProfiles();
          const now = new Date();
          for (const d of allDonors) {
            const evalRes = evaluateDonorEligibility(
              {
                dateOfBirth: d.dateOfBirth,
                lastDonationDate: d.lastDonationDate,
                isFirstTimeDonorConfirmed: d.isFirstTimeDonorConfirmed,
                medicalInfoVerified: d.medicalInfoVerified,
                temporaryDeferralUntil: d.temporaryDeferralUntil,
                deferralReason: d.deferralReason,
                referenceDate: now,
              },
              {
                id: created.id,
                version: created.version,
                name: created.name,
                minAgeYears: created.minAgeYears,
                maxAgeYears: created.maxAgeYears,
                minDonationIntervalDays: created.minDonationIntervalDays,
                isActive: created.isActive,
                approvedByMedicalAdvisor: created.approvedByMedicalAdvisor,
                effectiveFrom: created.effectiveFrom.toISOString(),
              },
            );
            await repo.updateDonorProfile(d.userId, {
              eligibilityStatus: evalRes.status,
              eligibilityRuleVersion: evalRes.ruleVersion,
              eligibilityEvaluatedAt: now,
            });
          }
        }

        await repo.createAuditLog({
          actorUserId: req.auth!.userId,
          action: 'ELIGIBILITY_RULE_CREATED',
          entityType: 'EligibilityRule',
          entityId: created.id,
          metadata: {
            version: created.version,
            minAgeYears: created.minAgeYears,
            maxAgeYears: created.maxAgeYears,
            minDonationIntervalDays: created.minDonationIntervalDays,
            approvedByMedicalAdvisor: created.approvedByMedicalAdvisor,
          },
          ipAddress: req.ip,
        });

        res.status(201).json({ rule: created });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch('/reports/:id', validateBody(reportActionSchema), async (req, res, next) => {
    try {
      const reportId = String(req.params.id);
      const { status, adminNotes } = req.body as z.infer<typeof reportActionSchema>;
      const updated = await repo.updateReportStatus(reportId, status, adminNotes);
      await repo.createAuditLog({
        actorUserId: req.auth!.userId,
        action: `REPORT_${status}`,
        entityType: 'Report',
        entityId: updated.id,
        ipAddress: req.ip,
      });
      res.json({ report: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
