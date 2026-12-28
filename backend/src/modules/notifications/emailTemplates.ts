export type EmailNotificationType =
  | 'SUBSCRIPTION_ACTIVATED'
  | 'EXPIRY_REMINDER'
  | 'SUBSCRIPTION_EXPIRED'
  | 'PLAN_CHANGED'
  | 'PAYMENT_RECEIVED';

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

type EmailTheme = 'celebration' | 'warning' | 'danger';

interface LayoutOptions {
  theme: EmailTheme;
  badgeText: string;
  title: string;
  subtitle: string;
  bodyRowsHtml: string;
  supportEmail: string;
  ctaText?: string;
  ctaUrl?: string;
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function formatPkrFromPaisa(paisa: number): string {
  const amount = (Number(paisa || 0) / 100).toLocaleString('en-PK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `PKR ${amount}`;
}

export function formatEmailDate(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return d.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}

function getCelebrationBannerHtml(): string {
  return `
  <tr>
    <td align="center" style="background:linear-gradient(135deg,#fdf2f8 0%,#eff6ff 50%,#ecfdf5 100%);padding:18px 24px 12px;border-bottom:1px dashed #e2e8f0;">
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
        <tr>
          <td style="font-size:22px;line-height:1;padding:0 6px;">🎊</td>
          <td style="font-size:26px;line-height:1;padding:0 6px;">🎈</td>
          <td style="font-size:28px;line-height:1;padding:0 8px;">🎉</td>
          <td style="font-size:26px;line-height:1;padding:0 6px;">🎈</td>
          <td style="font-size:22px;line-height:1;padding:0 6px;">🎊</td>
        </tr>
      </table>
      <div style="margin-top:8px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#9D2558;">
        &#10022; Celebrations &bull; Thank You For Choosing SalonSys &#10022;
      </div>
    </td>
  </tr>`;
}

function wrapLayout(opts: LayoutOptions): string {
  const themeConfig: Record<
    EmailTheme,
    { topBar: string; badgeBg: string; badgeColor: string; badgeBorder: string; btnBg: string }
  > = {
    celebration: {
      topBar: 'linear-gradient(90deg,#9D2558 0%,#2563eb 50%,#10b981 100%)',
      badgeBg: '#ecfdf5',
      badgeColor: '#047857',
      badgeBorder: '#a7f3d0',
      btnBg: '#9D2558',
    },
    warning: {
      topBar: 'linear-gradient(90deg,#f59e0b 0%,#ea580c 100%)',
      badgeBg: '#fffbeb',
      badgeColor: '#b45309',
      badgeBorder: '#fde68a',
      btnBg: '#d97706',
    },
    danger: {
      topBar: 'linear-gradient(90deg,#dc2626 0%,#991b1b 100%)',
      badgeBg: '#fef2f2',
      badgeColor: '#b91c1c',
      badgeBorder: '#fecaca',
      btnBg: '#dc2626',
    },
  };

  const colors = themeConfig[opts.theme];
  const celebrationSection = '';

  const ctaSection =
    opts.ctaText && opts.ctaUrl
      ? `
      <tr>
        <td align="center" style="padding:4px 32px 28px;background-color:#ffffff;">
          <a href="${escapeHtml(opts.ctaUrl)}" target="_blank" style="display:inline-block;padding:12px 28px;background-color:${colors.btnBg};color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;border-radius:10px;box-shadow:0 4px 12px rgba(15,23,42,0.12);">
            ${escapeHtml(opts.ctaText)} &rarr;
          </a>
        </td>
      </tr>`
      : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(opts.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 12px 32px rgba(15,23,42,0.06);">
          <tr>
            <td style="height:5px;background:${colors.topBar};font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          ${celebrationSection}
          <tr>
            <td style="background-color:#ffffff;padding:26px 32px 20px;border-bottom:1px solid #f1f5f9;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${colors.badgeBg};border:1px solid ${colors.badgeBorder};font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${colors.badgeColor};">
                      ${escapeHtml(opts.badgeText)}
                    </span>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="padding-right:8px;font-size:11px;color:#64748b;font-weight:600;">Powered by</td>
                        <td>
                          <img src="cid:isysware-logo" alt="iSysware" width="36" height="36" style="border-radius:50%;display:block;border:1px solid #e2e8f0;" />
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
              <h1 style="margin:18px 0 6px;font-size:24px;font-weight:800;line-height:1.25;letter-spacing:-0.02em;color:#0f172a;">
                ${escapeHtml(opts.title)}
              </h1>
              <p style="margin:0;font-size:14px;color:#475569;line-height:1.55;">
                ${escapeHtml(opts.subtitle)}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 32px;background-color:#ffffff;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:14px;border-collapse:separate;padding:4px 20px;">
                ${opts.bodyRowsHtml}
              </table>
            </td>
          </tr>
          ${ctaSection}
          <tr>
            <td style="background-color:#f8fafc;padding:22px 32px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.65;text-align:center;">
              Need assistance? Reach out to our support team at
              <a href="mailto:${escapeHtml(opts.supportEmail)}" style="color:#0f172a;text-decoration:underline;font-weight:600;">${escapeHtml(opts.supportEmail)}</a>
              <div style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0;">
                <span style="color:#334155;font-weight:700;">SalonSys SaaS</span> &bull; Powered by <span style="color:#334155;font-weight:600;">iSysware</span><br />
                &copy; ${new Date().getFullYear()} iSysware Business Software Solutions. All rights reserved.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function buildRows(items: Array<{ label: string; value: string; highlight?: boolean }>): string {
  return items
    .map((item, idx) => {
      const isLast = idx === items.length - 1;
      const borderStyle = isLast ? '' : 'border-bottom:1px solid #e2e8f0;';
      const valueColor = item.highlight ? '#9D2558' : '#0f172a';
      const valueSize = item.highlight ? '14px' : '13px';

      return `<tr>
        <td style="padding:12px 0;${borderStyle}font-size:13px;color:#64748b;width:45%;">${escapeHtml(item.label)}</td>
        <td style="padding:12px 0;${borderStyle}font-size:${valueSize};font-weight:700;color:${valueColor};text-align:right;">${escapeHtml(item.value)}</td>
      </tr>`;
    })
    .join('');
}

export function renderSubscriptionActivatedEmail(input: {
  salonName: string;
  planName: string;
  billingCycle: string;
  startDate: Date | string;
  nextRenewalDate: Date | string;
  amountPaisa: number;
  dashboardUrl?: string;
  supportEmail?: string;
}): RenderedEmail {
  const supportEmail = input.supportEmail || 'isysware20@gmail.com';
  const start = formatEmailDate(input.startDate);
  const renewal = formatEmailDate(input.nextRenewalDate);
  const amount = formatPkrFromPaisa(input.amountPaisa);
  const subject = `🎉 Subscription Activated — ${input.salonName} (${input.planName})`;

  const rows = buildRows([
    { label: 'Salon Name', value: input.salonName },
    { label: 'Selected Plan', value: input.planName },
    { label: 'Billing Cycle', value: input.billingCycle },
    { label: 'Start Date', value: start },
    { label: 'Next Renewal Date', value: renewal },
    { label: 'Subscription Amount', value: amount, highlight: true },
  ]);

  const text = [
    `Subscription Activated — ${input.salonName}`,
    `Plan: ${input.planName}`,
    `Billing Cycle: ${input.billingCycle}`,
    `Start Date: ${start}`,
    `Next Renewal Date: ${renewal}`,
    `Subscription Amount: ${amount}`,
    `Support: ${supportEmail}`,
  ].join('\n');

  return {
    subject,
    html: wrapLayout({
      theme: 'celebration',
      badgeText: 'Active Subscription',
      title: 'Welcome Aboard! Subscription Activated',
      subtitle: `Congratulations ${input.salonName}! Your SalonSys workspace is officially live and ready.`,
      bodyRowsHtml: rows,
      supportEmail,
      ctaText: input.dashboardUrl ? 'Go to Salon Dashboard' : undefined,
      ctaUrl: input.dashboardUrl,
    }),
    text,
  };
}

export function renderExpiryReminderEmail(input: {
  salonName: string;
  planName: string;
  daysRemaining: number;
  renewalDate: Date | string;
  amountPaisa: number;
  billingUrl?: string;
  supportEmail?: string;
}): RenderedEmail {
  const supportEmail = input.supportEmail || 'isysware20@gmail.com';
  const renewal = formatEmailDate(input.renewalDate);
  const amount = formatPkrFromPaisa(input.amountPaisa);
  const subject = `Renewal Reminder (${input.daysRemaining} Days Left) — ${input.salonName}`;

  const rows = buildRows([
    { label: 'Salon Name', value: input.salonName },
    { label: 'Current Plan', value: input.planName },
    { label: 'Time Remaining', value: `${input.daysRemaining} day(s)` },
    { label: 'Renewal / Expiry Date', value: renewal },
    { label: 'Renewal Amount', value: amount, highlight: true },
  ]);

  const text = [
    `Renewal Reminder — ${input.salonName}`,
    `Your ${input.planName} subscription renews/expires in ${input.daysRemaining} day(s) on ${renewal}.`,
    `Renewal Amount: ${amount}`,
    `Support: ${supportEmail}`,
  ].join('\n');

  return {
    subject,
    html: wrapLayout({
      theme: 'warning',
      badgeText: 'Renewal Notice',
      title: 'Subscription Renewal Reminder',
      subtitle: `Your subscription renews in ${input.daysRemaining} day(s). Ensure uninterrupted access for your salon.`,
      bodyRowsHtml: rows,
      supportEmail,
      ctaText: input.billingUrl ? 'Renew Subscription' : undefined,
      ctaUrl: input.billingUrl,
    }),
    text,
  };
}

export function renderSubscriptionExpiredEmail(input: {
  salonName: string;
  planName: string;
  expiredDate: Date | string;
  billingUrl?: string;
  supportEmail?: string;
}): RenderedEmail {
  const supportEmail = input.supportEmail || 'isysware20@gmail.com';
  const expired = formatEmailDate(input.expiredDate);
  const subject = `Action Required: Subscription Expired — ${input.salonName}`;

  const rows = buildRows([
    { label: 'Salon Name', value: input.salonName },
    { label: 'Plan', value: input.planName },
    { label: 'Expired On', value: expired },
    { label: 'Account Status', value: 'EXPIRED', highlight: true },
  ]);

  const text = [
    `Subscription Expired — ${input.salonName}`,
    `Your ${input.planName} subscription expired on ${expired}.`,
    `Please renew to restore full access. Support: ${supportEmail}`,
  ].join('\n');

  return {
    subject,
    html: wrapLayout({
      theme: 'danger',
      badgeText: 'Subscription Expired',
      title: 'Your Subscription Has Expired',
      subtitle: 'Access to SalonSys features is currently paused. Renew your plan to resume operations.',
      bodyRowsHtml: rows,
      supportEmail,
      ctaText: input.billingUrl ? 'Reactivate Account' : undefined,
      ctaUrl: input.billingUrl,
    }),
    text,
  };
}

export function renderPlanChangedEmail(input: {
  salonName: string;
  previousPlan: string;
  newPlan: string;
  effectiveDate: Date | string;
  newAmountPaisa: number;
  newRenewalDate: Date | string;
  invoiceNumber?: string;
  invoiceAmountPaisa?: number;
  dashboardUrl?: string;
  supportEmail?: string;
}): RenderedEmail {
  const supportEmail = input.supportEmail || 'isysware20@gmail.com';
  const effective = formatEmailDate(input.effectiveDate);
  const renewal = formatEmailDate(input.newRenewalDate);
  const recurring = formatPkrFromPaisa(input.newAmountPaisa);
  const subject = `🎉 Plan Updated to ${input.newPlan} — ${input.salonName}`;

  const rows = buildRows([
    { label: 'Salon Name', value: input.salonName },
    { label: 'Previous Plan', value: input.previousPlan },
    { label: 'New Plan', value: input.newPlan, highlight: true },
    { label: 'Effective Date', value: effective },
    { label: 'New Recurring Amount', value: recurring },
    { label: 'New Renewal Date', value: renewal },
    ...(input.invoiceNumber
      ? [
          {
            label: 'Invoice Reference',
            value: `${input.invoiceNumber} (${formatPkrFromPaisa(input.invoiceAmountPaisa ?? input.newAmountPaisa)})`,
          },
        ]
      : []),
  ]);

  const text = [
    `Plan Changed — ${input.salonName}`,
    `Previous Plan: ${input.previousPlan}`,
    `New Plan: ${input.newPlan}`,
    `Effective Date: ${effective}`,
    `New Recurring Amount: ${recurring}`,
    `New Renewal Date: ${renewal}`,
    ...(input.invoiceNumber ? [`Invoice: ${input.invoiceNumber}`] : []),
    `Support: ${supportEmail}`,
  ].join('\n');

  return {
    subject,
    html: wrapLayout({
      theme: 'celebration',
      badgeText: 'Plan Updated',
      title: 'Subscription Plan Upgraded',
      subtitle: `Your SalonSys subscription has been successfully updated to ${input.newPlan}.`,
      bodyRowsHtml: rows,
      supportEmail,
      ctaText: input.dashboardUrl ? 'Explore New Features' : undefined,
      ctaUrl: input.dashboardUrl,
    }),
    text,
  };
}

export function renderPaymentReceivedEmail(input: {
  salonName: string;
  invoiceNumber: string;
  paymentAmountPaisa: number;
  paymentDate: Date | string;
  paymentMethod: string;
  remainingOutstandingPaisa: number;
  receiptUrl?: string;
  supportEmail?: string;
}): RenderedEmail {
  const supportEmail = input.supportEmail || 'isysware20@gmail.com';
  const paidAt = formatEmailDate(input.paymentDate);
  const paid = formatPkrFromPaisa(input.paymentAmountPaisa);
  const remaining = formatPkrFromPaisa(input.remainingOutstandingPaisa);
  const subject = `Payment Receipt (${paid}) — ${input.invoiceNumber}`;

  const rows = buildRows([
    { label: 'Salon Name', value: input.salonName },
    { label: 'Invoice Reference', value: input.invoiceNumber },
    { label: 'Amount Paid', value: paid, highlight: true },
    { label: 'Payment Date', value: paidAt },
    { label: 'Payment Method', value: input.paymentMethod },
    { label: 'Remaining Balance', value: remaining },
  ]);

  const text = [
    `Payment Received — ${input.salonName}`,
    `Invoice: ${input.invoiceNumber}`,
    `Amount Paid: ${paid}`,
    `Payment Date: ${paidAt}`,
    `Payment Method: ${input.paymentMethod}`,
    `Remaining Outstanding: ${remaining}`,
    `Support: ${supportEmail}`,
  ].join('\n');

  return {
    subject,
    html: wrapLayout({
      theme: 'celebration',
      badgeText: 'Payment Confirmed',
      title: 'Payment Received',
      subtitle: 'Thank you! Your payment has been verified and recorded on your account.',
      bodyRowsHtml: rows,
      supportEmail,
      ctaText: input.receiptUrl ? 'View Invoice Receipt' : undefined,
      ctaUrl: input.receiptUrl,
    }),
    text,
  };
}
