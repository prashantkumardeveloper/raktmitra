import { Router } from 'express';
import bcrypt from 'bcryptjs';
import {
  evaluateDonorEligibility,
  loginSchema,
  registerDonorSchema,
  registerHospitalSchema,
  registerRequesterSchema,
} from '@raktmitra/shared';
import { z } from 'zod';
import { env } from '../../config/env.js';
import type { IRaktMitraRepository } from '../../db/repository.js';
import {
  AppError,
  authRateLimiter,
  requireAuth,
  signAuthToken,
  validateBody,
} from '../../middleware/security.js';

const consentUpdateSchema = z.object({
  consentType: z.string().trim().min(2).max(80),
  granted: z.boolean(),
  dataRetentionDays: z.number().int().min(30).max(1825).optional(),
});

export function createAuthRouter(repo: IRaktMitraRepository): Router {
  const router = Router();

  router.post(
    '/register/donor',
    authRateLimiter,
    validateBody(registerDonorSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof registerDonorSchema>;
        const existingEmail = await repo.findUserByEmail(body.email);
        if (existingEmail) {
          throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS');
        }
        const existingPhone = await repo.findUserByPhone(body.phone);
        if (existingPhone) {
          throw new AppError(409, 'An account with this phone number already exists', 'PHONE_EXISTS');
        }

        const passwordHash = await bcrypt.hash(body.password, env.BCRYPT_ROUNDS);
        const user = await repo.createUser({
          email: body.email,
          passwordHash,
          fullName: body.fullName,
          phone: body.phone,
          role: 'DONOR',
        });

        const activeRule = await repo.getActiveEligibilityRule();
        const ruleConfig = activeRule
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
          : null;

        const evalRes = evaluateDonorEligibility(
          {
            dateOfBirth: body.dateOfBirth,
            lastDonationDate: body.lastDonationDate ?? null,
            isFirstTimeDonorConfirmed: body.isFirstTimeDonorConfirmed,
            medicalInfoVerified: true,
          },
          ruleConfig,
        );

        const donorProfile = await repo.createDonorProfile({
          userId: user.id,
          bloodGroup: body.bloodGroup,
          dateOfBirth: new Date(body.dateOfBirth),
          city: body.city,
          areaLabel: body.areaLabel,
          latitude: body.latitude,
          longitude: body.longitude,
          isAvailable: body.isAvailable,
          lastDonationDate: body.lastDonationDate ? new Date(body.lastDonationDate) : null,
          isFirstTimeDonorConfirmed: body.isFirstTimeDonorConfirmed,
          medicalInfoVerified: true,
          eligibilityStatus: evalRes.status,
          eligibilityRuleVersion: evalRes.ruleVersion,
          eligibilityEvaluatedAt: new Date(evalRes.evaluatedAt),
        });

        await repo.createConsent({
          userId: user.id,
          consentType: 'EMERGENCY_OUTREACH_AND_COARSE_LOCATION',
          consentVersion: '1.0',
          granted: true,
          dataRetentionDays: 365,
        });

        await repo.createAuditLog({
          actorUserId: user.id,
          action: 'DONOR_REGISTERED',
          entityType: 'DonorProfile',
          entityId: donorProfile.id,
          metadata: {
            bloodGroup: body.bloodGroup,
            eligibilityStatus: evalRes.status,
            ruleVersion: evalRes.ruleVersion,
          },
          ipAddress: req.ip,
        });

        const token = signAuthToken({ userId: user.id, role: user.role, email: user.email });
        res.status(201).json({
          token,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
          },
          donorProfile,
          eligibility: evalRes,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/register/requester',
    authRateLimiter,
    validateBody(registerRequesterSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof registerRequesterSchema>;
        if (await repo.findUserByEmail(body.email)) {
          throw new AppError(409, 'Email already registered', 'EMAIL_EXISTS');
        }
        if (await repo.findUserByPhone(body.phone)) {
          throw new AppError(409, 'Phone number already registered', 'PHONE_EXISTS');
        }
        const passwordHash = await bcrypt.hash(body.password, env.BCRYPT_ROUNDS);
        const user = await repo.createUser({
          email: body.email,
          passwordHash,
          fullName: body.fullName,
          phone: body.phone,
          role: 'REQUESTER',
        });

        const patientProfile = await repo.createPatientProfile({
          userId: user.id,
          city: body.city,
          relationToPatient: body.relationToPatient,
        });

        await repo.createConsent({
          userId: user.id,
          consentType: 'EMERGENCY_COORDINATION_TERMS',
          consentVersion: '1.0',
          granted: true,
        });

        await repo.createAuditLog({
          actorUserId: user.id,
          action: 'REQUESTER_REGISTERED',
          entityType: 'PatientProfile',
          entityId: patientProfile.id,
          ipAddress: req.ip,
        });

        const token = signAuthToken({ userId: user.id, role: user.role, email: user.email });
        res.status(201).json({
          token,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
          },
          patientProfile,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/register/hospital',
    authRateLimiter,
    validateBody(registerHospitalSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof registerHospitalSchema>;
        if (await repo.findUserByEmail(body.email)) {
          throw new AppError(409, 'Email already registered', 'EMAIL_EXISTS');
        }
        if (await repo.findUserByPhone(body.phone)) {
          throw new AppError(409, 'Phone number already registered', 'PHONE_EXISTS');
        }
        const passwordHash = await bcrypt.hash(body.password, env.BCRYPT_ROUNDS);
        const user = await repo.createUser({
          email: body.email,
          passwordHash,
          fullName: body.fullName,
          phone: body.phone,
          role: 'HOSPITAL',
        });

        const hospital = await repo.createHospital({
          userId: user.id,
          hospitalName: body.hospitalName,
          registrationNumber: body.registrationNumber,
          bloodBankLicenseNo: body.bloodBankLicenseNo,
          address: body.address,
          city: body.city,
          latitude: body.latitude,
          longitude: body.longitude,
        });

        await repo.createConsent({
          userId: user.id,
          consentType: 'HOSPITAL_VERIFICATION_TERMS',
          consentVersion: '1.0',
          granted: true,
        });

        await repo.createAuditLog({
          actorUserId: user.id,
          action: 'HOSPITAL_REGISTERED',
          entityType: 'Hospital',
          entityId: hospital.id,
          metadata: { registrationNumber: body.registrationNumber },
          ipAddress: req.ip,
        });

        const token = signAuthToken({ userId: user.id, role: user.role, email: user.email });
        res.status(201).json({
          token,
          user: {
            id: user.id,
            email: user.email,
            fullName: user.fullName,
            role: user.role,
          },
          hospital,
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post('/login', authRateLimiter, validateBody(loginSchema), async (req, res, next) => {
    try {
      const { email, password } = req.body as z.infer<typeof loginSchema>;
      const user = await repo.findUserByEmail(email);
      if (!user || !user.isActive || user.deletedAt) {
        throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      }
      if (user.isBlocked) {
        throw new AppError(
          403,
          user.blockedReason || 'Account has been suspended by moderation.',
          'ACCOUNT_BLOCKED',
        );
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      }

      const token = signAuthToken({ userId: user.id, role: user.role, email: user.email });
      res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req, res, next) => {
    try {
      const user = await repo.findUserById(req.auth!.userId);
      if (!user || user.deletedAt) {
        throw new AppError(404, 'Account not found', 'NOT_FOUND');
      }
      const [donorProfile, hospital, consents] = await Promise.all([
        user.role === 'DONOR' ? repo.findDonorProfileByUserId(user.id) : Promise.resolve(null),
        user.role === 'HOSPITAL' ? repo.findHospitalByUserId(user.id) : Promise.resolve(null),
        repo.listUserConsents(user.id),
      ]);

      res.json({
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
        },
        donorProfile,
        hospital,
        consents,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/consents', requireAuth, async (req, res, next) => {
    try {
      const consents = await repo.listUserConsents(req.auth!.userId);
      res.json({ consents });
    } catch (err) {
      next(err);
    }
  });

  router.put(
    '/consents',
    requireAuth,
    validateBody(consentUpdateSchema),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof consentUpdateSchema>;
        const updated = await repo.updateConsent(
          req.auth!.userId,
          body.consentType,
          body.granted,
          body.dataRetentionDays,
        );
        await repo.createAuditLog({
          actorUserId: req.auth!.userId,
          action: 'CONSENT_UPDATED',
          entityType: 'UserConsent',
          entityId: updated.id,
          metadata: {
            consentType: body.consentType,
            granted: body.granted,
            dataRetentionDays: body.dataRetentionDays,
          },
          ipAddress: req.ip,
        });
        res.json({ consent: updated });
      } catch (err) {
        next(err);
      }
    },
  );

  router.delete('/me', requireAuth, async (req, res, next) => {
    try {
      await repo.softDeleteUserAccount(req.auth!.userId);
      await repo.createAuditLog({
        actorUserId: req.auth!.userId,
        action: 'ACCOUNT_DELETED_AND_ANONYMIZED',
        entityType: 'User',
        entityId: req.auth!.userId,
        ipAddress: req.ip,
      });
      res.json({ deleted: true, message: 'Account deactivated and personal contact anonymized.' });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
