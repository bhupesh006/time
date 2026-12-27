import { AttendanceRecord, WorkSettings } from '../types';
import { createDefaultSettings } from './workTime';

const RECORDS_PREFIX = 'worktime_records_v1_';
const SETTINGS_PREFIX = 'worktime_settings_v1_';

function scopeKey(userId?: string | null): string {
  return userId && userId.trim() ? userId.trim() : 'guest';
}

export function loadRecords(userId?: string | null): Record<string, AttendanceRecord> {
  try {
    const raw = localStorage.getItem(`${RECORDS_PREFIX}${scopeKey(userId)}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, AttendanceRecord>;
  } catch {
    return {};
  }
}

export function saveRecords(records: Record<string, AttendanceRecord>, userId?: string | null): void {
  try {
    localStorage.setItem(`${RECORDS_PREFIX}${scopeKey(userId)}`, JSON.stringify(records));
  } catch (err) {
    console.error('Failed to persist attendance records:', err);
  }
}

export function clearGuestRecords(): void {
  try {
    localStorage.removeItem(`${RECORDS_PREFIX}guest`);
  } catch {
    // ignore
  }
}

export function loadSettings(userId?: string | null): WorkSettings {
  const defaults = createDefaultSettings();
  try {
    const raw = localStorage.getItem(`${SETTINGS_PREFIX}${scopeKey(userId)}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    return {
      ...defaults,
      ...parsed,
      weeklyHolidays: Array.isArray(parsed.weeklyHolidays) ? parsed.weeklyHolidays : defaults.weeklyHolidays,
      offSaturdayOrdinals: Array.isArray(parsed.offSaturdayOrdinals)
        ? parsed.offSaturdayOrdinals
        : defaults.offSaturdayOrdinals,
      customHolidays:
        parsed.customHolidays && typeof parsed.customHolidays === 'object'
          ? parsed.customHolidays
          : defaults.customHolidays,
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: WorkSettings, userId?: string | null): void {
  try {
    localStorage.setItem(`${SETTINGS_PREFIX}${scopeKey(userId)}`, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to persist settings:', err);
  }
}
