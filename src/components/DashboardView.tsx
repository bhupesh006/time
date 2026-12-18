import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Coffee,
  Edit3,
  Keyboard,
  LogIn,
  LogOut,
  Save,
  Sparkles,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { AttendanceRecord, PunchField, WorkSettings } from '../types';
import {
  buildTimestampForDate,
  calculateDailyBreakdown,
  classifyDay,
  formatDateKey,
  formatMinutesAsDuration,
  formatTimeDisplay,
  getNextExpectedPunch,
  PUNCH_LABELS,
  PUNCH_SEQUENCE,
  timestampToHHMM,
  validatePunchSequence,
} from '../utils/workTime';
import { ConfirmDialog } from './ConfirmDialog';

interface DashboardViewProps {
  now: Date;
  recordsByDate: Record<string, AttendanceRecord>;
  settings: WorkSettings;
  metrics: ReturnType<typeof import('../utils/workTime').computeSmartMetrics>;
  onRecordPunch: (field: PunchField) => void;
  onSaveManualRecord: (record: AttendanceRecord) => void;
  onEditToday: () => void;
  onLoadDemoData: () => void;
  hasAnyRecords: boolean;
}

const PUNCH_ICONS: Record<PunchField, React.ComponentType<{ className?: string }>> = {
  morningIn: LogIn,
  lunchOut: Coffee,
  lunchIn: Utensils,
  dayOut: LogOut,
};

function getGreeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  now,
  recordsByDate,
  settings,
  metrics,
  onRecordPunch,
  onSaveManualRecord,
  onEditToday,
  onLoadDemoData,
  hasAnyRecords,
}) => {
  const nowMs = now.getTime();
  const todayKey = formatDateKey(now);
  const todayRecord = recordsByDate[todayKey];
  const todayClass = classifyDay(todayKey, settings);
  const breakdown = calculateDailyBreakdown(todayRecord, settings, nowMs);
  const nextPunch = getNextExpectedPunch(todayRecord);

  // Manual biometric timing entry state
  const [entryMode, setEntryMode] = useState<'live' | 'manual'>('live');
  const [manualDate, setManualDate] = useState(todayKey);
  const [manualMorningIn, setManualMorningIn] = useState('');
  const [manualLunchOut, setManualLunchOut] = useState('');
  const [manualLunchIn, setManualLunchIn] = useState('');
  const [manualDayOut, setManualDayOut] = useState('');
  const [manualNextDay, setManualNextDay] = useState(false);
  const [manualNote, setManualNote] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  // Sync manual form fields when switching to manual mode or changing manualDate
  useEffect(() => {
    if (entryMode !== 'manual') return;
    const existing = recordsByDate[manualDate];
    setManualMorningIn(timestampToHHMM(existing?.morningIn ?? null));
    setManualLunchOut(timestampToHHMM(existing?.lunchOut ?? null));
    setManualLunchIn(timestampToHHMM(existing?.lunchIn ?? null));
    setManualDayOut(timestampToHHMM(existing?.dayOut ?? null));
    const isNextDay =
      existing?.dayOut != null &&
      existing?.morningIn != null &&
      new Date(existing.dayOut).getDate() !== new Date(existing.morningIn).getDate();
    setManualNextDay(Boolean(isNextDay));
    setManualNote(existing?.note ?? '');
    setManualError(null);
  }, [entryMode, manualDate, recordsByDate]);

  const manualDraft = useMemo<AttendanceRecord>(() => {
    return {
      date: manualDate,
      morningIn: manualMorningIn ? buildTimestampForDate(manualDate, manualMorningIn) : null,
      lunchOut: manualLunchOut ? buildTimestampForDate(manualDate, manualLunchOut) : null,
      lunchIn: manualLunchIn ? buildTimestampForDate(manualDate, manualLunchIn) : null,
      dayOut: manualDayOut ? buildTimestampForDate(manualDate, manualDayOut, manualNextDay) : null,
      note: manualNote.trim() || undefined,
    };
  }, [manualDate, manualMorningIn, manualLunchOut, manualLunchIn, manualDayOut, manualNextDay, manualNote]);

  const manualPreview = useMemo(
    () => calculateDailyBreakdown(manualDraft, settings),
    [manualDraft, settings]
  );

  // Current month total logged hours (calendar month)
  const monthProgress = useMemo(() => {
    const monthPrefix = todayKey.slice(0, 7); // YYYY-MM
    let totalMonthMins = 0;
    Object.keys(recordsByDate).forEach((k) => {
      if (k.startsWith(monthPrefix)) {
        const b = calculateDailyBreakdown(recordsByDate[k], settings, k === todayKey ? nowMs : undefined);
        totalMonthMins += b.totalMinutes;
      }
    });
    const monthTargetMins = settings.totalRequiredHours * 60;
    const pct = Math.min(100, Math.round((totalMonthMins / monthTargetMins) * 1000) / 10);
    return { totalMonthMins, pct };
  }, [recordsByDate, settings, todayKey, nowMs]);

  const dateDisplay = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const liveClockDisplay = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const cycleDaysPct = Math.min(
    100,
    Math.round((metrics.completedDaysCount / Math.max(1, settings.totalRequiredDays)) * 1000) / 10
  );
  const todayTargetPct =
    metrics.todayTargetMinutes > 0
      ? Math.min(100, Math.round((metrics.todayWorkedMinutes / metrics.todayTargetMinutes) * 1000) / 10)
      : 0;

  const handleSubmitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePunchSequence(manualDraft);
    if (validationError) {
      setManualError(validationError);
      return;
    }
    if (!manualPreview.hasAnyPunch) {
      setManualError('Enter at least Morning In to save a manual biometric entry.');
      return;
    }
    setManualError(null);
    if (recordsByDate[manualDate]) {
      setConfirmOverwriteOpen(true);
    } else {
      onSaveManualRecord(manualDraft);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Welcome & Live Status Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                {getGreeting(now.getHours())}
              </h2>
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Day {metrics.currentWorkingDayNumber} of {settings.totalRequiredDays}
              </span>
              {!todayClass.isWorkingDay && (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                  Holiday · {todayClass.holidayReason}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-500">{dateDisplay}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {!hasAnyRecords && (
              <button
                type="button"
                onClick={onLoadDemoData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Sparkles className="h-3.5 w-3.5 text-slate-500" />
                Load Demo Data
              </button>
            )}
            <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <span className="text-base font-semibold tracking-tight text-slate-900 tabular-nums">
                {liveClockDisplay}
              </span>
            </div>
          </div>
        </div>

        {/* Cycle & Month Progress Strip */}
        <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                {settings.totalRequiredHours} Hours Target ({settings.totalRequiredDays} Working Days)
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {metrics.progressPercent}%
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${metrics.progressPercent}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              Completed:{' '}
              <strong className="font-medium text-slate-800">
                {formatMinutesAsDuration(metrics.totalCompletedMinutes)}
              </strong>
              {' · '}
              Remaining:{' '}
              <strong className="font-medium text-slate-800">
                {formatMinutesAsDuration(metrics.remainingHoursMinutes)}
              </strong>
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                {now.toLocaleDateString('en-US', { month: 'long' })} Working-Hour Progress
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">{monthProgress.pct}%</span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-slate-800 transition-all duration-300"
                style={{ width: `${monthProgress.pct}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
              Month logged:{' '}
              <strong className="font-medium text-slate-800">
                {formatMinutesAsDuration(monthProgress.totalMonthMins)}
              </strong>
              {' · '}
              Mandatory window: {settings.mandatoryStart} – {settings.mandatoryEnd}
            </p>
          </div>
        </div>
      </section>

      {/* Four Main Statistics Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Total Hours Completed
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatMinutesAsDuration(metrics.totalCompletedMinutes)}
            </span>
            <span className="text-xs font-semibold text-emerald-700 tabular-nums">
              {metrics.progressPercent}%
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-600"
              style={{ width: `${metrics.progressPercent}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Target: {settings.totalRequiredHours}h 00m
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Remaining Hours
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatMinutesAsDuration(metrics.remainingHoursMinutes)}
            </span>
            <span className="text-xs font-medium text-amber-600 tabular-nums">
              {metrics.remainingWorkingDaysIncludingToday}d left
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-amber-500"
              style={{ width: `${Math.max(0, 100 - metrics.progressPercent)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {metrics.remainingHoursMinutes === 0
              ? '96-hour target completed'
              : `Avg needed: ${formatMinutesAsDuration(metrics.todayTargetMinutes)}/day`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Today&apos;s Working Hours
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatMinutesAsDuration(metrics.todayWorkedMinutes)}
            </span>
            <span
              className={`text-xs font-semibold tabular-nums ${
                breakdown.totalMinutes >= metrics.todayTargetMinutes
                  ? 'text-emerald-700'
                  : 'text-amber-600'
              }`}
            >
              {todayTargetPct}%
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${
                breakdown.totalMinutes >= metrics.todayTargetMinutes ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
              style={{ width: `${todayTargetPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            Goal today: {formatMinutesAsDuration(metrics.todayTargetMinutes)}
            {todayRecord?.lunchOut != null && todayRecord?.lunchIn == null && ' · On lunch'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Working Days Completed
          </p>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {metrics.completedDaysCount} / {settings.totalRequiredDays}
            </span>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {cycleDaysPct}%
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-slate-800"
              style={{ width: `${cycleDaysPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Excludes Sundays, 2nd &amp; 4th Saturdays
          </p>
        </div>
      </section>

      {/* Biometric Punch Section (Live Punch + Manual Timing Entry) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Biometric Timing Entry</h3>
            <p className="text-xs text-slate-500">
              Use live biometric punches or enter exact biometric machine timings manually.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setEntryMode('live')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
                  entryMode === 'live'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                Live Punch
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('manual')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition-colors ${
                  entryMode === 'manual'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" />
                Manual Entry
              </button>
            </div>

            <button
              type="button"
              onClick={onEditToday}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Today
            </button>
          </div>
        </div>

        {entryMode === 'live' ? (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {PUNCH_SEQUENCE.map((field, index) => {
              const Icon = PUNCH_ICONS[field];
              const recordedTs = todayRecord?.[field] ?? null;
              const isRecorded = recordedTs != null;
              const isNext = nextPunch === field;

              return (
                <button
                  key={field}
                  type="button"
                  disabled={!isNext}
                  onClick={() => onRecordPunch(field)}
                  className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-colors ${
                    isRecorded
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : isNext
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs hover:bg-slate-800'
                      : 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                        isRecorded
                          ? 'bg-emerald-100 text-emerald-700'
                          : isNext
                          ? 'bg-white/15 text-white'
                          : 'bg-slate-200/70 text-slate-500'
                      }`}
                    >
                      {isRecorded ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Icon className="h-4 w-4" />
                      )}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        isRecorded
                          ? 'text-emerald-700'
                          : isNext
                          ? 'text-slate-300'
                          : 'text-slate-400'
                      }`}
                    >
                      Step {index + 1}
                    </span>
                  </div>

                  <div className="mt-4">
                    <p
                      className={`text-sm font-semibold ${
                        isNext ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {PUNCH_LABELS[field]}
                    </p>
                    <p
                      className={`mt-0.5 text-xs tabular-nums ${
                        isRecorded
                          ? 'font-semibold text-emerald-700'
                          : isNext
                          ? 'text-slate-300'
                          : 'text-slate-500'
                      }`}
                    >
                      {isRecorded
                        ? `Recorded at ${formatTimeDisplay(recordedTs)}`
                        : isNext
                        ? 'Click to punch now'
                        : 'Waiting previous punch'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleSubmitManual} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-medium text-slate-600">Date</label>
                <input
                  type="date"
                  required
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Morning In</label>
                <input
                  type="time"
                  value={manualMorningIn}
                  onChange={(e) => setManualMorningIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Lunch Out</label>
                <input
                  type="time"
                  value={manualLunchOut}
                  onChange={(e) => setManualLunchOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Lunch In</label>
                <input
                  type="time"
                  value={manualLunchIn}
                  onChange={(e) => setManualLunchIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-600">Day Out</label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-500">
                    <input
                      type="checkbox"
                      checked={manualNextDay}
                      onChange={(e) => setManualNextDay(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Next day
                  </label>
                </div>
                <input
                  type="time"
                  value={manualDayOut}
                  onChange={(e) => setManualDayOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600">Note (optional)</label>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="e.g. Entered from biometric terminal"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                <div>
                  <span className="text-slate-500">Morning</span>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatMinutesAsDuration(manualPreview.morningMinutes)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Lunch (excl.)</span>
                  <p className="font-semibold text-slate-600 tabular-nums">
                    {formatMinutesAsDuration(manualPreview.lunchMinutes)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Afternoon</span>
                  <p className="font-semibold text-slate-900 tabular-nums">
                    {formatMinutesAsDuration(manualPreview.afternoonMinutes)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Total Work</span>
                  <p className="font-bold text-emerald-700 tabular-nums">
                    {formatMinutesAsDuration(manualPreview.totalMinutes)}
                  </p>
                </div>
              </div>
            </div>

            {manualError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {manualError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                You can enter partial timings (e.g., Morning In only) and complete the rest later.
              </p>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Save className="h-4 w-4" />
                Save Biometric Entry
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Bottom 2-Column: Smart Daily Working-Hour Calculator & Today's Session Breakdown */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Smart Daily Working-Hour Calculator
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Dynamically rebalances daily hours to hit {settings.totalRequiredHours}h in{' '}
                {settings.totalRequiredDays} working days.
              </p>
            </div>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Today&apos;s Target</span>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(metrics.todayTargetMinutes)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Completed Today</span>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(metrics.todayWorkedMinutes)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Extra Worked Today</span>
              <p
                className={`mt-1 text-lg font-semibold tabular-nums ${
                  metrics.extraMinutesToday > 0 ? 'text-emerald-700' : 'text-slate-900'
                }`}
              >
                {metrics.extraMinutesToday > 0
                  ? `+${formatMinutesAsDuration(metrics.extraMinutesToday)}`
                  : '0m'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Remaining (Cycle)</span>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(metrics.remainingHoursMinutes)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:col-span-2">
              <span className="text-xs text-slate-500">
                Upcoming Avg Needed ({metrics.remainingUpcomingDaysAfterToday}{' '}
                {metrics.remainingUpcomingDaysAfterToday === 1 ? 'day' : 'days'})
              </span>
              <p className="mt-1 text-lg font-semibold text-slate-900 tabular-nums">
                {metrics.remainingUpcomingDaysAfterToday > 0
                  ? `${formatMinutesAsDuration(metrics.upcomingDailyAverageMinutes)} / day`
                  : metrics.remainingHoursMinutes === 0
                  ? 'Target achieved'
                  : 'Final working day'}
              </p>
            </div>
          </div>

          {metrics.predictedDayOutTimestamp != null && (
            <div className="mt-4 flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
              <span className="font-medium text-emerald-900">
                Estimated Day Out to meet today&apos;s target ({formatMinutesAsDuration(metrics.todayTargetMinutes)}):
              </span>
              <span className="text-sm font-semibold text-emerald-800 tabular-nums">
                {formatTimeDisplay(metrics.predictedDayOutTimestamp)}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Today&apos;s Working Hours Breakdown
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Morning Session + Afternoon Session (Lunch break excluded)
              </p>
            </div>
            {breakdown.coreWindowMet ? (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                Core 10–5 Met
              </span>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                Core {settings.mandatoryStart}–{settings.mandatoryEnd}
              </span>
            )}
          </div>

          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5">
              <div>
                <p className="font-medium text-slate-800">Morning Session</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatTimeDisplay(todayRecord?.morningIn ?? null)} →{' '}
                  {todayRecord?.lunchOut
                    ? formatTimeDisplay(todayRecord.lunchOut)
                    : todayRecord?.morningIn
                    ? 'In progress'
                    : '—'}
                </p>
              </div>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(breakdown.morningMinutes)}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-4 py-2.5">
              <div>
                <p className="font-medium text-slate-600">Lunch Break (Excluded)</p>
                <p className="text-xs text-slate-400 tabular-nums">
                  {formatTimeDisplay(todayRecord?.lunchOut ?? null)} →{' '}
                  {todayRecord?.lunchIn
                    ? formatTimeDisplay(todayRecord.lunchIn)
                    : todayRecord?.lunchOut
                    ? 'On break'
                    : '—'}
                </p>
              </div>
              <span className="font-medium text-slate-500 tabular-nums">
                {formatMinutesAsDuration(breakdown.lunchMinutes)}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-2.5">
              <div>
                <p className="font-medium text-slate-800">Afternoon Session</p>
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatTimeDisplay(todayRecord?.lunchIn ?? null)} →{' '}
                  {todayRecord?.dayOut
                    ? formatTimeDisplay(todayRecord.dayOut)
                    : todayRecord?.lunchIn
                    ? 'In progress'
                    : '—'}
                </p>
              </div>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(breakdown.afternoonMinutes)}
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
            <div>
              <span className="font-semibold text-slate-900">Total Daily Working Hours</span>
              <p className="text-xs text-slate-500 tabular-nums">
                Includes {formatMinutesAsDuration(breakdown.flexibleMinutes)} flexible time (before 10 AM / after 5 PM)
              </p>
            </div>
            <span className="text-lg font-bold text-slate-900 tabular-nums">
              {formatMinutesAsDuration(breakdown.totalMinutes)}
            </span>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmOverwriteOpen}
        title="Overwrite Existing Attendance"
        message={`Attendance timings already exist for ${manualDate}. Replace them with your manual biometric entry?`}
        confirmLabel="Save & Replace"
        onConfirm={() => {
          setConfirmOverwriteOpen(false);
          onSaveManualRecord(manualDraft);
        }}
        onCancel={() => setConfirmOverwriteOpen(false)}
      />
    </div>
  );
};
