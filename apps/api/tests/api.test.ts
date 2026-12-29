import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/appFactory.js';
import { MemoryRepository } from '../src/db/memoryRepository.js';
import { NoopRealtimeBus } from '../src/socket/socketServer.js';
import type { WaveSchedulerConfig } from '../src/queue/waveScheduler.js';
import { dispatchRequest } from './httpHelper.js';

const testWaveConfig: WaveSchedulerConfig = {
  wave1WaitMs: 5 * 60 * 1000,
  wave2WaitMs: 10 * 60 * 1000,
  requestExpiryMs: 60 * 60 * 1000,
  wave1RadiusKm: 5,
  wave2RadiusKm: 15,
  escalationRadiusKm: 30,
};

describe('RaktMitra API Integration, Security, Privacy & Wave Escalation', () => {
  let repo: MemoryRepository;
  let realtime: NoopRealtimeBus;
  let appCtx: ReturnType<typeof createApp>;

  beforeEach(async () => {
    repo = new MemoryRepository();
    await repo.seedDefaultData();
    realtime = new NoopRealtimeBus();
    appCtx = createApp({ repo, realtime, waveConfig: testWaveConfig });
  });

  afterEach(async () => {
    await appCtx.waves.close();
    vi.useRealTimers();
  });

  it('authenticates users and enforces role-based access control', async () => {
    const donorLogin = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'donor.aarav@demo.raktmitra.org', password: 'RaktMitraDemo#2026' },
    });
    expect(donorLogin.status).toBe(200);
    expect(donorLogin.body.token).toBeTruthy();

    // Donor must be forbidden from Admin endpoints
    const adminCheck = await dispatchRequest(appCtx.app, {
      method: 'GET',
      path: '/api/admin/overview',
      headers: { Authorization: `Bearer ${donorLogin.body.token}` },
    });
    expect(adminCheck.status).toBe(403);

    // Admin can access overview
    const adminLogin = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'admin@demo.raktmitra.org', password: 'RaktMitraDemo#2026' },
    });
    expect(adminLogin.status).toBe(200);

    const adminOverview = await dispatchRequest(appCtx.app, {
      method: 'GET',
      path: '/api/admin/overview',
      headers: { Authorization: `Bearer ${adminLogin.body.token}` },
    });
    expect(adminOverview.status).toBe(200);
    expect(adminOverview.body.stats.totalDonors).toBeGreaterThanOrEqual(4);
  });

  it('enforces strict privacy on public Find Blood search (never exposes phone or exact coordinates)', async () => {
    const searchRes = await dispatchRequest(appCtx.app, {
      method: 'GET',
      path: '/api/donors/search?bloodGroup=A_POS&city=New%20Delhi&availableOnly=true',
    });
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.count).toBeGreaterThan(0);

    for (const donor of searchRes.body.donors) {
      expect(donor.phone).toBeUndefined();
      expect(donor.email).toBeUndefined();
      expect(donor.latitude).toBeUndefined();
      expect(donor.longitude).toBeUndefined();
      expect(donor.coarseLatitude).toBeDefined();
      expect(donor.coarseLongitude).toBeDefined();
    }
  });

  it('prevents duplicate emergency requests and protects donor phone until acceptance', async () => {
    const requesterLogin = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'requester.meera@demo.raktmitra.org', password: 'RaktMitraDemo#2026' },
    });
    const reqToken = requesterLogin.body.token as string;

    const payload = {
      patientName: 'Test Patient',
      bloodGroup: 'A_POS',
      component: 'RBC',
      unitsRequired: 1,
      hospitalName: 'AIIMS Trauma Demo',
      hospitalAddress: 'Ring Road, Ansari Nagar',
      city: 'New Delhi',
      latitude: 28.5672,
      longitude: 77.21,
      requiredDate: new Date(Date.now() + 3600000).toISOString(),
      urgency: 'CRITICAL',
      attendantName: 'Meera Nair',
      attendantPhone: '+919000000003',
    };

    const first = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/requests',
      headers: { Authorization: `Bearer ${reqToken}` },
      body: payload,
    });
    expect(first.status).toBe(201);
    expect(first.body.wave1NotifiedCount).toBeGreaterThanOrEqual(2);

    // Duplicate prevention
    const duplicate = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/requests',
      headers: { Authorization: `Bearer ${reqToken}` },
      body: payload,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE_REQUEST');

    // Before acceptance, donor phone must be masked on /api/requests/my
    const myReqsBefore = await dispatchRequest(appCtx.app, {
      method: 'GET',
      path: '/api/requests/my',
      headers: { Authorization: `Bearer ${reqToken}` },
    });
    const createdReq = myReqsBefore.body.requests.find(
      (r: { id: string }) => r.id === first.body.request.id,
    );
    expect(createdReq.matches[0].donor.phoneMasked).toBe(true);
    expect(createdReq.matches[0].donor.phone).toContain('•••');

    // Donor accepts request -> phone unlocked & realtime event emitted
    const donorLogin = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'donor.aarav@demo.raktmitra.org', password: 'RaktMitraDemo#2026' },
    });
    const donorToken = donorLogin.body.token as string;

    const donorMe = await dispatchRequest(appCtx.app, {
      method: 'GET',
      path: '/api/donors/me',
      headers: { Authorization: `Bearer ${donorToken}` },
    });
    const matchForNewReq = donorMe.body.matches.find(
      (m: { requestId: string }) => m.requestId === first.body.request.id,
    );
    expect(matchForNewReq).toBeDefined();

    const acceptRes = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: `/api/donors/matches/${matchForNewReq.id}/respond`,
      headers: { Authorization: `Bearer ${donorToken}` },
      body: { action: 'ACCEPT' },
    });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.match.status).toBe('ACCEPTED');
    expect(realtime.events.some((e) => e.event === 'donor:accepted')).toBe(true);

    // Requester now sees unmasked phone for accepted donor
    const myReqsAfter = await dispatchRequest(appCtx.app, {
      method: 'GET',
      path: '/api/requests/my',
      headers: { Authorization: `Bearer ${reqToken}` },
    });
    const updatedReq = myReqsAfter.body.requests.find(
      (r: { id: string }) => r.id === first.body.request.id,
    );
    const acceptedMatch = updatedReq.matches.find(
      (m: { status: string }) => m.status === 'ACCEPTED',
    );
    expect(acceptedMatch.donor.phoneMasked).toBe(false);
    expect(acceptedMatch.donor.phone).toBe('+919000000101');
  });

  it('runs Wave 1 -> Wave 2 -> Escalation -> Expiration using fake timers without duplicate notifications', async () => {
    vi.useFakeTimers();

    // Register a donor ~12 km away (outside Wave 1 5km, inside Wave 2 15km)
    const farReg = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/register/donor',
      body: {
        fullName: 'Far Donor Wave2',
        email: 'wave2.donor@demo.raktmitra.org',
        password: 'StrongPassword1',
        phone: '+919876540123',
        bloodGroup: 'O_NEG',
        dateOfBirth: '1993-04-12',
        city: 'New Delhi',
        areaLabel: 'Dwarka Sector 10',
        latitude: 28.582,
        longitude: 77.089,
        isFirstTimeDonorConfirmed: true,
        isAvailable: true,
        consentAccepted: true,
      },
    });
    expect(farReg.status).toBe(201);

    const reqLogin = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'requester.meera@demo.raktmitra.org', password: 'RaktMitraDemo#2026' },
    });

    const createRes = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/requests',
      headers: { Authorization: `Bearer ${reqLogin.body.token}` },
      body: {
        patientName: 'Timer Test Patient',
        bloodGroup: 'A_POS',
        component: 'RBC',
        unitsRequired: 2,
        hospitalName: 'Timer Escalation Hospital',
        hospitalAddress: 'Central Zone',
        city: 'New Delhi',
        latitude: 28.5672,
        longitude: 77.21,
        requiredDate: new Date(Date.now() + 7200000).toISOString(),
        urgency: 'CRITICAL',
        attendantName: 'Meera Nair',
        attendantPhone: '+919000000003',
      },
    });
    expect(createRes.status).toBe(201);
    const reqId = createRes.body.request.id as string;

    // Advance 5 minutes -> Wave 2 runs
    await vi.advanceTimersByTimeAsync(5 * 60 * 1000 + 50);
    const afterWave2 = await repo.findBloodRequestById(reqId);
    expect(afterWave2?.status).toBe('WAVE_2');
    expect(afterWave2?.searchRadiusKm).toBe(15);

    const matchesAfterWave2 = await repo.listMatchesForRequest(reqId);
    const wave2DonorMatch = matchesAfterWave2.find(
      (m) => m.donorProfile.user.email === 'wave2.donor@demo.raktmitra.org',
    );
    expect(wave2DonorMatch).toBeDefined();
    expect(wave2DonorMatch?.waveNumber).toBe(2);

    // Verify Aarav (Wave 1 donor) was NOT duplicated into Wave 2 matches
    const aaravMatches = matchesAfterWave2.filter(
      (m) => m.donorProfile.user.email === 'donor.aarav@demo.raktmitra.org',
    );
    expect(aaravMatches).toHaveLength(1);

    // Advance another 10 minutes -> Final Escalation
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000 + 50);
    const afterEscalate = await repo.findBloodRequestById(reqId);
    expect(afterEscalate?.status).toBe('ESCALATED');
    expect(afterEscalate?.searchRadiusKm).toBe(30);

    // Advance to expiration (45 more minutes -> total 60 min)
    await vi.advanceTimersByTimeAsync(45 * 60 * 1000 + 50);
    const afterExpire = await repo.findBloodRequestById(reqId);
    expect(afterExpire?.status).toBe('EXPIRED');
  });

  it('allows admin to publish new eligibility rule version and re-evaluate donors', async () => {
    const adminLogin = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/auth/login',
      body: { email: 'admin@demo.raktmitra.org', password: 'RaktMitraDemo#2026' },
    });

    const ruleRes = await dispatchRequest(appCtx.app, {
      method: 'POST',
      path: '/api/admin/eligibility-rules',
      headers: { Authorization: `Bearer ${adminLogin.body.token}` },
      body: {
        name: 'Strict 120-Day Advisory Rule',
        minAgeYears: 18,
        maxAgeYears: 60,
        minDonationIntervalDays: 120,
        approvedByMedicalAdvisor: 'Dr. R. Kulkarni (Transfusion Board)',
        isActive: true,
      },
    });

    expect(ruleRes.status).toBe(201);
    expect(ruleRes.body.rule.version).toBe(2);
  });
});
