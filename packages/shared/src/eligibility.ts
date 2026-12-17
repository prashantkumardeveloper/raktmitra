import type {
  EligibilityEvaluationInput,
  EligibilityEvaluationResult,
  EligibilityRuleConfig,
} from './types.js';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function toValidDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function calculateAgeYears(dob: Date, referenceDate: Date): number {
  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && referenceDate.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

/**
 * Evaluates donor eligibility strictly against an admin-configured, medically approved rule version.
 * Never invents hard-coded donation intervals or age limits.
 * Never marks a donor as ELIGIBLE when required medical facts or rule approval are missing.
 */
export function evaluateDonorEligibility(
  input: EligibilityEvaluationInput,
  rule: EligibilityRuleConfig | null | undefined,
): EligibilityEvaluationResult {
  const now = input.referenceDate ?? new Date();
  const evaluatedAt = now.toISOString();

  // Require an active, medically approved rule configuration
  if (!rule || !rule.isActive || !rule.approvedByMedicalAdvisor?.trim()) {
    return {
      status: 'PENDING_VERIFICATION',
      isEligible: false,
      ruleId: rule?.id ?? null,
      ruleVersion: rule?.version ?? null,
      reasons: [
        'No active, medically approved eligibility rule configuration is currently available.',
      ],
      nextEligibleDate: null,
      evaluatedAt,
    };
  }

  // Check active temporary deferral first
  const deferralUntil = toValidDate(input.temporaryDeferralUntil);
  if (deferralUntil && deferralUntil.getTime() > now.getTime()) {
    return {
      status: 'TEMPORARILY_DEFERRED',
      isEligible: false,
      ruleId: rule.id,
      ruleVersion: rule.version,
      reasons: [
        input.deferralReason
          ? `Temporary medical deferral active: ${input.deferralReason}`
          : 'Temporary medical deferral is currently active.',
      ],
      nextEligibleDate: deferralUntil.toISOString(),
      evaluatedAt,
    };
  }

  // Never mark a medically uncertain donor as definitely eligible
  const dob = toValidDate(input.dateOfBirth);
  if (!dob) {
    return {
      status: 'PENDING_VERIFICATION',
      isEligible: false,
      ruleId: rule.id,
      ruleVersion: rule.version,
      reasons: ['Date of birth is missing or invalid; eligibility pending verification.'],
      nextEligibleDate: null,
      evaluatedAt,
    };
  }

  if (input.medicalInfoVerified === false) {
    return {
      status: 'PENDING_VERIFICATION',
      isEligible: false,
      ruleId: rule.id,
      ruleVersion: rule.version,
      reasons: ['Donor health questionnaire or verification is incomplete.'],
      nextEligibleDate: null,
      evaluatedAt,
    };
  }

  // Age check against configured rule bounds
  const ageYears = calculateAgeYears(dob, now);
  if (ageYears < rule.minAgeYears || ageYears > rule.maxAgeYears) {
    return {
      status: 'INELIGIBLE_AGE',
      isEligible: false,
      ruleId: rule.id,
      ruleVersion: rule.version,
      reasons: [
        `Donor age (${ageYears} yrs) is outside approved rule bounds (${rule.minAgeYears}-${rule.maxAgeYears} yrs, rule v${rule.version}).`,
      ],
      nextEligibleDate: null,
      evaluatedAt,
    };
  }

  // Donation interval check
  const lastDonation = toValidDate(input.lastDonationDate);
  if (input.lastDonationDate === undefined) {
    return {
      status: 'PENDING_VERIFICATION',
      isEligible: false,
      ruleId: rule.id,
      ruleVersion: rule.version,
      reasons: ['Last donation history is unconfirmed; eligibility pending verification.'],
      nextEligibleDate: null,
      evaluatedAt,
    };
  }

  if (lastDonation === null && !input.isFirstTimeDonorConfirmed) {
    return {
      status: 'PENDING_VERIFICATION',
      isEligible: false,
      ruleId: rule.id,
      ruleVersion: rule.version,
      reasons: ['Prior donation status is unverified; eligibility pending verification.'],
      nextEligibleDate: null,
      evaluatedAt,
    };
  }

  if (lastDonation) {
    if (lastDonation.getTime() > now.getTime()) {
      return {
        status: 'PENDING_VERIFICATION',
        isEligible: false,
        ruleId: rule.id,
        ruleVersion: rule.version,
        reasons: ['Last donation date is in the future; pending verification.'],
        nextEligibleDate: null,
        evaluatedAt,
      };
    }

    const daysSinceLast = Math.floor((now.getTime() - lastDonation.getTime()) / MS_PER_DAY);
    if (daysSinceLast < rule.minDonationIntervalDays) {
      const nextEligible = new Date(
        lastDonation.getTime() + rule.minDonationIntervalDays * MS_PER_DAY,
      );
      return {
        status: 'INELIGIBLE_INTERVAL',
        isEligible: false,
        ruleId: rule.id,
        ruleVersion: rule.version,
        reasons: [
          `Only ${daysSinceLast} days elapsed since last donation; rule v${rule.version} requires ${rule.minDonationIntervalDays} days.`,
        ],
        nextEligibleDate: nextEligible.toISOString(),
        evaluatedAt,
      };
    }
  }

  return {
    status: 'ELIGIBLE',
    isEligible: true,
    ruleId: rule.id,
    ruleVersion: rule.version,
    reasons: [`Meets all criteria under approved eligibility rule v${rule.version}.`],
    nextEligibleDate: null,
    evaluatedAt,
  };
}
