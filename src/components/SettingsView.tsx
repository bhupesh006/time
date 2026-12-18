import React, { useState } from 'react';
import { Check, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { WorkSettings } from '../types';
import { createDefaultSettings, formatMinutesAsDuration } from '../utils/workTime';
import { ConfirmDialog } from './ConfirmDialog';

interface SettingsViewProps {
  settings: WorkSettings;
  onUpdateSettings: (next: WorkSettings) => void;
  onLoadDemoData: () => void;
  onClearAllData: () => void;
}

const WEEKDAYS = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const SAT_ORDINALS = [
  { value: 1, label: '1st Saturday' },
  { value: 2, label: '2nd Saturday' },
  { value: 3, label: '3rd Saturday' },
  { value: 4, label: '4th Saturday' },
  { value: 5, label: '5th Saturday' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onLoadDemoData,
  onClearAllData,
}) => {
  const [draft, setDraft] = useState<WorkSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [newHolidayDate, setNewHolidayDate] = useState('');
  const [newHolidayName, setNewHolidayName] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);

  const dailyHours = Math.floor(draft.dailyTargetMinutes / 60);
  const dailyMins = draft.dailyTargetMinutes % 60;

  const handleToggleWeekly = (dayVal: number) => {
    setDraft((prev) => {
      const exists = prev.weeklyHolidays.includes(dayVal);
      return {
        ...prev,
        weeklyHolidays: exists
          ? prev.weeklyHolidays.filter((d) => d !== dayVal)
          : [...prev.weeklyHolidays, dayVal].sort(),
      };
    });
  };

  const handleToggleSatOrdinal = (ord: number) => {
    setDraft((prev) => {
      const exists = prev.offSaturdayOrdinals.includes(ord);
      return {
        ...prev,
        offSaturdayOrdinals: exists
          ? prev.offSaturdayOrdinals.filter((o) => o !== ord)
          : [...prev.offSaturdayOrdinals, ord].sort(),
      };
    });
  };

  const handleAddHoliday = () => {
    if (!newHolidayDate) return;
    setDraft((prev) => ({
      ...prev,
      customHolidays: {
        ...prev.customHolidays,
        [newHolidayDate]: newHolidayName.trim() || 'Company Holiday',
      },
    }));
    setNewHolidayDate('');
    setNewHolidayName('');
  };

  const handleRemoveHoliday = (dateKey: string) => {
    setDraft((prev) => {
      const nextHolidays = { ...prev.customHolidays };
      delete nextHolidays[dateKey];
      return { ...prev, customHolidays: nextHolidays };
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const handleResetDefaults = () => {
    const defaults = createDefaultSettings();
    setDraft(defaults);
    onUpdateSettings(defaults);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2200);
  };

  const autoComputedDaily = Math.round((draft.totalRequiredHours * 60) / Math.max(1, draft.totalRequiredDays));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">Settings</h2>
        <p className="text-sm text-slate-500">
          Configure working-hour targets, mandatory office window, and holiday rules.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Targets & Office Window */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h3 className="text-base font-semibold text-slate-900">Targets &amp; Office Schedule</h3>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Total Required Hours
              </label>
              <input
                type="number"
                min={1}
                max={400}
                value={draft.totalRequiredHours}
                onChange={(e) =>
                  setDraft({ ...draft, totalRequiredHours: Math.max(1, Number(e.target.value) || 96) })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Total Required Working Days
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={draft.totalRequiredDays}
                onChange={(e) =>
                  setDraft({ ...draft, totalRequiredDays: Math.max(1, Number(e.target.value) || 11) })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-600">
                  Daily Target (H / M)
                </label>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, dailyTargetMinutes: autoComputedDaily })}
                  className="text-[11px] font-medium text-slate-600 underline hover:text-slate-900"
                >
                  Auto ({formatMinutesAsDuration(autoComputedDaily)})
                </button>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={dailyHours}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      dailyTargetMinutes: Math.max(0, Number(e.target.value) || 0) * 60 + dailyMins,
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={59}
                  value={dailyMins}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      dailyTargetMinutes: dailyHours * 60 + Math.min(59, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Mandatory Office Start Time
              </label>
              <input
                type="time"
                value={draft.mandatoryStart}
                onChange={(e) => setDraft({ ...draft, mandatoryStart: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Mandatory Office End Time
              </label>
              <input
                type="time"
                value={draft.mandatoryEnd}
                onChange={(e) => setDraft({ ...draft, mandatoryEnd: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                Lunch Duration (mins · informational only)
              </label>
              <input
                type="number"
                min={0}
                max={180}
                step={5}
                value={draft.infoLunchMinutes}
                onChange={(e) =>
                  setDraft({ ...draft, infoLunchMinutes: Math.max(0, Number(e.target.value) || 0) })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Actual lunch is calculated from Lunch Out &amp; Lunch In punches.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600">
                11-Day Cycle Start Date
              </label>
              <input
                type="date"
                value={draft.cycleStartDate}
                onChange={(e) => setDraft({ ...draft, cycleStartDate: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Holiday Rules */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h3 className="text-base font-semibold text-slate-900">Holiday Rules</h3>

          <div className="mt-4 space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-600">Weekly Holidays</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {WEEKDAYS.map((day) => {
                  const active = draft.weeklyHolidays.includes(day.value);
                  return (
                    <button
                      key={day.value}
                      type="button"
                      onClick={() => handleToggleWeekly(day.value)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-600">
                Monthly Saturday Holidays (2nd &amp; 4th Saturday by default)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SAT_ORDINALS.map((sat) => {
                  const active = draft.offSaturdayOrdinals.includes(sat.value);
                  return (
                    <button
                      key={sat.value}
                      type="button"
                      onClick={() => handleToggleSatOrdinal(sat.value)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Public / Personal Holidays */}
            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-600">Additional Holidays / Leave Dates</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <input
                  type="date"
                  value={newHolidayDate}
                  onChange={(e) => setNewHolidayDate(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <input
                  type="text"
                  value={newHolidayName}
                  onChange={(e) => setNewHolidayName(e.target.value)}
                  placeholder="Holiday name (optional)"
                  className="min-w-[180px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddHoliday}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-4 w-4" />
                  Add
                </button>
              </div>

              {Object.keys(draft.customHolidays).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(draft.customHolidays)
                    .sort(([a], [b]) => a.localeCompare(b))
                    .map(([dateKey, label]) => (
                      <span
                        key={dateKey}
                        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700"
                      >
                        <span className="font-medium">{dateKey}</span>
                        <span>{label}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveHoliday(dateKey)}
                          className="text-slate-400 hover:text-red-600"
                          aria-label={`Remove holiday ${dateKey}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="h-4 w-4" />
            Reset to Company Defaults
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            {savedNotice ? <Check className="h-4 w-4 text-emerald-400" /> : null}
            {savedNotice ? 'Settings Saved' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Data Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <h3 className="text-base font-semibold text-slate-900">Data &amp; Demo Controls</h3>
        <p className="mt-1 text-xs text-slate-500">
          All biometric records are stored locally in your browser. You can optionally load sample demo entries to preview analytics or clear stored records.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setConfirmDemoOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Sparkles className="h-4 w-4" />
            Load Sample Demo Data
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            Clear All Attendance Data
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmDemoOpen}
        title="Load Sample Demo Data"
        message="This will populate sample biometric attendance entries for prior working days in your current cycle so you can preview the smart calculator, calendar, and reports. Existing entries on those dates will be replaced."
        confirmLabel="Load Demo Data"
        onConfirm={() => {
          setConfirmDemoOpen(false);
          onLoadDemoData();
        }}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear All Attendance Data"
        message="Are you sure you want to permanently delete all recorded biometric punches? Your settings will be preserved."
        confirmLabel="Clear All Data"
        variant="danger"
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearAllData();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
