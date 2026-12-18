import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { AttendanceRecord, WorkSettings } from '../types';
import { PUNCH_SEQUENCE } from './workTime';

const RUNTIME_CONFIG_KEY = 'worktime_supabase_config_v1';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
}

interface RemoteAttendanceRow {
  user_id: string;
  date: string;
  morning_in: number | null;
  lunch_out: number | null;
  lunch_in: number | null;
  day_out: number | null;
  note: string | null;
  updated_at: string;
}

interface RemoteSettingsRow {
  user_id: string;
  settings: WorkSettings;
  updated_at: string;
}

export function getSupabaseConfig(): SupabaseRuntimeConfig | null {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl && envKey) {
    return { url: envUrl.trim(), anonKey: envKey.trim() };
  }

  try {
    const raw = localStorage.getItem(RUNTIME_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SupabaseRuntimeConfig>;
    if (parsed.url && parsed.anonKey) {
      return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim() };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function hasEnvSupabaseConfig(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);
}

export function saveRuntimeSupabaseConfig(url: string, anonKey: string): void {
  const trimmedUrl = url.trim();
  const trimmedKey = anonKey.trim();
  if (!trimmedUrl || !trimmedKey) {
    localStorage.removeItem(RUNTIME_CONFIG_KEY);
    cachedClient = null;
    cachedKey = '';
    return;
  }
  localStorage.setItem(RUNTIME_CONFIG_KEY, JSON.stringify({ url: trimmedUrl, anonKey: trimmedKey }));
  cachedClient = null;
  cachedKey = '';
}

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;
  const key = `${cfg.url}::${cfg.anonKey}`;
  if (cachedClient && cachedKey === key) {
    return cachedClient;
  }
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedKey = key;
  return cachedClient;
}

function rowToRecord(row: RemoteAttendanceRow): AttendanceRecord {
  return {
    date: row.date,
    morningIn: row.morning_in,
    lunchOut: row.lunch_out,
    lunchIn: row.lunch_in,
    dayOut: row.day_out,
    note: row.note ?? undefined,
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : undefined,
  };
}

function recordToRow(userId: string, record: AttendanceRecord) {
  return {
    user_id: userId,
    date: record.date,
    morning_in: record.morningIn,
    lunch_out: record.lunchOut,
    lunch_in: record.lunchIn,
    day_out: record.dayOut,
    note: record.note ?? null,
    updated_at: new Date(record.updatedAt ?? Date.now()).toISOString(),
  };
}

function punchCount(rec: AttendanceRecord): number {
  return PUNCH_SEQUENCE.filter((f) => rec[f] != null).length;
}

export function mergeRecordsForSync(
  localRecords: Record<string, AttendanceRecord>,
  remoteRecords: Record<string, AttendanceRecord>
): {
  merged: Record<string, AttendanceRecord>;
  toPush: AttendanceRecord[];
} {
  const merged: Record<string, AttendanceRecord> = {};
  const toPush: AttendanceRecord[] = [];
  const allDates = new Set([...Object.keys(localRecords), ...Object.keys(remoteRecords)]);

  allDates.forEach((dateKey) => {
    const local = localRecords[dateKey];
    const remote = remoteRecords[dateKey];

    if (local && !remote) {
      merged[dateKey] = local;
      toPush.push(local);
    } else if (!local && remote) {
      merged[dateKey] = remote;
    } else if (local && remote) {
      const localUpdated = local.updatedAt ?? 0;
      const remoteUpdated = remote.updatedAt ?? 0;

      if (localUpdated > remoteUpdated) {
        merged[dateKey] = local;
        toPush.push(local);
      } else if (remoteUpdated > localUpdated) {
        merged[dateKey] = remote;
      } else if (punchCount(local) > punchCount(remote)) {
        merged[dateKey] = local;
        toPush.push(local);
      } else {
        merged[dateKey] = remote;
      }
    }
  });

  return { merged, toPush };
}

export async function pullRemoteState(
  client: SupabaseClient,
  user: User
): Promise<{
  records: Record<string, AttendanceRecord>;
  settings: WorkSettings | null;
}> {
  const [attRes, setRes] = await Promise.all([
    client.from('attendance_records').select('*').eq('user_id', user.id),
    client.from('user_settings').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  if (attRes.error) {
    throw new Error(attRes.error.message);
  }
  if (setRes.error) {
    throw new Error(setRes.error.message);
  }

  const records: Record<string, AttendanceRecord> = {};
  (attRes.data as RemoteAttendanceRow[] | null)?.forEach((row) => {
    records[row.date] = rowToRecord(row);
  });

  const remoteSettings = (setRes.data as RemoteSettingsRow | null)?.settings ?? null;
  return { records, settings: remoteSettings };
}

export async function pushAttendanceRecords(
  client: SupabaseClient,
  userId: string,
  records: AttendanceRecord[]
): Promise<void> {
  if (records.length === 0) return;
  const rows = records.map((r) => recordToRow(userId, r));
  const { error } = await client.from('attendance_records').upsert(rows, {
    onConflict: 'user_id,date',
  });
  if (error) throw new Error(error.message);
}

export async function deleteRemoteAttendanceRecord(
  client: SupabaseClient,
  userId: string,
  dateKey: string
): Promise<void> {
  const { error } = await client
    .from('attendance_records')
    .delete()
    .eq('user_id', userId)
    .eq('date', dateKey);
  if (error) throw new Error(error.message);
}

export async function clearRemoteAttendanceRecords(
  client: SupabaseClient,
  userId: string
): Promise<void> {
  const { error } = await client
    .from('attendance_records')
    .delete()
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function pushRemoteSettings(
  client: SupabaseClient,
  userId: string,
  settings: WorkSettings
): Promise<void> {
  const { error } = await client.from('user_settings').upsert(
    {
      user_id: userId,
      settings,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw new Error(error.message);
}
