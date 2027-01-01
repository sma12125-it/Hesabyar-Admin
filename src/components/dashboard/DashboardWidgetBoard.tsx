import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Ungroup,
} from 'lucide-react';
import {
  DASHBOARD_DESKTOP_MEDIA_QUERY,
  DASHBOARD_VIEWPORT_PROFILES,
  STACK_ROTATE_OPTIONS,
  dashboardProfileLabel,
  defaultDashboardLayout,
  getDashboardViewportProfile,
  getDashboardWidget,
  hideWidget,
  loadDashboardLayouts,
  moveVisibleSlot,
  reorderSlots,
  saveDashboardLayouts,
  setSlotAutoRotate,
  setSlotRotateInterval,
  setSlotWidth,
  showWidget,
  stackWidgetOntoSlot,
  unstackWidget,
  visibleSlots,
  visibleWidgetIds,
  widgetWidthClass,
  type DashboardLayoutState,
  type DashboardLayoutsStore,
  type DashboardStackSlot,
  type DashboardViewportProfile,
  type DashboardWidgetId,
} from '../../lib/dashboardLayout';

interface DashboardWidgetBoardProps {
  customizeMode: boolean;
  onCustomizeModeChange: (next: boolean) => void;
  renderWidget: (id: DashboardWidgetId) => ReactNode;
}

function slotIdFromPoint(x: number, y: number): string | null {
  const node = document.elementFromPoint(x, y);
  const host = node instanceof Element ? node.closest('[data-slot-id]') : null;
  return host?.getAttribute('data-slot-id') || null;
}

function useDashboardViewportProfile(): DashboardViewportProfile {
  const [profile, setProfile] = useState<DashboardViewportProfile>(() => getDashboardViewportProfile());

  useEffect(() => {
    const media = window.matchMedia(DASHBOARD_DESKTOP_MEDIA_QUERY);
    const sync = () => setProfile(media.matches ? 'desktop' : 'mobile');
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  return profile;
}

export function DashboardLayoutButton({
  active,
  onClick,
}: {
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label="چیدمان ویجت‌ها"
      className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors ${
        active
          ? 'border-indigo-300 bg-indigo-50 text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-200'
          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-200'
      }`}
    >
      <LayoutGrid className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">چیدمان ویجت‌ها</span>
    </button>
  );
}

function ProfileSwitch({
  editingProfile,
  viewportProfile,
  onChange,
}: {
  editingProfile: DashboardViewportProfile;
  viewportProfile: DashboardViewportProfile;
  onChange: (profile: DashboardViewportProfile) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="انتخاب چیدمان صفحه"
      data-dashboard-profile-switch="true"
      className="inline-flex max-w-full rounded-full bg-white p-0.5 ring-1 ring-indigo-200 dark:bg-slate-900 dark:ring-indigo-800"
    >
      {DASHBOARD_VIEWPORT_PROFILES.map((profile) => {
        const selected = editingProfile === profile;
        const Icon = profile === 'mobile' ? Smartphone : Monitor;
        return (
          <button
            key={profile}
            type="button"
            role="tab"
            aria-selected={selected}
            data-dashboard-profile-option={profile}
            onClick={() => onChange(profile)}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-medium transition-colors ${
              selected
                ? 'bg-indigo-700 text-white'
                : 'text-indigo-800 hover:bg-indigo-50 dark:text-indigo-200 dark:hover:bg-indigo-950/50'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{dashboardProfileLabel(profile)}</span>
            {viewportProfile === profile ? (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] ${
                  selected ? 'bg-white/20 text-white' : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200'
                }`}
              >
                فعلی
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function StackCard({
  slot,
  customizeMode,
  renderWidget,
  otherSlots,
  canHideMore,
  isFirst,
  isLast,
  dragging,
  onPersist,
  onDragStart,
}: {
  slot: DashboardStackSlot;
  customizeMode: boolean;
  renderWidget: (id: DashboardWidgetId) => ReactNode;
  otherSlots: DashboardStackSlot[];
  canHideMore: boolean;
  isFirst: boolean;
  isLast: boolean;
  dragging: boolean;
  onPersist: (updater: (current: DashboardLayoutState) => DashboardLayoutState) => void;
  onDragStart: (slotId: string) => void;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const swipeRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const stacked = slot.widgetIds.length > 1;
  const safeIndex = Math.min(activeIndex, slot.widgetIds.length - 1);
  const activeId = slot.widgetIds[safeIndex] || slot.widgetIds[0];
  const activeTitle = getDashboardWidget(activeId).title;

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, slot.widgetIds.length - 1)));
  }, [slot.widgetIds.length]);

  useEffect(() => {
    if (!stacked || !slot.autoRotate || customizeMode || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slot.widgetIds.length);
    }, slot.rotateIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [stacked, slot.autoRotate, slot.rotateIntervalSec, slot.widgetIds.length, customizeMode, paused]);

  const goTo = (index: number) => {
    const count = slot.widgetIds.length;
    setActiveIndex(((index % count) + count) % count);
  };

  const onSwipePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!stacked || customizeMode) return;
    swipeRef.current = { x: event.clientX, y: event.clientY, pointerId: event.pointerId };
    setPaused(true);
  };

  const onSwipePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    setPaused(false);
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < 42 || Math.abs(dx) <= Math.abs(dy)) return;
    goTo(safeIndex + (dx < 0 ? 1 : -1));
  };

  return (
    <div
      data-slot-id={slot.id}
      data-slot-width={slot.width}
      data-stack-count={slot.widgetIds.length}
      data-stack-active={activeId}
      data-widget-id={activeId}
      data-widget-title={activeTitle}
      className={`min-w-0 ${widgetWidthClass(slot.width)} ${
        customizeMode
          ? 'rounded-2xl border border-dashed border-indigo-300/90 bg-indigo-50/30 p-1.5 dark:border-indigo-700/80 dark:bg-indigo-950/20'
          : ''
      } ${dragging ? 'opacity-70' : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {customizeMode ? (
        <div className="mb-1.5 space-y-1.5 px-0.5">
          <div className="flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                aria-label={`جابه‌جایی ${activeTitle}`}
                onPointerDown={(event) => {
                  event.preventDefault();
                  onDragStart(slot.id);
                }}
                className="inline-flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-lg text-indigo-700 touch-none active:cursor-grabbing dark:text-indigo-300"
              >
                <GripVertical className="h-4 w-4" />
              </button>
              <span className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {stacked ? `پشته · ${activeTitle}` : activeTitle}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-label={`انتقال ${activeTitle} به بالا`}
                disabled={isFirst}
                onClick={() => onPersist((current) => moveVisibleSlot(current, slot.id, -1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={`انتقال ${activeTitle} به پایین`}
                disabled={isLast}
                onClick={() => onPersist((current) => moveVisibleSlot(current, slot.id, 1))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={
                  canHideMore ? `پنهان کردن ${activeTitle}` : 'حداقل یک ویجت باید نمایان بماند'
                }
                disabled={!canHideMore}
                onClick={() => onPersist((current) => hideWidget(current, activeId))}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {canHideMore ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              aria-label={slot.width === 'half' ? 'تمام‌عرض' : 'نصف عرض'}
              onClick={() =>
                onPersist((current) =>
                  setSlotWidth(current, slot.id, slot.width === 'half' ? 'full' : 'half')
                )
              }
              className="inline-flex h-7 items-center rounded-lg border border-indigo-200 bg-white px-2 text-[10px] font-medium text-indigo-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
            >
              {slot.width === 'half' ? 'نصف عرض' : 'تمام‌عرض'}
            </button>
            {otherSlots.length > 0 ? (
              <select
                aria-label={`ادغام ${activeTitle} در کارت دیگر`}
                defaultValue=""
                onChange={(event) => {
                  const target = event.target.value;
                  event.target.value = '';
                  if (!target) return;
                  onPersist((current) => stackWidgetOntoSlot(current, activeId, target));
                }}
                className="h-7 max-w-[9.5rem] rounded-lg border border-indigo-200 bg-white px-1.5 text-[10px] text-slate-700 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="">ادغام در کارت دیگر</option>
                {otherSlots.map((other) => (
                  <option key={other.id} value={other.id}>
                    {getDashboardWidget(other.widgetIds[0]).title}
                  </option>
                ))}
              </select>
            ) : null}
            {stacked ? (
              <>
                <button
                  type="button"
                  aria-label={slot.autoRotate ? 'توقف چرخش خودکار' : 'شروع چرخش خودکار'}
                  onClick={() =>
                    onPersist((current) => setSlotAutoRotate(current, slot.id, !slot.autoRotate))
                  }
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 text-[10px] font-medium text-indigo-800 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
                >
                  {slot.autoRotate ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  <span>{slot.autoRotate ? 'چرخش روشن' : 'چرخش خاموش'}</span>
                </button>
                <select
                  aria-label="فاصله چرخش پشته"
                  value={slot.rotateIntervalSec}
                  onChange={(event) =>
                    onPersist((current) =>
                      setSlotRotateInterval(current, slot.id, Number(event.target.value))
                    )
                  }
                  className="h-7 rounded-lg border border-indigo-200 bg-white px-1.5 text-[10px] text-slate-700 dark:border-indigo-800 dark:bg-slate-900 dark:text-slate-200"
                >
                  {STACK_ROTATE_OPTIONS.map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds} ثانیه
                    </option>
                  ))}
                </select>
              </>
            ) : null}
          </div>

          {stacked ? (
            <div className="flex flex-wrap gap-1">
              {slot.widgetIds.map((widgetId) => (
                <button
                  key={widgetId}
                  type="button"
                  aria-label={`جداسازی ${getDashboardWidget(widgetId).title}`}
                  onClick={() => onPersist((current) => unstackWidget(current, widgetId))}
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-slate-700 ring-1 ring-indigo-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-indigo-800"
                >
                  <Ungroup className="h-3 w-3 shrink-0" />
                  <span className="truncate">{getDashboardWidget(widgetId).title}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {stacked && !customizeMode ? (
        <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
          <button
            type="button"
            aria-label="ویجت قبلی پشته"
            onClick={() => goTo(safeIndex - 1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {activeTitle}
            </span>
            <div className="flex items-center gap-1" data-stack-dots="true">
              {slot.widgetIds.map((widgetId, index) => (
                <button
                  key={widgetId}
                  type="button"
                  aria-label={`نمایش ${getDashboardWidget(widgetId).title}`}
                  aria-current={index === safeIndex}
                  onClick={() => goTo(index)}
                  className={`h-1.5 rounded-full transition-all ${
                    index === safeIndex ? 'w-4 bg-indigo-600' : 'w-1.5 bg-slate-300 dark:bg-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            aria-label="ویجت بعدی پشته"
            onClick={() => goTo(safeIndex + 1)}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div
        className={customizeMode ? 'pointer-events-none' : undefined}
        onPointerDown={onSwipePointerDown}
        onPointerUp={onSwipePointerUp}
        onPointerCancel={() => {
          swipeRef.current = null;
          setPaused(false);
        }}
      >
        {renderWidget(activeId)}
      </div>
    </div>
  );
}

export function DashboardWidgetBoard({
  customizeMode,
  onCustomizeModeChange,
  renderWidget,
}: DashboardWidgetBoardProps) {
  const viewportProfile = useDashboardViewportProfile();
  const [store, setStore] = useState<DashboardLayoutsStore>(() => loadDashboardLayouts());
  const [editingProfile, setEditingProfile] = useState<DashboardViewportProfile>(viewportProfile);
  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const draggingSlotIdRef = useRef<string | null>(null);
  const activeProfileRef = useRef<DashboardViewportProfile>(viewportProfile);
  const previousViewportRef = useRef<DashboardViewportProfile>(viewportProfile);

  const activeProfile = customizeMode ? editingProfile : viewportProfile;
  activeProfileRef.current = activeProfile;
  draggingSlotIdRef.current = draggingSlotId;

  const layout = store.layouts[activeProfile];

  const persist = useCallback((updater: (current: DashboardLayoutState) => DashboardLayoutState) => {
    setStore((current) => {
      const profile = activeProfileRef.current;
      const nextLayout = updater(current.layouts[profile]);
      if (nextLayout === current.layouts[profile]) return current;
      const next: DashboardLayoutsStore = {
        version: current.version,
        layouts: {
          ...current.layouts,
          [profile]: nextLayout,
        },
      };
      saveDashboardLayouts(next);
      return next;
    });
  }, []);

  const slots = useMemo(() => visibleSlots(layout), [layout]);
  const hiddenIds = layout.hidden;
  const canHideMore = visibleWidgetIds(layout).length > 1;
  const previewingOtherProfile = customizeMode && editingProfile !== viewportProfile;

  const finishDrag = useCallback(() => {
    draggingSlotIdRef.current = null;
    setDraggingSlotId(null);
  }, []);

  useEffect(() => {
    if (!customizeMode) {
      previousViewportRef.current = viewportProfile;
      return;
    }
    if (previousViewportRef.current !== viewportProfile) {
      setEditingProfile(viewportProfile);
    }
    previousViewportRef.current = viewportProfile;
  }, [customizeMode, viewportProfile]);

  useEffect(() => {
    if (customizeMode) setEditingProfile(getDashboardViewportProfile());
    // Initialize the editor to the current screen when customize mode opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customizeMode]);

  useEffect(() => {
    if (!customizeMode) finishDrag();
  }, [customizeMode, finishDrag]);

  useEffect(() => {
    finishDrag();
  }, [activeProfile, finishDrag]);

  useEffect(() => {
    if (!draggingSlotId) return;

    const onMove = (event: PointerEvent) => {
      const activeId = draggingSlotIdRef.current;
      if (!activeId) return;
      event.preventDefault();
      const overId = slotIdFromPoint(event.clientX, event.clientY);
      if (!overId || overId === activeId) return;
      persist((current) => reorderSlots(current, activeId, overId));
    };

    const onUp = () => finishDrag();

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingSlotId, finishDrag, persist]);

  const resetLayout = () => {
    persist(() => defaultDashboardLayout(activeProfileRef.current));
  };

  const selectEditingProfile = (profile: DashboardViewportProfile) => {
    finishDrag();
    setEditingProfile(profile);
  };

  if (slots.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 text-center dark:border-slate-700 dark:bg-slate-900/80">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
          همه ویجت‌ها پنهان شده‌اند.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          برای بازگرداندن چیدمان پیش‌فرض {dashboardProfileLabel(activeProfile)}، دکمه زیر را بزنید.
        </p>
        <button
          type="button"
          onClick={resetLayout}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>بازنشانی چیدمان</span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="min-w-0 space-y-3"
      data-dashboard-layout-profile={activeProfile}
      data-dashboard-viewport-profile={viewportProfile}
      data-dashboard-editing-profile={customizeMode ? editingProfile : viewportProfile}
    >
      {customizeMode ? (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-3 dark:border-indigo-900/70 dark:bg-indigo-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 space-y-2">
              <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-100">
                حالت چیدمان ویجت‌ها
              </p>
              <ProfileSwitch
                editingProfile={editingProfile}
                viewportProfile={viewportProfile}
                onChange={selectEditingProfile}
              />
              <p className="text-[11px] text-indigo-800/80 dark:text-indigo-200/80">
                در حال ویرایش {dashboardProfileLabel(editingProfile)}. عرض کارت را عوض کنید، ویجت‌ها را
                پشته کنید یا جابه‌جا کنید. تغییرات فقط برای همین صفحه ذخیره می‌شود.
              </p>
              {previewingOtherProfile ? (
                <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                  پیش‌نمایش {dashboardProfileLabel(editingProfile)} روی این دستگاه. چیدمان{' '}
                  {dashboardProfileLabel(viewportProfile)} دست‌نخورده می‌ماند.
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={resetLayout}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 text-[11px] font-medium text-indigo-800 hover:bg-indigo-50 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>بازنشانی چیدمان</span>
              </button>
              <button
                type="button"
                onClick={() => onCustomizeModeChange(false)}
                className="inline-flex h-8 items-center rounded-lg bg-indigo-700 px-3 text-[11px] font-medium text-white hover:bg-indigo-800"
              >
                ذخیره و اتمام
              </button>
            </div>
          </div>

          {hiddenIds.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-indigo-800 dark:text-indigo-200">
                ویجت‌های پنهان:
              </span>
              {hiddenIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => persist((current) => showWidget(current, id))}
                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 ring-1 ring-indigo-200 hover:bg-indigo-50 dark:bg-slate-900 dark:text-slate-200 dark:ring-indigo-800"
                >
                  <Eye className="h-3 w-3 shrink-0" />
                  <span className="truncate">{getDashboardWidget(id).title}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className={
          previewingOtherProfile && editingProfile === 'mobile'
            ? 'mx-auto w-full max-w-[390px] rounded-2xl border border-dashed border-indigo-200 p-2 dark:border-indigo-800'
            : undefined
        }
      >
        <div
          className={`grid min-w-0 grid-cols-2 gap-2 sm:gap-3 ${draggingSlotId ? 'select-none' : ''}`}
          data-dashboard-widget-grid="true"
        >
          {slots.map((slot, index) => (
            <StackCard
              key={`${activeProfile}-${slot.id}`}
              slot={slot}
              customizeMode={customizeMode}
              renderWidget={renderWidget}
              otherSlots={slots.filter((other) => other.id !== slot.id)}
              canHideMore={canHideMore}
              isFirst={index === 0}
              isLast={index === slots.length - 1}
              dragging={draggingSlotId === slot.id}
              onPersist={persist}
              onDragStart={(slotId) => {
                draggingSlotIdRef.current = slotId;
                setDraggingSlotId(slotId);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
