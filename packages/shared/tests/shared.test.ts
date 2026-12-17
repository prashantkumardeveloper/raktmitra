import { describe, expect, it } from 'vitest';
import {
  BLOOD_GROUPS,
  LogisticRegressionPredictor,
  RuleBasedDonorRanker,
  evaluateDonorEligibility,
  evaluatePredictorAgainstBaseline,
  getCompatibleDonorGroups,
  isCompatibleDonation,
  type EligibilityRuleConfig,
} from '../src/index.js';

const approvedRule: EligibilityRuleConfig = {
  id: 'rule-v1',
  version: 1,
  name: 'Standard National Blood Bank Approved RBC Rule',
  minAgeYears: 18,
  maxAgeYears: 65,
  minDonationIntervalDays: 90,
  isActive: true,
  approvedByMedicalAdvisor: 'Dr. A. Sen (Blood Bank Medical Officer)',
  effectiveFrom: '2026-01-01T00:00:00.000Z',
};

describe('Blood Group Compatibility Matrix', () => {
  it('supports all 8 blood groups for RBC compatibility', () => {
    expect(BLOOD_GROUPS).toHaveLength(8);
    expect(getCompatibleDonorGroups('O_NEG', 'RBC')).toEqual(['O_NEG']);
    expect(getCompatibleDonorGroups('AB_POS', 'RBC')).toHaveLength(8);
    expect(isCompatibleDonation('O_NEG', 'A_POS', 'RBC')).toBe(true);
    expect(isCompatibleDonation('A_POS', 'O_NEG', 'RBC')).toBe(false);
    expect(isCompatibleDonation('B_NEG', 'AB_NEG', 'RBC')).toBe(true);
    expect(isCompatibleDonation('B_POS', 'AB_NEG', 'RBC')).toBe(false);
  });

  it('keeps Plasma compatibility strictly separate from RBC compatibility', () => {
    // O_NEG is universal RBC donor, NOT universal Plasma donor
    expect(isCompatibleDonation('O_NEG', 'AB_POS', 'RBC')).toBe(true);
    expect(isCompatibleDonation('O_NEG', 'AB_POS', 'PLASMA')).toBe(false);
    // AB is universal Plasma donor for O recipient
    expect(isCompatibleDonation('AB_NEG', 'O_POS', 'PLASMA')).toBe(true);
    expect(isCompatibleDonation('AB_NEG', 'O_POS', 'RBC')).toBe(false);
  });
});

describe('Configurable Eligibility Rules Engine', () => {
  const refDate = new Date('2026-12-17T00:00:00.000Z');

  it('marks donor PENDING_VERIFICATION when rule is unapproved or missing', () => {
    const unapprovedRule: EligibilityRuleConfig = {
      ...approvedRule,
      approvedByMedicalAdvisor: null,
    };
    const res = evaluateDonorEligibility(
      {
        dateOfBirth: '1996-05-10',
        lastDonationDate: null,
        isFirstTimeDonorConfirmed: true,
        medicalInfoVerified: true,
        referenceDate: refDate,
      },
      unapprovedRule,
    );
    expect(res.status).toBe('PENDING_VERIFICATION');
    expect(res.isEligible).toBe(false);
  });

  it('never marks medically uncertain donor as eligible', () => {
    const res = evaluateDonorEligibility(
      {
        dateOfBirth: '1995-01-01',
        lastDonationDate: undefined,
        medicalInfoVerified: false,
        referenceDate: refDate,
      },
      approvedRule,
    );
    expect(res.status).toBe('PENDING_VERIFICATION');
    expect(res.isEligible).toBe(false);
    expect(res.ruleVersion).toBe(1);
  });

  it('enforces age bounds and donation interval from rule config and stores ruleVersion', () => {
    const tooYoung = evaluateDonorEligibility(
      {
        dateOfBirth: '2010-01-01',
        lastDonationDate: null,
        isFirstTimeDonorConfirmed: true,
        medicalInfoVerified: true,
        referenceDate: refDate,
      },
      approvedRule,
    );
    expect(tooYoung.status).toBe('INELIGIBLE_AGE');
    expect(tooYoung.ruleVersion).toBe(1);

    const recentDonor = evaluateDonorEligibility(
      {
        dateOfBirth: '1994-06-01',
        lastDonationDate: '2026-11-01T00:00:00.000Z',
        medicalInfoVerified: true,
        referenceDate: refDate,
      },
      approvedRule,
    );
    expect(recentDonor.status).toBe('INELIGIBLE_INTERVAL');
    expect(recentDonor.nextEligibleDate).not.toBeNull();
  });

  it('handles temporary deferrals and eligible donors properly', () => {
    const deferred = evaluateDonorEligibility(
      {
        dateOfBirth: '1994-06-01',
        lastDonationDate: '2026-01-01T00:00:00.000Z',
        medicalInfoVerified: true,
        temporaryDeferralUntil: '2027-01-15T00:00:00.000Z',
        deferralReason: 'Recent dental procedure',
        referenceDate: refDate,
      },
      approvedRule,
    );
    expect(deferred.status).toBe('TEMPORARILY_DEFERRED');
    expect(deferred.isEligible).toBe(false);

    const eligible = evaluateDonorEligibility(
      {
        dateOfBirth: '1994-06-01',
        lastDonationDate: '2026-06-01T00:00:00.000Z',
        medicalInfoVerified: true,
        referenceDate: refDate,
      },
      approvedRule,
    );
    expect(eligible.status).toBe('ELIGIBLE');
    expect(eligible.isEligible).toBe(true);
    expect(eligible.ruleVersion).toBe(1);
  });
});

describe('Extensible Donor Ranking & Baseline Gate', () => {
  it('ranks closer, available exact-match donors higher and evaluates ML candidates against baseline', () => {
    const ranker = new RuleBasedDonorRanker();
    const close = ranker.predictScore({
      donorId: 'd1',
      distanceKm: 2,
      isAvailable: true,
      isExactBloodMatch: true,
      historicalResponseRate: 0.9,
      recentDeclinesCount: 0,
      hourOfDay: 14,
    });
    const far = ranker.predictScore({
      donorId: 'd2',
      distanceKm: 25,
      isAvailable: true,
      isExactBloodMatch: false,
      historicalResponseRate: 0.4,
      recentDeclinesCount: 2,
      hourOfDay: 14,
    });
    expect(close).toBeGreaterThan(far);

    const candidateModel = new LogisticRegressionPredictor({
      intercept: -0.5,
      distanceKm: -0.1,
      isAvailable: 1.5,
      historicalResponseRate: 1.2,
      nightHourPenalty: -0.4,
    });

    const report = evaluatePredictorAgainstBaseline(candidateModel, [
      {
        candidate: {
          donorId: 'd1',
          distanceKm: 2,
          isAvailable: true,
          isExactBloodMatch: true,
          historicalResponseRate: 0.9,
          recentDeclinesCount: 0,
          hourOfDay: 12,
        },
        respondedPositive: true,
      },
      {
        candidate: {
          donorId: 'd2',
          distanceKm: 40,
          isAvailable: false,
          isExactBloodMatch: false,
          historicalResponseRate: 0.1,
          recentDeclinesCount: 3,
          hourOfDay: 2,
        },
        respondedPositive: false,
      },
    ]);
    expect(report.baselineAccuracy).toBeGreaterThan(0);
    expect(typeof report.passesBaselineGate).toBe('boolean');
  });
});
