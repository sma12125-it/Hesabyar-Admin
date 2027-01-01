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
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  RotateCcw,
} from 'lucide-react';
import {
  defaultDashboardLayout,
  getDashboardWidget,
  hideWidget,
  isDashboardWidgetId,
  loadDashboardLayout,
  moveVisibleWidget,
  reorderWidgets,
  saveDashboardLayout,
  showWidget,
  visibleWidgetIds,
  widgetSpanClass,
  type DashboardLayoutState,
  type DashboardWidgetId,
} from '../../lib/dashboardLayout';

interface DashboardWidgetBoardProps {
  customizeMode: boolean;
  onCustomizeModeChange: (next: boolean) => void;
  renderWidget: (id: DashboardWidgetId) => ReactNode;
}

function widgetIdFromPoint(x: number, y: number): DashboardWidgetId | null {
  const node = document.elementFromPoint(x, y);
  const host = node instanceof Element ? node.closest('[data-widget-id]') : null;
  const id = host?.getAttribute('data-widget-id');
  return isDashboardWidgetId(id) ? id : null;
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

export function DashboardWidgetBoard({
  customizeMode,
  onCustomizeModeChange,
  renderWidget,
}: DashboardWidgetBoardProps) {
  const [layout, setLayout] = useState<DashboardLayoutState>(() => loadDashboardLayout());
  const [draggingId, setDraggingId] = useState<DashboardWidgetId | null>(null);
  const draggingIdRef = useRef<DashboardWidgetId | null>(null);

  draggingIdRef.current = draggingId;

  const persist = useCallback((updater: (current: DashboardLayoutState) => DashboardLayoutState) => {
    setLayout((current) => {
      const next = updater(current);
      if (next !== current) saveDashboardLayout(next);
      return next;
    });
  }, []);

  const visibleIds = useMemo(() => visibleWidgetIds(layout), [layout]);
  const hiddenIds = layout.hidden.filter((id) => layout.order.includes(id));
  const canHideMore = visibleIds.length > 1;

  const finishDrag = useCallback(() => {
    draggingIdRef.current = null;
    setDraggingId(null);
  }, []);

  useEffect(() => {
    if (!customizeMode) finishDrag();
  }, [customizeMode, finishDrag]);

  useEffect(() => {
    if (!draggingId) return;

    const onMove = (event: PointerEvent) => {
      const activeId = draggingIdRef.current;
      if (!activeId) return;
      event.preventDefault();
      const overId = widgetIdFromPoint(event.clientX, event.clientY);
      if (!overId || overId === activeId) return;
      persist((current) => reorderWidgets(current, activeId, overId));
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
  }, [draggingId, finishDrag, persist]);

  const handlePointerDown = (id: DashboardWidgetId, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!customizeMode) return;
    event.preventDefault();
    draggingIdRef.current = id;
    setDraggingId(id);
  };

  const resetLayout = () => {
    persist(() => defaultDashboardLayout());
  };

  if (visibleIds.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 text-center dark:border-slate-700 dark:bg-slate-900/80">
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
          همه ویجت‌ها پنهان شده‌اند.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          برای بازگرداندن چیدمان پیش‌فرض، دکمه زیر را بزنید.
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
    <div className="min-w-0 space-y-3">
      {customizeMode ? (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/80 p-3 dark:border-indigo-900/70 dark:bg-indigo-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-100">
                حالت چیدمان ویجت‌ها
              </p>
              <p className="mt-0.5 text-[11px] text-indigo-800/80 dark:text-indigo-200/80">
                ویجت‌ها را بکشید، جابه‌جا کنید یا پنهان کنید. تغییرات بلافاصله ذخیره می‌شود.
              </p>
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
        className={`grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-6 ${
          draggingId ? 'select-none' : ''
        }`}
        data-dashboard-widget-grid="true"
      >
        {visibleIds.map((id, index) => {
          const definition = getDashboardWidget(id);
          const isDragging = draggingId === id;
          return (
            <div
              key={id}
              data-widget-id={id}
              data-widget-title={definition.title}
              className={`min-w-0 ${widgetSpanClass(definition.span)} ${
                customizeMode
                  ? 'rounded-2xl border border-dashed border-indigo-300/90 bg-indigo-50/30 p-1.5 dark:border-indigo-700/80 dark:bg-indigo-950/20'
                  : ''
              } ${isDragging ? 'opacity-70' : ''}`}
            >
              {customizeMode ? (
                <div className="mb-1.5 flex items-center justify-between gap-1 px-0.5">
                  <div className="flex min-w-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`جابه‌جایی ${definition.title}`}
                      onPointerDown={(event) => handlePointerDown(id, event)}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowUp') {
                          event.preventDefault();
                          persist((current) => moveVisibleWidget(current, id, -1));
                        }
                        if (event.key === 'ArrowDown') {
                          event.preventDefault();
                          persist((current) => moveVisibleWidget(current, id, 1));
                        }
                      }}
                      className="inline-flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-lg text-indigo-700 touch-none active:cursor-grabbing dark:text-indigo-300"
                    >
                      <GripVertical className="h-4 w-4" />
                    </button>
                    <span className="truncate text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {definition.title}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label={`انتقال ${definition.title} به بالا`}
                      disabled={index === 0}
                      onClick={() => persist((current) => moveVisibleWidget(current, id, -1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`انتقال ${definition.title} به پایین`}
                      disabled={index === visibleIds.length - 1}
                      onClick={() => persist((current) => moveVisibleWidget(current, id, 1))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={
                        canHideMore ? `پنهان کردن ${definition.title}` : 'حداقل یک ویجت باید نمایان بماند'
                      }
                      disabled={!canHideMore}
                      onClick={() => persist((current) => hideWidget(current, id))}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {canHideMore ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>
              ) : null}
              <div className={customizeMode ? 'pointer-events-none' : undefined}>{renderWidget(id)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
