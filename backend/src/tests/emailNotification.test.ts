import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  renderSubscriptionActivatedEmail,
  renderExpiryReminderEmail,
  renderSubscriptionExpiredEmail,
  renderPlanChangedEmail,
  renderPaymentReceivedEmail,
  escapeHtml,
} from '../modules/notifications/emailTemplates.js';
import {
  dispatchEmailNotification,
  runSubscriptionExpiryReminderSweep,
  resetEmailTransporterCache,
} from '../modules/notifications/emailNotification.service.js';

function createMockPrisma() {
  const notifications: any[] = [];
  return {
    _notifications: notifications,
    platformNotification: {
      findFirst: vi.fn(async ({ where }: any) => {
        return notifications.find(
          (n) => n.tenantId === where.tenantId && n.dedupeKey === where.dedupeKey
        ) ?? null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `notif-${notifications.length + 1}`, ...data, sentAt: null };
        notifications.push(rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const rec = notifications.find((n) => n.id === where.id);
        if (rec) Object.assign(rec, data);
        return rec;
      }),
    },
    subscription: {
      findMany: vi.fn(async () => []),
    },
  };
}

describe('Email Templates', () => {
  it('escapes HTML injection in dynamic fields', () => {
    const escaped = escapeHtml('<script>alert("xss")</script>');
    expect(escaped).not.toContain('<script>');
    expect(escaped).toContain('&lt;script&gt;');
  });

  it('renders all 5 required notification templates with HTML and plain-text fallback', () => {
    const activated = renderSubscriptionActivatedEmail({
      salonName: 'Glow Salon',
      planName: 'Gold',
      billingCycle: 'MONTHLY',
      startDate: '2026-12-28T00:00:00.000Z',
      nextRenewalDate: '2027-01-28T00:00:00.000Z',
      amountPaisa: 500000,
    });
    expect(activated.subject).toContain('Glow Salon');
    expect(activated.html).toContain('PKR 5,000.00');
    expect(activated.text).toContain('Gold');

    const reminder = renderExpiryReminderEmail({
      salonName: 'Glow Salon',
      planName: 'Gold',
      daysRemaining: 7,
      renewalDate: '2027-01-04T00:00:00.000Z',
      amountPaisa: 500000,
    });
    expect(reminder.subject).toContain('7 Days Left');

    const expired = renderSubscriptionExpiredEmail({
      salonName: 'Glow Salon',
      planName: 'Gold',
      expiredDate: '2027-01-04T00:00:00.000Z',
    });
    expect(expired.html).toContain('EXPIRED');

    const changed = renderPlanChangedEmail({
      salonName: 'Glow Salon',
      previousPlan: 'GOLD',
      newPlan: 'STANDARD',
      effectiveDate: '2026-12-28T00:00:00.000Z',
      newAmountPaisa: 300000,
      newRenewalDate: '2027-01-28T00:00:00.000Z',
      invoiceNumber: 'INV-2026-0007',
      invoiceAmountPaisa: 300000,
    });
    expect(changed.html).toContain('INV-2026-0007');
    expect(changed.html).toContain('PKR 3,000.00');

    const payment = renderPaymentReceivedEmail({
      salonName: 'Glow Salon',
      invoiceNumber: 'INV-2026-0007',
      paymentAmountPaisa: 300000,
      paymentDate: '2026-12-28T00:00:00.000Z',
      paymentMethod: 'BANK_TRANSFER',
      remainingOutstandingPaisa: 0,
    });
    expect(payment.subject).toContain('INV-2026-0007');
    expect(payment.html).toContain('PKR 0.00');
  });
});

describe('Email Notification Delivery & Scheduler', () => {
  beforeEach(() => {
    resetEmailTransporterCache();
  });

  it('prevents duplicate notifications for the same eventKey', async () => {
    const prisma = createMockPrisma();
    const sendMail = vi.fn(async () => ({ messageId: 'm1' }));
    const transporter = { sendMail } as any;
    const email = renderSubscriptionExpiredEmail({
      salonName: 'Glow Salon',
      planName: 'Gold',
      expiredDate: '2027-01-04T00:00:00.000Z',
    });

    const first = await dispatchEmailNotification(prisma, {
      tenantId: 't1',
      type: 'SUBSCRIPTION_EXPIRED',
      eventKey: 'EXPIRED:sub-1:2027-01-04',
      recipientEmail: 'owner@glow.pk',
      email,
      transporter,
    });
    const second = await dispatchEmailNotification(prisma, {
      tenantId: 't1',
      type: 'SUBSCRIPTION_EXPIRED',
      eventKey: 'EXPIRED:sub-1:2027-01-04',
      recipientEmail: 'owner@glow.pk',
      email,
      transporter,
    });

    expect(first?.status).toBe('SENT');
    expect(second?.status).toBe('SENT');
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('retries with bounded backoff and records FAILED without throwing on SMTP outage', async () => {
    const prisma = createMockPrisma();
    const sendMail = vi.fn(async () => {
      throw new Error('SMTP connection refused password=secret123');
    });
    const transporter = { sendMail } as any;
    const email = renderSubscriptionExpiredEmail({
      salonName: 'Glow Salon',
      planName: 'Gold',
      expiredDate: '2027-01-04T00:00:00.000Z',
    });

    const res = await dispatchEmailNotification(prisma, {
      tenantId: 't1',
      type: 'SUBSCRIPTION_EXPIRED',
      eventKey: 'EXPIRED:sub-2:2027-01-04',
      recipientEmail: 'owner@glow.pk',
      email,
      transporter,
      maxAttempts: 2,
      backoffMs: 1,
    });

    expect(res?.status).toBe('FAILED');
    expect(res?.attempts).toBe(2);
    expect(res?.lastError).not.toContain('secret123');
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it('sends 7-day and 3-day reminders only for eligible active subscriptions', async () => {
    const now = new Date('2026-12-28T00:00:00.000Z');
    const prisma = createMockPrisma();
    prisma.subscription.findMany = vi.fn(async () => [
      {
        id: 'sub-7d',
        tenantId: 't1',
        status: 'ACTIVE',
        planCode: 'GOLD',
        monthlyRatePaisa: 500000,
        currentPeriodEnd: new Date('2027-01-04T00:00:00.000Z'),
        tenant: { id: 't1', name: 'Seven Day Salon', ownerEmail: 'seven@salon.pk' },
        plan: { name: 'Gold', code: 'GOLD' },
      },
      {
        id: 'sub-3d',
        tenantId: 't2',
        status: 'ACTIVE',
        planCode: 'STANDARD',
        monthlyRatePaisa: 300000,
        currentPeriodEnd: new Date('2026-12-31T00:00:00.000Z'),
        tenant: { id: 't2', name: 'Three Day Salon', ownerEmail: 'three@salon.pk' },
        plan: { name: 'Standard', code: 'STANDARD' },
      },
      {
        id: 'sub-15d',
        tenantId: 't3',
        status: 'ACTIVE',
        planCode: 'GOLD',
        monthlyRatePaisa: 500000,
        currentPeriodEnd: new Date('2027-01-12T00:00:00.000Z'),
        tenant: { id: 't3', name: 'Fifteen Day Salon', ownerEmail: 'fifteen@salon.pk' },
        plan: { name: 'Gold', code: 'GOLD' },
      },
    ]);

    const sendMail = vi.fn(async () => ({ messageId: 'ok' }));
    const res = await runSubscriptionExpiryReminderSweep(prisma, {
      now,
      transporter: { sendMail } as any,
    });

    expect(res).toEqual({ checked: 3, sent: 2, skipped: 1 });
    expect(sendMail).toHaveBeenCalledTimes(2);
  });
});
