import React, { useMemo } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AttendanceRecord, WorkSettings } from '../types';
import {
  buildAttendanceCSV,
  calculateDailyBreakdown,
  formatDateKey,
  formatMinutesAsDuration,
  getSuggestedCycleStart,
  parseDateKey,
} from '../utils/workTime';

interface ReportsViewProps {
  recordsByDate: Record<string, AttendanceRecord>;
  settings: WorkSettings;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ recordsByDate, settings }) => {
  const analytics = useMemo(() => {
    const sortedDates = Object.keys(recordsByDate).sort();
    let totalMinutes = 0;
    let totalExtraMinutes = 0;
    let totalShortfallMinutes = 0;
    let completedDays = 0;

    const dailyChartData: Array<{
      date: string;
      label: string;
      hours: number;
      minutes: number;
      metTarget: boolean;
    }> = [];

    const weeklyMap = new Map<string, { weekStart: string; days: number; totalMinutes: number }>();
    const monthlyMap = new Map<string, { monthKey: string; label: string; days: number; totalMinutes: number }>();

    sortedDates.forEach((dateKey) => {
      const rec = recordsByDate[dateKey];
      const b = calculateDailyBreakdown(rec, settings);
      if (!b.isComplete) return;

      completedDays += 1;
      totalMinutes += b.totalMinutes;
      const diff = b.totalMinutes - settings.dailyTargetMinutes;
      if (diff >= 0) totalExtraMinutes += diff;
      else totalShortfallMinutes += Math.abs(diff);

      const d = parseDateKey(dateKey);
      const shortLabel = d
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : dateKey;

      dailyChartData.push({
        date: dateKey,
        label: shortLabel,
        hours: Math.round((b.totalMinutes / 60) * 100) / 100,
        minutes: b.totalMinutes,
        metTarget: b.totalMinutes >= settings.dailyTargetMinutes,
      });

      // Weekly summary grouped by Monday start
      const weekStart = getSuggestedCycleStart(dateKey);
      const existingWeek = weeklyMap.get(weekStart) || { weekStart, days: 0, totalMinutes: 0 };
      existingWeek.days += 1;
      existingWeek.totalMinutes += b.totalMinutes;
      weeklyMap.set(weekStart, existingWeek);

      // Monthly summary
      const monthKey = dateKey.slice(0, 7);
      const monthLabel = d
        ? d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
        : monthKey;
      const existingMonth = monthlyMap.get(monthKey) || {
        monthKey,
        label: monthLabel,
        days: 0,
        totalMinutes: 0,
      };
      existingMonth.days += 1;
      existingMonth.totalMinutes += b.totalMinutes;
      monthlyMap.set(monthKey, existingMonth);
    });

    const avgDailyMinutes = completedDays > 0 ? Math.round(totalMinutes / completedDays) : 0;

    return {
      totalMinutes,
      avgDailyMinutes,
      totalExtraMinutes,
      totalShortfallMinutes,
      completedDays,
      dailyChartData,
      weeklySummary: Array.from(weeklyMap.values()).sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
      monthlySummary: Array.from(monthlyMap.values()).sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
    };
  }, [recordsByDate, settings]);

  const targetHoursDecimal = Math.round((settings.dailyTargetMinutes / 60) * 100) / 100;

  const handleExport = (excelBom: boolean) => {
    const csv = buildAttendanceCSV(recordsByDate, settings);
    const content = excelBom ? `\uFEFF${csv}` : csv;
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `worktime-attendance-${formatDateKey(new Date())}${excelBom ? '-excel' : ''}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Reports &amp; Analytics
          </h2>
          <p className="text-sm text-slate-500">
            Overview of completed hours, extra/shortfall variance, and weekly/monthly summaries.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleExport(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => handleExport(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export for Excel
          </button>
        </div>
      </div>

      {/* Summary KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Hours Worked</p>
          <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
            {formatMinutesAsDuration(analytics.totalMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Avg Daily Hours</p>
          <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
            {formatMinutesAsDuration(analytics.avgDailyMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Extra Hours</p>
          <p className="mt-2 text-xl font-semibold text-emerald-700 tabular-nums">
            +{formatMinutesAsDuration(analytics.totalExtraMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Total Shortfall</p>
          <p className="mt-2 text-xl font-semibold text-amber-600 tabular-nums">
            -{formatMinutesAsDuration(analytics.totalShortfallMinutes)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Completed Days</p>
          <p className="mt-2 text-xl font-semibold text-slate-900 tabular-nums">
            {analytics.completedDays}
          </p>
        </div>
      </section>

      {/* Daily Working Hours Bar Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Daily Working Hours</h3>
            <p className="text-xs text-slate-500">
              Completed working days compared against your {formatMinutesAsDuration(settings.dailyTargetMinutes)} daily target
            </p>
          </div>
        </div>

        {analytics.dailyChartData.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
            No completed working days yet. Punch all four events or load demo data to view analytics.
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.dailyChartData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 12, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  cursor={{ fill: '#F1F5F9' }}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    fontSize: '12px',
                  }}
                  formatter={(_value, _name, item) => [
                    formatMinutesAsDuration(item.payload.minutes),
                    'Worked',
                  ]}
                />
                <ReferenceLine
                  y={targetHoursDecimal}
                  stroke="#0F172A"
                  strokeDasharray="4 4"
                  label={{
                    value: `Target (${formatMinutesAsDuration(settings.dailyTargetMinutes)})`,
                    position: 'insideTopRight',
                    fill: '#475569',
                    fontSize: 11,
                  }}
                />
                <Bar dataKey="hours" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {analytics.dailyChartData.map((entry) => (
                    <Cell
                      key={entry.date}
                      fill={entry.metTarget ? '#059669' : '#D97706'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Weekly & Monthly Summaries */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Weekly Summary</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="pb-2.5">Week Starting</th>
                  <th className="pb-2.5">Days</th>
                  <th className="pb-2.5">Total Hours</th>
                  <th className="pb-2.5 text-right">Daily Avg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.weeklySummary.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-slate-400">
                      No completed weeks recorded yet.
                    </td>
                  </tr>
                ) : (
                  analytics.weeklySummary.map((w) => (
                    <tr key={w.weekStart}>
                      <td className="py-2.5 font-medium text-slate-900">{w.weekStart}</td>
                      <td className="py-2.5 text-slate-600 tabular-nums">{w.days}</td>
                      <td className="py-2.5 font-semibold text-slate-900 tabular-nums">
                        {formatMinutesAsDuration(w.totalMinutes)}
                      </td>
                      <td className="py-2.5 text-right text-slate-600 tabular-nums">
                        {formatMinutesAsDuration(Math.round(w.totalMinutes / w.days))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-base font-semibold text-slate-900">Monthly Summary</h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wider text-slate-500">
                  <th className="pb-2.5">Month</th>
                  <th className="pb-2.5">Days</th>
                  <th className="pb-2.5">Total Hours</th>
                  <th className="pb-2.5 text-right">Daily Avg</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {analytics.monthlySummary.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-slate-400">
                      No completed months recorded yet.
                    </td>
                  </tr>
                ) : (
                  analytics.monthlySummary.map((m) => (
                    <tr key={m.monthKey}>
                      <td className="py-2.5 font-medium text-slate-900">{m.label}</td>
                      <td className="py-2.5 text-slate-600 tabular-nums">{m.days}</td>
                      <td className="py-2.5 font-semibold text-slate-900 tabular-nums">
                        {formatMinutesAsDuration(m.totalMinutes)}
                      </td>
                      <td className="py-2.5 text-right text-slate-600 tabular-nums">
                        {formatMinutesAsDuration(Math.round(m.totalMinutes / m.days))}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
