import { describe, expect, it } from 'vitest';
import {
  BLOOD_GROUPS,
  RuleBasedDonorRanker,
  evaluateDonorEligibility,
  getCompatibleDonorGroups,
  type EligibilityRuleConfig,
} from '@raktmitra/shared';
import { MemoryRepository } from '../src/db/memoryRepository.js';

/**
 * Large-scale synthetic stress simulator (never uses real patient data).
 * Generates 3,000 synthetic donors and 250 synthetic requests across metro clusters
 * to verify compatibility, eligibility enforcement, geospatial radius filtering, and ranking latency.
 */
describe('RaktMitra High-Volume Synthetic Donor & Request Simulator', () => {
  it('simulates 3,000 synthetic donors and 250 blood requests within strict latency & accuracy bounds', async () => {
    const repo = new MemoryRepository();
    const rule: EligibilityRuleConfig = {
      id: 'sim-rule-1',
      version: 1,
      name: 'Simulator Standard Rule',
      minAgeYears: 18,
      maxAgeYears: 65,
      minDonationIntervalDays: 90,
      isActive: true,
      approvedByMedicalAdvisor: 'Dr. Simulator Medical Officer',
      effectiveFrom: '2026-01-01T00:00:00.000Z',
    };

    const totalDonors = 3000;
    const baseLat = 28.6139;
    const baseLng = 77.209;
    const now = new Date('2026-12-17T00:00:00.000Z');

    // Generate 3,000 synthetic donors
    for (let i = 0; i < totalDonors; i += 1) {
      const bloodGroup = BLOOD_GROUPS[i % BLOOD_GROUPS.length]!;
      const isRecent = i % 5 === 0; // 20% in interval deferral
      const lastDonationDate = isRecent ? '2026-11-10T00:00:00.000Z' : '2026-05-01T00:00:00.000Z';
      const isAvailable = i % 4 !== 0; // 75% available

      // Spread within ~25km jitter around Delhi coordinates
      const latOffset = (((i * 37) % 400) - 200) * 0.001;
      const lngOffset = (((i * 53) % 400) - 200) * 0.001;

      const user = await repo.createUser({
        email: `synth.donor.${i}@sim.raktmitra.local`,
        passwordHash: 'hash',
        fullName: `Synthetic Donor ${i}`,
        phone: `+91800${String(i).padStart(7, '0')}`,
        role: 'DONOR',
      });

      const evalRes = evaluateDonorEligibility(
        {
          dateOfBirth: '1993-01-15',
          lastDonationDate,
          medicalInfoVerified: true,
          referenceDate: now,
        },
        rule,
      );

      await repo.createDonorProfile({
        userId: user.id,
        bloodGroup,
        dateOfBirth: new Date('1993-01-15'),
        city: 'New Delhi',
        areaLabel: `Zone-${i % 30}`,
        latitude: baseLat + latOffset,
        longitude: baseLng + lngOffset,
        isAvailable,
        lastDonationDate: new Date(lastDonationDate),
        isFirstTimeDonorConfirmed: false,
        medicalInfoVerified: true,
        eligibilityStatus: evalRes.status,
        eligibilityRuleVersion: evalRes.ruleVersion,
        eligibilityEvaluatedAt: now,
      });
    }

    const ranker = new RuleBasedDonorRanker();
    const startMs = performance.now();
    let totalMatchesEvaluated = 0;

    // Simulate 250 emergency requests across Wave 1 (5km) and Wave 2 (15km)
    for (let r = 0; r < 250; r += 1) {
      const targetGroup = BLOOD_GROUPS[r % BLOOD_GROUPS.length]!;
      const compatible = [...getCompatibleDonorGroups(targetGroup, 'RBC')];
      const reqLat = baseLat + (((r * 19) % 100) - 50) * 0.001;
      const reqLng = baseLng + (((r * 23) % 100) - 50) * 0.001;

      const wave1 = await repo.findEligibleNearbyDonors({
        compatibleGroups: compatible,
        latitude: reqLat,
        longitude: reqLng,
        radiusKm: 5,
      });

      for (const candidate of wave1) {
        expect(candidate.donorProfile.eligibilityStatus).toBe('ELIGIBLE');
        expect(candidate.donorProfile.isAvailable).toBe(true);
        expect(compatible).toContain(candidate.donorProfile.bloodGroup);
        expect(candidate.distanceKm).toBeLessThanOrEqual(5);

        const score = ranker.predictScore({
          donorId: candidate.donorProfile.id,
          distanceKm: candidate.distanceKm,
          isAvailable: candidate.donorProfile.isAvailable,
          isExactBloodMatch: candidate.donorProfile.bloodGroup === targetGroup,
          historicalResponseRate: candidate.donorProfile.historicalResponseRate,
          recentDeclinesCount: 0,
          hourOfDay: 14,
        });
        expect(score).toBeGreaterThan(0);
        totalMatchesEvaluated += 1;
      }
    }

    const elapsedMs = performance.now() - startMs;
    expect(totalMatchesEvaluated).toBeGreaterThan(1000);
    expect(elapsedMs).toBeLessThan(10000);
  });
});
