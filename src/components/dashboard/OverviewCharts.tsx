import type { ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatFaNumber, formatFaPercent, formatShortChartDay } from '../../lib/format';
import type { OverviewBreakdownItem, OverviewTrendPoint } from '../../types/admin';
import { getChartTheme } from './chartTheme';

interface ChartCardProps {
  title: string;
  description?: string;
  metric?: string;
  accent?: string;
  children: ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  description,
  metric,
  accent = '#0d9488',
  children,
  className = '',
}: ChartCardProps) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      <div className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${accent}, ${accent}99)` }} />
      <div className="p-3 sm:p-4">
        <div className="mb-2.5 flex items-start justify-between gap-2 sm:mb-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            {description ? (
              <p className="mt-0.5 hidden text-[11px] leading-relaxed text-slate-500 sm:block dark:text-slate-400">
                {description}
              </p>
            ) : null}
          </div>
          {metric ? (
            <span className="shrink-0 rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700">
              {metric}
            </span>
          ) : null}
        </div>
        {children}
      </div>
    </section>
  );
}

function tooltipStyle(isDark: boolean) {
  const theme = getChartTheme(isDark);
  return {
    backgroundColor: theme.tooltipBg,
    borderColor: theme.tooltipBorder,
    borderRadius: '10px',
    fontSize: '12px',
    direction: 'rtl' as const,
    textAlign: 'right' as const,
    color: theme.tooltipText,
  };
}

interface TrendChartProps {
  isDark: boolean;
  data: OverviewTrendPoint[];
  seriesLabel: string;
  color?: string;
  heightClass?: string;
}

export function TrendAreaChart({
  isDark,
  data,
  seriesLabel,
  color,
  heightClass = 'h-44 sm:h-56',
}: TrendChartProps) {
  const theme = getChartTheme(isDark);
  const stroke = color || theme.teal;
  const gradientId = `hyFill-${seriesLabel.replace(/\s+/g, '-')}`;

  return (
    <div className={`w-full min-w-0 ${heightClass}`} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={stroke} stopOpacity={0.24} />
              <stop offset="95%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v) => formatShortChartDay(String(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={{ stroke: theme.grid }}
            tickLine={false}
            minTickGap={18}
          />
          <YAxis
            allowDecimals={false}
            width={32}
            tickFormatter={(v) => formatFaNumber(Number(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle(isDark)}
            labelFormatter={(label) => formatShortChartDay(String(label))}
            formatter={(value) => [formatFaNumber(Number(value)), seriesLabel]}
          />
          <Area
            type="monotone"
            dataKey="count"
            stroke={stroke}
            strokeWidth={2}
            fillOpacity={1}
            fill={`url(#${gradientId})`}
            activeDot={{ r: 4, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

interface CombinedTrendProps {
  isDark: boolean;
  signupTrend: OverviewTrendPoint[];
  snapshotTrend: OverviewTrendPoint[];
  signInTrend: OverviewTrendPoint[];
}

export function CombinedActivityChart({
  isDark,
  signupTrend,
  snapshotTrend,
  signInTrend,
}: CombinedTrendProps) {
  const theme = getChartTheme(isDark);
  const data = signupTrend.map((point, index) => ({
    date: point.date,
    signups: point.count,
    snapshots: snapshotTrend[index]?.count ?? 0,
    signIns: signInTrend[index]?.count ?? 0,
  }));

  return (
    <div className="h-48 w-full min-w-0 sm:h-64" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="hySignupCombo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={theme.indigo} stopOpacity={0.28} />
              <stop offset="95%" stopColor={theme.indigo} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="hySnapshotCombo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={theme.teal} stopOpacity={0.22} />
              <stop offset="95%" stopColor={theme.teal} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="hySignInCombo" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={theme.amber} stopOpacity={0.18} />
              <stop offset="95%" stopColor={theme.amber} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v) => formatShortChartDay(String(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={{ stroke: theme.grid }}
            tickLine={false}
            minTickGap={18}
          />
          <YAxis
            allowDecimals={false}
            width={32}
            tickFormatter={(v) => formatFaNumber(Number(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle(isDark)}
            labelFormatter={(label) => formatShortChartDay(String(label))}
            formatter={(value, name) => {
              const labels: Record<string, string> = {
                signups: 'ثبت‌نام جدید',
                snapshots: 'همگام‌سازی ابری',
                signIns: 'آخرین ورود در این روز',
              };
              return [formatFaNumber(Number(value)), labels[String(name)] || String(name)];
            }}
          />
          <Legend
            formatter={(value) => {
              const labels: Record<string, string> = {
                signups: 'ثبت‌نام',
                snapshots: 'همگام‌سازی',
                signIns: 'ورود',
              };
              return labels[value] || value;
            }}
            wrapperStyle={{ fontSize: 11, direction: 'rtl' }}
          />
          <Area
            type="monotone"
            dataKey="signups"
            stroke={theme.indigo}
            strokeWidth={2.2}
            fill="url(#hySignupCombo)"
          />
          <Area
            type="monotone"
            dataKey="snapshots"
            stroke={theme.teal}
            strokeWidth={2.2}
            fill="url(#hySnapshotCombo)"
          />
          <Area
            type="monotone"
            dataKey="signIns"
            stroke={theme.amber}
            strokeWidth={2.2}
            fill="url(#hySignInCombo)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

interface BreakdownChartProps {
  isDark: boolean;
  data: OverviewBreakdownItem[];
  colors: string[];
}

export function BreakdownDonutChart({ isDark, data, colors }: BreakdownChartProps) {
  const theme = getChartTheme(isDark);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  const chartData = data.map((item) => ({ ...item, name: item.label }));

  return (
    <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="relative mx-auto h-36 w-full max-w-[200px] min-w-0 sm:h-44 sm:max-w-[220px]" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              innerRadius="58%"
              outerRadius="82%"
              paddingAngle={2}
              stroke="none"
            >
              {chartData.map((item, index) => (
                <Cell key={item.key} fill={colors[index % colors.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle(isDark)}
              formatter={(value, name) => {
                const numeric = Number(value);
                const pct = total > 0 ? (numeric / total) * 100 : 0;
                return [`${formatFaNumber(numeric)} · ${formatFaPercent(pct)}`, String(name)];
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {formatFaNumber(total)}
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">مجموع</span>
        </div>
      </div>
      <ul className="space-y-2">
        {data.map((item, index) => {
          const pct = total > 0 ? (item.value / total) * 100 : 0;
          return (
            <li key={item.key} className="flex items-center justify-between gap-2 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: colors[index % colors.length] }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="shrink-0 tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {formatFaNumber(item.value)}
                <span className="mr-1 text-[10px] font-normal text-slate-500">
                  {formatFaPercent(pct)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <span className="sr-only" style={{ color: theme.tick }}>
        نمودار دایره‌ای وضعیت
      </span>
    </div>
  );
}

interface ActivityBarProps {
  isDark: boolean;
  data: OverviewBreakdownItem[];
  colors: string[];
}

export function ActivityBarChart({ isDark, data, colors }: ActivityBarProps) {
  const theme = getChartTheme(isDark);
  const chartData = data.map((item) => ({ ...item, name: item.label }));

  return (
    <div className="h-44 w-full min-w-0 sm:h-52" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={{ stroke: theme.grid }}
            tickLine={false}
            interval={0}
          />
          <YAxis
            allowDecimals={false}
            width={32}
            tickFormatter={(v) => formatFaNumber(Number(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle(isDark)}
            formatter={(value) => [formatFaNumber(Number(value)), 'تعداد']}
          />
          <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={48}>
            {chartData.map((item, index) => (
              <Cell key={item.key} fill={colors[index % colors.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AuditTrendChart({ isDark, data }: { isDark: boolean; data: OverviewTrendPoint[] }) {
  const theme = getChartTheme(isDark);
  return (
    <div className="h-48 w-full min-w-0 sm:h-56" dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={theme.grid} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v) => formatShortChartDay(String(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={{ stroke: theme.grid }}
            tickLine={false}
            minTickGap={18}
          />
          <YAxis
            allowDecimals={false}
            width={32}
            tickFormatter={(v) => formatFaNumber(Number(v))}
            tick={{ fill: theme.tick, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={tooltipStyle(isDark)}
            labelFormatter={(label) => formatShortChartDay(String(label))}
            formatter={(value) => [formatFaNumber(Number(value)), 'اقدام ادمین']}
          />
          <Bar dataKey="count" fill={theme.violet} radius={[6, 6, 0, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
