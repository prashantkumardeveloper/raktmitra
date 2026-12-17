export const BLOOD_GROUPS = [
  'A_POS',
  'A_NEG',
  'B_POS',
  'B_NEG',
  'AB_POS',
  'AB_NEG',
  'O_POS',
  'O_NEG',
] as const;

export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const BLOOD_GROUP_LABELS: Record<BloodGroup, string> = {
  A_POS: 'A+',
  A_NEG: 'A-',
  B_POS: 'B+',
  B_NEG: 'B-',
  AB_POS: 'AB+',
  AB_NEG: 'AB-',
  O_POS: 'O+',
  O_NEG: 'O-',
};

export type BloodComponent = 'RBC' | 'PLASMA' | 'PLATELETS';

export type UserRole = 'DONOR' | 'REQUESTER' | 'HOSPITAL' | 'ADMIN';

export type UrgencyLevel = 'CRITICAL' | 'URGENT' | 'STANDARD';

export type RequestStatus =
  | 'OPEN'
  | 'WAVE_1'
  | 'WAVE_2'
  | 'ESCALATED'
  | 'MATCHED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type MatchStatus =
  | 'NOTIFIED'
  | 'ACCEPTED'
  | 'ON_THE_WAY'
  | 'DECLINED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'EXPIRED';

export type EligibilityStatus =
  | 'ELIGIBLE'
  | 'PENDING_VERIFICATION'
  | 'INELIGIBLE_AGE'
  | 'INELIGIBLE_INTERVAL'
  | 'TEMPORARILY_DEFERRED';

export type HospitalVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED' | 'SUSPENDED';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';

export interface EligibilityRuleConfig {
  id: string;
  version: number;
  name: string;
  minAgeYears: number;
  maxAgeYears: number;
  minDonationIntervalDays: number;
  isActive: boolean;
  approvedByMedicalAdvisor: string | null;
  effectiveFrom: string;
}

export interface EligibilityEvaluationInput {
  dateOfBirth: Date | string | null | undefined;
  lastDonationDate: Date | string | null | undefined;
  isFirstTimeDonorConfirmed?: boolean;
  medicalInfoVerified?: boolean;
  temporaryDeferralUntil?: Date | string | null;
  deferralReason?: string | null;
  referenceDate?: Date;
}

export interface EligibilityEvaluationResult {
  status: EligibilityStatus;
  isEligible: boolean;
  ruleId: string | null;
  ruleVersion: number | null;
  reasons: string[];
  nextEligibleDate: string | null;
  evaluatedAt: string;
}
