import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import {
  evaluateDonorEligibility,
  type BloodGroup,
  type EligibilityStatus,
  type HospitalVerificationStatus,
  type MatchStatus,
  type NotificationChannel,
  type RequestStatus,
  type UserRole,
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

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371.0088;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export class MemoryRepository implements IRaktMitraRepository {
  public users = new Map<string, UserRecord>();
  public donorProfiles = new Map<string, DonorProfileRecord>();
  public patientProfiles = new Map<string, PatientProfileRecord>();
  public hospitals = new Map<string, HospitalRecord>();
  public eligibilityRules = new Map<string, EligibilityRuleRecord>();
  public bloodRequests = new Map<string, BloodRequestRecord>();
  public donorMatches = new Map<string, DonorMatchRecord>();
  public donations = new Map<string, DonationRecord>();
  public notifications = new Map<string, NotificationRecord>();
  public reports = new Map<string, ReportRecord>();
  public auditLogs: AuditLogRecord[] = [];
  public consents: UserConsentRecord[] = [];
  public supportTickets: SupportTicketRecord[] = [];

  async seedDefaultData(): Promise<void> {
    if (this.eligibilityRules.size > 0) return;
    const now = new Date();
    const rule: EligibilityRuleRecord = {
      id: randomUUID(),
      version: 1,
      name: 'National Blood Transfusion Council Reference Rule (Demo Config)',
      minAgeYears: 18,
      maxAgeYears: 65,
      minDonationIntervalDays: 90,
      approvedByMedicalAdvisor: 'Dr. Ananya Sharma, MD (Blood Bank Medical Advisor - Demo)',
      notes: 'Baseline configurable rule for RBC donation coordination.',
      isActive: true,
      effectiveFrom: now,
      createdByAdminId: null,
      createdAt: now,
    };
    this.eligibilityRules.set(rule.id, rule);

    const passwordHash = await bcrypt.hash('RaktMitraDemo#2026', 8);

    const admin = await this.createUser({
      email: 'admin@demo.raktmitra.org',
      passwordHash,
      fullName: 'Platform Moderator (Demo)',
      phone: '+919000000001',
      role: 'ADMIN',
    });

    const hospitalUser = await this.createUser({
      email: 'hospital.citycare@demo.raktmitra.org',
      passwordHash,
      fullName: 'Dr. Vikram Mehta (Demo)',
      phone: '+919000000002',
      role: 'HOSPITAL',
    });

    const hospital = await this.createHospital({
      userId: hospitalUser.id,
      hospitalName: 'City Care Emergency & Blood Centre (Demo)',
      registrationNumber: 'DEMO-HOSP-DL-1024',
      bloodBankLicenseNo: 'DEMO-BB-2026-88',
      address: '14 Ansari Nagar West, Near AIIMS',
      city: 'New Delhi',
      latitude: 28.5672,
      longitude: 77.21,
    });
    await this.verifyHospital(hospital.id, 'VERIFIED', admin.id);

    const requester = await this.createUser({
      email: 'requester.meera@demo.raktmitra.org',
      passwordHash,
      fullName: 'Meera Nair (Demo Requester)',
      phone: '+919000000003',
      role: 'REQUESTER',
    });
    await this.createPatientProfile({
      userId: requester.id,
      city: 'New Delhi',
      relationToPatient: 'Daughter',
    });

    const demoDonors: Array<{
      email: string;
      fullName: string;
      phone: string;
      bloodGroup: BloodGroup;
      dob: string;
      city: string;
      areaLabel: string;
      lat: number;
      lng: number;
      lastDonationDate: string | null;
      firstTime: boolean;
    }> = [
      {
        email: 'donor.aarav@demo.raktmitra.org',
        fullName: 'Aarav Verma (Demo)',
        phone: '+919000000101',
        bloodGroup: 'O_NEG',
        dob: '1994-03-14',
        city: 'New Delhi',
        areaLabel: 'Green Park',
        lat: 28.5597,
        lng: 77.2068,
        lastDonationDate: '2026-06-10',
        firstTime: false,
      },
      {
        email: 'donor.sneha@demo.raktmitra.org',
        fullName: 'Sneha Kapoor (Demo)',
        phone: '+919000000102',
        bloodGroup: 'A_POS',
        dob: '1997-08-22',
        city: 'New Delhi',
        areaLabel: 'Hauz Khas',
        lat: 28.5494,
        lng: 77.2001,
        lastDonationDate: null,
        firstTime: true,
      },
      {
        email: 'donor.rohan@demo.raktmitra.org',
        fullName: 'Rohan Joshi (Demo)',
        phone: '+919000000103',
        bloodGroup: 'B_POS',
        dob: '1992-11-05',
        city: 'New Delhi',
        areaLabel: 'Lajpat Nagar',
        lat: 28.5677,
        lng: 77.2433,
        lastDonationDate: '2026-11-15',
        firstTime: false,
      },
      {
        email: 'donor.kavya@demo.raktmitra.org',
        fullName: 'Kavya Rao (Demo)',
        phone: '+919000000104',
        bloodGroup: 'AB_POS',
        dob: '1995-02-19',
        city: 'Bengaluru',
        areaLabel: 'Indiranagar',
        lat: 12.9784,
        lng: 77.6408,
        lastDonationDate: '2026-04-12',
        firstTime: false,
      },
    ];

    for (const d of demoDonors) {
      const user = await this.createUser({
        email: d.email,
        passwordHash,
        fullName: d.fullName,
        phone: d.phone,
        role: 'DONOR',
      });
      const evalRes = evaluateDonorEligibility(
        {
          dateOfBirth: d.dob,
          lastDonationDate: d.lastDonationDate,
          isFirstTimeDonorConfirmed: d.firstTime,
          medicalInfoVerified: true,
        },
        {
          id: rule.id,
          version: rule.version,
          name: rule.name,
          minAgeYears: rule.minAgeYears,
          maxAgeYears: rule.maxAgeYears,
          minDonationIntervalDays: rule.minDonationIntervalDays,
          isActive: rule.isActive,
          approvedByMedicalAdvisor: rule.approvedByMedicalAdvisor,
          effectiveFrom: rule.effectiveFrom.toISOString(),
        },
      );
      await this.createDonorProfile({
        userId: user.id,
        bloodGroup: d.bloodGroup,
        dateOfBirth: new Date(d.dob),
        city: d.city,
        areaLabel: d.areaLabel,
        latitude: d.lat,
        longitude: d.lng,
        isAvailable: true,
        lastDonationDate: d.lastDonationDate ? new Date(d.lastDonationDate) : null,
        isFirstTimeDonorConfirmed: d.firstTime,
        medicalInfoVerified: true,
        eligibilityStatus: evalRes.status,
        eligibilityRuleVersion: evalRes.ruleVersion,
        eligibilityEvaluatedAt: new Date(),
      });
    }

    const demoReq = await this.createBloodRequest({
      requesterId: requester.id,
      hospitalId: hospital.id,
      patientName: 'Suresh Nair (Demo Case)',
      bloodGroup: 'A_POS',
      component: 'RBC',
      unitsRequired: 2,
      hospitalName: hospital.hospitalName,
      hospitalAddress: hospital.address,
      city: 'New Delhi',
      latitude: hospital.latitude,
      longitude: hospital.longitude,
      requiredDate: new Date(Date.now() + 4 * 3600 * 1000),
      urgency: 'URGENT',
      attendantName: 'Meera Nair (Demo)',
      attendantPhone: '+919000000003',
      notes: 'Sample coordination case for demonstration.',
      hospitalVerified: true,
      duplicateFingerprint: 'demo-seed-fp-1',
      expiresAt: new Date(Date.now() + 2 * 3600 * 1000),
      searchRadiusKm: 5,
    });

    const aarav = await this.findUserByEmail('donor.aarav@demo.raktmitra.org');
    if (aarav) {
      const aaravProfile = await this.findDonorProfileByUserId(aarav.id);
      if (aaravProfile) {
        await this.upsertDonorMatch({
          requestId: demoReq.id,
          donorProfileId: aaravProfile.id,
          waveNumber: 1,
          distanceKm: 0.9,
          rankingScore: 0.89,
          rankingModel: 'rule-based-v1',
        });
      }
    }
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const norm = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === norm) return u;
    }
    return null;
  }

  async findUserByPhone(phone: string): Promise<UserRecord | null> {
    for (const u of this.users.values()) {
      if (u.phone === phone) return u;
    }
    return null;
  }

  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async createUser(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string;
    role: UserRole;
  }): Promise<UserRecord> {
    const now = new Date();
    const record: UserRecord = {
      id: randomUUID(),
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash,
      fullName: data.fullName,
      phone: data.phone,
      role: data.role,
      isActive: true,
      isBlocked: false,
      blockedReason: null,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    return record;
  }

  async updateUserBlockStatus(
    userId: string,
    isBlocked: boolean,
    reason: string | null,
  ): Promise<UserRecord> {
    const u = this.users.get(userId);
    if (!u) throw new Error('User not found');
    const updated = { ...u, isBlocked, blockedReason: reason, updatedAt: new Date() };
    this.users.set(userId, updated);
    return updated;
  }

  async softDeleteUserAccount(userId: string): Promise<void> {
    const u = this.users.get(userId);
    if (!u) return;
    const suffix = `${userId.slice(0, 8)}-${Date.now()}`;
    this.users.set(userId, {
      ...u,
      isActive: false,
      deletedAt: new Date(),
      fullName: 'Deleted Account',
      email: `deleted-${suffix}@redacted.raktmitra.local`,
      phone: `+00${Date.now().toString().slice(-11)}`,
      updatedAt: new Date(),
    });
    const dp = await this.findDonorProfileByUserId(userId);
    if (dp) {
      this.donorProfiles.set(dp.id, {
        ...dp,
        isAvailable: false,
        areaLabel: 'Removed',
        pushSubscriptionJson: null,
      });
    }
    this.consents = this.consents.map((c) =>
      c.userId === userId ? { ...c, granted: false, revokedAt: new Date() } : c,
    );
  }

  async listUsers(role?: UserRole): Promise<UserRecord[]> {
    return Array.from(this.users.values()).filter(
      (u) => !u.deletedAt && (!role || u.role === role),
    );
  }

  async createConsent(data: {
    userId: string;
    consentType: string;
    consentVersion: string;
    granted: boolean;
    dataRetentionDays?: number;
  }): Promise<UserConsentRecord> {
    const rec: UserConsentRecord = {
      id: randomUUID(),
      userId: data.userId,
      consentType: data.consentType,
      consentVersion: data.consentVersion,
      granted: data.granted,
      dataRetentionDays: data.dataRetentionDays ?? 365,
      grantedAt: new Date(),
      revokedAt: data.granted ? null : new Date(),
    };
    this.consents.push(rec);
    return rec;
  }

  async listUserConsents(userId: string): Promise<UserConsentRecord[]> {
    return this.consents.filter((c) => c.userId === userId);
  }

  async updateConsent(
    userId: string,
    consentType: string,
    granted: boolean,
    dataRetentionDays?: number,
  ): Promise<UserConsentRecord> {
    const idx = this.consents.findIndex(
      (c) => c.userId === userId && c.consentType === consentType,
    );
    if (idx === -1) {
      return this.createConsent({
        userId,
        consentType,
        consentVersion: '1.0',
        granted,
        dataRetentionDays,
      });
    }
    const existing = this.consents[idx]!;
    const updated: UserConsentRecord = {
      ...existing,
      granted,
      revokedAt: granted ? null : new Date(),
      dataRetentionDays: dataRetentionDays ?? existing.dataRetentionDays,
    };
    this.consents[idx] = updated;
    return updated;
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
    const now = new Date();
    const rec: DonorProfileRecord = {
      id: randomUUID(),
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
      temporaryDeferralUntil: null,
      deferralReason: null,
      eligibilityStatus: data.eligibilityStatus,
      eligibilityRuleVersion: data.eligibilityRuleVersion,
      eligibilityEvaluatedAt: data.eligibilityEvaluatedAt,
      historicalResponseRate: 0.75,
      totalDonationsCount: 0,
      pushSubscriptionJson: null,
      createdAt: now,
      updatedAt: now,
    };
    this.donorProfiles.set(rec.id, rec);
    return rec;
  }

  async findDonorProfileByUserId(userId: string): Promise<DonorProfileRecord | null> {
    for (const p of this.donorProfiles.values()) {
      if (p.userId === userId) return p;
    }
    return null;
  }

  async findDonorProfileById(id: string): Promise<DonorProfileRecord | null> {
    return this.donorProfiles.get(id) ?? null;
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
    const existing = await this.findDonorProfileByUserId(userId);
    if (!existing) throw new Error('Donor profile not found');
    const updated: DonorProfileRecord = {
      ...existing,
      ...patch,
      coarseLatitude:
        patch.latitude !== undefined ? coarsenCoordinate(patch.latitude) : existing.coarseLatitude,
      coarseLongitude:
        patch.longitude !== undefined
          ? coarsenCoordinate(patch.longitude)
          : existing.coarseLongitude,
      updatedAt: new Date(),
    };
    this.donorProfiles.set(updated.id, updated);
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
    const results: NearbyDonorCandidate[] = [];
    const hasCoords = params.latitude !== undefined && params.longitude !== undefined;
    const radius = params.radiusKm ?? 25;

    for (const dp of this.donorProfiles.values()) {
      const user = this.users.get(dp.userId);
      if (!user || !user.isActive || user.isBlocked || user.deletedAt) continue;
      if (params.availableOnly && !dp.isAvailable) continue;
      if (
        params.compatibleGroups &&
        params.compatibleGroups.length > 0 &&
        !params.compatibleGroups.includes(dp.bloodGroup)
      ) {
        continue;
      }
      if (params.city && !dp.city.toLowerCase().includes(params.city.toLowerCase())) {
        continue;
      }
      let dist = 0;
      if (hasCoords) {
        dist = haversineDistanceKm(params.latitude!, params.longitude!, dp.latitude, dp.longitude);
        if (dist > radius) continue;
      }
      results.push({ donorProfile: dp, user, distanceKm: dist });
    }
    return results.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 100);
  }

  async findEligibleNearbyDonors(params: {
    compatibleGroups: BloodGroup[];
    latitude: number;
    longitude: number;
    radiusKm: number;
    excludeDonorProfileIds?: string[];
  }): Promise<NearbyDonorCandidate[]> {
    const excluded = new Set(params.excludeDonorProfileIds ?? []);
    const candidates: NearbyDonorCandidate[] = [];
    for (const dp of this.donorProfiles.values()) {
      if (excluded.has(dp.id)) continue;
      if (!dp.isAvailable || dp.eligibilityStatus !== 'ELIGIBLE') continue;
      if (!params.compatibleGroups.includes(dp.bloodGroup)) continue;
      const user = this.users.get(dp.userId);
      if (!user || !user.isActive || user.isBlocked || user.deletedAt) continue;

      const dist = haversineDistanceKm(
        params.latitude,
        params.longitude,
        dp.latitude,
        dp.longitude,
      );
      if (dist <= params.radiusKm) {
        candidates.push({ donorProfile: dp, user, distanceKm: dist });
      }
    }
    return candidates.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 200);
  }

  async listAllDonorProfiles(): Promise<Array<DonorProfileRecord & { user: UserRecord }>> {
    const out: Array<DonorProfileRecord & { user: UserRecord }> = [];
    for (const dp of this.donorProfiles.values()) {
      const user = this.users.get(dp.userId);
      if (user && !user.deletedAt) out.push({ ...dp, user });
    }
    return out;
  }

  async createPatientProfile(data: {
    userId: string;
    city: string;
    relationToPatient: string;
  }): Promise<PatientProfileRecord> {
    const now = new Date();
    const rec: PatientProfileRecord = {
      id: randomUUID(),
      ...data,
      createdAt: now,
      updatedAt: now,
    };
    this.patientProfiles.set(rec.id, rec);
    return rec;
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
    const now = new Date();
    const rec: HospitalRecord = {
      id: randomUUID(),
      userId: data.userId,
      hospitalName: data.hospitalName,
      registrationNumber: data.registrationNumber,
      bloodBankLicenseNo: data.bloodBankLicenseNo ?? null,
      address: data.address,
      city: data.city,
      latitude: data.latitude,
      longitude: data.longitude,
      verificationStatus: 'PENDING',
      verifiedAt: null,
      verifiedByAdminId: null,
      createdAt: now,
      updatedAt: now,
    };
    this.hospitals.set(rec.id, rec);
    return rec;
  }

  async findHospitalByUserId(userId: string): Promise<HospitalRecord | null> {
    for (const h of this.hospitals.values()) {
      if (h.userId === userId) return h;
    }
    return null;
  }

  async findHospitalById(id: string): Promise<HospitalRecord | null> {
    return this.hospitals.get(id) ?? null;
  }

  async listHospitals(): Promise<Array<HospitalRecord & { user: UserRecord }>> {
    const out: Array<HospitalRecord & { user: UserRecord }> = [];
    for (const h of this.hospitals.values()) {
      const user = this.users.get(h.userId);
      if (user) out.push({ ...h, user });
    }
    return out;
  }

  async verifyHospital(
    hospitalId: string,
    status: HospitalVerificationStatus,
    adminId: string,
  ): Promise<HospitalRecord> {
    const h = this.hospitals.get(hospitalId);
    if (!h) throw new Error('Hospital not found');
    const updated: HospitalRecord = {
      ...h,
      verificationStatus: status,
      verifiedAt: status === 'VERIFIED' ? new Date() : null,
      verifiedByAdminId: adminId,
      updatedAt: new Date(),
    };
    this.hospitals.set(hospitalId, updated);
    return updated;
  }

  async getActiveEligibilityRule(): Promise<EligibilityRuleRecord | null> {
    const active = Array.from(this.eligibilityRules.values())
      .filter((r) => r.isActive)
      .sort((a, b) => b.version - a.version);
    return active[0] ?? null;
  }

  async listEligibilityRules(): Promise<EligibilityRuleRecord[]> {
    return Array.from(this.eligibilityRules.values()).sort((a, b) => b.version - a.version);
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
    const existing = await this.listEligibilityRules();
    const nextVersion = (existing[0]?.version ?? 0) + 1;
    if (data.isActive) {
      for (const [id, r] of this.eligibilityRules.entries()) {
        this.eligibilityRules.set(id, { ...r, isActive: false });
      }
    }
    const now = new Date();
    const created: EligibilityRuleRecord = {
      id: randomUUID(),
      version: nextVersion,
      name: data.name,
      minAgeYears: data.minAgeYears,
      maxAgeYears: data.maxAgeYears,
      minDonationIntervalDays: data.minDonationIntervalDays,
      approvedByMedicalAdvisor: data.approvedByMedicalAdvisor,
      notes: data.notes ?? null,
      isActive: data.isActive,
      effectiveFrom: now,
      createdByAdminId: data.createdByAdminId,
      createdAt: now,
    };
    this.eligibilityRules.set(created.id, created);
    return created;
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
    const now = new Date();
    const rec: BloodRequestRecord = {
      id: randomUUID(),
      requesterId: data.requesterId,
      hospitalId: data.hospitalId,
      patientName: data.patientName,
      bloodGroup: data.bloodGroup,
      component: data.component,
      unitsRequired: data.unitsRequired,
      hospitalName: data.hospitalName,
      hospitalAddress: data.hospitalAddress,
      city: data.city,
      latitude: data.latitude,
      longitude: data.longitude,
      requiredDate: data.requiredDate,
      urgency: data.urgency,
      attendantName: data.attendantName,
      attendantPhone: data.attendantPhone,
      notes: data.notes ?? null,
      hospitalVerified: data.hospitalVerified,
      status: 'WAVE_1',
      currentWave: 1,
      searchRadiusKm: data.searchRadiusKm,
      duplicateFingerprint: data.duplicateFingerprint,
      expiresAt: data.expiresAt,
      createdAt: now,
      updatedAt: now,
    };
    this.bloodRequests.set(rec.id, rec);
    return rec;
  }

  async findRecentDuplicateRequest(
    fingerprint: string,
    withinMinutes: number,
  ): Promise<BloodRequestRecord | null> {
    const cutoff = Date.now() - withinMinutes * 60 * 1000;
    for (const r of this.bloodRequests.values()) {
      if (
        r.duplicateFingerprint === fingerprint &&
        r.createdAt.getTime() >= cutoff &&
        r.status !== 'CANCELLED' &&
        r.status !== 'EXPIRED'
      ) {
        return r;
      }
    }
    return null;
  }

  async findBloodRequestById(id: string): Promise<BloodRequestRecord | null> {
    return this.bloodRequests.get(id) ?? null;
  }

  async listBloodRequests(filter?: {
    requesterId?: string;
    hospitalId?: string;
    status?: RequestStatus[];
  }): Promise<BloodRequestRecord[]> {
    return Array.from(this.bloodRequests.values())
      .filter((r) => {
        if (filter?.requesterId && r.requesterId !== filter.requesterId) return false;
        if (filter?.hospitalId && r.hospitalId !== filter.hospitalId) return false;
        if (filter?.status && !filter.status.includes(r.status)) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async updateBloodRequestState(
    requestId: string,
    patch: Partial<{ status: RequestStatus; currentWave: number; searchRadiusKm: number }>,
  ): Promise<BloodRequestRecord> {
    const existing = this.bloodRequests.get(requestId);
    if (!existing) throw new Error('Blood request not found');
    const updated = { ...existing, ...patch, updatedAt: new Date() };
    this.bloodRequests.set(requestId, updated);
    return updated;
  }

  async upsertDonorMatch(data: {
    requestId: string;
    donorProfileId: string;
    waveNumber: number;
    distanceKm: number;
    rankingScore: number;
    rankingModel: string;
  }): Promise<DonorMatchRecord> {
    const existing = await this.findMatchByRequestAndDonor(data.requestId, data.donorProfileId);
    if (existing) return existing;
    const now = new Date();
    const rec: DonorMatchRecord = {
      id: randomUUID(),
      requestId: data.requestId,
      donorProfileId: data.donorProfileId,
      waveNumber: data.waveNumber,
      distanceKm: data.distanceKm,
      rankingScore: data.rankingScore,
      rankingModel: data.rankingModel,
      status: 'NOTIFIED',
      contactRevealed: false,
      responseNote: null,
      notifiedAt: now,
      respondedAt: null,
      onTheWayAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.donorMatches.set(rec.id, rec);
    return rec;
  }

  async findMatchById(matchId: string): Promise<DonorMatchRecord | null> {
    return this.donorMatches.get(matchId) ?? null;
  }

  async findMatchByRequestAndDonor(
    requestId: string,
    donorProfileId: string,
  ): Promise<DonorMatchRecord | null> {
    for (const m of this.donorMatches.values()) {
      if (m.requestId === requestId && m.donorProfileId === donorProfileId) return m;
    }
    return null;
  }

  async listMatchesForRequest(
    requestId: string,
  ): Promise<Array<DonorMatchRecord & { donorProfile: DonorProfileRecord & { user: UserRecord } }>> {
    const out: Array<
      DonorMatchRecord & { donorProfile: DonorProfileRecord & { user: UserRecord } }
    > = [];
    for (const m of this.donorMatches.values()) {
      if (m.requestId !== requestId) continue;
      const dp = this.donorProfiles.get(m.donorProfileId);
      if (!dp) continue;
      const user = this.users.get(dp.userId);
      if (!user) continue;
      out.push({ ...m, donorProfile: { ...dp, user } });
    }
    return out.sort((a, b) => b.rankingScore - a.rankingScore);
  }

  async listMatchesForDonor(
    donorProfileId: string,
  ): Promise<Array<DonorMatchRecord & { request: BloodRequestRecord }>> {
    const out: Array<DonorMatchRecord & { request: BloodRequestRecord }> = [];
    for (const m of this.donorMatches.values()) {
      if (m.donorProfileId !== donorProfileId) continue;
      const req = this.bloodRequests.get(m.requestId);
      if (!req) continue;
      out.push({ ...m, request: req });
    }
    return out.sort((a, b) => b.notifiedAt.getTime() - a.notifiedAt.getTime());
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
    const existing = this.donorMatches.get(matchId);
    if (!existing) throw new Error('Match not found');
    const updated = { ...existing, ...patch, updatedAt: new Date() };
    this.donorMatches.set(matchId, updated);
    return updated;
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
    const now = new Date();
    const rec: DonationRecord = {
      id: randomUUID(),
      ...data,
      donatedAt: now,
      createdAt: now,
    };
    this.donations.set(rec.id, rec);
    return rec;
  }

  async listDonationsForDonor(donorProfileId: string): Promise<DonationRecord[]> {
    return Array.from(this.donations.values())
      .filter((d) => d.donorProfileId === donorProfileId)
      .sort((a, b) => b.donatedAt.getTime() - a.donatedAt.getTime());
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
    for (const existing of this.notifications.values()) {
      if (existing.idempotencyKey === data.idempotencyKey) {
        return { created: false, record: existing };
      }
    }
    const rec: NotificationRecord = {
      id: randomUUID(),
      userId: data.userId,
      requestId: data.requestId,
      channel: data.channel,
      status: data.status,
      waveNumber: data.waveNumber,
      idempotencyKey: data.idempotencyKey,
      title: data.title,
      body: data.body,
      providerMeta: data.providerMeta ?? null,
      readAt: null,
      createdAt: new Date(),
    };
    this.notifications.set(rec.id, rec);
    return { created: true, record: rec };
  }

  async listNotificationsForUser(userId: string): Promise<NotificationRecord[]> {
    return Array.from(this.notifications.values())
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 50);
  }

  async createReport(data: {
    reporterId: string;
    targetUserId?: string;
    requestId?: string;
    category: 'SPAM' | 'FAKE_REQUEST' | 'ABUSIVE_BEHAVIOR' | 'PRIVACY_CONCERN' | 'OTHER';
    description: string;
  }): Promise<ReportRecord> {
    const now = new Date();
    const rec: ReportRecord = {
      id: randomUUID(),
      reporterId: data.reporterId,
      targetUserId: data.targetUserId ?? null,
      requestId: data.requestId ?? null,
      category: data.category,
      description: data.description,
      status: 'OPEN',
      adminNotes: null,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.reports.set(rec.id, rec);
    return rec;
  }

  async listReports(): Promise<ReportRecord[]> {
    return Array.from(this.reports.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
    );
  }

  async updateReportStatus(
    reportId: string,
    status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
    adminNotes?: string,
  ): Promise<ReportRecord> {
    const r = this.reports.get(reportId);
    if (!r) throw new Error('Report not found');
    const updated: ReportRecord = {
      ...r,
      status,
      adminNotes: adminNotes ?? null,
      resolvedAt: status === 'RESOLVED' || status === 'DISMISSED' ? new Date() : null,
      updatedAt: new Date(),
    };
    this.reports.set(reportId, updated);
    return updated;
  }

  async createAuditLog(data: {
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }): Promise<AuditLogRecord> {
    const rec: AuditLogRecord = {
      id: randomUUID(),
      actorUserId: data.actorUserId,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      metadata: data.metadata ?? null,
      ipAddress: data.ipAddress ?? null,
      createdAt: new Date(),
    };
    this.auditLogs.unshift(rec);
    return rec;
  }

  async listAuditLogs(limit = 100): Promise<AuditLogRecord[]> {
    return this.auditLogs.slice(0, limit);
  }

  async createSupportTicket(data: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }): Promise<SupportTicketRecord> {
    const rec: SupportTicketRecord = {
      id: randomUUID(),
      ...data,
      createdAt: new Date(),
    };
    this.supportTickets.push(rec);
    return rec;
  }

  async getPlatformStats(): Promise<PlatformStats> {
    const donors = await this.listAllDonorProfiles();
    const requests = Array.from(this.bloodRequests.values());
    const hospitals = Array.from(this.hospitals.values());
    return {
      totalDonors: donors.length,
      availableDonors: donors.filter((d) => d.isAvailable).length,
      eligibleDonors: donors.filter((d) => d.eligibilityStatus === 'ELIGIBLE').length,
      totalRequests: requests.length,
      activeRequests: requests.filter((r) =>
        ['OPEN', 'WAVE_1', 'WAVE_2', 'ESCALATED', 'MATCHED'].includes(r.status),
      ).length,
      completedRequests: requests.filter((r) => r.status === 'COMPLETED').length,
      verifiedHospitals: hospitals.filter((h) => h.verificationStatus === 'VERIFIED').length,
      totalDonationsRecorded: this.donations.size,
    };
  }
}
