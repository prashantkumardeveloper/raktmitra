import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  STORAGE_DRIVER: z.enum(['prisma', 'memory']).default('prisma'),
  DATABASE_URL: z.string().optional(),
  REDIS_URL: z.string().optional(),
  KV_URL: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('dev-only-jwt-secret-change-before-production-deployment'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(6).max(14).default(10),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  WAVE1_WAIT_MS: z.coerce.number().int().min(1000).default(300000),
  WAVE2_WAIT_MS: z.coerce.number().int().min(1000).default(600000),
  REQUEST_EXPIRY_MS: z.coerce.number().int().min(5000).default(7200000),
  WAVE1_RADIUS_KM: z.coerce.number().min(1).max(100).default(5),
  WAVE2_RADIUS_KM: z.coerce.number().min(1).max(150).default(15),
  ESCALATION_RADIUS_KM: z.coerce.number().min(1).max(250).default(30),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM: z.string().optional().default('RaktMitra Alerts <alerts@raktmitra.org>'),
  SMS_PROVIDER: z.enum(['none', 'twilio', 'webhook']).default('none'),
  SMS_ACCOUNT_SID: z.string().optional().default(''),
  SMS_AUTH_TOKEN: z.string().optional().default(''),
  SMS_FROM_NUMBER: z.string().optional().default(''),
  SMS_WEBHOOK_URL: z.string().optional().default(''),
  SMS_WEBHOOK_SECRET: z.string().optional().default(''),
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().optional().default('mailto:alerts@raktmitra.org'),
});

const parsed = envSchema.parse(process.env);

if (parsed.NODE_ENV === 'production') {
  if (parsed.STORAGE_DRIVER === 'prisma' && !parsed.DATABASE_URL) {
    throw new Error('DATABASE_URL is required in production when STORAGE_DRIVER=prisma.');
  }
  if (parsed.JWT_SECRET.startsWith('dev-only-')) {
    throw new Error('A strong JWT_SECRET environment variable must be set in production.');
  }
}

export const env = {
  ...parsed,
  effectiveRedisUrl: parsed.REDIS_URL || parsed.KV_URL || undefined,
  corsOriginList: parsed.CORS_ORIGINS.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean),
};
