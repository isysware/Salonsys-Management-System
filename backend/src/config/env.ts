import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const ephemeralDevJwtSecret = randomBytes(32).toString('hex');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().trim().min(1).default('127.0.0.1'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://127.0.0.1:3000'),
  PUBLIC_BASE_DOMAIN: z.string().trim().min(1).default('localhost'),
  RESERVED_SUBDOMAINS: z.string().default('www,api,admin,salonsys,demo,salonapi'),
  DATABASE_URL: z
    .string()
    .trim()
    .refine(
      (val) => val.startsWith('postgresql://') || val.startsWith('postgres://'),
      'DATABASE_URL must be a valid PostgreSQL connection URI.'
    )
    .optional(),
  DIRECT_URL: z
    .string()
    .trim()
    .refine(
      (val) => val.startsWith('postgresql://') || val.startsWith('postgres://'),
      'DIRECT_URL must be a valid PostgreSQL connection URI.'
    )
    .optional(),
  DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),

  // Step 2 Authentication & Session Security
  JWT_ACCESS_SECRET: z
    .string()
    .trim()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters long.')
    .optional(),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(30),
  INVITATION_TTL_HOURS: z.coerce.number().int().min(1).max(336).default(72),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  COOKIE_DOMAIN: z.string().trim().min(1).optional(),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(900000),
  AUTH_RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(1000).default(10),
  PASSWORD_RESET_RATE_LIMIT_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(500).default(5),

  PROOF_STORAGE_DRIVER: z.enum(['local_private', 's3']).default('local_private'),
  PROOF_STORAGE_LOCAL_DIR: z.string().trim().min(1).default('./storage/payment-proofs'),
  PROOF_MAX_BYTES: z.coerce.number().int().min(1024).max(20971520).default(5242880),
  S3_PROOF_BUCKET: z.string().trim().optional(),
  S3_PROOF_REGION: z.string().trim().optional(),
  S3_PROOF_ACCESS_KEY_ID: z.string().trim().optional(),
  S3_PROOF_SECRET_ACCESS_KEY: z.string().trim().optional(),

  // SaaS -> Operational Salon Software integration (disabled until receiver exists)
  OPERATIONAL_INTEGRATION_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  OPERATIONAL_INTEGRATION_URL: z.string().trim().url().optional(),
  OPERATIONAL_INTEGRATION_TOKEN: z.string().trim().min(16).optional(),
  INTEGRATION_ENVIRONMENT: z.enum(['QA', 'STAGING', 'DEVELOPMENT', 'PRODUCTION']).optional(),
  INTEGRATION_EXPECTED_DATABASE: z.string().trim().min(1).optional(),
  INTEGRATION_ALLOWED_DESTINATION_URL: z.string().trim().url().optional(),
  OPERATIONAL_INTEGRATION_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(10000),

  // Nodemailer SMTP Email Notification Configuration
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM_EMAIL: z.string().trim().default('no-reply@salonsys.pk'),
  SMTP_FROM_NAME: z.string().trim().default('SalonSys Billing & Support'),
});

export type AppEnv = Omit<z.infer<typeof EnvSchema>, 'JWT_ACCESS_SECRET' | 'COOKIE_SECURE'> & {
  corsOriginList: string[];
  JWT_ACCESS_SECRET: string;
  COOKIE_SECURE: boolean;
};

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const sanitizedEnv = { ...rawEnv };
  if (sanitizedEnv.JWT_ACCESS_SECRET === '') {
    delete sanitizedEnv.JWT_ACCESS_SECRET;
  }

  const parsed = EnvSchema.parse(sanitizedEnv);
  if (parsed.NODE_ENV === 'production' && !parsed.DATABASE_URL) {
    throw new Error('DATABASE_URL is required in production environment.');
  }
  if (parsed.NODE_ENV === 'production' && !parsed.JWT_ACCESS_SECRET) {
    throw new Error('JWT_ACCESS_SECRET (min 32 chars) is required in production environment.');
  }

  const corsOriginList = parsed.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    ...parsed,
    RESERVED_SUBDOMAINS: parsed.RESERVED_SUBDOMAINS.split(',').map((value) => value.trim().toLowerCase()).filter(Boolean).join(','),
    JWT_ACCESS_SECRET: parsed.JWT_ACCESS_SECRET || ephemeralDevJwtSecret,
    COOKIE_SECURE: parsed.COOKIE_SECURE ?? parsed.NODE_ENV === 'production',
    corsOriginList,
  };
}

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (!cachedEnv) {
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}

/**
 * Redacts credentials from any PostgreSQL connection URI for safe diagnostics.
 */
export function maskDatabaseUrl(url?: string): string {
  if (!url) return 'not_configured';
  try {
    const parsed = new URL(url);
    const dbName = parsed.pathname.replace(/^\//, '') || 'unknown';
    return `${parsed.protocol}//***:***@${parsed.hostname}:${parsed.port || '5432'}/${dbName}`;
  } catch {
    return 'invalid_format';
  }
}
