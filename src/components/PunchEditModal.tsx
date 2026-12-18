import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { AttendanceRecord, WorkSettings } from '../types';
import {
  buildTimestampForDate,
  calculateDailyBreakdown,
  formatMinutesAsDuration,
  parseDateKey,
  timestampToHHMM,
  validatePunchSequence,
} from '../utils/workTime';
import { ConfirmDialog } from './ConfirmDialog';

interface PunchEditModalProps {
  open: boolean;
  dateKey: string;
  record: AttendanceRecord | undefined;
  settings: WorkSettings;
  onSave: (updated: AttendanceRecord) => void;
  onDelete: (dateKey: string) => void;
  onClose: () => void;
}

export const PunchEditModal: React.FC<PunchEditModalProps> = ({
  open,
  dateKey,
  record,
  settings,
  onSave,
  onDelete,
  onClose,
}) => {
  const [morningIn, setMorningIn] = useState('');
  const [lunchOut, setLunchOut] = useState('');
  const [lunchIn, setLunchIn] = useState('');
  const [dayOut, setDayOut] = useState('');
  const [dayOutNextDay, setDayOutNextDay] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMorningIn(timestampToHHMM(record?.morningIn ?? null));
    setLunchOut(timestampToHHMM(record?.lunchOut ?? null));
    setLunchIn(timestampToHHMM(record?.lunchIn ?? null));
    setDayOut(timestampToHHMM(record?.dayOut ?? null));
    const isNextDay =
      record?.dayOut != null &&
      record?.morningIn != null &&
      new Date(record.dayOut).getDate() !== new Date(record.morningIn).getDate();
    setDayOutNextDay(Boolean(isNextDay));
    setNote(record?.note ?? '');
    setError(null);
    setConfirmSaveOpen(false);
    setConfirmDeleteOpen(false);
  }, [open, dateKey, record]);

  const draftRecord = useMemo<AttendanceRecord>(() => {
    return {
      date: dateKey,
      morningIn: morningIn ? buildTimestampForDate(dateKey, morningIn) : null,
      lunchOut: lunchOut ? buildTimestampForDate(dateKey, lunchOut) : null,
      lunchIn: lunchIn ? buildTimestampForDate(dateKey, lunchIn) : null,
      dayOut: dayOut ? buildTimestampForDate(dateKey, dayOut, dayOutNextDay) : null,
      note: note.trim() || undefined,
    };
  }, [dateKey, morningIn, lunchOut, lunchIn, dayOut, dayOutNextDay, note]);

  const preview = useMemo(
    () => calculateDailyBreakdown(draftRecord, settings),
    [draftRecord, settings]
  );

  if (!open) return null;

  const parsedDate = parseDateKey(dateKey);
  const dateLabel = parsedDate
    ? parsedDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : dateKey;

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validatePunchSequence(draftRecord);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    if (record) {
      setConfirmSaveOpen(true);
    } else {
      onSave(draftRecord);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-punch-title"
      >
        <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Attendance Record
              </p>
              <h3 id="edit-punch-title" className="mt-0.5 text-lg font-semibold text-slate-900">
                {dateLabel}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleRequestSave} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-600">Morning In</label>
                <input
                  type="time"
                  value={morningIn}
                  onChange={(e) => setMorningIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Lunch Out</label>
                <input
                  type="time"
                  value={lunchOut}
                  onChange={(e) => setLunchOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Lunch In</label>
                <input
                  type="time"
                  value={lunchIn}
                  onChange={(e) => setLunchIn(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-600">Day Out</label>
                  <label className="flex items-center gap-1 text-[11px] text-slate-500">
                    <input
                      type="checkbox"
                      checked={dayOutNextDay}
                      onChange={(e) => setDayOutNextDay(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Next day
                  </label>
                </div>
                <input
                  type="time"
                  value={dayOut}
                  onChange={(e) => setDayOut(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">Note (optional)</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Stayed late for release, client call"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">Morning</span>
                  <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatMinutesAsDuration(preview.morningMinutes)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Afternoon</span>
                  <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {formatMinutesAsDuration(preview.afternoonMinutes)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Lunch (excl.)</span>
                  <p className="mt-0.5 font-semibold text-slate-600 tabular-nums">
                    {formatMinutesAsDuration(preview.lunchMinutes)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Total Work</span>
                  <p className="mt-0.5 font-semibold text-emerald-700 tabular-nums">
                    {formatMinutesAsDuration(preview.totalMinutes)}
                  </p>
                </div>
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </p>
            )}

            <div className="flex items-center justify-between border-t border-slate-100 pt-4">
              {record ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete Entry
                </button>
              ) : (
                <div />
              )}

              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Confirm Punch Edit"
        message={`Update attendance punches for ${dateLabel}? This will recalculate your cycle hours and daily pace.`}
        confirmLabel="Save Update"
        onConfirm={() => {
          setConfirmSaveOpen(false);
          onSave(draftRecord);
        }}
        onCancel={() => setConfirmSaveOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Attendance Entry"
        message={`Are you sure you want to delete all recorded punches for ${dateLabel}? This action cannot be undone.`}
        confirmLabel="Delete Entry"
        variant="danger"
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete(dateKey);
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
};
