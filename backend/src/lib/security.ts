import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import argon2 from 'argon2';
import { SignJWT, jwtVerify } from 'jose';
import type { PortalRole } from '@prisma/client';
import { getEnv } from '../config/env.js';

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MiB
  timeCost: 3,
  parallelism: 1,
} as const;

// Precomputed dummy Argon2id hash for constant-time unknown-user rejection
let dummyHashPromise: Promise<string> | null = null;
function getDummyArgon2Hash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = argon2.hash(randomBytes(32).toString('hex'), ARGON2_OPTIONS);
  }
  return dummyHashPromise;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(
  storedHash: string | null | undefined,
  candidatePassword: string
): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith('$argon2')) {
    // Burn comparable Argon2id CPU time to prevent user enumeration by response timing
    await verifyDummyPassword(candidatePassword);
    return false;
  }
  try {
    return await argon2.verify(storedHash, candidatePassword);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(candidatePassword: string): Promise<void> {
  try {
    const dummy = await getDummyArgon2Hash();
    await argon2.verify(dummy, candidatePassword);
  } catch {
    // Ignore
  }
}

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePasswordStrength(password: string): PasswordValidationResult {
  const errors: string[] = [];
  if (password.length < 10) {
    errors.push('Password must be at least 10 characters long.');
  }
  if (password.length > 128) {
    errors.push('Password must not exceed 128 characters.');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter.');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter.');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one numeric digit.');
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    errors.push('Password must contain at least one special character.');
  }
  return {
    valid: errors.length === 0,
    errors,
  };
}

export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url');
}

export function sha256Hex(rawValue: string): string {
  return createHash('sha256').update(rawValue, 'utf8').digest('hex');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export interface AccessTokenPayload {
  sub: string; // userId
  sid: string; // AuthSession.id
  role: PortalRole;
  pv: number; // PortalUser.permissionsVersion
  typ: 'access';
}

function getJwtKey(): Uint8Array {
  const env = getEnv();
  return new TextEncoder().encode(env.JWT_ACCESS_SECRET);
}

export async function signAccessToken(payload: Omit<AccessTokenPayload, 'typ'>): Promise<{
  token: string;
  expiresInSeconds: number;
}> {
  const env = getEnv();
  const expiresInSeconds = env.ACCESS_TOKEN_TTL_SECONDS;
  const token = await new SignJWT({
    sid: payload.sid,
    role: payload.role,
    pv: payload.pv,
    typ: 'access',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuer('salonsys-platform')
    .setAudience('salonsys-portal-api')
    .setIssuedAt()
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(getJwtKey());

  return { token, expiresInSeconds };
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtKey(), {
      issuer: 'salonsys-platform',
      audience: 'salonsys-portal-api',
    });

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      typeof payload.role !== 'string' ||
      typeof payload.pv !== 'number' ||
      payload.typ !== 'access'
    ) {
      return null;
    }

    return {
      sub: payload.sub,
      sid: payload.sid,
      role: payload.role as PortalRole,
      pv: payload.pv,
      typ: 'access',
    };
  } catch {
    return null;
  }
}
