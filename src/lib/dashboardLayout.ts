export const DASHBOARD_LAYOUT_STORAGE_KEY = 'hesabyar-admin-dashboard-layout';
export const DASHBOARD_LAYOUT_VERSION = 2;
export const DEFAULT_STACK_ROTATE_SEC = 6;
export const STACK_ROTATE_OPTIONS = [4, 6, 10] as const;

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
export type DashboardCardWidth = 'half' | 'full';

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  defaultWidth: DashboardCardWidth;
  defaultVisible: boolean;
}

export interface DashboardStackSlot {
  id: string;
  widgetIds: DashboardWidgetId[];
  width: DashboardCardWidth;
  autoRotate: boolean;
  rotateIntervalSec: number;
}

export interface DashboardLayoutState {
  version: number;
  slots: DashboardStackSlot[];
  hidden: DashboardWidgetId[];
}

export const DASHBOARD_WIDGETS: DashboardWidgetDefinition[] = [
  {
    id: 'combined-activity',
    title: 'روند فعالیت ۳۰ روز گذشته',
    defaultWidth: 'full',
    defaultVisible: true,
  },
  {
    id: 'status-breakdown',
    title: 'وضعیت حساب‌ها',
    defaultWidth: 'half',
    defaultVisible: true,
  },
  {
    id: 'activity-breakdown',
    title: 'فعالیت ورود',
    defaultWidth: 'half',
    defaultVisible: true,
  },
  {
    id: 'sync-coverage',
    title: 'پوشش همگام‌سازی ابری',
    defaultWidth: 'half',
    defaultVisible: true,
  },
  {
    id: 'extra-stats',
    title: 'آمار تکمیلی',
    defaultWidth: 'full',
    defaultVisible: true,
  },
  {
    id: 'signup-trend',
    title: 'روند ثبت‌نام کاربران جدید',
    defaultWidth: 'full',
    defaultVisible: true,
  },
  {
    id: 'recent-audit',
    title: 'آخرین اقدامات ادمین',
    defaultWidth: 'half',
    defaultVisible: true,
  },
  {
    id: 'snapshot-trend',
    title: 'روند همگام‌سازی ابری',
    defaultWidth: 'half',
    defaultVisible: true,
  },
  {
    id: 'audit-trend',
    title: 'فعالیت اقدامات ادمین',
    defaultWidth: 'half',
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

function slotIdFor(widgetId: DashboardWidgetId): string {
  return `slot-${widgetId}`;
}

function createSlot(
  widgetIds: DashboardWidgetId[],
  width?: DashboardCardWidth,
  extras?: Partial<Pick<DashboardStackSlot, 'id' | 'autoRotate' | 'rotateIntervalSec'>>
): DashboardStackSlot {
  const first = widgetIds[0];
  return {
    id: extras?.id || (first ? slotIdFor(first) : `slot-${Date.now()}`),
    widgetIds,
    width: width || (first ? getDashboardWidget(first).defaultWidth : 'full'),
    autoRotate: extras?.autoRotate ?? true,
    rotateIntervalSec: extras?.rotateIntervalSec ?? DEFAULT_STACK_ROTATE_SEC,
  };
}

export function defaultDashboardLayout(): DashboardLayoutState {
  return {
    version: DASHBOARD_LAYOUT_VERSION,
    slots: DASHBOARD_WIDGETS.filter((widget) => widget.defaultVisible).map((widget) =>
      createSlot([widget.id], widget.defaultWidth)
    ),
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

function normalizeWidth(value: unknown, fallback: DashboardCardWidth): DashboardCardWidth {
  return value === 'half' || value === 'full' ? value : fallback;
}

function normalizeInterval(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  return STACK_ROTATE_OPTIONS.includes(numeric as (typeof STACK_ROTATE_OPTIONS)[number])
    ? numeric
    : DEFAULT_STACK_ROTATE_SEC;
}

function placedWidgetIds(slots: DashboardStackSlot[]): Set<DashboardWidgetId> {
  return new Set(slots.flatMap((slot) => slot.widgetIds));
}

function migrateLegacyLayout(record: Record<string, unknown>): DashboardLayoutState {
  const fallback = defaultDashboardLayout();
  const savedOrder = uniqueKnownIds(record.order);
  const hidden = uniqueKnownIds(record.hidden);
  const order = savedOrder.length > 0 ? savedOrder : fallback.slots.flatMap((slot) => slot.widgetIds);
  const visible = order.filter((id) => !hidden.includes(id));
  const missing = fallback.slots
    .flatMap((slot) => slot.widgetIds)
    .filter((id) => !order.includes(id) && !hidden.includes(id));

  return {
    version: DASHBOARD_LAYOUT_VERSION,
    slots: [...visible, ...missing].map((id) => createSlot([id])),
    hidden,
  };
}

export function mergeDashboardLayout(raw: unknown): DashboardLayoutState {
  const fallback = defaultDashboardLayout();
  if (!raw || typeof raw !== 'object') return fallback;
  const record = raw as Record<string, unknown>;

  if (!Array.isArray(record.slots)) {
    return migrateLegacyLayout(record);
  }

  const seen = new Set<DashboardWidgetId>();
  const slots: DashboardStackSlot[] = [];
  for (const rawSlot of record.slots) {
    if (!rawSlot || typeof rawSlot !== 'object') continue;
    const slotRecord = rawSlot as Record<string, unknown>;
    const widgetIds = uniqueKnownIds(slotRecord.widgetIds).filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    if (widgetIds.length === 0) continue;
    slots.push(
      createSlot(widgetIds, normalizeWidth(slotRecord.width, getDashboardWidget(widgetIds[0]).defaultWidth), {
        id: typeof slotRecord.id === 'string' && slotRecord.id ? slotRecord.id : slotIdFor(widgetIds[0]),
        autoRotate: slotRecord.autoRotate !== false,
        rotateIntervalSec: normalizeInterval(slotRecord.rotateIntervalSec),
      })
    );
  }

  const hidden = uniqueKnownIds(record.hidden).filter((id) => !seen.has(id));
  const missing = fallback.slots
    .flatMap((slot) => slot.widgetIds)
    .filter((id) => !seen.has(id) && !hidden.includes(id));

  return {
    version: DASHBOARD_LAYOUT_VERSION,
    slots: [...slots, ...missing.map((id) => createSlot([id]))],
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
        slots: layout.slots,
        hidden: layout.hidden,
      })
    );
  } catch {
    // Ignore quota / private-mode write failures; in-memory layout still applies.
  }
}

export function visibleWidgetIds(layout: DashboardLayoutState): DashboardWidgetId[] {
  const hidden = new Set(layout.hidden);
  return layout.slots.flatMap((slot) => slot.widgetIds.filter((id) => !hidden.has(id)));
}

export function visibleSlots(layout: DashboardLayoutState): DashboardStackSlot[] {
  const hidden = new Set(layout.hidden);
  return layout.slots
    .map((slot) => ({
      ...slot,
      widgetIds: slot.widgetIds.filter((id) => !hidden.has(id)),
    }))
    .filter((slot) => slot.widgetIds.length > 0);
}

function findSlotIndexByWidget(layout: DashboardLayoutState, widgetId: DashboardWidgetId): number {
  return layout.slots.findIndex((slot) => slot.widgetIds.includes(widgetId));
}

export function reorderSlots(
  layout: DashboardLayoutState,
  fromSlotId: string,
  toSlotId: string
): DashboardLayoutState {
  if (fromSlotId === toSlotId) return layout;
  const fromIndex = layout.slots.findIndex((slot) => slot.id === fromSlotId);
  const toIndex = layout.slots.findIndex((slot) => slot.id === toSlotId);
  if (fromIndex < 0 || toIndex < 0) return layout;
  const slots = [...layout.slots];
  const [moved] = slots.splice(fromIndex, 1);
  slots.splice(toIndex, 0, moved);
  return { ...layout, slots };
}

export function moveVisibleSlot(
  layout: DashboardLayoutState,
  slotId: string,
  direction: -1 | 1
): DashboardLayoutState {
  const visible = visibleSlots(layout);
  const visibleIndex = visible.findIndex((slot) => slot.id === slotId);
  const swapIndex = visibleIndex + direction;
  if (visibleIndex < 0 || swapIndex < 0 || swapIndex >= visible.length) return layout;
  return reorderSlots(layout, slotId, visible[swapIndex].id);
}

export function setSlotWidth(
  layout: DashboardLayoutState,
  slotId: string,
  width: DashboardCardWidth
): DashboardLayoutState {
  return {
    ...layout,
    slots: layout.slots.map((slot) => (slot.id === slotId ? { ...slot, width } : slot)),
  };
}

export function setSlotAutoRotate(
  layout: DashboardLayoutState,
  slotId: string,
  autoRotate: boolean
): DashboardLayoutState {
  return {
    ...layout,
    slots: layout.slots.map((slot) => (slot.id === slotId ? { ...slot, autoRotate } : slot)),
  };
}

export function setSlotRotateInterval(
  layout: DashboardLayoutState,
  slotId: string,
  rotateIntervalSec: number
): DashboardLayoutState {
  return {
    ...layout,
    slots: layout.slots.map((slot) =>
      slot.id === slotId ? { ...slot, rotateIntervalSec: normalizeInterval(rotateIntervalSec) } : slot
    ),
  };
}

export function stackWidgetOntoSlot(
  layout: DashboardLayoutState,
  widgetId: DashboardWidgetId,
  targetSlotId: string
): DashboardLayoutState {
  const sourceIndex = findSlotIndexByWidget(layout, widgetId);
  const targetIndex = layout.slots.findIndex((slot) => slot.id === targetSlotId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return layout;

  const slots = layout.slots.map((slot) => ({ ...slot, widgetIds: [...slot.widgetIds] }));
  slots[sourceIndex].widgetIds = slots[sourceIndex].widgetIds.filter((id) => id !== widgetId);
  if (!slots[targetIndex].widgetIds.includes(widgetId)) {
    slots[targetIndex].widgetIds.push(widgetId);
  }
  return {
    ...layout,
    slots: slots.filter((slot) => slot.widgetIds.length > 0),
  };
}

export function unstackWidget(
  layout: DashboardLayoutState,
  widgetId: DashboardWidgetId
): DashboardLayoutState {
  const sourceIndex = findSlotIndexByWidget(layout, widgetId);
  if (sourceIndex < 0) return layout;
  const source = layout.slots[sourceIndex];
  if (source.widgetIds.length <= 1) return layout;

  const slots = layout.slots.map((slot) => ({ ...slot, widgetIds: [...slot.widgetIds] }));
  slots[sourceIndex].widgetIds = slots[sourceIndex].widgetIds.filter((id) => id !== widgetId);
  const newSlot = createSlot([widgetId], getDashboardWidget(widgetId).defaultWidth, {
    id: `slot-${widgetId}-${Date.now()}`,
  });
  slots.splice(sourceIndex + 1, 0, newSlot);
  return { ...layout, slots: slots.filter((slot) => slot.widgetIds.length > 0) };
}

export function hideWidget(
  layout: DashboardLayoutState,
  id: DashboardWidgetId
): DashboardLayoutState {
  if (layout.hidden.includes(id)) return layout;
  if (visibleWidgetIds(layout).length <= 1) return layout;
  const slots = layout.slots
    .map((slot) => ({
      ...slot,
      widgetIds: slot.widgetIds.filter((widgetId) => widgetId !== id),
    }))
    .filter((slot) => slot.widgetIds.length > 0);
  return { ...layout, slots, hidden: [...layout.hidden, id] };
}

export function showWidget(
  layout: DashboardLayoutState,
  id: DashboardWidgetId
): DashboardLayoutState {
  if (!layout.hidden.includes(id)) return layout;
  const alreadyPlaced = placedWidgetIds(layout.slots).has(id);
  return {
    ...layout,
    hidden: layout.hidden.filter((hiddenId) => hiddenId !== id),
    slots: alreadyPlaced ? layout.slots : [...layout.slots, createSlot([id])],
  };
}

export function widgetWidthClass(width: DashboardCardWidth): string {
  return width === 'full' ? 'col-span-2' : 'col-span-1';
}
