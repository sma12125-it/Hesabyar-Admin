export const DASHBOARD_LAYOUT_STORAGE_KEY = 'hesabyar-admin-dashboard-layout';
export const DASHBOARD_LAYOUT_VERSION = 1;

export const DASHBOARD_WIDGET_IDS = [
  'combined-activity',
  'status-breakdown',
  'activity-breakdown',
  'sync-coverage',
  'extra-stats',
  'signup-trend',
  'recent-audit',
  'snapshot-trend',
  'audit-trend',
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export type DashboardWidgetSpan = 'full' | 'two-thirds' | 'half' | 'third';

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  span: DashboardWidgetSpan;
  defaultVisible: boolean;
}

export interface DashboardLayoutState {
  version: number;
  order: DashboardWidgetId[];
  hidden: DashboardWidgetId[];
}

export const DASHBOARD_WIDGETS: DashboardWidgetDefinition[] = [
  {
    id: 'combined-activity',
    title: 'روند فعالیت ۳۰ روز گذشته',
    span: 'full',
    defaultVisible: true,
  },
  {
    id: 'status-breakdown',
    title: 'وضعیت حساب‌ها',
    span: 'third',
    defaultVisible: true,
  },
  {
    id: 'activity-breakdown',
    title: 'فعالیت ورود',
    span: 'third',
    defaultVisible: true,
  },
  {
    id: 'sync-coverage',
    title: 'پوشش همگام‌سازی ابری',
    span: 'third',
    defaultVisible: true,
  },
  {
    id: 'extra-stats',
    title: 'آمار تکمیلی',
    span: 'full',
    defaultVisible: true,
  },
  {
    id: 'signup-trend',
    title: 'روند ثبت‌نام کاربران جدید',
    span: 'two-thirds',
    defaultVisible: true,
  },
  {
    id: 'recent-audit',
    title: 'آخرین اقدامات ادمین',
    span: 'third',
    defaultVisible: true,
  },
  {
    id: 'snapshot-trend',
    title: 'روند همگام‌سازی ابری',
    span: 'half',
    defaultVisible: true,
  },
  {
    id: 'audit-trend',
    title: 'فعالیت اقدامات ادمین',
    span: 'half',
    defaultVisible: true,
  },
];

const WIDGET_BY_ID = new Map(DASHBOARD_WIDGETS.map((widget) => [widget.id, widget]));
const KNOWN_IDS = new Set<string>(DASHBOARD_WIDGET_IDS);

export function isDashboardWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === 'string' && KNOWN_IDS.has(value);
}

export function getDashboardWidget(id: DashboardWidgetId): DashboardWidgetDefinition {
  return WIDGET_BY_ID.get(id)!;
}

export function defaultDashboardLayout(): DashboardLayoutState {
  return {
    version: DASHBOARD_LAYOUT_VERSION,
    order: DASHBOARD_WIDGETS.map((widget) => widget.id),
    hidden: DASHBOARD_WIDGETS.filter((widget) => !widget.defaultVisible).map((widget) => widget.id),
  };
}

function uniqueKnownIds(values: unknown): DashboardWidgetId[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<DashboardWidgetId>();
  const result: DashboardWidgetId[] = [];
  for (const value of values) {
    if (!isDashboardWidgetId(value) || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

export function mergeDashboardLayout(raw: unknown): DashboardLayoutState {
  const fallback = defaultDashboardLayout();
  if (!raw || typeof raw !== 'object') return fallback;

  const record = raw as Record<string, unknown>;
  const savedOrder = uniqueKnownIds(record.order);
  const missing = fallback.order.filter((id) => !savedOrder.includes(id));
  const order = savedOrder.length > 0 ? [...savedOrder, ...missing] : fallback.order;
  const hidden = uniqueKnownIds(record.hidden).filter((id) => order.includes(id));

  return {
    version: DASHBOARD_LAYOUT_VERSION,
    order,
    hidden,
  };
}

export function loadDashboardLayout(): DashboardLayoutState {
  if (typeof window === 'undefined') return defaultDashboardLayout();
  try {
    const raw = window.localStorage.getItem(DASHBOARD_LAYOUT_STORAGE_KEY);
    if (!raw) return defaultDashboardLayout();
    return mergeDashboardLayout(JSON.parse(raw));
  } catch {
    return defaultDashboardLayout();
  }
}

export function saveDashboardLayout(layout: DashboardLayoutState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DASHBOARD_LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: DASHBOARD_LAYOUT_VERSION,
        order: layout.order,
        hidden: layout.hidden,
      })
    );
  } catch {
    // Ignore quota / private-mode write failures; in-memory layout still applies.
  }
}

export function visibleWidgetIds(layout: DashboardLayoutState): DashboardWidgetId[] {
  const hidden = new Set(layout.hidden);
  return layout.order.filter((id) => !hidden.has(id));
}

export function reorderWidgets(
  layout: DashboardLayoutState,
  fromId: DashboardWidgetId,
  toId: DashboardWidgetId
): DashboardLayoutState {
  if (fromId === toId) return layout;
  const fromIndex = layout.order.indexOf(fromId);
  const toIndex = layout.order.indexOf(toId);
  if (fromIndex < 0 || toIndex < 0) return layout;

  const order = [...layout.order];
  order.splice(fromIndex, 1);
  order.splice(toIndex, 0, fromId);
  return { ...layout, order };
}

export function moveVisibleWidget(
  layout: DashboardLayoutState,
  id: DashboardWidgetId,
  direction: -1 | 1
): DashboardLayoutState {
  const visible = visibleWidgetIds(layout);
  const visibleIndex = visible.indexOf(id);
  const swapIndex = visibleIndex + direction;
  if (visibleIndex < 0 || swapIndex < 0 || swapIndex >= visible.length) return layout;

  const swapId = visible[swapIndex];
  const fromIndex = layout.order.indexOf(id);
  const toIndex = layout.order.indexOf(swapId);
  if (fromIndex < 0 || toIndex < 0) return layout;

  const order = [...layout.order];
  [order[fromIndex], order[toIndex]] = [order[toIndex], order[fromIndex]];
  return { ...layout, order };
}

export function hideWidget(
  layout: DashboardLayoutState,
  id: DashboardWidgetId
): DashboardLayoutState {
  if (layout.hidden.includes(id)) return layout;
  if (visibleWidgetIds(layout).length <= 1) return layout;
  return { ...layout, hidden: [...layout.hidden, id] };
}

export function showWidget(
  layout: DashboardLayoutState,
  id: DashboardWidgetId
): DashboardLayoutState {
  if (!layout.hidden.includes(id)) return layout;
  return { ...layout, hidden: layout.hidden.filter((hiddenId) => hiddenId !== id) };
}

export function widgetSpanClass(span: DashboardWidgetSpan): string {
  switch (span) {
    case 'full':
      return 'md:col-span-2 lg:col-span-6';
    case 'two-thirds':
      return 'md:col-span-2 lg:col-span-4';
    case 'half':
      return 'md:col-span-1 lg:col-span-3';
    case 'third':
      return 'md:col-span-1 lg:col-span-2';
  }
}
