import type { Request, Response, NextFunction } from 'express';
import { TooManyRequestsError } from '../lib/errors.js';

interface BucketEntry {
  count: number;
  resetAt: number;
}

const activeStores: Array<Map<string, BucketEntry>> = [];

export function resetAllRateLimiters(): void {
  for (const store of activeStores) {
    store.clear();
  }
}

export interface RateLimiterOptions {
  keyPrefix: string;
  windowMs: number;
  maxAttempts: number;
  keyExtractor?: (req: Request) => string;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, BucketEntry>();
  activeStores.push(buckets);

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const subject = options.keyExtractor
      ? options.keyExtractor(req)
      : req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${options.keyPrefix}:${subject}`;

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    existing.count += 1;
    if (existing.count > options.maxAttempts) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(
        new TooManyRequestsError('Too many requests. Please wait before retrying.', {
          retryAfterSeconds,
        })
      );
      return;
    }

    next();
  };
}
