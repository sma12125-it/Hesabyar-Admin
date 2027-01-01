export interface ChartTheme {
  teal: string;
  tealSoft: string;
  sky: string;
  amber: string;
  rose: string;
  slate: string;
  emerald: string;
  indigo: string;
  violet: string;
  grid: string;
  tick: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
}

export function getChartTheme(isDark: boolean): ChartTheme {
  return {
    teal: isDark ? '#2dd4bf' : '#0d9488',
    tealSoft: isDark ? '#5eead4' : '#14b8a6',
    sky: isDark ? '#38bdf8' : '#0284c7',
    amber: isDark ? '#fbbf24' : '#d97706',
    rose: isDark ? '#fb7185' : '#e11d48',
    slate: isDark ? '#94a3b8' : '#64748b',
    emerald: isDark ? '#34d399' : '#059669',
    indigo: isDark ? '#818cf8' : '#4f46e5',
    violet: isDark ? '#c4b5fd' : '#7c3aed',
    grid: isDark ? '#1e293b' : '#e2e8f0',
    tick: isDark ? '#94a3b8' : '#64748b',
    tooltipBg: isDark ? '#0f172a' : '#ffffff',
    tooltipBorder: isDark ? '#334155' : '#e2e8f0',
    tooltipText: isDark ? '#e2e8f0' : '#0f172a',
  };
}

export const BREAKDOWN_COLORS = ['teal', 'amber', 'rose', 'sky', 'emerald', 'indigo'] as const;
