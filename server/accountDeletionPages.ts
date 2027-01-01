import { escapeHtml } from './privacy.ts';
import { maskEmailAddress } from './accountDeletion.ts';

function pageShell(params: { title: string; body: string }): string {
  return `<!doctype html>
<html lang="fa" dir="rtl">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(params.title)}</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        min-height: 100dvh;
        font-family: Tahoma, Vazirmatn, Arial, sans-serif;
        background:
          radial-gradient(900px 360px at 100% -10%, rgb(13 148 136 / 0.12), transparent 55%),
          radial-gradient(700px 320px at -10% 0%, rgb(79 70 229 / 0.10), transparent 50%),
          #f8fafc;
        color: #0f172a;
      }
      .wrap { max-width: 520px; margin: 0 auto; padding: 28px 16px 40px; }
      .card {
        overflow: hidden;
        border: 1px solid #e2e8f0;
        border-radius: 18px;
        background: #fff;
        box-shadow: 0 10px 30px rgb(15 23 42 / 0.06);
      }
      .bar { height: 6px; background: linear-gradient(90deg, #0f766e, #4f46e5 55%, #e11d48); }
      .content { padding: 22px 20px 24px; }
      h1 { margin: 0 0 8px; font-size: 20px; }
      p { margin: 0 0 12px; line-height: 1.9; font-size: 14px; color: #334155; }
      .muted { color: #64748b; font-size: 12px; }
      .email {
        direction: ltr;
        text-align: left;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 10px 12px;
        margin: 12px 0 16px;
        word-break: break-all;
      }
      .warn {
        border: 1px solid #fecdd3;
        background: #fff1f2;
        color: #9f1239;
        border-radius: 12px;
        padding: 12px;
        font-size: 13px;
        line-height: 1.8;
        margin-bottom: 16px;
      }
      label.check { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.7; margin: 12px 0 16px; }
      button, .btn {
        display: inline-flex;
        width: 100%;
        justify-content: center;
        border: 0;
        border-radius: 12px;
        padding: 12px 16px;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      .danger { background: #e11d48; color: #fff; }
      .danger:disabled { opacity: 0.45; cursor: not-allowed; }
      .ok { color: #0f766e; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <div class="bar"></div>
        <div class="content">
          ${params.body}
        </div>
      </div>
      <p class="muted" style="text-align:center;margin-top:16px;">حساب‌یار · حذف امن حساب کاربری</p>
    </div>
  </body>
</html>`;
}

export function renderAccountDeletionErrorPage(message: string): string {
  return pageShell({
    title: 'لینک حذف حساب نامعتبر است',
    body: `
      <h1>امکان ادامه وجود ندارد</h1>
      <p>${escapeHtml(message)}</p>
      <p class="muted">اگر فکر می‌کنید این پیام اشتباه است، با پشتیبانی حساب‌یار تماس بگیرید.</p>
    `,
  });
}

export function renderAccountDeletionConfirmPage(params: {
  token: string;
  email: string;
}): string {
  const masked = maskEmailAddress(params.email);
  return pageShell({
    title: 'تأیید حذف حساب کاربری',
    body: `
      <h1>حذف حساب کاربری</h1>
      <p>این صفحه برای تأیید حذف دائمی حساب حساب‌یار است. باز کردن لینک به‌تنهایی حساب را حذف نمی‌کند.</p>
      <div class="email">${escapeHtml(masked)}</div>
      <div class="warn">حذف حساب غیرقابل بازگشت است. داده‌های همگام‌سازی‌شده و دسترسی ورود برای همیشه پاک می‌شوند.</div>
      <form method="post" action="/account-delete/confirm">
        <input type="hidden" name="token" value="${escapeHtml(params.token)}" />
        <label class="check">
          <input type="checkbox" name="confirm" value="yes" required />
          <span>متوجه هستم که حذف حساب دائمی است و قابل بازگشت نیست.</span>
        </label>
        <button class="danger" type="submit">بله، حساب من را برای همیشه حذف کن</button>
      </form>
    `,
  });
}

export function renderAccountDeletionSuccessPage(): string {
  return pageShell({
    title: 'حساب کاربری حذف شد',
    body: `
      <h1 class="ok">حساب شما حذف شد</h1>
      <p>حساب کاربری حساب‌یار با موفقیت و به‌صورت دائمی حذف شد. اگر بعداً بخواهید دوباره از برنامه استفاده کنید، باید یک حساب جدید بسازید.</p>
    `,
  });
}
