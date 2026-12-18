import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from '@supabase/supabase-js';
import {
  BarChart3,
  Calendar,
  Clock3,
  Cloud,
  CloudOff,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Settings as SettingsIcon,
  X,
} from 'lucide-react';
import { AttendanceRecord, PunchField, WorkSettings } from './types';
import {
  computeSmartMetrics,
  formatDateKey,
  formatMinutesAsDuration,
  generateSampleDemoRecords,
  getNextExpectedPunch,
  PUNCH_LABELS,
} from './utils/workTime';
import { loadRecords, loadSettings, saveRecords, saveSettings } from './utils/storage';
import {
  clearRemoteAttendanceRecords,
  deleteRemoteAttendanceRecord,
  getSupabaseClient,
  mergeRecordsForSync,
  pullRemoteState,
  pushAttendanceRecords,
  pushRemoteSettings,
} from './utils/supabaseSync';
import { DashboardView } from './components/DashboardView';
import { CalendarView } from './components/CalendarView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { PunchEditModal } from './components/PunchEditModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CloudSyncModal, SyncStatus } from './components/CloudSyncModal';

type NavTab = 'dashboard' | 'calendar' | 'reports' | 'settings';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [recordsByDate, setRecordsByDate] = useState<Record<string, AttendanceRecord>>(() =>
    loadRecords()
  );
  const [settings, setSettings] = useState<WorkSettings>(() => loadSettings());
  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [confirmDemoOpen, setConfirmDemoOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Cloud sync state
  const [clientRevision, setClientRevision] = useState(0);
  const [user, setUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

  // Keep refs to latest local state for async sync handlers
  const recordsRef = useRef(recordsByDate);
  recordsRef.current = recordsByDate;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Live clock tick every second
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Persist records and settings to localStorage
  useEffect(() => {
    saveRecords(recordsByDate);
  }, [recordsByDate]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  }, []);

  const syncWithCloud = useCallback(async (activeUser: User) => {
    const client = getSupabaseClient();
    if (!client) return;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const remote = await pullRemoteState(client, activeUser);
      const { merged, toPush } = mergeRecordsForSync(recordsRef.current, remote.records);

      if (toPush.length > 0) {
        await pushAttendanceRecords(client, activeUser.id, toPush);
      }

      setRecordsByDate(merged);

      if (remote.settings) {
        setSettings(remote.settings);
      } else {
        await pushRemoteSettings(client, activeUser.id, settingsRef.current);
      }

      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Failed to sync with Supabase');
    }
  }, []);

  // Subscribe to Supabase auth state
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setUser(null);
      setSyncStatus('local');
      return;
    }

    let mounted = true;
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const sessionUser = data.session?.user ?? null;
      setUser(sessionUser);
      if (sessionUser) {
        void syncWithCloud(sessionUser);
      } else {
        setSyncStatus('local');
      }
    });

    const { data: sub } = client.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (nextUser) {
        void syncWithCloud(nextUser);
      } else {
        setSyncStatus('local');
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, [clientRevision, syncWithCloud]);

  // Auto-sync when coming back online
  useEffect(() => {
    const handleOnline = () => {
      if (user) void syncWithCloud(user);
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [user, syncWithCloud]);

  const todayKey = formatDateKey(now);
  const metrics = useMemo(
    () => computeSmartMetrics(recordsByDate, settings, todayKey, now.getTime()),
    [recordsByDate, settings, todayKey, now]
  );

  const syncSingleRecordToCloud = async (record: AttendanceRecord) => {
    const client = getSupabaseClient();
    if (!client || !user) return;
    setSyncStatus('syncing');
    try {
      await pushAttendanceRecords(client, user.id, [record]);
      setSyncStatus('synced');
      setLastSyncedAt(Date.now());
      setSyncError(null);
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Cloud save failed');
    }
  };

  const handleRecordPunch = (field: PunchField) => {
    const timestamp = Date.now();
    const currentKey = formatDateKey(new Date(timestamp));
    let updatedRecord: AttendanceRecord | null = null;

    setRecordsByDate((prev) => {
      const existing: AttendanceRecord = prev[currentKey] ?? {
        date: currentKey,
        morningIn: null,
        lunchOut: null,
        lunchIn: null,
        dayOut: null,
      };

      const expected = getNextExpectedPunch(existing);
      if (existing[field] != null || expected !== field) {
        return prev;
      }

      updatedRecord = {
        ...existing,
        [field]: timestamp,
        updatedAt: timestamp,
      };

      return {
        ...prev,
        [currentKey]: updatedRecord,
      };
    });

    if (updatedRecord) {
      void syncSingleRecordToCloud(updatedRecord);
    }

    showToast(
      `${PUNCH_LABELS[field]} recorded at ${new Date(timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })}`
    );
  };

  const handleSaveEditedRecord = (updated: AttendanceRecord) => {
    const hasAny =
      updated.morningIn != null ||
      updated.lunchOut != null ||
      updated.lunchIn != null ||
      updated.dayOut != null;

    const stamped: AttendanceRecord = { ...updated, updatedAt: Date.now() };

    setRecordsByDate((prev) => {
      if (!hasAny) {
        const next = { ...prev };
        delete next[updated.date];
        return next;
      }
      return { ...prev, [updated.date]: stamped };
    });

    const client = getSupabaseClient();
    if (client && user) {
      setSyncStatus('syncing');
      const op = hasAny
        ? pushAttendanceRecords(client, user.id, [stamped])
        : deleteRemoteAttendanceRecord(client, user.id, updated.date);
      op.then(() => {
        setSyncStatus('synced');
        setLastSyncedAt(Date.now());
      }).catch((err) => {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Cloud update failed');
      });
    }

    setEditingDateKey(null);
    showToast(`Attendance saved for ${updated.date}`);
  };

  const handleDeleteRecord = (dateKey: string) => {
    setRecordsByDate((prev) => {
      const next = { ...prev };
      delete next[dateKey];
      return next;
    });

    const client = getSupabaseClient();
    if (client && user) {
      setSyncStatus('syncing');
      deleteRemoteAttendanceRecord(client, user.id, dateKey)
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(Date.now());
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Cloud delete failed');
        });
    }

    setEditingDateKey(null);
    showToast(`Deleted attendance entry for ${dateKey}`);
  };

  const handleUpdateSettings = (nextSettings: WorkSettings) => {
    setSettings(nextSettings);
    const client = getSupabaseClient();
    if (client && user) {
      setSyncStatus('syncing');
      pushRemoteSettings(client, user.id, nextSettings)
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(Date.now());
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Cloud settings save failed');
        });
    }
    showToast('Settings saved');
  };

  const handleLoadDemoData = () => {
    const demo = generateSampleDemoRecords(settings, todayKey);
    const nowStamp = Date.now();
    const stampedDemo: Record<string, AttendanceRecord> = {};
    Object.keys(demo).forEach((k) => {
      stampedDemo[k] = { ...demo[k], updatedAt: nowStamp };
    });

    setRecordsByDate((prev) => ({ ...prev, ...stampedDemo }));
    const client = getSupabaseClient();
    if (client && user) {
      setSyncStatus('syncing');
      pushAttendanceRecords(client, user.id, Object.values(stampedDemo))
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(Date.now());
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Demo sync failed');
        });
    }
    showToast('Sample demo attendance loaded');
  };

  const handleClearAllData = () => {
    setRecordsByDate({});
    const client = getSupabaseClient();
    if (client && user) {
      setSyncStatus('syncing');
      clearRemoteAttendanceRecords(client, user.id)
        .then(() => {
          setSyncStatus('synced');
          setLastSyncedAt(Date.now());
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Cloud clear failed');
        });
    }
    showToast('All attendance records cleared');
  };

  const syncLabel =
    syncStatus === 'syncing'
      ? 'Syncing...'
      : syncStatus === 'synced'
      ? 'Cloud Synced'
      : syncStatus === 'error'
      ? 'Sync Error'
      : 'Sync / Sign In';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 lg:flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-5 lg:flex">
        <div>
          <div className="flex items-center gap-2.5 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Clock3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-slate-900">WorkTime</h1>
              <p className="text-[11px] text-slate-500">Personal Hours Tracker</p>
            </div>
          </div>

          <nav className="mt-7 space-y-1" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3">
          {/* Cloud Sync Button */}
          <button
            type="button"
            onClick={() => setCloudModalOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-xs hover:bg-slate-50"
          >
            <span className="flex items-center gap-2 font-medium text-slate-700">
              {syncStatus === 'syncing' ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-600" />
              ) : user ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 text-slate-400" />
              )}
              {syncLabel}
            </span>
            <span className="text-[11px] text-slate-400">{user ? 'Manage' : 'Setup'}</span>
          </button>

          {/* Sidebar Cycle Quick Snapshot */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-600">Cycle Target</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {metrics.progressPercent}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${metrics.progressPercent}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs text-slate-600 tabular-nums">
              {formatMinutesAsDuration(metrics.totalCompletedMinutes)} / {settings.totalRequiredHours}h
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
              Day {metrics.currentWorkingDayNumber} of {settings.totalRequiredDays}
            </p>
          </div>
        </div>
      </aside>

      {/* Compact Responsive Header (for narrow browser windows) */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Clock3 className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-semibold text-slate-900">WorkTime</span>
            <span className="ml-2 text-xs text-slate-500 tabular-nums">
              {metrics.progressPercent}%
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCloudModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
          >
            {syncStatus === 'syncing' ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-600" />
            ) : user ? (
              <Cloud className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{user ? 'Synced' : 'Sync'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="rounded-lg border border-slate-200 p-2 text-slate-700"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Responsive Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <nav className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                    active ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-700'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {/* Main Content */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">
          {activeTab === 'dashboard' && (
            <DashboardView
              now={now}
              recordsByDate={recordsByDate}
              settings={settings}
              metrics={metrics}
              onRecordPunch={handleRecordPunch}
              onSaveManualRecord={handleSaveEditedRecord}
              onEditToday={() => setEditingDateKey(todayKey)}
              onLoadDemoData={() => setConfirmDemoOpen(true)}
              hasAnyRecords={Object.keys(recordsByDate).length > 0}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarView
              todayKey={todayKey}
              recordsByDate={recordsByDate}
              settings={settings}
              onEditDate={(dateKey) => setEditingDateKey(dateKey)}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView recordsByDate={recordsByDate} settings={settings} />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onLoadDemoData={handleLoadDemoData}
              onClearAllData={handleClearAllData}
            />
          )}
        </div>
      </main>

      {/* Edit / Delete Punch Modal */}
      <PunchEditModal
        open={editingDateKey != null}
        dateKey={editingDateKey ?? todayKey}
        record={editingDateKey ? recordsByDate[editingDateKey] : undefined}
        settings={settings}
        onSave={handleSaveEditedRecord}
        onDelete={handleDeleteRecord}
        onClose={() => setEditingDateKey(null)}
      />

      {/* Cloud Sync & Auth Modal */}
      <CloudSyncModal
        open={cloudModalOpen}
        user={user}
        syncStatus={syncStatus}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        onClose={() => setCloudModalOpen(false)}
        onConfigSaved={() => setClientRevision((r) => r + 1)}
        onSyncNow={async () => {
          if (user) await syncWithCloud(user);
        }}
        onSignInPassword={async (email, password) => {
          const client = getSupabaseClient();
          if (!client) throw new Error('Supabase is not configured');
          const { error } = await client.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }}
        onSignUpPassword={async (email, password) => {
          const client = getSupabaseClient();
          if (!client) throw new Error('Supabase is not configured');
          const { error } = await client.auth.signUp({ email, password });
          if (error) throw error;
        }}
        onSendMagicLink={async (email) => {
          const client = getSupabaseClient();
          if (!client) throw new Error('Supabase is not configured');
          const { error } = await client.auth.signInWithOtp({
            email,
            options: { emailRedirectTo: window.location.origin },
          });
          if (error) throw error;
        }}
        onSignOut={async () => {
          const client = getSupabaseClient();
          if (!client) return;
          await client.auth.signOut();
          setUser(null);
          setSyncStatus('local');
          showToast('Signed out');
        }}
      />

      <ConfirmDialog
        open={confirmDemoOpen}
        title="Load Sample Demo Data"
        message="Populate sample biometric attendance entries for prior working days in your current cycle? You can edit or clear them anytime in Settings."
        confirmLabel="Load Demo Data"
        onConfirm={() => {
          setConfirmDemoOpen(false);
          handleLoadDemoData();
        }}
        onCancel={() => setConfirmDemoOpen(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-5 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
