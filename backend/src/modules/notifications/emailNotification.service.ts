import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { getEnv } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import {
  EmailNotificationType,
  RenderedEmail,
  renderExpiryReminderEmail,
  renderPaymentReceivedEmail,
  renderPlanChangedEmail,
  renderSubscriptionActivatedEmail,
  renderSubscriptionExpiredEmail,
} from './emailTemplates.js';

export interface EmailDeliveryRecord {
  id: string;
  tenantId: string;
  type: EmailNotificationType;
  eventKey: string;
  recipientEmail: string;
  subject: string;
  status: 'PENDING' | 'SENT' | 'FAILED';
  attempts: number;
  lastError: string | null;
  sentAt: Date | null;
}

const MAX_ATTEMPTS = 3;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sentEventKeys = new Map<string, EmailDeliveryRecord>();

let cachedTransporter: Transporter | null | undefined;
let missingSmtpWarned = false;

export function resetEmailTransporterCache(): void {
  cachedTransporter = undefined;
  missingSmtpWarned = false;
}

export function getSmtpTransporter(): Transporter | null {
  if (cachedTransporter !== undefined) return cachedTransporter;

  const env = getEnv();
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASSWORD) {
    if (!missingSmtpWarned) {
      logger.warn(
        { smtpConfigured: false },
        'SMTP_HOST/SMTP_USER/SMTP_PASSWORD not configured; automated email delivery is safely disabled.'
      );
      missingSmtpWarned = true;
    }
    cachedTransporter = null;
    return null;
  }

  cachedTransporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: {
      user: env.SMTP_USER,
      pass: env.SMTP_PASSWORD,
    },
  });
  return cachedTransporter;
}

function sanitizeErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown SMTP error');
  return raw.replace(/pass(word)?=[^\s&]+/gi, 'pass=***').slice(0, 500);
}

export async function dispatchEmailNotification(
  prisma: any,
  params: {
    tenantId: string;
    type: EmailNotificationType;
    eventKey: string;
    recipientEmail: string;
    email: RenderedEmail;
    transporter?: Transporter | null;
    maxAttempts?: number;
    backoffMs?: number;
  }
): Promise<EmailDeliveryRecord | null> {
  const recipient = String(params.recipientEmail || '').trim();
  if (!EMAIL_REGEX.test(recipient)) {
    logger.warn({ tenantId: params.tenantId, eventKey: params.eventKey }, 'Skipping email: invalid recipient email.');
    return null;
  }

  const existing = sentEventKeys.get(params.eventKey);
  if (existing && existing.status === 'SENT') {
    return existing;
  }

  const record: EmailDeliveryRecord = existing ?? {
    id: params.eventKey,
    tenantId: params.tenantId,
    type: params.type,
    eventKey: params.eventKey,
    recipientEmail: recipient,
    subject: params.email.subject,
    status: 'PENDING',
    attempts: 0,
    lastError: null,
    sentAt: null,
  };

  const transporter = params.transporter !== undefined ? params.transporter : getSmtpTransporter();
  if (!transporter) {
    return {
      id: record.id,
      tenantId: params.tenantId,
      type: params.type,
      eventKey: params.eventKey,
      recipientEmail: recipient,
      subject: params.email.subject,
      status: 'PENDING',
      attempts: Number(record.attempts ?? 0),
      lastError: 'SMTP not configured',
      sentAt: null,
    };
  }

  const env = getEnv();
  const from = `"${env.SMTP_FROM_NAME}" <${env.SMTP_FROM_EMAIL}>`;
  const maxAttempts = params.maxAttempts ?? MAX_ATTEMPTS;
  const baseBackoff = params.backoffMs ?? 250;

  let attempts = Number(record.attempts ?? 0);
  let lastError: string | null = null;

  const logoPath = path.resolve(process.cwd(), 'assets', 'isysware-logo.png');
  const attachments = fs.existsSync(logoPath)
    ? [{ filename: 'isysware-logo.png', path: logoPath, cid: 'isysware-logo' }]
    : [];

  for (let i = 0; i < maxAttempts; i++) {
    attempts += 1;
    try {
      await transporter.sendMail({
        from,
        to: recipient,
        subject: params.email.subject,
        text: params.email.text,
        html: params.email.html,
        attachments,
      });
      const sentAt = new Date();
      const sentRecord: EmailDeliveryRecord = {
        id: record.id,
        tenantId: params.tenantId,
        type: params.type,
        eventKey: params.eventKey,
        recipientEmail: recipient,
        subject: params.email.subject,
        status: 'SENT',
        attempts,
        lastError: null,
        sentAt,
      };
      sentEventKeys.set(params.eventKey, sentRecord);
      return sentRecord;
    } catch (err) {
      lastError = sanitizeErrorMessage(err);
      if (i < maxAttempts - 1 && baseBackoff > 0) {
        await new Promise((r) => setTimeout(r, baseBackoff * Math.pow(2, i)));
      }
    }
  }

  const failedRecord: EmailDeliveryRecord = {
    id: record.id,
    tenantId: params.tenantId,
    type: params.type,
    eventKey: params.eventKey,
    recipientEmail: recipient,
    subject: params.email.subject,
    status: 'FAILED',
    attempts,
    lastError,
    sentAt: null,
  };
  sentEventKeys.set(params.eventKey, failedRecord);

  logger.error(
    { tenantId: params.tenantId, eventKey: params.eventKey, attempts, lastError },
    'Email delivery failed after bounded retries.'
  );

  return {
    id: record.id,
    tenantId: params.tenantId,
    type: params.type,
    eventKey: params.eventKey,
    recipientEmail: recipient,
    subject: params.email.subject,
    status: 'FAILED',
    attempts,
    lastError,
    sentAt: null,
  };
}

export function queueEmailNotification(
  prisma: any,
  params: Parameters<typeof dispatchEmailNotification>[1]
): void {
  setImmediate(() => {
    dispatchEmailNotification(prisma, params).catch((err) => {
      logger.error(
        { tenantId: params.tenantId, eventKey: params.eventKey, err: sanitizeErrorMessage(err) },
        'Async email dispatch error'
      );
    });
  });
}

export async function runSubscriptionExpiryReminderSweep(
  prisma: any,
  options?: { now?: Date; transporter?: Transporter | null }
): Promise<{ checked: number; sent: number; skipped: number }> {
  const now = options?.now ?? new Date();
  const subs = await prisma.subscription.findMany({
    where: {
      status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] },
    },
    include: {
      tenant: { select: { id: true, name: true, ownerEmail: true } },
      plan: { select: { name: true, code: true } },
    },
  });

  let sent = 0;
  let skipped = 0;

  for (const sub of subs) {
    if (!sub.currentPeriodEnd || !sub.tenant?.ownerEmail) {
      skipped++;
      continue;
    }

    const endMs = new Date(sub.currentPeriodEnd).getTime();
    const daysRemaining = Math.ceil((endMs - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysRemaining !== 7 && daysRemaining !== 3) {
      skipped++;
      continue;
    }

    const cycleTag = new Date(sub.currentPeriodEnd).toISOString().slice(0, 10);
    const eventKey = `EXPIRY_REMINDER:${sub.id}:${cycleTag}:D${daysRemaining}`;

    const email = renderExpiryReminderEmail({
      salonName: sub.tenant.name,
      planName: sub.plan?.name || sub.planCode || 'Subscription',
      daysRemaining,
      renewalDate: sub.currentPeriodEnd,
      amountPaisa: Number(sub.monthlyRatePaisa ?? 0),
    });

    const res = await dispatchEmailNotification(prisma, {
      tenantId: sub.tenantId,
      type: 'EXPIRY_REMINDER',
      eventKey,
      recipientEmail: sub.tenant.ownerEmail,
      email,
      transporter: options?.transporter,
    });

    if (res?.status === 'SENT') sent++;
    else skipped++;
  }

  return { checked: subs.length, sent, skipped };
}

export {
  renderSubscriptionActivatedEmail,
  renderExpiryReminderEmail,
  renderSubscriptionExpiredEmail,
  renderPlanChangedEmail,
  renderPaymentReceivedEmail,
};
