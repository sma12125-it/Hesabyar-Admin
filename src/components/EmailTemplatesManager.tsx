import { useMemo, useState, type FormEvent } from 'react';
import {
  Eye,
  Loader2,
  Mail,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import type { EmailTemplateButtonColor, EmailTemplateRecord } from '../types/admin';
import {
  BUTTON_COLOR_OPTIONS,
  EMAIL_TEMPLATE_VARIABLES,
  buildEmailPreviewHtml,
  createCustomEmailTemplate,
  defaultTemplateForKey,
} from '../lib/emailTemplates';

const inputClass =
  'w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-900 outline-none transition-colors focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

const labelClass = 'mb-1.5 block text-[11px] font-medium text-slate-600 dark:text-slate-300';

interface EmailTemplatesManagerProps {
  templates: EmailTemplateRecord[];
  saving: boolean;
  columnMissing: boolean;
  onSave: (templates: EmailTemplateRecord[]) => Promise<void>;
}

export function EmailTemplatesManager({
  templates,
  saving,
  columnMissing,
  onSave,
}: EmailTemplatesManagerProps) {
  const [editor, setEditor] = useState<EmailTemplateRecord | null>(null);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [drafts, setDrafts] = useState<EmailTemplateRecord[] | null>(null);

  const list = drafts || templates;

  const openEditor = (template: EmailTemplateRecord, preview = false) => {
    setEditor({ ...template });
    setPreviewOnly(preview);
  };

  const persist = async (next: EmailTemplateRecord[]) => {
    setDrafts(next);
    await onSave(next);
    setDrafts(null);
    setEditor(null);
  };

  const handleSaveEditor = async (e: FormEvent) => {
    e.preventDefault();
    if (!editor) return;
    const next = list.some((item) => item.id === editor.id)
      ? list.map((item) => (item.id === editor.id ? editor : item))
      : [...list, editor];
    await persist(next);
  };

  const handleDelete = async (template: EmailTemplateRecord) => {
    if (template.category !== 'custom') return;
    if (!window.confirm(`قالب «${template.name}» حذف شود؟`)) return;
    await persist(list.filter((item) => item.id !== template.id));
  };

  const handleReset = async (template: EmailTemplateRecord) => {
    const defaults = defaultTemplateForKey(template.key);
    if (!defaults) return;
    if (!window.confirm(`قالب «${template.name}» به متن پیش‌فرض بازگردد؟`)) return;
    await persist(list.map((item) => (item.id === template.id ? { ...defaults, enabled: item.enabled } : item)));
  };

  const previewHtml = useMemo(() => (editor ? buildEmailPreviewHtml(editor) : ''), [editor]);

  return (
    <div className="min-w-0 space-y-3">
      {columnMissing ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          ستون <span className="ltr-inline font-mono">email_templates</span> هنوز ساخته نشده است. تا اجرای مهاجرت{' '}
          <span className="ltr-inline font-mono">supabase/migrations/20270101020000_email_templates_and_account_deletion.sql</span>
          ، قالب‌ها داخل فیلد JSON تنظیمات ذخیره می‌شوند و قالب‌های سیستمی همچنان کار می‌کنند.
        </div>
      ) : null}

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          قالب‌های ثبت‌شده را از این فهرست ویرایش کنید. ساخت قالب جدید فرم را جداگانه باز می‌کند.
        </p>
        <button
          type="button"
          onClick={() => openEditor(createCustomEmailTemplate())}
          className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-medium text-white hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>ساخت قالب جدید</span>
        </button>
      </div>

      <ul className="min-w-0 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {list.map((template) => (
          <li key={template.id} className="min-w-0 bg-white p-3 dark:bg-slate-900">
            <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{template.name}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      template.category === 'system'
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {template.category === 'system' ? 'سیستمی' : 'سفارشی'}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      template.enabled
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    }`}
                  >
                    {template.enabled ? 'فعال' : 'غیرفعال'}
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{template.subject}</p>
                <p className="mt-0.5 truncate text-[11px] text-slate-400 ltr-inline text-right">{template.key}</p>
              </div>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditor(template)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Pencil className="h-3 w-3" />
                  ویرایش / تنظیمات
                </button>
                <button
                  type="button"
                  onClick={() => openEditor(template, true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Eye className="h-3 w-3" />
                  پیش‌نمایش
                </button>
                {template.category === 'custom' ? (
                  <button
                    type="button"
                    onClick={() => void handleDelete(template)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    حذف
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleReset(template)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                    بازنشانی به پیش‌فرض
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {editor ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 p-0 sm:items-center sm:p-4">
          <div className="flex max-h-[94dvh] w-full max-w-5xl min-w-0 flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {previewOnly ? 'پیش‌نمایش قالب ایمیل' : editor.category === 'custom' && !list.some((item) => item.id === editor.id) ? 'ساخت قالب جدید' : 'ویرایش قالب ایمیل'}
                </h3>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{editor.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="بستن"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSaveEditor(e)} className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid min-w-0 grid-cols-1 gap-4 p-4 xl:grid-cols-2">
                {!previewOnly ? (
                  <div className="min-w-0 space-y-3">
                    <label className="block">
                      <span className={labelClass}>نام قالب</span>
                      <input className={inputClass} value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>شناسه / نوع</span>
                      <input
                        className={`${inputClass} ltr-inline text-left`}
                        value={editor.key}
                        disabled={editor.category === 'system'}
                        onChange={(e) => setEditor({ ...editor, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                      />
                    </label>
                    <label className="block">
                      <span className={labelClass}>توضیح / یادداشت</span>
                      <textarea rows={2} className={inputClass} value={editor.description} onChange={(e) => setEditor({ ...editor, description: e.target.value })} />
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={editor.enabled}
                        onChange={(e) => setEditor({ ...editor, enabled: e.target.checked })}
                      />
                      قالب فعال باشد
                    </label>
                    <label className="block">
                      <span className={labelClass}>موضوع ایمیل</span>
                      <input className={inputClass} value={editor.subject} onChange={(e) => setEditor({ ...editor, subject: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>تیتر ایمیل</span>
                      <input className={inputClass} value={editor.heading} onChange={(e) => setEditor({ ...editor, heading: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>زیرعنوان</span>
                      <input className={inputClass} value={editor.subtitle} onChange={(e) => setEditor({ ...editor, subtitle: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>متن ایمیل</span>
                      <textarea rows={5} className={inputClass} value={editor.bodyText} onChange={(e) => setEditor({ ...editor, bodyText: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>متن دکمه</span>
                      <input className={inputClass} value={editor.buttonText} onChange={(e) => setEditor({ ...editor, buttonText: e.target.value })} />
                    </label>
                    <label className="block">
                      <span className={labelClass}>پاورقی</span>
                      <textarea rows={3} className={inputClass} value={editor.footerText} onChange={(e) => setEditor({ ...editor, footerText: e.target.value })} />
                    </label>
                    <div>
                      <span className={labelClass}>رنگ دکمه</span>
                      <div className="flex flex-wrap gap-1.5">
                        {BUTTON_COLOR_OPTIONS.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => setEditor({ ...editor, buttonColor: option.id as EmailTemplateButtonColor })}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] ${
                              editor.buttonColor === option.id
                                ? 'border-teal-600 bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200'
                                : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span className={`h-2.5 w-2.5 rounded-full ${option.className}`} />
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className={labelClass}>متغیرهای قابل استفاده</span>
                      <div className="flex flex-wrap gap-1.5">
                        {EMAIL_TEMPLATE_VARIABLES.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => setEditor({ ...editor, bodyText: `${editor.bodyText} {{${item.key}}}` })}
                            className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[10px] text-slate-600 ltr-inline dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                            title={item.label}
                          >
                            {`{{${item.key}}}`}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}

                <div className={`min-w-0 ${previewOnly ? 'xl:col-span-2' : ''}`}>
                  <p className="mb-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">پیش‌نمایش زنده ایمیل</p>
                  <iframe
                    title="پیش‌نمایش ایمیل"
                    sandbox=""
                    srcDoc={previewHtml}
                    className="h-[420px] w-full max-w-full rounded-xl border border-slate-200 bg-white dark:border-slate-700"
                  />
                  <p className="mt-2 text-[11px] text-slate-500">موضوع: {editor.subject || '—'}</p>
                </div>
              </div>

              {!previewOnly ? (
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEditor(null)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    ذخیره قالب
                  </button>
                </div>
              ) : null}
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
