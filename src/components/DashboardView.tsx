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
  Utensils,
} from 'lucide-react';
import { AttendanceRecord, PunchField, WorkSettings } from '../types';
import {
  buildTimestampForDate,
  calculateDailyBreakdown,
  calculateReferenceLeaveOutcome,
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
  onCycleStartChange: (newStartDate: string) => void;
  onEditToday: () => void;
}

const PUNCH_ICONS: Record<PunchField, React.ComponentType<{ className?: string }>> = {
  morningIn: LogIn,
  lunchOut: Coffee,
  lunchIn: Utensils,
  dayOut: LogOut,
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  now,
  recordsByDate,
  settings,
  metrics,
  onRecordPunch,
  onSaveManualRecord,
  onCycleStartChange,
  onEditToday,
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
  const [manualError, setManualError] = useState<string | null>(null);
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  // Reference leave time check state
  const [refMorningIn, setRefMorningIn] = useState('09:30');
  const [refLeaveTime, setRefLeaveTime] = useState('19:00');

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
    setManualError(null);
  }, [entryMode, manualDate, recordsByDate]);

  const manualDraft = useMemo<AttendanceRecord>(() => {
    return {
      date: manualDate,
      morningIn: manualMorningIn ? buildTimestampForDate(manualDate, manualMorningIn) : null,
      lunchOut: manualLunchOut ? buildTimestampForDate(manualDate, manualLunchOut) : null,
      lunchIn: manualLunchIn ? buildTimestampForDate(manualDate, manualLunchIn) : null,
      dayOut: manualDayOut ? buildTimestampForDate(manualDate, manualDayOut, manualNextDay) : null,
    };
  }, [manualDate, manualMorningIn, manualLunchOut, manualLunchIn, manualDayOut, manualNextDay]);

  const manualPreview = useMemo(
    () => calculateDailyBreakdown(manualDraft, settings),
    [manualDraft, settings]
  );

  const referenceOutcome = useMemo(
    () =>
      calculateReferenceLeaveOutcome({
        todayRecord,
        todayKey,
        refMorningInHHMM: refMorningIn,
        refLeaveHHMM: refLeaveTime,
        todayTargetMinutes: metrics.todayTargetMinutes,
        completedBeforeTodayMinutes: metrics.completedBeforeTodayMinutes,
        totalRequiredMinutes: metrics.totalRequiredMinutes,
        remainingUpcomingDaysAfterToday: metrics.remainingUpcomingDaysAfterToday,
        infoLunchMinutes: settings.infoLunchMinutes,
      }),
    [todayRecord, todayKey, refMorningIn, refLeaveTime, metrics, settings.infoLunchMinutes]
  );

  const dateDisplay = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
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
      setManualError('Enter at least Morning In.');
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
    <div className="space-y-5">
      {/* Compact Header with Day 1 Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">{dateDisplay}</h2>
          <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
            Day {metrics.currentWorkingDayNumber} / {settings.totalRequiredDays}
          </span>
          {!todayClass.isWorkingDay && (
            <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {todayClass.holidayReason}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 shadow-xs">
            <span className="font-medium">Day 1:</span>
            <input
              type="date"
              value={settings.cycleStartDate}
              onChange={(e) => {
                if (e.target.value) onCycleStartChange(e.target.value);
              }}
              className="bg-transparent font-medium text-slate-900 focus:outline-none"
            />
          </label>

          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 shadow-xs">
            <Clock className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              {liveClockDisplay}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Core Stat Cards */}
      <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Completed</span>
            <span className="font-semibold text-emerald-700 tabular-nums">
              {metrics.progressPercent}%
            </span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMinutesAsDuration(metrics.totalCompletedMinutes)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-600"
              style={{ width: `${metrics.progressPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Remaining</span>
            <span className="font-medium text-amber-600 tabular-nums">
              {settings.totalRequiredHours}h goal
            </span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMinutesAsDuration(metrics.remainingHoursMinutes)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-amber-500"
              style={{ width: `${Math.max(0, 100 - metrics.progressPercent)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Today</span>
            <span
              className={`font-semibold tabular-nums ${
                breakdown.totalMinutes >= metrics.todayTargetMinutes
                  ? 'text-emerald-700'
                  : 'text-slate-600'
              }`}
            >
              {todayRecord?.lunchOut != null && todayRecord?.lunchIn == null
                ? 'Lunch'
                : `${todayTargetPct}%`}
            </span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {formatMinutesAsDuration(metrics.todayWorkedMinutes)}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${
                breakdown.totalMinutes >= metrics.todayTargetMinutes ? 'bg-emerald-600' : 'bg-amber-500'
              }`}
              style={{ width: `${todayTargetPct}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">Working Days</span>
            <span className="font-medium text-slate-600 tabular-nums">{cycleDaysPct}%</span>
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {metrics.completedDaysCount} / {settings.totalRequiredDays}
          </p>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-slate-800"
              style={{ width: `${cycleDaysPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Biometric Entry Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900">Biometric Punches</h3>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setEntryMode('live')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors ${
                  entryMode === 'live' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                Live
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('manual')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors ${
                  entryMode === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" />
                Manual
              </button>
            </div>

            <button
              type="button"
              onClick={onEditToday}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit
            </button>
          </div>
        </div>

        {entryMode === 'live' ? (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {PUNCH_SEQUENCE.map((field) => {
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
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    isRecorded
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : isNext
                      ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                      : 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-60'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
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

                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        isNext ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {PUNCH_LABELS[field]}
                    </p>
                    <p
                      className={`text-xs tabular-nums ${
                        isRecorded
                          ? 'font-semibold text-emerald-700'
                          : isNext
                          ? 'text-slate-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {isRecorded ? formatTimeDisplay(recordedTs) : isNext ? 'Punch now' : '—'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <form onSubmit={handleSubmitManual} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <div>
                <label className="block text-xs font-medium text-slate-600">Date</label>
                <input
                  type="date"
                  required
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Morning In</label>
                <input
                  type="time"
                  value={manualMorningIn}
                  onChange={(e) => setManualMorningIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Lunch Out</label>
                <input
                  type="time"
                  value={manualLunchOut}
                  onChange={(e) => setManualLunchOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">Lunch In</label>
                <input
                  type="time"
                  value={manualLunchIn}
                  onChange={(e) => setManualLunchIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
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
                    +1d
                  </label>
                </div>
                <input
                  type="time"
                  value={manualDayOut}
                  onChange={(e) => setManualDayOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            {manualError && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {manualError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
                <span>
                  Work:{' '}
                  <strong className="text-slate-900">
                    {formatMinutesAsDuration(manualPreview.totalMinutes)}
                  </strong>
                </span>
                <span>
                  Lunch:{' '}
                  <strong className="text-slate-700">
                    {formatMinutesAsDuration(manualPreview.lunchMinutes)}
                  </strong>
                </span>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Save className="h-3.5 w-3.5" />
                Save Entry
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Bottom 2-Column: Daily Pace (+ Reference Leave Balance) & Today's Sessions */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Daily Pace</h3>
            {metrics.predictedDayOutTimestamp != null && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums">
                Target Out: {formatTimeDisplay(metrics.predictedDayOutTimestamp)}
              </span>
            )}
          </div>

          <div className="mt-3.5 grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Today&apos;s Target</span>
              <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(metrics.todayTargetMinutes)}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Upcoming Avg</span>
              <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                {metrics.remainingUpcomingDaysAfterToday > 0
                  ? formatMinutesAsDuration(metrics.upcomingDailyAverageMinutes)
                  : '—'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <span className="text-xs text-slate-500">Extra Today</span>
              <p
                className={`mt-1 text-base font-semibold tabular-nums ${
                  metrics.extraMinutesToday > 0 ? 'text-emerald-700' : 'text-slate-900'
                }`}
              >
                {metrics.extraMinutesToday > 0
                  ? `+${formatMinutesAsDuration(metrics.extraMinutesToday)}`
                  : '0m'}
              </p>
            </div>
          </div>

          {/* Reference Leave Time Simulator */}
          <div className="mt-3.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {todayRecord?.morningIn == null && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span>In</span>
                    <input
                      type="time"
                      value={refMorningIn}
                      onChange={(e) => setRefMorningIn(e.target.value)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </label>
                )}

                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  <span className="font-medium">Leave at</span>
                  <input
                    type="time"
                    value={refLeaveTime}
                    onChange={(e) => setRefLeaveTime(e.target.value)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </label>
              </div>

              {referenceOutcome && (
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="text-slate-600">
                    Work:{' '}
                    <strong className="text-slate-900">
                      {formatMinutesAsDuration(referenceOutcome.projectedTodayMinutes)}
                    </strong>
                  </span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-semibold ${
                      referenceOutcome.balanceMinutes > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : referenceOutcome.balanceMinutes < 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-200 text-slate-800'
                    }`}
                  >
                    {referenceOutcome.balanceMinutes === 0
                      ? 'Balance: 0m'
                      : `Balance: ${formatMinutesAsDuration(referenceOutcome.balanceMinutes, {
                          signed: true,
                        })}`}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Sessions</h3>
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              {formatMinutesAsDuration(breakdown.totalMinutes)}
            </span>
          </div>

          <div className="mt-3.5 divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="font-medium text-slate-700">Morning</span>
              <span className="text-slate-500 tabular-nums">
                {formatTimeDisplay(todayRecord?.morningIn ?? null)} –{' '}
                {formatTimeDisplay(todayRecord?.lunchOut ?? null)}
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(breakdown.morningMinutes)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-slate-500">
              <span>Lunch (excl.)</span>
              <span className="tabular-nums">
                {formatTimeDisplay(todayRecord?.lunchOut ?? null)} –{' '}
                {formatTimeDisplay(todayRecord?.lunchIn ?? null)}
              </span>
              <span className="tabular-nums">
                {formatMinutesAsDuration(breakdown.lunchMinutes)}
              </span>
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5">
              <span className="font-medium text-slate-700">Afternoon</span>
              <span className="text-slate-500 tabular-nums">
                {formatTimeDisplay(todayRecord?.lunchIn ?? null)} –{' '}
                {formatTimeDisplay(todayRecord?.dayOut ?? null)}
              </span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(breakdown.afternoonMinutes)}
              </span>
            </div>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={confirmOverwriteOpen}
        title="Overwrite Existing Attendance"
        message={`Replace existing timings for ${manualDate}?`}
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
