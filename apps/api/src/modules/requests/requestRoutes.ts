import { createHash } from 'node:crypto';
import { Router } from 'express';
import {
  createBloodRequestSchema,
  evaluateDonorEligibility,
} from '@raktmitra/shared';
import { z } from 'zod';
import { env } from '../../config/env.js';
import type { IRaktMitraRepository } from '../../db/repository.js';
import {
  AppError,
  requestCreationLimiter,
  requireAuth,
  validateBody,
} from '../../middleware/security.js';
import type { WaveOrchestrator } from '../../queue/waveScheduler.js';
import type { RealtimeBus } from '../../socket/socketServer.js';

function maskPhone(phone: string): string {
  if (phone.length <= 4) return '••••';
  return `${phone.slice(0, 3)}••••••${phone.slice(-3)}`;
}

function buildDuplicateFingerprint(
  requesterId: string,
  bloodGroup: string,
  city: string,
  hospitalName: string,
): string {
  const normalized = `${requesterId}|${bloodGroup}|${city.trim().toLowerCase()}|${hospitalName.trim().toLowerCase()}`;
  return createHash('sha256').update(normalized).digest('hex');
}

export function createRequestRouter(
  repo: IRaktMitraRepository,
  waves: WaveOrchestrator,
  realtime: RealtimeBus,
): Router {
  const router = Router();

  // Public sanitized active emergencies feed (no patient full name or attendant phone)
  router.get('/public/active', async (_req, res, next) => {
    try {
      const list = await repo.listBloodRequests({
        status: ['OPEN', 'WAVE_1', 'WAVE_2', 'ESCALATED', 'MATCHED'],
      });
      res.json({
        requests: list.slice(0, 20).map((r) => ({
          id: r.id,
          bloodGroup: r.bloodGroup,
          component: r.component,
          unitsRequired: r.unitsRequired,
          hospitalName: r.hospitalName,
          city: r.city,
          urgency: r.urgency,
          hospitalVerified: r.hospitalVerified,
          status: r.status,
          currentWave: r.currentWave,
          searchRadiusKm: r.searchRadiusKm,
          requiredDate: r.requiredDate,
          createdAt: r.createdAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    '/',
    requireAuth,
    requestCreationLimiter,
    validateBody(createBloodRequestSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createBloodRequestSchema>;
        const user = await repo.findUserById(req.auth!.userId);
        if (!user || user.isBlocked) {
          throw new AppError(403, 'Account is not permitted to create requests', 'FORBIDDEN');
        }

        const fingerprint = buildDuplicateFingerprint(
          user.id,
          body.bloodGroup,
          body.city,
          body.hospitalName,
        );
        const duplicate = await repo.findRecentDuplicateRequest(fingerprint, 30);
        if (duplicate) {
          throw new AppError(
            409,
            'An active blood request for the same group and hospital was recently submitted.',
            'DUPLICATE_REQUEST',
          );
        }

        let hospitalId: string | null = body.hospitalId ?? null;
        let hospitalVerified = false;

        if (user.role === 'HOSPITAL') {
          const ownHospital = await repo.findHospitalByUserId(user.id);
          if (ownHospital) {
            hospitalId = ownHospital.id;
            hospitalVerified = ownHospital.verificationStatus === 'VERIFIED';
          }
        } else if (hospitalId) {
          const linked = await repo.findHospitalById(hospitalId);
          if (linked && linked.verificationStatus === 'VERIFIED') {
            hospitalVerified = true;
          }
        }

        const created = await repo.createBloodRequest({
          requesterId: user.id,
          hospitalId,
          patientName: body.patientName,
          bloodGroup: body.bloodGroup,
          component: body.component,
          unitsRequired: body.unitsRequired,
          hospitalName: body.hospitalName,
          hospitalAddress: body.hospitalAddress,
          city: body.city,
          latitude: body.latitude,
          longitude: body.longitude,
          requiredDate: new Date(body.requiredDate),
          urgency: body.urgency,
          attendantName: body.attendantName,
          attendantPhone: body.attendantPhone,
          notes: body.notes,
          hospitalVerified,
          duplicateFingerprint: fingerprint,
          expiresAt: new Date(Date.now() + env.REQUEST_EXPIRY_MS),
          searchRadiusKm: env.WAVE1_RADIUS_KM,
        });

        const waveResult = await waves.startRequestWaves(created.id);

        realtime.emitGlobal('request:created', {
          requestId: created.id,
          bloodGroup: created.bloodGroup,
          city: created.city,
          urgency: created.urgency,
          hospitalVerified: created.hospitalVerified,
        });

        await repo.createAuditLog({
          actorUserId: user.id,
          action: 'BLOOD_REQUEST_CREATED',
          entityType: 'BloodRequest',
          entityId: created.id,
          metadata: {
            bloodGroup: created.bloodGroup,
            city: created.city,
            wave1NotifiedCount: waveResult.notifiedCount,
          },
          ipAddress: req.ip,
        });

        res.status(201).json({
          request: created,
          wave1NotifiedCount: waveResult.notifiedCount,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/my', requireAuth, async (req, res, next) => {
    try {
      let requests;
      if (req.auth!.role === 'HOSPITAL') {
        const hospital = await repo.findHospitalByUserId(req.auth!.userId);
        const byHospital = hospital ? await repo.listBloodRequests({ hospitalId: hospital.id }) : [];
        const byRequester = await repo.listBloodRequests({ requesterId: req.auth!.userId });
        const mergedMap = new Map([...byHospital, ...byRequester].map((r) => [r.id, r]));
        requests = Array.from(mergedMap.values());
      } else {
        requests = await repo.listBloodRequests({ requesterId: req.auth!.userId });
      }

      const enriched = await Promise.all(
        requests.map(async (r) => {
          const matches = await repo.listMatchesForRequest(r.id);
          return {
            ...r,
            matches: matches.map((m) => {
              const canRevealPhone =
                m.contactRevealed &&
                (m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY' || m.status === 'COMPLETED');
              return {
                id: m.id,
                donorProfileId: m.donorProfileId,
                waveNumber: m.waveNumber,
                distanceKm: m.distanceKm,
                rankingScore: m.rankingScore,
                status: m.status,
                contactRevealed: m.contactRevealed,
                notifiedAt: m.notifiedAt,
                respondedAt: m.respondedAt,
                onTheWayAt: m.onTheWayAt,
                donor: {
                  id: m.donorProfile.id,
                  displayName: canRevealPhone
                    ? m.donorProfile.user.fullName
                    : `${m.donorProfile.user.fullName.split(' ')[0]} (Protected)`,
                  bloodGroup: m.donorProfile.bloodGroup,
                  areaLabel: m.donorProfile.areaLabel,
                  city: m.donorProfile.city,
                  phone: canRevealPhone
                    ? m.donorProfile.user.phone
                    : maskPhone(m.donorProfile.user.phone),
                  phoneMasked: !canRevealPhone,
                },
              };
            }),
          };
        }),
      );

      res.json({ requests: enriched });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', requireAuth, async (req, res, next) => {
    try {
      const request = await repo.findBloodRequestById(String(req.params.id));
      if (!request) throw new AppError(404, 'Blood request not found', 'NOT_FOUND');

      const isOwner = request.requesterId === req.auth!.userId;
      const isAdmin = req.auth!.role === 'ADMIN';
      let isHospital = false;
      if (req.auth!.role === 'HOSPITAL' && request.hospitalId) {
        const h = await repo.findHospitalByUserId(req.auth!.userId);
        isHospital = h?.id === request.hospitalId;
      }

      if (!isOwner && !isAdmin && !isHospital) {
        throw new AppError(403, 'Not authorized to inspect this request', 'FORBIDDEN');
      }

      const matches = await repo.listMatchesForRequest(request.id);
      res.json({
        request,
        matches: matches.map((m) => {
          const canRevealPhone =
            m.contactRevealed &&
            (m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY' || m.status === 'COMPLETED');
          return {
            id: m.id,
            status: m.status,
            distanceKm: m.distanceKm,
            waveNumber: m.waveNumber,
            rankingScore: m.rankingScore,
            donor: {
              id: m.donorProfile.id,
              displayName: canRevealPhone
                ? m.donorProfile.user.fullName
                : `${m.donorProfile.user.fullName.split(' ')[0]} (Protected)`,
              bloodGroup: m.donorProfile.bloodGroup,
              areaLabel: m.donorProfile.areaLabel,
              phone: canRevealPhone
                ? m.donorProfile.user.phone
                : maskPhone(m.donorProfile.user.phone),
              phoneMasked: !canRevealPhone,
            },
          };
        }),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/cancel', requireAuth, async (req, res, next) => {
    try {
      const request = await repo.findBloodRequestById(String(req.params.id));
      if (!request) throw new AppError(404, 'Blood request not found', 'NOT_FOUND');
      if (request.requesterId !== req.auth!.userId && req.auth!.role !== 'ADMIN') {
        throw new AppError(403, 'Only requester or admin can cancel', 'FORBIDDEN');
      }
      if (['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(request.status)) {
        throw new AppError(400, `Request is already ${request.status}`, 'INVALID_STATE');
      }

      const updated = await repo.updateBloodRequestState(request.id, { status: 'CANCELLED' });
      await waves.cancelRequestWaves(request.id);

      realtime.emitToRequest(request.id, 'request:cancelled', { requestId: request.id });
      realtime.emitGlobal('request:cancelled', { requestId: request.id });

      await repo.createAuditLog({
        actorUserId: req.auth!.userId,
        action: 'BLOOD_REQUEST_CANCELLED',
        entityType: 'BloodRequest',
        entityId: request.id,
        ipAddress: req.ip,
      });

      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  });

  router.post('/:id/complete', requireAuth, async (req, res, next) => {
    try {
      const request = await repo.findBloodRequestById(String(req.params.id));
      if (!request) throw new AppError(404, 'Blood request not found', 'NOT_FOUND');

      let isAssignedHospital = false;
      if (req.auth!.role === 'HOSPITAL' && request.hospitalId) {
        const h = await repo.findHospitalByUserId(req.auth!.userId);
        isAssignedHospital = h?.id === request.hospitalId;
      }

      if (
        request.requesterId !== req.auth!.userId &&
        req.auth!.role !== 'ADMIN' &&
        !isAssignedHospital
      ) {
        throw new AppError(403, 'Not authorized to complete this request', 'FORBIDDEN');
      }

      const updated = await repo.updateBloodRequestState(request.id, { status: 'COMPLETED' });
      await waves.cancelRequestWaves(request.id);

      const matches = await repo.listMatchesForRequest(request.id);
      const activeRule = await repo.getActiveEligibilityRule();
      const now = new Date();

      for (const m of matches) {
        if (m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY') {
          await repo.updateDonorMatchStatus(m.id, { status: 'COMPLETED' });
          await repo.createDonation({
            donorProfileId: m.donorProfileId,
            requestId: request.id,
            bloodGroup: m.donorProfile.bloodGroup,
            unitsDonated: 1,
            hospitalName: request.hospitalName,
            eligibilityRuleVer: activeRule?.version ?? null,
            verifiedByHospital: request.hospitalVerified,
          });

          const nextEval = evaluateDonorEligibility(
            {
              dateOfBirth: m.donorProfile.dateOfBirth,
              lastDonationDate: now,
              medicalInfoVerified: m.donorProfile.medicalInfoVerified,
              referenceDate: now,
            },
            activeRule
              ? {
                  id: activeRule.id,
                  version: activeRule.version,
                  name: activeRule.name,
                  minAgeYears: activeRule.minAgeYears,
                  maxAgeYears: activeRule.maxAgeYears,
                  minDonationIntervalDays: activeRule.minDonationIntervalDays,
                  isActive: activeRule.isActive,
                  approvedByMedicalAdvisor: activeRule.approvedByMedicalAdvisor,
                  effectiveFrom: activeRule.effectiveFrom.toISOString(),
                }
              : null,
          );

          await repo.updateDonorProfile(m.donorProfile.userId, {
            lastDonationDate: now,
            totalDonationsCount: m.donorProfile.totalDonationsCount + 1,
            eligibilityStatus: nextEval.status,
            eligibilityRuleVersion: nextEval.ruleVersion,
            eligibilityEvaluatedAt: now,
          });
        }
      }

      realtime.emitToRequest(request.id, 'request:completed', { requestId: request.id });
      realtime.emitGlobal('request:completed', { requestId: request.id });

      await repo.createAuditLog({
        actorUserId: req.auth!.userId,
        action: 'BLOOD_REQUEST_COMPLETED',
        entityType: 'BloodRequest',
        entityId: request.id,
        ipAddress: req.ip,
      });

      res.json({ request: updated });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
