import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Edit3 } from 'lucide-react';
import { AttendanceRecord, DayStatus, WorkSettings } from '../types';
import {
  calculateDailyBreakdown,
  classifyDay,
  formatDateKey,
  formatMinutesAsDuration,
  formatTimeDisplay,
  pad2,
  parseDateKey,
} from '../utils/workTime';

interface CalendarViewProps {
  todayKey: string;
  recordsByDate: Record<string, AttendanceRecord>;
  settings: WorkSettings;
  onEditDate: (dateKey: string) => void;
}

const STATUS_STYLES: Record<DayStatus, { card: string; dot: string; label: string }> = {
  completed: {
    card: 'border-emerald-200 bg-emerald-50/70 hover:border-emerald-300',
    dot: 'bg-emerald-600',
    label: 'Target Completed',
  },
  partial: {
    card: 'border-amber-200 bg-amber-50/70 hover:border-amber-300',
    dot: 'bg-amber-500',
    label: 'Below Target',
  },
  in_progress: {
    card: 'border-amber-200 bg-amber-50/70 hover:border-amber-300',
    dot: 'bg-amber-500',
    label: 'In Progress',
  },
  missing: {
    card: 'border-red-200 bg-red-50/70 hover:border-red-300',
    dot: 'bg-red-600',
    label: 'Missing / Incomplete',
  },
  holiday: {
    card: 'border-slate-200 bg-slate-100/80 text-slate-500 hover:border-slate-300',
    dot: 'bg-slate-400',
    label: 'Holiday',
  },
  future: {
    card: 'border-slate-200 bg-slate-50/60 text-slate-500 hover:border-slate-300',
    dot: 'bg-slate-300',
    label: 'Upcoming',
  },
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  todayKey,
  recordsByDate,
  settings,
  onEditDate,
}) => {
  const todayParsed = parseDateKey(todayKey) ?? new Date();
  const [viewYear, setViewYear] = useState(todayParsed.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayParsed.getMonth()); // 0-indexed
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  const monthCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = firstDay.getDay();
    const cells: Array<{ dateKey: string; dayNum: number } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        dateKey: `${viewYear}-${pad2(viewMonth + 1)}-${pad2(d)}`,
        dayNum: d,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectedRecord = recordsByDate[selectedDateKey];
  const selectedClass = classifyDay(selectedDateKey, settings);
  const selectedStatus = useMemo(() => {
    const b = calculateDailyBreakdown(selectedRecord, settings);
    if (!selectedClass.isWorkingDay) return 'holiday' as DayStatus;
    if (b.isComplete) return b.totalMinutes >= settings.dailyTargetMinutes ? 'completed' : 'partial';
    if (selectedDateKey > todayKey) return 'future';
    if (selectedDateKey === todayKey) return b.hasAnyPunch ? 'in_progress' : 'future';
    return 'missing';
  }, [selectedRecord, selectedClass, settings, selectedDateKey, todayKey]);

  const selectedBreakdown = calculateDailyBreakdown(
    selectedRecord,
    settings,
    selectedDateKey === todayKey ? Date.now() : undefined
  );
  const selectedParsed = parseDateKey(selectedDateKey);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Calendar &amp; Attendance History
          </h2>
          <p className="text-sm text-slate-500">
            Click any date to inspect biometric timings or edit attendance records.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const d = parseDateKey(todayKey) ?? new Date();
              setViewYear(d.getFullYear());
              setViewMonth(d.getMonth());
              setSelectedDateKey(formatDateKey(d));
            }}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            {monthLabel}
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
          Target Completed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Recorded (Below Target / In Progress)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-slate-400" />
          Holiday or Future Date
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-red-600" />
          Missing / Incomplete Punches
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        {/* Monthly Calendar Grid */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs sm:p-5 xl:col-span-2">
          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-slate-500 sm:gap-2 sm:text-xs">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {monthCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty_${idx}`} className="min-h-[62px] sm:min-h-[84px]" />;
              }

              const rec = recordsByDate[cell.dateKey];
              const dayClass = classifyDay(cell.dateKey, settings);
              const breakdown = calculateDailyBreakdown(rec, settings);

              let status: DayStatus;
              if (!dayClass.isWorkingDay) {
                status = 'holiday';
              } else if (breakdown.isComplete) {
                status = breakdown.totalMinutes >= settings.dailyTargetMinutes ? 'completed' : 'partial';
              } else if (cell.dateKey > todayKey) {
                status = 'future';
              } else if (cell.dateKey === todayKey) {
                status = breakdown.hasAnyPunch ? 'in_progress' : 'future';
              } else {
                status = 'missing';
              }

              const style = STATUS_STYLES[status];
              const isSelected = cell.dateKey === selectedDateKey;
              const isToday = cell.dateKey === todayKey;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`flex min-h-[62px] flex-col justify-between rounded-lg border p-1.5 text-left transition-all sm:min-h-[84px] sm:p-2 ${style.card} ${
                    isSelected ? 'ring-2 ring-slate-900 ring-offset-1' : ''
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`text-xs font-semibold ${
                        isToday
                          ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-white'
                          : 'text-slate-900'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                  </div>

                  <div className="mt-1">
                    {!dayClass.isWorkingDay ? (
                      <span className="block truncate text-[10px] font-medium text-slate-500">
                        {dayClass.holidayReason}
                      </span>
                    ) : breakdown.isComplete ? (
                      <span className="block text-[11px] font-semibold text-slate-900 tabular-nums">
                        {formatMinutesAsDuration(breakdown.totalMinutes)}
                      </span>
                    ) : status === 'missing' ? (
                      <span className="block text-[10px] font-medium text-red-700">
                        {breakdown.hasAnyPunch ? `${breakdown.completedPunchCount}/4 punches` : 'Missing'}
                      </span>
                    ) : status === 'in_progress' ? (
                      <span className="block text-[10px] font-medium text-amber-700">
                        Active ({breakdown.completedPunchCount}/4)
                      </span>
                    ) : (
                      <span className="block text-[10px] text-slate-400">
                        {dayClass.saturdayOrdinal ? `${dayClass.saturdayOrdinal === 1 ? '1st' : dayClass.saturdayOrdinal === 3 ? '3rd' : '5th'} Sat` : ''}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Detail Drawer */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" />
                {selectedClass.isWorkingDay ? 'Working Day' : `Holiday · ${selectedClass.holidayReason}`}
              </span>
              <h3 className="mt-1 text-base font-semibold text-slate-900">
                {selectedParsed
                  ? selectedParsed.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })
                  : selectedDateKey}
              </h3>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              <i className={`h-2 w-2 rounded-full ${STATUS_STYLES[selectedStatus].dot}`} />
              {STATUS_STYLES[selectedStatus].label}
            </span>
          </div>

          <div className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Morning In</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatTimeDisplay(selectedRecord?.morningIn ?? null)}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Lunch Out</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatTimeDisplay(selectedRecord?.lunchOut ?? null)}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Lunch In</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatTimeDisplay(selectedRecord?.lunchIn ?? null)}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-500">Day Out</span>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatTimeDisplay(selectedRecord?.dayOut ?? null)}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Morning working duration</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(selectedBreakdown.morningMinutes)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Afternoon working duration</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(selectedBreakdown.afternoonMinutes)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Lunch break (excluded)</span>
              <span className="font-medium text-slate-600 tabular-nums">
                {formatMinutesAsDuration(selectedBreakdown.lunchMinutes)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm">
              <span className="font-semibold text-slate-900">Total working duration</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatMinutesAsDuration(selectedBreakdown.totalMinutes)}
              </span>
            </div>
          </div>

          {selectedRecord?.note && (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Note: {selectedRecord.note}
            </p>
          )}

          <button
            type="button"
            onClick={() => onEditDate(selectedDateKey)}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Edit3 className="h-4 w-4" />
            {selectedRecord ? 'Edit Attendance Record' : 'Add Attendance Record'}
          </button>
        </div>
      </div>
    </div>
  );
};
