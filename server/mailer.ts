import nodemailer from 'nodemailer';
import { getConfigStatus, getEmailTemplate, getSmtpConfig } from './config.ts';
import { escapeHtml } from './privacy.ts';
import { ensureSettingsLoaded } from './settingsStore.ts';

function nl2brEscaped(input: string): string {
  return escapeHtml(input).replace(/\r\n|\r|\n/g, '<br />');
}

export function buildPasswordResetEmailHtml(params: {
  displayName?: string | null;
  actionLink: string;
}): { html: string; text: string; subject: string } {
  const template = getEmailTemplate();
  const safeUrl = /^https?:\/\//i.test(params.actionLink) ? params.actionLink : '';
  const safeName = escapeHtml((params.displayName || '').trim() || 'کاربر گرامی');
  const escapedLink = escapeHtml(safeUrl);
  const headerTitle = escapeHtml(template.emailHeaderTitle);
  const headerSubtitle = escapeHtml(template.emailHeaderSubtitle);
  const bodyText = nl2brEscaped(template.emailBodyText);
  const buttonText = escapeHtml(template.emailButtonText);
  const footerText = nl2brEscaped(template.emailFooterText);

  const html = `
<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f766e;color:#ffffff;padding:20px 24px;">
        <h1 style="margin:0;font-size:18px;font-weight:700;">${headerTitle}</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">${headerSubtitle}</p>
      </div>
      <div style="padding:24px;line-height:1.8;font-size:14px;">
        <p style="margin:0 0 12px;">سلام ${safeName}،</p>
        <p style="margin:0 0 20px;">${bodyText}</p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${escapedLink}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px;">${buttonText}</a>
        </div>
        <p style="margin:0 0 8px;color:#475569;font-size:12px;">اگر دکمه بالا کار نکرد، لینک زیر را در مرورگر خود کپی کنید:</p>
        <p style="margin:0 0 20px;word-break:break-all;direction:ltr;text-align:left;font-size:12px;color:#0f766e;">${escapedLink}</p>
        <p style="margin:0;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:16px;">${footerText}</p>
      </div>
    </div>
  </body>
</html>
  `.trim();

  const text = `سلام ${params.displayName || 'کاربر گرامی'}،\n\n${template.emailBodyText}\n${safeUrl}\n\n${template.emailFooterText}`;

  return { html, text, subject: template.emailSubject };
}

function createSmtpTransport() {
  const smtp = getSmtpConfig();
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

export async function sendPersianPasswordResetEmail(params: {
  to: string;
  displayName?: string | null;
  actionLink: string;
}): Promise<{ sent: boolean; error?: string }> {
  await ensureSettingsLoaded();
  const status = getConfigStatus();
  if (!status.smtpConfigured) {
    return { sent: false, error: 'تنظیمات SMTP روی سرور کامل نیست.' };
  }

  const smtp = getSmtpConfig();
  const safeUrl = /^https?:\/\//i.test(params.actionLink) ? params.actionLink : '';
  if (!safeUrl) {
    return { sent: false, error: 'لینک بازیابی رمز عبور معتبر نیست.' };
  }

  const built = buildPasswordResetEmailHtml({
    displayName: params.displayName,
    actionLink: safeUrl,
  });

  try {
    const transporter = createSmtpTransport();
    await transporter.sendMail({
      from: smtp.from,
      to: params.to,
      subject: built.subject,
      text: built.text,
      html: built.html,
    });

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? `ارسال ایمیل از طریق SMTP ناموفق بود: ${err.message}` : 'خطای نامشخص در SMTP',
    };
  }
}

export async function sendSmtpTestEmail(params: {
  to: string;
}): Promise<{ sent: boolean; error?: string }> {
  await ensureSettingsLoaded();
  const status = getConfigStatus();
  if (!status.smtpConfigured) {
    return { sent: false, error: 'تنظیمات SMTP روی سرور کامل نیست.' };
  }

  const smtp = getSmtpConfig();
  const to = params.to.trim();
  if (!to || !to.includes('@')) {
    return { sent: false, error: 'ایمیل مقصد برای ارسال تست معتبر نیست.' };
  }

  const html = `
<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  </head>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f766e;color:#ffffff;padding:20px 24px;">
        <h1 style="margin:0;font-size:18px;font-weight:700;">پشتیبانی حساب‌یار</h1>
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">ایمیل آزمایشی تنظیمات SMTP</p>
      </div>
      <div style="padding:24px;line-height:1.8;font-size:14px;">
        <p style="margin:0 0 12px;">سلام،</p>
        <p style="margin:0;">این یک ایمیل آزمایشی از پنل مدیریت حساب‌یار است. اگر این پیام را دریافت کرده‌اید، اتصال SMTP سرور به‌درستی کار می‌کند.</p>
      </div>
    </div>
  </body>
</html>
  `.trim();

  try {
    const transporter = createSmtpTransport();
    await transporter.sendMail({
      from: smtp.from,
      to,
      subject: 'ایمیل آزمایشی تنظیمات SMTP حساب‌یار',
      text: 'این یک ایمیل آزمایشی از پنل مدیریت حساب‌یار است. اتصال SMTP سرور به‌درستی کار می‌کند.',
      html,
    });
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? `ارسال ایمیل آزمایشی ناموفق بود: ${err.message}` : 'خطای نامشخص در SMTP',
    };
  }
}
