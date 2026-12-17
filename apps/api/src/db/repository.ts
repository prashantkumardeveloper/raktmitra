import type {
  BloodComponent,
  BloodGroup,
  EligibilityStatus,
  HospitalVerificationStatus,
  MatchStatus,
  NotificationChannel,
  RequestStatus,
  UrgencyLevel,
  UserRole,
} from '@raktmitra/shared';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  phone: string;
  role: UserRole;
  isActive: boolean;
  isBlocked: boolean;
  blockedReason: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface DonorProfileRecord {
  id: string;
  userId: string;
  bloodGroup: BloodGroup;
  dateOfBirth: Date;
  city: string;
  areaLabel: string;
  latitude: number;
  longitude: number;
  coarseLatitude: number;
  coarseLongitude: number;
  isAvailable: boolean;
  lastDonationDate: Date | null;
  isFirstTimeDonorConfirmed: boolean;
  medicalInfoVerified: boolean;
  temporaryDeferralUntil: Date | null;
  deferralReason: string | null;
  eligibilityStatus: EligibilityStatus;
  eligibilityRuleVersion: number | null;
  eligibilityEvaluatedAt: Date | null;
  historicalResponseRate: number;
  totalDonationsCount: number;
  pushSubscriptionJson: string | null;
  createdAt: Date;
  updatedAt: Date;
  user?: UserRecord;
}

export interface PatientProfileRecord {
  id: string;
  userId: string;
  city: string;
  relationToPatient: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface HospitalRecord {
  id: string;
  userId: string;
  hospitalName: string;
  registrationNumber: string;
  bloodBankLicenseNo: string | null;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
  verificationStatus: HospitalVerificationStatus;
  verifiedAt: Date | null;
  verifiedByAdminId: string | null;
  createdAt: Date;
  updatedAt: Date;
  user?: UserRecord;
}

export interface BloodRequestRecord {
  id: string;
  requesterId: string;
  hospitalId: string | null;
  patientName: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsRequired: number;
  hospitalName: string;
  hospitalAddress: string;
  city: string;
  latitude: number;
  longitude: number;
  requiredDate: Date;
  urgency: UrgencyLevel;
  attendantName: string;
  attendantPhone: string;
  notes: string | null;
  hospitalVerified: boolean;
  status: RequestStatus;
  currentWave: number;
  searchRadiusKm: number;
  duplicateFingerprint: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface DonorMatchRecord {
  id: string;
  requestId: string;
  donorProfileId: string;
  waveNumber: number;
  distanceKm: number;
  rankingScore: number;
  rankingModel: string;
  status: MatchStatus;
  contactRevealed: boolean;
  responseNote: string | null;
  notifiedAt: Date;
  respondedAt: Date | null;
  onTheWayAt: Date | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  donorProfile?: DonorProfileRecord;
  request?: BloodRequestRecord;
}

export interface DonationRecord {
  id: string;
  donorProfileId: string;
  requestId: string | null;
  bloodGroup: BloodGroup;
  unitsDonated: number;
  hospitalName: string;
  donatedAt: Date;
  eligibilityRuleVer: number | null;
  verifiedByHospital: boolean;
  createdAt: Date;
}

export interface EligibilityRuleRecord {
  id: string;
  version: number;
  name: string;
  minAgeYears: number;
  maxAgeYears: number;
  minDonationIntervalDays: number;
  approvedByMedicalAdvisor: string;
  notes: string | null;
  isActive: boolean;
  effectiveFrom: Date;
  createdByAdminId: string | null;
  createdAt: Date;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  requestId: string | null;
  channel: NotificationChannel;
  status: 'QUEUED' | 'SENT' | 'SKIPPED_UNCONFIGURED' | 'FAILED';
  waveNumber: number;
  idempotencyKey: string;
  title: string;
  body: string;
  providerMeta: string | null;
  readAt: Date | null;
  createdAt: Date;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetUserId: string | null;
  requestId: string | null;
  category: 'SPAM' | 'FAKE_REQUEST' | 'ABUSIVE_BEHAVIOR' | 'PRIVACY_CONCERN' | 'OTHER';
  description: string;
  status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';
  adminNotes: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: Date;
}

export interface UserConsentRecord {
  id: string;
  userId: string;
  consentType: string;
  consentVersion: string;
  granted: boolean;
  dataRetentionDays: number;
  grantedAt: Date;
  revokedAt: Date | null;
}

export interface SupportTicketRecord {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: Date;
}

export interface NearbyDonorCandidate {
  donorProfile: DonorProfileRecord;
  user: UserRecord;
  distanceKm: number;
}

export interface PlatformStats {
  totalDonors: number;
  availableDonors: number;
  eligibleDonors: number;
  totalRequests: number;
  activeRequests: number;
  completedRequests: number;
  verifiedHospitals: number;
  totalDonationsRecorded: number;
}

export function coarsenCoordinate(coord: number): number {
  return Math.round(coord * 100) / 100;
}

export interface IRaktMitraRepository {
  // Users
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserByPhone(phone: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(data: {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string;
    role: UserRole;
  }): Promise<UserRecord>;
  updateUserBlockStatus(userId: string, isBlocked: boolean, reason: string | null): Promise<UserRecord>;
  softDeleteUserAccount(userId: string): Promise<void>;
  listUsers(role?: UserRole): Promise<UserRecord[]>;

  // Consents
  createConsent(data: {
    userId: string;
    consentType: string;
    consentVersion: string;
    granted: boolean;
    dataRetentionDays?: number;
  }): Promise<UserConsentRecord>;
  listUserConsents(userId: string): Promise<UserConsentRecord[]>;
  updateConsent(userId: string, consentType: string, granted: boolean, dataRetentionDays?: number): Promise<UserConsentRecord>;

  // Donor profiles
  createDonorProfile(data: {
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
  }): Promise<DonorProfileRecord>;
  findDonorProfileByUserId(userId: string): Promise<DonorProfileRecord | null>;
  findDonorProfileById(id: string): Promise<DonorProfileRecord | null>;
  updateDonorProfile(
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
  ): Promise<DonorProfileRecord>;
  searchPublicDonors(params: {
    compatibleGroups?: BloodGroup[];
    city?: string;
    availableOnly?: boolean;
    latitude?: number;
    longitude?: number;
    radiusKm?: number;
  }): Promise<NearbyDonorCandidate[]>;
  findEligibleNearbyDonors(params: {
    compatibleGroups: BloodGroup[];
    latitude: number;
    longitude: number;
    radiusKm: number;
    excludeDonorProfileIds?: string[];
  }): Promise<NearbyDonorCandidate[]>;
  listAllDonorProfiles(): Promise<Array<DonorProfileRecord & { user: UserRecord }>>;

  // Patient profiles & Hospitals
  createPatientProfile(data: {
    userId: string;
    city: string;
    relationToPatient: string;
  }): Promise<PatientProfileRecord>;
  createHospital(data: {
    userId: string;
    hospitalName: string;
    registrationNumber: string;
    bloodBankLicenseNo?: string;
    address: string;
    city: string;
    latitude: number;
    longitude: number;
  }): Promise<HospitalRecord>;
  findHospitalByUserId(userId: string): Promise<HospitalRecord | null>;
  findHospitalById(id: string): Promise<HospitalRecord | null>;
  listHospitals(): Promise<Array<HospitalRecord & { user: UserRecord }>>;
  verifyHospital(
    hospitalId: string,
    status: HospitalVerificationStatus,
    adminId: string,
  ): Promise<HospitalRecord>;

  // Eligibility Rules
  getActiveEligibilityRule(): Promise<EligibilityRuleRecord | null>;
  listEligibilityRules(): Promise<EligibilityRuleRecord[]>;
  createEligibilityRule(data: {
    name: string;
    minAgeYears: number;
    maxAgeYears: number;
    minDonationIntervalDays: number;
    approvedByMedicalAdvisor: string;
    notes?: string;
    isActive: boolean;
    createdByAdminId: string;
  }): Promise<EligibilityRuleRecord>;

  // Blood Requests & Matches
  createBloodRequest(data: {
    requesterId: string;
    hospitalId: string | null;
    patientName: string;
    bloodGroup: BloodGroup;
    component: BloodComponent;
    unitsRequired: number;
    hospitalName: string;
    hospitalAddress: string;
    city: string;
    latitude: number;
    longitude: number;
    requiredDate: Date;
    urgency: UrgencyLevel;
    attendantName: string;
    attendantPhone: string;
    notes?: string;
    hospitalVerified: boolean;
    duplicateFingerprint: string;
    expiresAt: Date;
    searchRadiusKm: number;
  }): Promise<BloodRequestRecord>;
  findRecentDuplicateRequest(fingerprint: string, withinMinutes: number): Promise<BloodRequestRecord | null>;
  findBloodRequestById(id: string): Promise<BloodRequestRecord | null>;
  listBloodRequests(filter?: {
    requesterId?: string;
    hospitalId?: string;
    status?: RequestStatus[];
  }): Promise<BloodRequestRecord[]>;
  updateBloodRequestState(
    requestId: string,
    patch: Partial<{
      status: RequestStatus;
      currentWave: number;
      searchRadiusKm: number;
    }>,
  ): Promise<BloodRequestRecord>;

  // Matches
  upsertDonorMatch(data: {
    requestId: string;
    donorProfileId: string;
    waveNumber: number;
    distanceKm: number;
    rankingScore: number;
    rankingModel: string;
  }): Promise<DonorMatchRecord>;
  findMatchById(matchId: string): Promise<DonorMatchRecord | null>;
  findMatchByRequestAndDonor(requestId: string, donorProfileId: string): Promise<DonorMatchRecord | null>;
  listMatchesForRequest(requestId: string): Promise<Array<DonorMatchRecord & { donorProfile: DonorProfileRecord & { user: UserRecord } }>>;
  listMatchesForDonor(donorProfileId: string): Promise<Array<DonorMatchRecord & { request: BloodRequestRecord }>>;
  updateDonorMatchStatus(
    matchId: string,
    patch: Partial<{
      status: MatchStatus;
      contactRevealed: boolean;
      responseNote: string | null;
      respondedAt: Date;
      onTheWayAt: Date;
      cancelledAt: Date;
    }>,
  ): Promise<DonorMatchRecord>;

  // Donations
  createDonation(data: {
    donorProfileId: string;
    requestId: string | null;
    bloodGroup: BloodGroup;
    unitsDonated: number;
    hospitalName: string;
    eligibilityRuleVer: number | null;
    verifiedByHospital: boolean;
  }): Promise<DonationRecord>;
  listDonationsForDonor(donorProfileId: string): Promise<DonationRecord[]>;

  // Notifications
  createNotificationIdempotent(data: {
    userId: string;
    requestId: string | null;
    channel: NotificationChannel;
    status: 'QUEUED' | 'SENT' | 'SKIPPED_UNCONFIGURED' | 'FAILED';
    waveNumber: number;
    idempotencyKey: string;
    title: string;
    body: string;
    providerMeta?: string;
  }): Promise<{ created: boolean; record: NotificationRecord }>;
  listNotificationsForUser(userId: string): Promise<NotificationRecord[]>;

  // Reports, Audit Logs, Support & Stats
  createReport(data: {
    reporterId: string;
    targetUserId?: string;
    requestId?: string;
    category: 'SPAM' | 'FAKE_REQUEST' | 'ABUSIVE_BEHAVIOR' | 'PRIVACY_CONCERN' | 'OTHER';
    description: string;
  }): Promise<ReportRecord>;
  listReports(): Promise<ReportRecord[]>;
  updateReportStatus(
    reportId: string,
    status: 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED',
    adminNotes?: string,
  ): Promise<ReportRecord>;
  createAuditLog(data: {
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }): Promise<AuditLogRecord>;
  listAuditLogs(limit?: number): Promise<AuditLogRecord[]>;
  createSupportTicket(data: {
    name: string;
    email: string;
    subject: string;
    message: string;
  }): Promise<SupportTicketRecord>;
  getPlatformStats(): Promise<PlatformStats>;
}
