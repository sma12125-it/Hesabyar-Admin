import { Router } from 'express';
import { z } from 'zod';
import { getConfigStatus, isAdminEmailAllowed } from '../config.ts';
import { createEphemeralAnonClient, getAdminClient } from '../supabase.ts';
import {
  authLimiter,
  decodeJwtAal,
  extractBearerToken,
  listUserTotpFactors,
} from '../middleware.ts';
import { writeAuditLog } from '../audit.ts';
import { invalidateAdminReadCache } from '../cache.ts';

const router = Router();

const loginSchema = z.object({
  email: z.string().trim().email('لطفاً یک ایمیل معتبر وارد کنید.'),
  password: z.string().min(1, 'لطفاً رمز عبور را وارد کنید.'),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'کد تأیید دومرحله‌ای باید ۶ رقم باشد.')
    .optional()
    .or(z.literal('')),
});

const mfaVerifySchema = z.object({
  accessToken: z.string().min(10),
  refreshToken: z.string().min(5),
  factorId: z.string().uuid('شناسه عامل MFA نامعتبر است.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'کد تأیید باید دقیقاً ۶ رقم عددی باشد.'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(5, 'توکن تمدید نشست نامعتبر است.'),
});

const enrollConfirmSchema = z.object({
  factorId: z.string().uuid('شناسه عامل MFA نامعتبر است.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'کد تأیید باید دقیقاً ۶ رقم عددی باشد.'),
  refreshToken: z.string().min(5),
});

const unenrollSchema = z.object({
  factorId: z.string().uuid('شناسه عامل MFA نامعتبر است.'),
  refreshToken: z.string().min(5),
  reason: z.string().trim().min(3, 'نوشتن دلیل اقدام الزامی است.').max(500),
});

router.get('/status', (_req, res) => {
  const status = getConfigStatus();
  res.json({
    configured: status.supabaseConfigured,
    missingVars: status.missingVars,
    smtpConfigured: status.smtpConfigured,
  });
});

router.post('/login', authLimiter, async (req, res) => {
  const status = getConfigStatus();
  if (!status.supabaseConfigured) {
    res.status(503).json({
      code: 'SUPABASE_NOT_CONFIGURED',
      error: 'پیکربندی Supabase روی سرور کامل نیست. لطفاً متغیرهای محیطی لازم را تنظیم کنید.',
      missingVars: status.missingVars,
    });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'اطلاعات ورود نامعتبر است.',
    });
    return;
  }

  const { email, password, totpCode } = parsed.data;

  try {
    const anonClient = createEphemeralAnonClient();
    const { data, error } = await anonClient.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data?.session || !data?.user) {
      res.status(401).json({
        error: 'ایمیل یا رمز عبور نادرست است.',
      });
      return;
    }

    const user = data.user;
    if (!user.email || !user.email_confirmed_at) {
      res.status(403).json({
        error: 'ایمیل این حساب هنوز تأیید نشده است.',
      });
      return;
    }

    if (!isAdminEmailAllowed(user.email)) {
      res.status(403).json({
        error: 'این ایمیل مجوز ورود به پنل مدیریت حساب‌یار را ندارد.',
      });
      return;
    }

    const userClient = createEphemeralAnonClient(data.session.access_token);
    await userClient.auth.setSession({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });

    const factorsResult = await listUserTotpFactors(userClient);
    if (!factorsResult.ok) {
      res.status(factorsResult.status).json({
        code: factorsResult.code,
        error: factorsResult.error,
      });
      return;
    }
    const verifiedTotp = factorsResult.verified;
    const aal = decodeJwtAal(data.session.access_token);

    if (verifiedTotp.length > 0 && aal !== 'aal2') {
      // If user supplied optional 6-digit TOTP code right on the login form, try verifying immediately.
      if (totpCode && /^\d{6}$/.test(totpCode)) {
        const targetFactor = verifiedTotp[0];
        const { data: challengeData, error: challengeError } =
          await userClient.auth.mfa.challenge({ factorId: targetFactor.id });
        if (challengeError || !challengeData?.id) {
          res.status(400).json({
            error: 'ایجاد چالش ورود دومرحله‌ای ناموفق بود. لطفاً دوباره تلاش کنید.',
          });
          return;
        }
        const { data: verifyData, error: verifyError } = await userClient.auth.mfa.verify({
          factorId: targetFactor.id,
          challengeId: challengeData.id,
          code: totpCode,
        });
        if (verifyError || !verifyData) {
          res.status(401).json({
            mfaRequired: true,
            error: 'کد ۶ رقمی TOTP نادرست یا منقضی است.',
            accessToken: data.session.access_token,
            refreshToken: data.session.refresh_token,
            factors: verifiedTotp.map((f) => ({
              id: f.id,
              friendlyName: f.friendly_name || 'Authenticator App',
              status: f.status,
              createdAt: f.created_at,
            })),
          });
          return;
        }

        const refreshed = await userClient.auth.getSession();
        const finalSession = refreshed.data.session || data.session;
        res.json({
          mfaRequired: false,
          session: {
            accessToken: finalSession.access_token,
            refreshToken: finalSession.refresh_token,
            expiresAt: finalSession.expires_at ?? null,
          },
          user: {
            id: user.id,
            email: user.email.toLowerCase(),
            mfaEnabled: true,
            aal: decodeJwtAal(finalSession.access_token),
          },
        });
        return;
      }

      res.json({
        mfaRequired: true,
        pendingSession: {
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        },
        factors: verifiedTotp.map((f) => ({
          id: f.id,
          friendlyName: f.friendly_name || 'Authenticator App',
          status: f.status,
          createdAt: f.created_at,
        })),
      });
      return;
    }

    res.json({
      mfaRequired: false,
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
      },
      user: {
        id: user.id,
        email: user.email.toLowerCase(),
        mfaEnabled: verifiedTotp.length > 0,
        aal,
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? `خطا در ارتباط با سرور احراز هویت: ${err.message}` : 'خطای غیرمنتظره در ورود',
    });
  }
});

router.post('/mfa/verify', authLimiter, async (req, res) => {
  const parsed = mfaVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'اطلاعات تأیید دومرحله‌ای نامعتبر است.',
    });
    return;
  }

  const { accessToken, refreshToken, factorId, code } = parsed.data;
  try {
    const adminClient = getAdminClient();
    const { data: userData, error: userError } = await adminClient.auth.getUser(accessToken);
    if (userError || !userData?.user?.email) {
      res.status(401).json({ error: 'نشست موقت منقضی شده است. لطفاً دوباره وارد شوید.' });
      return;
    }
    if (!userData.user.email_confirmed_at || !isAdminEmailAllowed(userData.user.email)) {
      res.status(403).json({ error: 'این حساب مجوز دسترسی به پنل مدیریت را ندارد.' });
      return;
    }

    const userClient = createEphemeralAnonClient(accessToken);
    await userClient.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });

    const { data: challengeData, error: challengeError } = await userClient.auth.mfa.challenge({
      factorId,
    });
    if (challengeError || !challengeData?.id) {
      res.status(400).json({
        error: 'ایجاد چالش TOTP با خطا مواجه شد. دوباره تلاش کنید.',
      });
      return;
    }

    const { error: verifyError } = await userClient.auth.mfa.verify({
      factorId,
      challengeId: challengeData.id,
      code,
    });
    if (verifyError) {
      res.status(401).json({
        error: 'کد ۶ رقمی واردشده نادرست یا منقضی است.',
      });
      return;
    }

    const { data: sessionData } = await userClient.auth.getSession();
    const session = sessionData.session;
    if (!session) {
      res.status(500).json({ error: 'دریافت نشست تأییدشده ناموفق بود.' });
      return;
    }

    res.json({
      session: {
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        expiresAt: session.expires_at ?? null,
      },
      user: {
        id: userData.user.id,
        email: userData.user.email.toLowerCase(),
        mfaEnabled: true,
        aal: decodeJwtAal(session.access_token),
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'خطا در تأیید کد دومرحله‌ای',
    });
  }
});

router.post('/refresh', authLimiter, async (req, res) => {
  const parsed = refreshSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'توکن تمدید نامعتبر است.' });
    return;
  }

  try {
    const anonClient = createEphemeralAnonClient();
    const { data, error } = await anonClient.auth.refreshSession({
      refresh_token: parsed.data.refreshToken,
    });
    if (error || !data.session || !data.user?.email) {
      res.status(401).json({ error: 'نشست شما منقضی شده است. لطفاً دوباره وارد شوید.' });
      return;
    }
    if (!data.user.email_confirmed_at || !isAdminEmailAllowed(data.user.email)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز است.' });
      return;
    }
    res.json({
      session: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at ?? null,
      },
      user: {
        id: data.user.id,
        email: data.user.email.toLowerCase(),
        aal: decodeJwtAal(data.session.access_token),
      },
    });
  } catch {
    res.status(401).json({ error: 'تمدید نشست ناموفق بود.' });
  }
});

router.post('/logout', async (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    try {
      const userClient = createEphemeralAnonClient(token);
      await userClient.auth.signOut();
    } catch {
      // Ignore upstream sign-out errors so client can always clear local memory state.
    }
  }
  res.json({ ok: true });
});

router.get('/me', async (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'نشست فعالی وجود ندارد.' });
    return;
  }
  try {
    const adminClient = getAdminClient();
    const { data: userData, error } = await adminClient.auth.getUser(token);
    if (error || !userData?.user?.email) {
      res.status(401).json({ error: 'نشست نامعتبر یا منقضی شده است.' });
      return;
    }
    if (!userData.user.email_confirmed_at || !isAdminEmailAllowed(userData.user.email)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز است.' });
      return;
    }
    const userClient = createEphemeralAnonClient(token);
    const factorsResult = await listUserTotpFactors(userClient);
    if (!factorsResult.ok) {
      res.status(factorsResult.status).json({
        code: factorsResult.code,
        error: factorsResult.error,
      });
      return;
    }

    const aal = decodeJwtAal(token);
    const mfaEnabled = factorsResult.verified.length > 0;
    if (mfaEnabled && aal !== 'aal2') {
      res.status(403).json({
        code: 'MFA_REQUIRED',
        error: 'تأیید ورود دومرحله‌ای (کد ۶ رقمی TOTP) برای دسترسی به پنل الزامی است.',
      });
      return;
    }

    const totpFactors = factorsResult.factors.map((f) => ({
      id: f.id,
      friendlyName: f.friendly_name || 'Authenticator App',
      status: f.status,
      createdAt: f.created_at,
    }));
    res.json({
      user: {
        id: userData.user.id,
        email: userData.user.email.toLowerCase(),
        aal,
        mfaEnabled,
        factors: totpFactors,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'خطا در بررسی نشست' });
  }
});

router.post('/mfa/enroll', authLimiter, async (req, res) => {
  const token = extractBearerToken(req);
  const refreshToken = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : '';
  const friendlyName =
    typeof req.body?.friendlyName === 'string' && req.body.friendlyName.trim()
      ? req.body.friendlyName.trim().slice(0, 48)
      : 'HesabYar Admin Authenticator';

  if (!token || !refreshToken) {
    res.status(401).json({ error: 'نشست معتبر برای فعال‌سازی MFA لازم است.' });
    return;
  }

  try {
    const adminClient = getAdminClient();
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData?.user?.email || !isAdminEmailAllowed(userData.user.email)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز است.' });
      return;
    }

    const userClient = createEphemeralAnonClient(token);
    await userClient.auth.setSession({
      access_token: token,
      refresh_token: refreshToken,
    });

    const factorsResult = await listUserTotpFactors(userClient);
    if (!factorsResult.ok) {
      res.status(factorsResult.status).json({
        code: factorsResult.code,
        error: factorsResult.error,
      });
      return;
    }
    if (factorsResult.verified.length > 0 && decodeJwtAal(token) !== 'aal2') {
      res.status(403).json({
        code: 'MFA_REQUIRED',
        error: 'برای افزودن عامل TOTP جدید باید ابتدا با کد ۶ رقمی (aal2) احراز هویت شده باشید.',
      });
      return;
    }

    const { data, error } = await userClient.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName,
    });
    if (error || !data?.totp) {
      res.status(400).json({
        error: error?.message || 'فعال‌سازی ورود دومرحله‌ای با خطا مواجه شد.',
      });
      return;
    }

    const rawQr = data.totp.qr_code || '';
    const safeQr =
      rawQr.startsWith('data:image/svg+xml') || rawQr.startsWith('data:image/png') ? rawQr : null;

    res.json({
      factorId: data.id,
      qrCode: safeQr,
      secret: data.totp.secret,
      uri: data.totp.uri,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'خطای سرور در MFA' });
  }
});

router.post('/mfa/confirm-enroll', authLimiter, async (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'نشست معتبر لازم است.' });
    return;
  }
  const parsed = enrollConfirmSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'کد نامعتبر است.' });
    return;
  }

  try {
    const adminClient = getAdminClient();
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData?.user?.email || !isAdminEmailAllowed(userData.user.email)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز است.' });
      return;
    }

    const userClient = createEphemeralAnonClient(token);
    await userClient.auth.setSession({
      access_token: token,
      refresh_token: parsed.data.refreshToken,
    });

    const factorsResult = await listUserTotpFactors(userClient);
    if (!factorsResult.ok) {
      res.status(factorsResult.status).json({
        code: factorsResult.code,
        error: factorsResult.error,
      });
      return;
    }
    if (factorsResult.verified.length > 0 && decodeJwtAal(token) !== 'aal2') {
      res.status(403).json({
        code: 'MFA_REQUIRED',
        error: 'برای تأیید عامل TOTP جدید باید ابتدا با کد ۶ رقمی (aal2) احراز هویت شده باشید.',
      });
      return;
    }

    const { data: challengeData, error: challengeErr } = await userClient.auth.mfa.challenge({
      factorId: parsed.data.factorId,
    });
    if (challengeErr || !challengeData?.id) {
      res.status(400).json({ error: 'ایجاد چالش تأیید ناموفق بود.' });
      return;
    }

    const { error: verifyErr } = await userClient.auth.mfa.verify({
      factorId: parsed.data.factorId,
      challengeId: challengeData.id,
      code: parsed.data.code,
    });
    if (verifyErr) {
      res.status(400).json({ error: 'کد ۶ رقمی نادرست است. دوباره بررسی کنید.' });
      return;
    }

    const { data: sessionData } = await userClient.auth.getSession();
    invalidateAdminReadCache();
    const audit = await writeAuditLog({
      adminEmail: userData.user.email,
      action: 'admin_mfa_enabled',
      targetUserId: userData.user.id,
      details: { factorId: parsed.data.factorId },
    });

    res.json({
      ok: true,
      audit,
      session: sessionData.session
        ? {
            accessToken: sessionData.session.access_token,
            refreshToken: sessionData.session.refresh_token,
            expiresAt: sessionData.session.expires_at ?? null,
          }
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'خطا در تأیید MFA' });
  }
});

router.post('/mfa/unenroll', authLimiter, async (req, res) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'نشست معتبر لازم است.' });
    return;
  }
  const parsed = unenrollSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'اطلاعات نامعتبر است.' });
    return;
  }

  try {
    const adminClient = getAdminClient();
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData?.user?.email || !isAdminEmailAllowed(userData.user.email)) {
      res.status(403).json({ error: 'دسترسی غیرمجاز است.' });
      return;
    }

    if (decodeJwtAal(token) !== 'aal2') {
      res.status(403).json({
        error: 'برای غیرفعال‌سازی MFA باید ابتدا با کد ۶ رقمی (aal2) احراز هویت شده باشید.',
      });
      return;
    }

    const userClient = createEphemeralAnonClient(token);
    await userClient.auth.setSession({
      access_token: token,
      refresh_token: parsed.data.refreshToken,
    });

    const { error } = await userClient.auth.mfa.unenroll({
      factorId: parsed.data.factorId,
    });
    if (error) {
      res.status(400).json({ error: `غیرفعال‌سازی MFA ناموفق بود: ${error.message}` });
      return;
    }

    invalidateAdminReadCache();
    const audit = await writeAuditLog({
      adminEmail: userData.user.email,
      action: 'admin_mfa_disabled',
      targetUserId: userData.user.id,
      details: { factorId: parsed.data.factorId, reason: parsed.data.reason },
    });

    res.json({ ok: true, audit });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'خطا در غیرفعال‌سازی MFA' });
  }
});

export default router;
