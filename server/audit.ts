import { getAdminClient, isTableMissingError } from './supabase.ts';
import { sanitizeAuditDetails } from './privacy.ts';

export interface AuditWriteResult {
  saved: boolean;
  missingTable?: boolean;
  error?: string;
}

export async function writeAuditLog(params: {
  adminEmail: string;
  action: string;
  targetUserId?: string | null;
  details?: Record<string, unknown>;
}): Promise<AuditWriteResult> {
  try {
    const admin = getAdminClient();
    const cleanDetails = sanitizeAuditDetails(params.details || {});
    const { error } = await admin.from('admin_audit_logs').insert({
      admin_email: params.adminEmail.toLowerCase(),
      action: params.action,
      target_user_id: params.targetUserId ?? null,
      details: cleanDetails,
    });

    if (error) {
      if (isTableMissingError(error)) {
        return {
          saved: false,
          missingTable: true,
          error:
            'جدول public.admin_audit_logs هنوز در دیتابیس ایجاد نشده است. لطفاً فایل مهاجرت SQL را اجرا کنید.',
        };
      }
      return {
        saved: false,
        error: `ثبت گزارش اقدام ناموفق بود: ${error.message}`,
      };
    }

    return { saved: true };
  } catch (err) {
    return {
      saved: false,
      error: err instanceof Error ? err.message : 'خطا در ثبت گزارش اقدام',
    };
  }
}
