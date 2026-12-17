import { Router } from 'express';
import {
  donorResponseSchema,
  evaluateDonorEligibility,
  findBloodQuerySchema,
  getCompatibleDonorGroups,
  updateDonorProfileSchema,
} from '@raktmitra/shared';
import { z } from 'zod';
import type { IRaktMitraRepository } from '../../db/repository.js';
import {
  AppError,
  requireAuth,
  requireRole,
  validateBody,
  validateQuery,
} from '../../middleware/security.js';
import type { RealtimeBus } from '../../socket/socketServer.js';

function maskDisplayName(fullName: string): string {
  const cleaned = fullName.replace(/\([^)]*\)/g, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Donor';
  if (parts.length === 1) return parts[0]!;
  return `${parts[0]} ${parts[parts.length - 1]![0]}.`;
}

export function createDonorRouter(repo: IRaktMitraRepository, realtime: RealtimeBus): Router {
  const router = Router();

  // PUBLIC Find Blood endpoint - strict privacy: only coarse location & masked display name, NEVER phone/email/exact coords
  router.get('/search', validateQuery(findBloodQuerySchema), async (req, res, next) => {
    try {
      const q = (req as typeof req & { validatedQuery: z.infer<typeof findBloodQuerySchema> })
        .validatedQuery;

      const compatibleGroups = q.bloodGroup
        ? [...getCompatibleDonorGroups(q.bloodGroup, 'RBC')]
        : undefined;

      const candidates = await repo.searchPublicDonors({
        compatibleGroups,
        city: q.city,
        availableOnly: q.availableOnly,
        latitude: q.latitude,
        longitude: q.longitude,
        radiusKm: q.radiusKm,
      });

      const results = candidates.map(({ donorProfile, user, distanceKm }) => ({
        donorId: donorProfile.id,
        displayName: maskDisplayName(user.fullName),
        bloodGroup: donorProfile.bloodGroup,
        city: donorProfile.city,
        areaLabel: donorProfile.areaLabel,
        coarseLatitude: donorProfile.coarseLatitude,
        coarseLongitude: donorProfile.coarseLongitude,
        isAvailable: donorProfile.isAvailable,
        eligibilityStatus: donorProfile.eligibilityStatus,
        distanceKm,
      }));

      res.json({ count: results.length, donors: results });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, requireRole('DONOR'), async (req, res, next) => {
    try {
      const profile = await repo.findDonorProfileByUserId(req.auth!.userId);
      if (!profile) throw new AppError(404, 'Donor profile not found', 'NOT_FOUND');

      const [activeRule, matches, donations, notifications] = await Promise.all([
        repo.getActiveEligibilityRule(),
        repo.listMatchesForDonor(profile.id),
        repo.listDonationsForDonor(profile.id),
        repo.listNotificationsForUser(req.auth!.userId),
      ]);

      const eligibility = evaluateDonorEligibility(
        {
          dateOfBirth: profile.dateOfBirth,
          lastDonationDate: profile.lastDonationDate,
          isFirstTimeDonorConfirmed: profile.isFirstTimeDonorConfirmed,
          medicalInfoVerified: profile.medicalInfoVerified,
          temporaryDeferralUntil: profile.temporaryDeferralUntil,
          deferralReason: profile.deferralReason,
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

      res.json({
        profile: {
          ...profile,
          eligibilityStatus: eligibility.status,
          eligibilityRuleVersion: eligibility.ruleVersion,
        },
        eligibility,
        activeRule,
        matches: matches.map((m) => ({
          id: m.id,
          requestId: m.requestId,
          waveNumber: m.waveNumber,
          distanceKm: m.distanceKm,
          rankingScore: m.rankingScore,
          status: m.status,
          notifiedAt: m.notifiedAt,
          respondedAt: m.respondedAt,
          onTheWayAt: m.onTheWayAt,
          request: {
            id: m.request.id,
            bloodGroup: m.request.bloodGroup,
            component: m.request.component,
            unitsRequired: m.request.unitsRequired,
            hospitalName: m.request.hospitalName,
            hospitalAddress: m.request.hospitalAddress,
            city: m.request.city,
            urgency: m.request.urgency,
            hospitalVerified: m.request.hospitalVerified,
            status: m.request.status,
            requiredDate: m.request.requiredDate,
            attendantName:
              m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY'
                ? m.request.attendantName
                : 'Protected until accepted',
            attendantPhone:
              m.status === 'ACCEPTED' || m.status === 'ON_THE_WAY'
                ? m.request.attendantPhone
                : null,
          },
        })),
        donations,
        notifications,
        impact: {
          totalDonations: donations.length || profile.totalDonationsCount,
          livesImpactedEstimate: (donations.length || profile.totalDonationsCount) * 3,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/me',
    requireAuth,
    requireRole('DONOR'),
    validateBody(updateDonorProfileSchema),
    async (req, res, next) => {
      try {
        const patch = req.body as z.infer<typeof updateDonorProfileSchema>;
        const existing = await repo.findDonorProfileByUserId(req.auth!.userId);
        if (!existing) throw new AppError(404, 'Donor profile not found', 'NOT_FOUND');

        const activeRule = await repo.getActiveEligibilityRule();
        const nextLastDonation =
          patch.lastDonationDate !== undefined
            ? patch.lastDonationDate
              ? new Date(patch.lastDonationDate)
              : null
            : existing.lastDonationDate;
        const nextDeferral =
          patch.temporaryDeferralUntil !== undefined
            ? patch.temporaryDeferralUntil
              ? new Date(patch.temporaryDeferralUntil)
              : null
            : existing.temporaryDeferralUntil;
        const nextFirstTime =
          patch.isFirstTimeDonorConfirmed ?? existing.isFirstTimeDonorConfirmed;

        const evalRes = evaluateDonorEligibility(
          {
            dateOfBirth: existing.dateOfBirth,
            lastDonationDate: nextLastDonation,
            isFirstTimeDonorConfirmed: nextFirstTime,
            medicalInfoVerified: existing.medicalInfoVerified,
            temporaryDeferralUntil: nextDeferral,
            deferralReason: patch.deferralReason ?? existing.deferralReason,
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

        const updated = await repo.updateDonorProfile(req.auth!.userId, {
          ...(patch.isAvailable !== undefined ? { isAvailable: patch.isAvailable } : {}),
          ...(patch.city !== undefined ? { city: patch.city } : {}),
          ...(patch.areaLabel !== undefined ? { areaLabel: patch.areaLabel } : {}),
          ...(patch.latitude !== undefined ? { latitude: patch.latitude } : {}),
          ...(patch.longitude !== undefined ? { longitude: patch.longitude } : {}),
          ...(patch.lastDonationDate !== undefined ? { lastDonationDate: nextLastDonation } : {}),
          ...(patch.isFirstTimeDonorConfirmed !== undefined
            ? { isFirstTimeDonorConfirmed: nextFirstTime }
            : {}),
          ...(patch.temporaryDeferralUntil !== undefined
            ? { temporaryDeferralUntil: nextDeferral }
            : {}),
          ...(patch.deferralReason !== undefined ? { deferralReason: patch.deferralReason } : {}),
          eligibilityStatus: evalRes.status,
          eligibilityRuleVersion: evalRes.ruleVersion,
          eligibilityEvaluatedAt: new Date(evalRes.evaluatedAt),
        });

        await repo.createAuditLog({
          actorUserId: req.auth!.userId,
          action: 'DONOR_PROFILE_UPDATED',
          entityType: 'DonorProfile',
          entityId: updated.id,
          metadata: {
            isAvailable: updated.isAvailable,
            eligibilityStatus: evalRes.status,
            ruleVersion: evalRes.ruleVersion,
          },
          ipAddress: req.ip,
        });

        res.json({ profile: updated, eligibility: evalRes });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/me/push-subscription',
    requireAuth,
    requireRole('DONOR'),
    async (req, res, next) => {
      try {
        const subscriptionJson = JSON.stringify(req.body ?? {});
        const updated = await repo.updateDonorProfile(req.auth!.userId, {
          pushSubscriptionJson: subscriptionJson,
        });
        res.json({ saved: true, donorId: updated.id });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/matches/:matchId/respond',
    requireAuth,
    requireRole('DONOR'),
    validateBody(donorResponseSchema),
    async (req, res, next) => {
      try {
        const matchId = String(req.params.matchId);
        const { action, note } = req.body as z.infer<typeof donorResponseSchema>;
        const profile = await repo.findDonorProfileByUserId(req.auth!.userId);
        if (!profile) throw new AppError(404, 'Donor profile not found', 'NOT_FOUND');

        const match = await repo.findMatchById(matchId);
        if (!match || match.donorProfileId !== profile.id) {
          throw new AppError(404, 'Match invitation not found', 'NOT_FOUND');
        }

        const bloodRequest = await repo.findBloodRequestById(match.requestId);
        if (!bloodRequest) throw new AppError(404, 'Blood request not found', 'NOT_FOUND');
        if (['CANCELLED', 'EXPIRED', 'COMPLETED'].includes(bloodRequest.status)) {
          throw new AppError(400, `Request is already ${bloodRequest.status}`, 'REQUEST_CLOSED');
        }

        const now = new Date();
        let updatedMatch = match;

        if (action === 'ACCEPT') {
          if (profile.eligibilityStatus !== 'ELIGIBLE') {
            throw new AppError(
              400,
              `Cannot accept request while eligibility status is ${profile.eligibilityStatus}`,
              'NOT_ELIGIBLE',
            );
          }
          updatedMatch = await repo.updateDonorMatchStatus(match.id, {
            status: 'ACCEPTED',
            contactRevealed: true,
            responseNote: note ?? null,
            respondedAt: now,
          });
          await repo.updateBloodRequestState(bloodRequest.id, { status: 'MATCHED' });

          realtime.emitToRequest(bloodRequest.id, 'donor:accepted', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
            donorId: profile.id,
            distanceKm: updatedMatch.distanceKm,
          });
          realtime.emitToUser(bloodRequest.requesterId, 'donor:accepted', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
            donorId: profile.id,
          });
        } else if (action === 'DECLINE') {
          updatedMatch = await repo.updateDonorMatchStatus(match.id, {
            status: 'DECLINED',
            contactRevealed: false,
            responseNote: note ?? null,
            respondedAt: now,
          });
          realtime.emitToRequest(bloodRequest.id, 'donor:declined', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
          });
          realtime.emitToUser(bloodRequest.requesterId, 'donor:declined', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
          });
        } else if (action === 'ON_THE_WAY') {
          if (match.status !== 'ACCEPTED' && match.status !== 'NOTIFIED') {
            throw new AppError(400, 'Must accept before marking on the way', 'INVALID_STATE');
          }
          updatedMatch = await repo.updateDonorMatchStatus(match.id, {
            status: 'ON_THE_WAY',
            contactRevealed: true,
            responseNote: note ?? match.responseNote,
            respondedAt: match.respondedAt ?? now,
            onTheWayAt: now,
          });
          await repo.updateBloodRequestState(bloodRequest.id, { status: 'MATCHED' });
          realtime.emitToRequest(bloodRequest.id, 'donor:on_the_way', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
            donorId: profile.id,
          });
          realtime.emitToUser(bloodRequest.requesterId, 'donor:on_the_way', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
            donorId: profile.id,
          });
        } else if (action === 'CANCEL_ACCEPTANCE') {
          updatedMatch = await repo.updateDonorMatchStatus(match.id, {
            status: 'CANCELLED',
            contactRevealed: false,
            responseNote: note ?? null,
            cancelledAt: now,
          });
          realtime.emitToRequest(bloodRequest.id, 'donor:cancelled', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
          });
          realtime.emitToUser(bloodRequest.requesterId, 'donor:cancelled', {
            requestId: bloodRequest.id,
            matchId: updatedMatch.id,
          });
        }

        await repo.createAuditLog({
          actorUserId: req.auth!.userId,
          action: `DONOR_MATCH_${action}`,
          entityType: 'DonorMatch',
          entityId: updatedMatch.id,
          metadata: { requestId: bloodRequest.id },
          ipAddress: req.ip,
        });

        res.json({ match: updatedMatch });
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}
