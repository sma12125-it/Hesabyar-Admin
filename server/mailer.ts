import nodemailer from 'nodemailer';
import { getConfigStatus, getSmtpConfig } from './config.ts';
import { escapeHtml } from './privacy.ts';

export async function sendPersianPasswordResetEmail(params: {
  to: string;
  displayName?: string | null;
  actionLink: string;
}): Promise<{ sent: boolean; error?: string }> {
  const status = getConfigStatus();
  if (!status.smtpConfigured) {
    return { sent: false, error: 'تنظیمات SMTP روی سرور کامل نیست.' };
  }

  const smtp = getSmtpConfig();
  const safeUrl = /^https?:\/\//i.test(params.actionLink) ? params.actionLink : '';
  if (!safeUrl) {
    return { sent: false, error: 'لینک بازیابی رمز عبور معتبر نیست.' };
  }

  const safeName = escapeHtml((params.displayName || '').trim() || 'کاربر گرامی');
  const escapedLink = escapeHtml(safeUrl);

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
        <p style="margin:6px 0 0;font-size:13px;opacity:0.9;">بازیابی رمز عبور حساب کاربری</p>
      </div>
      <div style="padding:24px;line-height:1.8;font-size:14px;">
        <p style="margin:0 0 12px;">سلام ${safeName}،</p>
        <p style="margin:0 0 20px;">درخواست بازیابی رمز عبور برای حساب شما در نرم‌افزار <strong>حساب‌یار</strong> توسط تیم پشتیبانی ثبت شده است. برای تنظیم رمز عبور جدید روی دکمه زیر کلیک کنید:</p>
        <div style="text-align:center;margin:24px 0;">
          <a href="${escapedLink}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:14px;">تنظیم رمز عبور جدید</a>
        </div>
        <p style="margin:0 0 8px;color:#475569;font-size:12px;">اگر دکمه بالا کار نکرد، لینک زیر را در مرورگر خود کپی کنید:</p>
        <p style="margin:0 0 20px;word-break:break-all;direction:ltr;text-align:left;font-size:12px;color:#0f766e;">${escapedLink}</p>
        <p style="margin:0;color:#64748b;font-size:12px;border-top:1px solid #e2e8f0;padding-top:16px;">اگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید. امنیت حساب شما حفظ خواهد شد.</p>
      </div>
    </div>
  </body>
</html>
  `.trim();

  const text = `سلام ${params.displayName || 'کاربر گرامی'}،\n\nبرای تنظیم رمز عبور جدید حساب کاربری خود در نرم‌افزار حساب‌یار، لینک زیر را باز کنید:\n${safeUrl}\n\nاگر شما این درخواست را ثبت نکرده‌اید، این ایمیل را نادیده بگیرید.`;

  try {
    const transporter = nodemailer.createTransport({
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

    await transporter.sendMail({
      from: smtp.from,
      to: params.to,
      subject: 'لینک بازیابی رمز عبور حساب‌یار',
      text,
      html,
    });

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? `ارسال ایمیل از طریق SMTP ناموفق بود: ${err.message}` : 'خطای نامشخص در SMTP',
    };
  }
}
