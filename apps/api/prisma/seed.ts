import 'dotenv/config';
import { PrismaClient, BloodGroup, UserRole, UrgencyLevel, RequestStatus, HospitalVerificationStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { evaluateDonorEligibility } from '@raktmitra/shared';

const prisma = new PrismaClient();

function coarsenCoord(val: number): number {
  return Math.round(val * 100) / 100; // ~1.1 km coarse grid for privacy
}

async function main() {
  console.log('Seeding RaktMitra PostgreSQL + PostGIS database (demo records only)...');

  const passwordHash = await bcrypt.hash('RaktMitraDemo#2026', 10);

  // 1. Seed Medically Approved Eligibility Rule v1 (editable by Admin)
  const ruleV1 = await prisma.eligibilityRule.upsert({
    where: { version: 1 },
    update: {},
    create: {
      version: 1,
      name: 'National Blood Transfusion Council Reference Rule (Sample Config)',
      minAgeYears: 18,
      maxAgeYears: 65,
      minDonationIntervalDays: 90,
      approvedByMedicalAdvisor: 'Dr. Ananya Sharma, MD (Transfusion Medicine - Demo Advisor)',
      notes: 'Baseline configurable rule. Must be reviewed by institutional blood-bank medical officer before clinical deployment.',
      isActive: true,
    },
  });

  // 2. Demo Admin User
  const admin = await prisma.user.upsert({
    where: { email: 'admin@demo.raktmitra.org' },
    update: {},
    create: {
      email: 'admin@demo.raktmitra.org',
      passwordHash,
      fullName: 'RaktMitra Platform Moderator (Demo)',
      phone: '+919000000001',
      role: UserRole.ADMIN,
    },
  });

  // 3. Demo Verified Hospital
  const hospitalUser = await prisma.user.upsert({
    where: { email: 'hospital.citycare@demo.raktmitra.org' },
    update: {},
    create: {
      email: 'hospital.citycare@demo.raktmitra.org',
      passwordHash,
      fullName: 'Dr. Vikram Mehta (Demo)',
      phone: '+919000000002',
      role: UserRole.HOSPITAL,
    },
  });

  const hospital = await prisma.hospital.upsert({
    where: { userId: hospitalUser.id },
    update: {},
    create: {
      userId: hospitalUser.id,
      hospitalName: 'City Care Emergency & Blood Centre (Demo)',
      registrationNumber: 'DEMO-HOSP-DL-1024',
      bloodBankLicenseNo: 'DEMO-BB-2026-88',
      address: '14 Ansari Nagar West, Near AIIMS',
      city: 'New Delhi',
      latitude: 28.5672,
      longitude: 77.21,
      verificationStatus: HospitalVerificationStatus.VERIFIED,
      verifiedAt: new Date(),
      verifiedByAdminId: admin.id,
    },
  });

  await prisma.$executeRawUnsafe(
    `UPDATE hospitals SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
    hospital.longitude,
    hospital.latitude,
    hospital.id,
  );

  // 4. Demo Requester
  const requester = await prisma.user.upsert({
    where: { email: 'requester.meera@demo.raktmitra.org' },
    update: {},
    create: {
      email: 'requester.meera@demo.raktmitra.org',
      passwordHash,
      fullName: 'Meera Nair (Demo Requester)',
      phone: '+919000000003',
      role: UserRole.REQUESTER,
      patientProfile: {
        create: {
          city: 'New Delhi',
          relationToPatient: 'Daughter',
        },
      },
    },
  });

  // 5. Demo Donors across New Delhi & Bengaluru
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
    available: boolean;
  }> = [
    {
      email: 'donor.aarav@demo.raktmitra.org',
      fullName: 'Aarav Verma (Demo)',
      phone: '+919000000101',
      bloodGroup: BloodGroup.O_NEG,
      dob: '1994-03-14',
      city: 'New Delhi',
      areaLabel: 'Green Park',
      lat: 28.5597,
      lng: 77.2068,
      lastDonationDate: '2026-06-10',
      firstTime: false,
      available: true,
    },
    {
      email: 'donor.sneha@demo.raktmitra.org',
      fullName: 'Sneha Kapoor (Demo)',
      phone: '+919000000102',
      bloodGroup: BloodGroup.A_POS,
      dob: '1997-08-22',
      city: 'New Delhi',
      areaLabel: 'Hauz Khas',
      lat: 28.5494,
      lng: 77.2001,
      lastDonationDate: null,
      firstTime: true,
      available: true,
    },
    {
      email: 'donor.rohan@demo.raktmitra.org',
      fullName: 'Rohan Joshi (Demo)',
      phone: '+919000000103',
      bloodGroup: BloodGroup.B_POS,
      dob: '1992-11-05',
      city: 'New Delhi',
      areaLabel: 'Lajpat Nagar',
      lat: 28.5677,
      lng: 77.2433,
      lastDonationDate: '2026-11-15', // Recent donation -> INELIGIBLE_INTERVAL
      firstTime: false,
      available: true,
    },
    {
      email: 'donor.kavya@demo.raktmitra.org',
      fullName: 'Kavya Rao (Demo)',
      phone: '+919000000104',
      bloodGroup: BloodGroup.AB_POS,
      dob: '1995-02-19',
      city: 'Bengaluru',
      areaLabel: 'Indiranagar',
      lat: 12.9784,
      lng: 77.6408,
      lastDonationDate: '2026-04-12',
      firstTime: false,
      available: true,
    },
  ];

  for (const d of demoDonors) {
    const user = await prisma.user.upsert({
      where: { email: d.email },
      update: {},
      create: {
        email: d.email,
        passwordHash,
        fullName: d.fullName,
        phone: d.phone,
        role: UserRole.DONOR,
      },
    });

    const evalResult = evaluateDonorEligibility(
      {
        dateOfBirth: d.dob,
        lastDonationDate: d.lastDonationDate,
        isFirstTimeDonorConfirmed: d.firstTime,
        medicalInfoVerified: true,
      },
      {
        id: ruleV1.id,
        version: ruleV1.version,
        name: ruleV1.name,
        minAgeYears: ruleV1.minAgeYears,
        maxAgeYears: ruleV1.maxAgeYears,
        minDonationIntervalDays: ruleV1.minDonationIntervalDays,
        isActive: ruleV1.isActive,
        approvedByMedicalAdvisor: ruleV1.approvedByMedicalAdvisor,
        effectiveFrom: ruleV1.effectiveFrom.toISOString(),
      },
    );

    const profile = await prisma.donorProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        bloodGroup: d.bloodGroup,
        dateOfBirth: new Date(d.dob),
        city: d.city,
        areaLabel: d.areaLabel,
        latitude: d.lat,
        longitude: d.lng,
        coarseLatitude: coarsenCoord(d.lat),
        coarseLongitude: coarsenCoord(d.lng),
        isAvailable: d.available,
        lastDonationDate: d.lastDonationDate ? new Date(d.lastDonationDate) : null,
        isFirstTimeDonorConfirmed: d.firstTime,
        medicalInfoVerified: true,
        eligibilityStatus: evalResult.status,
        eligibilityRuleVersion: evalResult.ruleVersion,
        eligibilityEvaluatedAt: new Date(),
        totalDonationsCount: d.firstTime ? 0 : 2,
      },
    });

    await prisma.$executeRawUnsafe(
      `UPDATE donor_profiles SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      d.lng,
      d.lat,
      profile.id,
    );

    await prisma.userConsent.create({
      data: {
        userId: user.id,
        consentType: 'EMERGENCY_OUTREACH_AND_COARSE_LOCATION',
        consentVersion: '1.0',
        granted: true,
        dataRetentionDays: 365,
      },
    });
  }

  // 6. Demo Active Blood Request
  const existingReq = await prisma.bloodRequest.findFirst({
    where: { duplicateFingerprint: 'demo-seed-request-1' },
  });

  if (!existingReq) {
    const reqRecord = await prisma.bloodRequest.create({
      data: {
        requesterId: requester.id,
        hospitalId: hospital.id,
        patientName: 'Suresh Nair (Demo Case)',
        bloodGroup: BloodGroup.A_POS,
        unitsRequired: 2,
        hospitalName: hospital.hospitalName,
        hospitalAddress: hospital.address,
        city: hospital.city,
        latitude: hospital.latitude,
        longitude: hospital.longitude,
        requiredDate: new Date(Date.now() + 3600 * 1000 * 4),
        urgency: UrgencyLevel.URGENT,
        attendantName: 'Meera Nair (Demo)',
        attendantPhone: '+919000000003',
        notes: 'Demo emergency coordination sample request for testing.',
        hospitalVerified: true,
        status: RequestStatus.WAVE_1,
        currentWave: 1,
        searchRadiusKm: 5,
        duplicateFingerprint: 'demo-seed-request-1',
        expiresAt: new Date(Date.now() + 3600 * 1000 * 2),
      },
    });

    await prisma.$executeRawUnsafe(
      `UPDATE blood_requests SET location_geog = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography WHERE id = $3::uuid`,
      hospital.longitude,
      hospital.latitude,
      reqRecord.id,
    );
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
