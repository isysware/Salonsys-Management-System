import type { Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { getEnv } from '../../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../../lib/errors.js';
import {
  ACCESS_COOKIE_NAME,
  CSRF_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  extractClientIp,
} from './auth.middleware.js';
import {
  acceptUserInvitation,
  changeUserPassword,
  confirmPasswordReset,
  getAuthenticatedProfile,
  loginWithPassword,
  logoutAllUserSessions,
  logoutCurrentSession,
  refreshAuthSession,
  requestPasswordReset,
  type AuthTokenHooks,
} from './auth.service.js';

const LoginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(255).optional(),
    email: z.string().trim().min(1).max(255).optional(),
    username: z.string().trim().min(1).max(64).optional(),
    password: z.string().min(1).max(256),
  })
  .refine((d) => Boolean(d.identifier || d.email || d.username), {
    message: 'Email, username, or identifier is required.',
    path: ['identifier'],
  });

const RefreshSchema = z.object({
  refreshToken: z.string().trim().min(10).max(512).optional(),
});

const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: z.string().min(10).max(128),
});

const ForgotPasswordSchema = z.object({
  email: z.string().trim().email().max(255),
});

const ResetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(512),
  newPassword: z.string().min(10).max(128),
});

const AcceptInvitationSchema = z.object({
  token: z.string().trim().min(16).max(512),
  password: z.string().min(10).max(128),
  name: z.string().trim().min(2).max(128).optional(),
  phone: z.string().trim().max(32).optional(),
});

function buildRequestMeta(req: Request) {
  return {
    ipAddress: extractClientIp(req),
    userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
    correlationId: req.correlationId ?? null,
  };
}

function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; expiresInSeconds: number; refreshToken: string; csrfToken: string }
): void {
  const env = getEnv();
  const refreshMaxAgeMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

  res.cookie(ACCESS_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: tokens.expiresInSeconds * 1000,
    path: '/api/v1',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });

  res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: refreshMaxAgeMs,
    path: '/api/v1/auth',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });

  res.cookie(CSRF_COOKIE_NAME, tokens.csrfToken, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    maxAge: refreshMaxAgeMs,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}

function clearAuthCookies(res: Response): void {
  const env = getEnv();
  res.clearCookie(ACCESS_COOKIE_NAME, { path: '/api/v1', secure: env.COOKIE_SECURE, sameSite: 'lax', ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}) });
  res.clearCookie(REFRESH_COOKIE_NAME, {
    path: '/api/v1/auth',
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/api/v1', secure: env.COOKIE_SECURE, sameSite: 'lax', ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}) });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/', secure: env.COOKIE_SECURE, sameSite: 'lax', ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}) });
}

export function createAuthController(prisma: PrismaClient, hooks?: AuthTokenHooks) {
  return {
    login: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = LoginSchema.parse(req.body);
        const identifier = (body.identifier || body.email || body.username)!;
        const result = await loginWithPassword(
          prisma,
          { identifier, password: body.password },
          buildRequestMeta(req)
        );

        setAuthCookies(res, result);

        res.status(200).json({
          success: true,
          data: {
            accessToken: result.accessToken,
            expiresInSeconds: result.expiresInSeconds,
            refreshToken: result.refreshToken,
            csrfToken: result.csrfToken,
            session: result.session,
            user: result.user,
            effectivePermissions: result.effectivePermissions,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    refresh: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = RefreshSchema.parse(req.body ?? {});
        const cookieRefresh =
          typeof req.cookies?.[REFRESH_COOKIE_NAME] === 'string'
            ? req.cookies[REFRESH_COOKIE_NAME]
            : undefined;

        const usedCookieTransport = !body.refreshToken && Boolean(cookieRefresh);
        if (usedCookieTransport) {
          const csrfHeader = req.headers['x-csrf-token'];
          const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
          if (typeof csrfHeader !== 'string' || typeof csrfCookie !== 'string' || csrfHeader !== csrfCookie) {
            throw new ForbiddenError('Invalid or missing CSRF token for cookie refresh.', 'CSRF_INVALID');
          }
        }

        const rawRefreshToken = body.refreshToken || cookieRefresh;
        if (!rawRefreshToken) {
          throw new UnauthorizedError('Refresh token is required.', 'MISSING_REFRESH_TOKEN');
        }

        const result = await refreshAuthSession(prisma, rawRefreshToken, buildRequestMeta(req));
        setAuthCookies(res, result);

        res.status(200).json({
          success: true,
          data: {
            accessToken: result.accessToken,
            expiresInSeconds: result.expiresInSeconds,
            refreshToken: result.refreshToken,
            csrfToken: result.csrfToken,
            session: result.session,
            user: result.user,
            effectivePermissions: result.effectivePermissions,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    logout: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        await logoutCurrentSession(prisma, req.auth, buildRequestMeta(req));
        clearAuthCookies(res);
        res.status(200).json({
          success: true,
          data: { message: 'Logged out of current session.' },
        });
      } catch (err) {
        next(err);
      }
    },

    logoutAll: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const revokedCount = await logoutAllUserSessions(prisma, req.auth, buildRequestMeta(req));
        clearAuthCookies(res);
        res.status(200).json({
          success: true,
          data: {
            message: 'Logged out from all active sessions.',
            revokedSessionsCount: revokedCount,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    me: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const profile = await getAuthenticatedProfile(prisma, req.auth.userId, req.auth.sessionId);
        res.status(200).json({
          success: true,
          data: profile,
        });
      } catch (err) {
        next(err);
      }
    },

    changePassword: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.auth) throw new UnauthorizedError();
        const body = ChangePasswordSchema.parse(req.body);
        const result = await changeUserPassword(prisma, req.auth, body, buildRequestMeta(req));
        clearAuthCookies(res);
        res.status(200).json({
          success: true,
          data: {
            message: 'Password updated successfully. All active sessions have been revoked.',
            sessionsRevoked: result.sessionsRevoked,
          },
        });
      } catch (err) {
        next(err);
      }
    },

    forgotPassword: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = ForgotPasswordSchema.parse(req.body);
        await requestPasswordReset(prisma, body.email, buildRequestMeta(req), hooks);
        res.status(200).json({
          success: true,
          data: {
            message:
              'If an active account matches that email address, password reset instructions have been issued.',
          },
        });
      } catch (err) {
        next(err);
      }
    },

    resetPassword: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = ResetPasswordSchema.parse(req.body);
        await confirmPasswordReset(prisma, body, buildRequestMeta(req));
        clearAuthCookies(res);
        res.status(200).json({
          success: true,
          data: {
            message: 'Password has been reset successfully. Please sign in with your new password.',
          },
        });
      } catch (err) {
        next(err);
      }
    },

    acceptInvitation: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const body = AcceptInvitationSchema.parse(req.body);
        const user = await acceptUserInvitation(prisma, body, buildRequestMeta(req));
        res.status(200).json({
          success: true,
          data: {
            message: 'Account activated successfully. You may now sign in.',
            user,
          },
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
