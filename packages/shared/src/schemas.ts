import { z } from 'zod';
import { BLOOD_GROUPS } from './types.js';

export const bloodGroupSchema = z.enum(BLOOD_GROUPS);
export const bloodComponentSchema = z.enum(['RBC', 'PLASMA', 'PLATELETS']);
export const urgencyLevelSchema = z.enum(['CRITICAL', 'URGENT', 'STANDARD']);
export const userRoleSchema = z.enum(['DONOR', 'REQUESTER', 'HOSPITAL', 'ADMIN']);

const phoneRegex = /^\+?[1-9]\d{7,14}$/;

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const registerDonorSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required').max(180),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Include at least one uppercase letter')
    .regex(/[0-9]/, 'Include at least one number'),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid international phone number (e.g. +919876543210)'),
  bloodGroup: bloodGroupSchema,
  dateOfBirth: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid date of birth required'),
  city: z.string().trim().min(2).max(100),
  areaLabel: z.string().trim().min(2).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  lastDonationDate: z.string().nullable().optional(),
  isFirstTimeDonorConfirmed: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
  consentAccepted: z.literal(true, {
    errorMap: () => ({ message: 'Privacy and emergency outreach consent is required' }),
  }),
});

export const registerRequesterSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(128),
  phone: z.string().trim().regex(phoneRegex, 'Valid phone number required'),
  city: z.string().trim().min(2).max(100),
  relationToPatient: z.string().trim().min(2).max(80).default('Family / Attendant'),
  consentAccepted: z.literal(true),
});

export const registerHospitalSchema = z.object({
  fullName: z.string().trim().min(2, 'Authorized contact name required').max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(128),
  phone: z.string().trim().regex(phoneRegex, 'Valid phone number required'),
  hospitalName: z.string().trim().min(3).max(160),
  registrationNumber: z.string().trim().min(3).max(80),
  address: z.string().trim().min(5).max(250),
  city: z.string().trim().min(2).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  bloodBankLicenseNo: z.string().trim().max(80).optional(),
  consentAccepted: z.literal(true),
});

export const createBloodRequestSchema = z.object({
  patientName: z.string().trim().min(2).max(120),
  bloodGroup: bloodGroupSchema,
  component: bloodComponentSchema.default('RBC'),
  unitsRequired: z.number().int().min(1).max(20),
  hospitalName: z.string().trim().min(2).max(160),
  hospitalAddress: z.string().trim().min(4).max(250),
  city: z.string().trim().min(2).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  requiredDate: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'Valid required date needed'),
  urgency: urgencyLevelSchema,
  attendantName: z.string().trim().min(2).max(120),
  attendantPhone: z.string().trim().regex(phoneRegex, 'Valid attendant phone required'),
  notes: z.string().trim().max(1000).optional(),
  hospitalId: z.string().uuid().optional(),
});

export const donorResponseSchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE', 'ON_THE_WAY', 'CANCEL_ACCEPTANCE']),
  note: z.string().trim().max(300).optional(),
});

export const updateDonorProfileSchema = z.object({
  isAvailable: z.boolean().optional(),
  lastDonationDate: z.string().nullable().optional(),
  isFirstTimeDonorConfirmed: z.boolean().optional(),
  city: z.string().trim().min(2).max(100).optional(),
  areaLabel: z.string().trim().min(2).max(120).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  temporaryDeferralUntil: z.string().nullable().optional(),
  deferralReason: z.string().trim().max(240).nullable().optional(),
});

export const eligibilityRuleSchema = z.object({
  name: z.string().trim().min(3).max(120),
  minAgeYears: z.number().int().min(16).max(30),
  maxAgeYears: z.number().int().min(35).max(80),
  minDonationIntervalDays: z.number().int().min(1).max(365),
  approvedByMedicalAdvisor: z.string().trim().min(3).max(120),
  notes: z.string().trim().max(500).optional(),
  isActive: z.boolean().default(true),
});

export const createReportSchema = z.object({
  targetUserId: z.string().uuid().optional(),
  requestId: z.string().uuid().optional(),
  category: z.enum(['SPAM', 'FAKE_REQUEST', 'ABUSIVE_BEHAVIOR', 'PRIVACY_CONCERN', 'OTHER']),
  description: z.string().trim().min(10).max(1000),
});

export const supportFeedbackSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(2000),
});

export const findBloodQuerySchema = z.object({
  bloodGroup: bloodGroupSchema.optional(),
  city: z.string().trim().max(100).optional(),
  availableOnly: z.coerce.boolean().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(1).max(100).default(25),
});
