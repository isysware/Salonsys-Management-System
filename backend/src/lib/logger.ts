import pino from 'pino';
import { getEnv } from '../config/env.js';

const env = getEnv();

export const logger = pino({
  name: 'salonsys-platform-backend',
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'password',
      'currentPassword',
      'newPassword',
      'passwordHash',
      'mfaSecretEnc',
      'token',
      'accessToken',
      'refreshToken',
      'refreshTokenHash',
      'resetToken',
      'inviteToken',
      'tokenHash',
      'csrfToken',
      'csrfTokenHash',
      'secret',
      'JWT_ACCESS_SECRET',
      'S3_PROOF_SECRET_ACCESS_KEY',
      'DATABASE_URL',
      'DIRECT_URL',
    ],
    censor: '[REDACTED]',
  },
});
