import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getEnv } from '../../config/env.js';
import { AppError, ValidationError } from '../../lib/errors.js';

export type AllowedProofMimeType =
  | 'image/png'
  | 'image/jpeg'
  | 'image/webp'
  | 'application/pdf';

const MAGIC_MIME_EXTENSIONS: Record<AllowedProofMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

export function detectAllowedProofMimeType(buffer: Buffer): AllowedProofMimeType | null {
  if (buffer.length < 8) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }

  // PDF: "%PDF-"
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }

  return null;
}

export function sanitizeProofFilename(rawName: string): string {
  const base = path.basename(rawName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const trimmed = base.slice(0, 180).trim();
  return trimmed || 'payment-slip';
}

export interface StoredProofDescriptor {
  storageDriver: 'local_private';
  storageKey: string;
  mimeType: AllowedProofMimeType;
  fileSizeBytes: number;
  fileSha256: string;
  originalFileName: string;
}

export async function storePrivateProofSlip(params: {
  proofId: string;
  originalFileName: string;
  declaredMimeType?: string;
  contentBase64: string;
}): Promise<StoredProofDescriptor> {
  const env = getEnv();

  if (env.PROOF_STORAGE_DRIVER === 's3') {
    if (
      !env.S3_PROOF_BUCKET ||
      !env.S3_PROOF_REGION ||
      !env.S3_PROOF_ACCESS_KEY_ID ||
      !env.S3_PROOF_SECRET_ACCESS_KEY
    ) {
      throw new AppError(
        'External S3/R2 object storage is selected (PROOF_STORAGE_DRIVER=s3) but required credentials/bucket configuration are not configured.',
        503,
        'OBJECT_STORAGE_NOT_CONFIGURED'
      );
    }
    throw new AppError(
      'External S3/R2 object storage transport adapter is not wired in this offline build.',
      503,
      'OBJECT_STORAGE_NOT_CONFIGURED'
    );
  }

  const normalizedB64 = params.contentBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!normalizedB64 || !/^[A-Za-z0-9+/=]+$/.test(normalizedB64)) {
    throw new ValidationError('Invalid payment proof binary encoding (expected valid base64 payload).', undefined, 'INVALID_PROOF_FILE');
  }

  const buffer = Buffer.from(normalizedB64, 'base64');
  if (buffer.length === 0) {
    throw new ValidationError('Uploaded payment proof file is empty.', undefined, 'EMPTY_PROOF_FILE');
  }
  if (buffer.length > env.PROOF_MAX_BYTES) {
    throw new ValidationError(
      `Payment proof file size (${buffer.length} bytes) exceeds limit (${env.PROOF_MAX_BYTES} bytes).`,
      undefined,
      'PROOF_FILE_TOO_LARGE'
    );
  }

  const detectedMime = detectAllowedProofMimeType(buffer);
  if (!detectedMime) {
    throw new ValidationError(
      'Unsupported file content. Only verified PNG, JPEG, WEBP, or PDF files are permitted.',
      undefined,
      'UNSUPPORTED_PROOF_FILE_TYPE'
    );
  }

  if (params.declaredMimeType && params.declaredMimeType !== detectedMime) {
    throw new ValidationError(
      `Declared MIME type '${params.declaredMimeType}' does not match verified file content '${detectedMime}'.`,
      undefined,
      'MIME_CONTENT_MISMATCH'
    );
  }

  const ext = MAGIC_MIME_EXTENSIONS[detectedMime];
  const fileSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const storageKey = `${params.proofId}.${ext}`;
  const baseDir = path.resolve(env.PROOF_STORAGE_LOCAL_DIR);
  const fullPath = path.resolve(baseDir, storageKey);

  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new ValidationError('Invalid storage path.', undefined, 'INVALID_STORAGE_PATH');
  }

  await fs.mkdir(baseDir, { recursive: true });
  await fs.writeFile(fullPath, buffer);

  return {
    storageDriver: 'local_private',
    storageKey,
    mimeType: detectedMime,
    fileSizeBytes: buffer.length,
    fileSha256,
    originalFileName: sanitizeProofFilename(params.originalFileName),
  };
}

export async function readPrivateProofSlip(storageKey: string): Promise<Buffer> {
  const env = getEnv();
  const baseDir = path.resolve(env.PROOF_STORAGE_LOCAL_DIR);
  const safeKey = path.basename(storageKey);
  if (safeKey !== storageKey || safeKey.includes('..')) {
    throw new ValidationError('Invalid storage key.');
  }
  const fullPath = path.resolve(baseDir, safeKey);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw new ValidationError('Invalid storage path.');
  }
  try {
    return await fs.readFile(fullPath);
  } catch {
    throw new AppError('Payment proof binary file is unavailable in storage.', 404, 'PROOF_FILE_MISSING');
  }
}
