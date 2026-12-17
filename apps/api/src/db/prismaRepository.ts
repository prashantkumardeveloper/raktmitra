import { PrismaClient, Prisma } from '@prisma/client';
import type {
  BloodGroup,
  EligibilityStatus,
  HospitalVerificationStatus,
  MatchStatus,
  NotificationChannel,
  RequestStatus,
  UserRole,
} from '@raktmitra/shared';
import {
  coarsenCoordinate,
  type AuditLogRecord,
  type BloodRequestRecord,
  type DonationRecord,
  type DonorMatchRecord,
  type DonorProfileRecord,
  type EligibilityRuleRecord,
  type HospitalRecord,
  type IRaktMitraRepository,
  type NearbyDonorCandidate,
  type NotificationRecord,
  type PatientProfileRecord,
  type PlatformStats,
  type ReportRecord,
  type SupportTicketRecord,
  type UserConsentRecord,
  type UserRecord,
} from './repository.js';

interface RawPostGisDonorRow {
  donor_id: string;
  distance_km: number;
}

export class PrismaPostGISRepository implements IRaktMitraRepository {
  constructor(private readonly prisma: PrismaClient = new PrismaClient()) {}

  async disconnect(): Promise<void> {
    await this.prisma.$disconnect();
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
  }

  async findUserByPhone(phone: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { phone } });
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async createUser(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string;
    role: UserRole;
  }): Promise<UserRecord> {
    return this.prisma.user.create({
      data: {
        email: data.email.toLowerCase(),
        passwordHash: data.passwordHash,
        fullName: data.fullName,
        phone: data.phone,
        role: data.role,
      },
    });
  }

  async updateUserBlockStatus(
    userId: string,
    isBlocked: boolean,
    reason: string | null,
  ): Promise<UserRecord> {
    return this.prisma.user.update({
      where: { id: userId },
      data: { isBlocked, blockedReason: reason },
    });
  }

  async softDeleteUserAccount(userId: string): Promise<void> {
    const anonymizedSuffix = `${userId.slice(0, 8)}-${Date.now()}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.donorProfile.updateMany({
        where: { userId },
        data: {
          isAvailable: false,
          pushSubscriptionJson: null,
          areaLabel: 'Removed',
        },
      });
      await tx.userConsent.updateMany({
        where: { userId },
        data: { granted: false, revokedAt: new Date() },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          isActive: false,
          deletedAt: new Date(),
          fullName: 'Deleted Account',
          email: `deleted-${anonymizedSuffix}@redacted.raktmitra.local`,
          phone: `+00${Date.now().toString().slice(-11)}`,
        },
      });
    });
  }

  async listUsers(role?: UserRole): Promise<UserRecord[]> {
    return this.prisma.user.findMany({
      where: { ...(role ? { role } : {}), deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createConsent(data: {
    userId: string;
    consentType: string;
    consentVersion: string;
    granted: boolean;
    dataRetentionDays?: number;
  }): Promise<UserConsentRecord> {
    return this.prisma.userConsent.create({
      data: {
        userId: data.userId,
        consentType: data.consentType,
        consentVersion: data.consentVersion,
        granted: data.granted,
        dataRetentionDays: data.dataRetentionDays ?? 365,
      },
    });
  }

  async listUserConsents(userId: string): Promise<UserConsentRecord[]> {
    return this.prisma.userConsent.findMany({
      where: { userId },
      orderBy: { grantedAt: 'desc' },
    });
  }

  async updateConsent(
    userId: string,
    consentType: string,
    granted: boolean,
    dataRetentionDays?: number,
  ): Promise<UserConsentRecord> {
    const existing = await this.prisma.userConsent.findFirst({
      where: { userId, consentType },
      orderBy: { grantedAt: 'desc' },
    });
    if (!existing) {
      return this.createConsent({
        userId,
        consentType,
        consentVersion: '1.0',
        granted,
        dataRetentionDays,
      });
    }
    return this.prisma.userConsent.update({
      where: { id: existing.id },
      data: {
        granted,
        revokedAt: granted ? null : new Date(),
        ...(dataRetentionDays ? { dataRetentionDays } : {}),
      },
    });
  }

  async createDonorProfile(data: {
    userId: string;
    bloodGroup: BloodGroup;
    dateOfBirth: Date;
    city: string;
    areaLabel: string;
    latitude: number;
    longitude: number;
    isAvailable: boolean;
    lastDonationDate: Date | null;
    isFirstTimeDonorConfirmed: boolean;
    medicalInfoVerified: boolean;
    eligibilityStatus: EligibilityStatus;
    eligibilityRuleVersion: number | null;
    eligibilityEvaluatedAt: Date;
  }): Promise<DonorProfileRecord> {
    const profile = await this.prisma.donorProfile.create({
      data: {
        userId: data.userId,
        bloodGroup: data.bloodGroup,
        dateOfBirth: data.dateOfBirth,
        city: data.city,
        areaLabel: data.areaLabel,
        latitude: data.latitude,
        longitude: data.longitude,
        coarseLatitude: coarsenCoordinate(data.latitude),
        coarseLongitude: coarsenCoordinate(data.longitude),
        isAvailable: data.isAvailable,
        lastDonationDate: data.lastDonationDate,
        isFirstTimeDonorConfirmed: data.isFirstTimeDonorConfirmed,
        medicalInfoVerified: data.medicalInfoVerified,
        eligibilityStatus: data.eligibilityStatus,
        eligibilityRuleVersion: data.eligibilityRuleVersion,
        eligibilityEvaluatedAt: data.eligibilityEvaluatedAt,
      },
    });

    await this.prisma.$executeRawUnsafe(
      `UPDATE donor_profiles SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      data.longitude,
      data.latitude,
      profile.id,
    );

    return profile;
  }

  async findDonorProfileByUserId(userId: string): Promise<DonorProfileRecord | null> {
    return this.prisma.donorProfile.findUnique({ where: { userId } });
  }

  async findDonorProfileById(id: string): Promise<DonorProfileRecord | null> {
    return this.prisma.donorProfile.findUnique({ where: { id } });
  }

  async updateDonorProfile(
    userId: string,
    patch: Partial<{
      isAvailable: boolean;
      lastDonationDate: Date | null;
      isFirstTimeDonorConfirmed: boolean;
      medicalInfoVerified: boolean;
      city: string;
      areaLabel: string;
      latitude: number;
      longitude: number;
      temporaryDeferralUntil: Date | null;
      deferralReason: string | null;
      eligibilityStatus: EligibilityStatus;
      eligibilityRuleVersion: number | null;
      eligibilityEvaluatedAt: Date;
      pushSubscriptionJson: string | null;
      totalDonationsCount: number;
    }>,
  ): Promise<DonorProfileRecord> {
    const updateData: Record<string, unknown> = { ...patch };
    if (patch.latitude !== undefined) {
      updateData.coarseLatitude = coarsenCoordinate(patch.latitude);
    }
    if (patch.longitude !== undefined) {
      updateData.coarseLongitude = coarsenCoordinate(patch.longitude);
    }

    const updated = await this.prisma.donorProfile.update({
      where: { userId },
      data: updateData,
    });

    if (patch.latitude !== undefined && patch.longitude !== undefined) {
      await this.prisma.$executeRawUnsafe(
        `UPDATE donor_profiles SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
        patch.longitude,
        patch.latitude,
        updated.id,
      );
    }

    return updated;
  }

  async searchPublicDonors(params: {
    compatibleGroups?: BloodGroup[];
    city?: string;
    availableOnly?: boolean;
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
  }): Promise<NearbyDonorCandidate[]> {
    const hasCoords = params.latitude !== undefined && params.longitude !== undefined;
    if (hasCoords) {
      const radiusMeters = (params.radiusKm ?? 25) * 1000;
      const rows = await this.prisma.$queryRaw<RawPostGisDonorRow[]>(
        Prisma.sql`
          SELECT dp.id AS donor_id,
                 ROUND((ST_Distance(dp.location_geog, ST_SetSRID(ST_MakePoint(${params.longitude}, ${params.latitude}), 4326)::geography) / 1000.0)::numeric, 2)::float8 AS distance_km
          FROM donor_profiles dp
          INNER JOIN users u ON u.id = dp.user_id
          WHERE u.is_active = true
            AND u.is_blocked = false
            AND u.deleted_at IS NULL
            AND dp.location_geog IS NOT NULL
            AND ST_DWithin(dp.location_geog, ST_SetSRID(ST_MakePoint(${params.longitude}, ${params.latitude}), 4326)::geography, ${radiusMeters})
            ${params.availableOnly ? Prisma.sql`AND dp.is_available = true` : Prisma.empty}
            ${params.compatibleGroups && params.compatibleGroups.length > 0 ? Prisma.sql`AND dp.blood_group::text = ANY(${params.compatibleGroups})` : Prisma.empty}
          ORDER BY distance_km ASC
          LIMIT 100
        `,
      );

      if (rows.length === 0) return [];
      const profiles = await this.prisma.donorProfile.findMany({
        where: { id: { in: rows.map((r) => r.donor_id) } },
        include: { user: true },
      });
      const profileMap = new Map(profiles.map((p) => [p.id, p]));
      return rows.flatMap((r): NearbyDonorCandidate[] => {
        const p = profileMap.get(r.donor_id);
        return p ? [{ donorProfile: p, user: p.user, distanceKm: r.distance_km }] : [];
      });
    }

    const profiles = await this.prisma.donorProfile.findMany({
      where: {
        user: { isActive: true, isBlocked: false, deletedAt: null },
        ...(params.availableOnly ? { isAvailable: true } : {}),
        ...(params.compatibleGroups && params.compatibleGroups.length > 0
          ? { bloodGroup: { in: params.compatibleGroups } }
          : {}),
        ...(params.city ? { city: { contains: params.city, mode: 'insensitive' } } : {}),
      },
      include: { user: true },
      take: 100,
    });

    return profiles.map((p) => ({
      donorProfile: p,
      user: p.user,
      distanceKm: 0,
    }));
  }

  async findEligibleNearbyDonors(params: {
    compatibleGroups: BloodGroup[];
    latitude: number;
    longitude: number;
    radiusKm: number;
    excludeDonorProfileIds?: string[];
  }): Promise<NearbyDonorCandidate[]> {
    const radiusMeters = params.radiusKm * 1000;
    const excluded = params.excludeDonorProfileIds ?? [];

    const rows = await this.prisma.$queryRaw<RawPostGisDonorRow[]>(
      Prisma.sql`
        SELECT dp.id AS donor_id,
               ROUND((ST_Distance(dp.location_geog, ST_SetSRID(ST_MakePoint(${params.longitude}, ${params.latitude}), 4326)::geography) / 1000.0)::numeric, 2)::float8 AS distance_km
        FROM donor_profiles dp
        INNER JOIN users u ON u.id = dp.user_id
        WHERE u.is_active = true
          AND u.is_blocked = false
          AND u.deleted_at IS NULL
          AND dp.is_available = true
          AND dp.eligibility_status = 'ELIGIBLE'
          AND dp.blood_group::text = ANY(${params.compatibleGroups})
          AND dp.location_geog IS NOT NULL
          AND ST_DWithin(dp.location_geog, ST_SetSRID(ST_MakePoint(${params.longitude}, ${params.latitude}), 4326)::geography, ${radiusMeters})
          ${excluded.length > 0 ? Prisma.sql`AND NOT (dp.id = ANY(${excluded}::uuid[]))` : Prisma.empty}
        ORDER BY distance_km ASC
        LIMIT 200
      `,
    );

    if (rows.length === 0) return [];
    const profiles = await this.prisma.donorProfile.findMany({
      where: { id: { in: rows.map((r) => r.donor_id) } },
      include: { user: true },
    });
    const map = new Map(profiles.map((p) => [p.id, p]));
    return rows.flatMap((r): NearbyDonorCandidate[] => {
      const p = map.get(r.donor_id);
      return p ? [{ donorProfile: p, user: p.user, distanceKm: r.distance_km }] : [];
    });
  }

  async listAllDonorProfiles(): Promise<Array<DonorProfileRecord & { user: UserRecord }>> {
    return this.prisma.donorProfile.findMany({
      where: { user: { deletedAt: null } },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPatientProfile(data: {
    userId: string;
    city: string;
    relationToPatient: string;
  }): Promise<PatientProfileRecord> {
    return this.prisma.patientProfile.create({ data });
  }

  async createHospital(data: {
    userId: string;
    hospitalName: string;
    registrationNumber: string;
    bloodBankLicenseNo?: string;
    address: string;
    city: string;
    latitude: number;
    longitude: number;
  }): Promise<HospitalRecord> {
    const hospital = await this.prisma.hospital.create({ data });
    await this.prisma.$executeRawUnsafe(
      `UPDATE hospitals SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      data.longitude,
      data.latitude,
      hospital.id,
    );
    return hospital;
  }

  async findHospitalByUserId(userId: string): Promise<HospitalRecord | null> {
    return this.prisma.hospital.findUnique({ where: { userId } });
  }

  async findHospitalById(id: string): Promise<HospitalRecord | null> {
    return this.prisma.hospital.findUnique({ where: { id } });
  }

  async listHospitals(): Promise<Array<HospitalRecord & { user: UserRecord }>> {
    return this.prisma.hospital.findMany({
      include: { user: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async verifyHospital(
    hospitalId: string,
    status: HospitalVerificationStatus,
    adminId: string,
  ): Promise<HospitalRecord> {
    return this.prisma.hospital.update({
      where: { id: hospitalId },
      data: {
        verificationStatus: status,
        verifiedAt: status === 'VERIFIED' ? new Date() : null,
        verifiedByAdminId: adminId,
      },
    });
  }

  async getActiveEligibilityRule(): Promise<EligibilityRuleRecord | null> {
    return this.prisma.eligibilityRule.findFirst({
      where: { isActive: true },
      orderBy: { version: 'desc' },
    });
  }

  async listEligibilityRules(): Promise<EligibilityRuleRecord[]> {
    return this.prisma.eligibilityRule.findMany({ orderBy: { version: 'desc' } });
  }

  async createEligibilityRule(data: {
    name: string;
    minAgeYears: number;
    maxAgeYears: number;
    minDonationIntervalDays: number;
    approvedByMedicalAdvisor: string;
    notes?: string;
    isActive: boolean;
    createdByAdminId: string;
  }): Promise<EligibilityRuleRecord> {
    return this.prisma.$transaction(async (tx) => {
      const latest = await tx.eligibilityRule.findFirst({ orderBy: { version: 'desc' } });
      const nextVersion = (latest?.version ?? 0) + 1;
      if (data.isActive) {
        await tx.eligibilityRule.updateMany({ where: { isActive: true }, data: { isActive: false } });
      }
      return tx.eligibilityRule.create({
        data: {
          version: nextVersion,
          name: data.name,
          minAgeYears: data.minAgeYears,
          maxAgeYears: data.maxAgeYears,
          minDonationIntervalDays: data.minDonationIntervalDays,
          approvedByMedicalAdvisor: data.approvedByMedicalAdvisor,
          notes: data.notes ?? null,
          isActive: data.isActive,
          createdByAdminId: data.createdByAdminId,
        },
      });
    });
  }

  async createBloodRequest(data: {
    requesterId: string;
    hospitalId: string | null;
    patientName: string;
    bloodGroup: BloodGroup;
    component: 'RBC' | 'PLASMA' | 'PLATELETS';
    unitsRequired: number;
    hospitalName: string;
    hospitalAddress: string;
    city: string;
    latitude: number;
    longitude: number;
    requiredDate: Date;
    urgency: 'CRITICAL' | 'URGENT' | 'STANDARD';
    attendantName: string;
    attendantPhone: string;
    notes?: string;
    hospitalVerified: boolean;
    duplicateFingerprint: string;
    expiresAt: Date;
    searchRadiusKm: number;
  }): Promise<BloodRequestRecord> {
    const req = await this.prisma.bloodRequest.create({
      data: {
        ...data,
        status: 'WAVE_1',
        currentWave: 1,
      },
    });
    await this.prisma.$executeRawUnsafe(
      `UPDATE blood_requests SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      data.longitude,
      data.latitude,
      req.id,
    );
    return req;
  }

  async findRecentDuplicateRequest(
    fingerprint: string,
    withinMinutes: number,
  ): Promise<BloodRequestRecord | null> {
    const since = new Date(Date.now() - withinMinutes * 60 * 1000);
    return this.prisma.bloodRequest.findFirst({
      where: {
        duplicateFingerprint: fingerprint,
        createdAt: { gte: since },
        status: { notIn: ['CANCELLED', 'EXPIRED'] },
      },
    });
  }

  async findBloodRequestById(id: string): Promise<BloodRequestRecord | null> {
    return this.prisma.bloodRequest.findUnique({ where: { id } });
  }

  async listBloodRequests(filter?: {
    requesterId?: string;
    hospitalId?: string;
    status?: RequestStatus[];
  }): Promise<BloodRequestRecord[]> {
    return this.prisma.bloodRequest.findMany({
      where: {
        ...(filter?.requesterId ? { requesterId: filter.requesterId } : {}),
        ...(filter?.hospitalId ? { hospitalId: filter.hospitalId } : {}),
        ...(filter?.status ? { status: { in: filter.status } } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateBloodRequestState(
    requestId: string,
    patch: Partial<{ status: RequestStatus; currentWave: number; searchRadiusKm: number }>,
  ): Promise<BloodRequestRecord> {
    return this.prisma.bloodRequest.update({ where: { id: requestId }, data: patch });
  }

  async upsertDonorMatch(data: {
    requestId: string;
    donorProfileId: string;
    waveNumber: number;
    distanceKm: number;
    rankingScore: number;
    rankingModel: string;
  }): Promise<DonorMatchRecord> {
    return this.prisma.donorMatch.upsert({
      where: {
        requestId_donorProfileId: {
          requestId: data.requestId,
          donorProfileId: data.donorProfileId,
        },
      },
      update: {},
      create: data,
    });
  }

  async findMatchById(matchId: string): Promise<DonorMatchRecord | null> {
    return this.prisma.donorMatch.findUnique({ where: { id: matchId } });
  }

  async findMatchByRequestAndDonor(
    requestId: string,
    donorProfileId: string,
  ): Promise<DonorMatchRecord | null> {
    return this.prisma.donorMatch.findUnique({
      where: { requestId_donorProfileId: { requestId, donorProfileId } },
    });
  }

  async listMatchesForRequest(
    requestId: string,
  ): Promise<Array<DonorMatchRecord & { donorProfile: DonorProfileRecord & { user: UserRecord } }>> {
    return this.prisma.donorMatch.findMany({
      where: { requestId },
      include: { donorProfile: { include: { user: true } } },
      orderBy: [{ rankingScore: 'desc' }, { distanceKm: 'asc' }],
    });
  }

  async listMatchesForDonor(
    donorProfileId: string,
  ): Promise<Array<DonorMatchRecord & { request: BloodRequestRecord }>> {
    return this.prisma.donorMatch.findMany({
      where: { donorProfileId },
      include: { request: true },
      orderBy: { notifiedAt: 'desc' },
    });
  }

  async updateDonorMatchStatus(
    matchId: string,
    patch: Partial<{
      status: MatchStatus;
      contactRevealed: boolean;
      responseNote: string | null;
      respondedAt: Date;
      onTheWayAt: Date;
      cancelledAt: Date;
    }>,
  ): Promise<DonorMatchRecord> {
    return this.prisma.donorMatch.update({ where: { id: matchId }, data: patch });
  }

  async createDonation(data: {
    donorProfileId: string;
    requestId: string | null;
    bloodGroup: BloodGroup;
    unitsDonated: number;
    hospitalName: string;
    eligibilityRuleVer: number | null;
    verifiedByHospital: boolean;
  }): Promise<DonationRecord> {
    return this.prisma.donation.create({ data });
  }

  async listDonationsForDonor(donorProfileId: string): Promise<DonationRecord[]> {
    return this.prisma.donation.findMany({
      where: { donorProfileId },
      orderBy: { donatedAt: 'desc' },
    });
  }

  async createNotificationIdempotent(data: {
    userId: string;
    requestId: string | null;
    channel: NotificationChannel;
    status: 'QUEUED' | 'SENT' | 'SKIPPED_UNCONFIGURED' | 'FAILED';
    waveNumber: number;
    idempotencyKey: string;
    title: string;
    body: string;
    providerMeta?: string;
  }): Promise<{ created: boolean; record: NotificationRecord }> {
    const existing = await this.prisma.notification.findUnique({
      where: { idempotencyKey: data.idempotencyKey },
    });
    if (existing) {
      return { created: false, record: existing };
    }
    const record = await this.prisma.notification.create({ data });
    return { created: true, record };
  }

  async listNotificationsForUser(userId: string): Promise<NotificationRecord[]> {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async createReport(data: {
    reporterId: string;
    targetUserId?: string;
    requestId?: string;
    category: 'SPAM' | 'FAKE_REQUEST' | 'ABUSIVE_BEHAVIOR' | 'PRIVACY_CONCERN' | 'OTHER';
    description: string;
  }): Promise<ReportRecord> {
    return this.prisma.report.create({ data });
  }

  async listReports(): Promise<ReportRecord[]> {
    return this.prisma.report.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async updateReportStatus(
    reportId: string,
    status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
    adminNotes?: string,
  ): Promise<ReportRecord> {
    return this.prisma.report.update({
      where: { id: reportId },
      data: {
        status,
        adminNotes: adminNotes ?? null,
        resolvedAt: status === 'RESOLVED' || status === 'DISMISSED' ? new Date() : null,
      },
    });
  }

  async createAuditLog(data: {
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }): Promise<AuditLogRecord> {
    const row = await this.prisma.auditLog.create({
      data: {
        actorUserId: data.actorUserId,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId,
        metadata: (data.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ipAddress: data.ipAddress ?? null,
      },
    });
    return {
      ...row,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    };
  }

  async listAuditLogs(limit = 100): Promise<AuditLogRecord[]> {
    const rows = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((r) => ({
      ...r,
      metadata: (r.metadata as Record<string, unknown> | null) ?? null,
    }));
  }

  async createSupportTicket(data: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }): Promise<SupportTicketRecord> {
    return this.prisma.supportTicket.create({ data });
  }

  async getPlatformStats(): Promise<PlatformStats> {
    const [
      totalDonors,
      availableDonors,
      eligibleDonors,
      totalRequests,
      activeRequests,
      completedRequests,
      verifiedHospitals,
      totalDonationsRecorded,
    ] = await Promise.all([
      this.prisma.donorProfile.count({ where: { user: { deletedAt: null } } }),
      this.prisma.donorProfile.count({ where: { isAvailable: true, user: { deletedAt: null } } }),
      this.prisma.donorProfile.count({
        where: { eligibilityStatus: 'ELIGIBLE', user: { deletedAt: null } },
      }),
      this.prisma.bloodRequest.count(),
      this.prisma.bloodRequest.count({
        where: { status: { in: ['OPEN', 'WAVE_1', 'WAVE_2', 'ESCALATED', 'MATCHED'] } },
      }),
      this.prisma.bloodRequest.count({ where: { status: 'COMPLETED' } }),
      this.prisma.hospital.count({ where: { verificationStatus: 'VERIFIED' } }),
      this.prisma.donation.count(),
    ]);

    return {
      totalDonors,
      availableDonors,
      eligibleDonors,
      totalRequests,
      activeRequests,
      completedRequests,
      verifiedHospitals,
      totalDonationsRecorded,
    };
  }
}
