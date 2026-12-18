import { AttendanceRecord, WorkSettings } from '../types';
import { createDefaultSettings } from './workTime';

const RECORDS_STORAGE_KEY = 'worktime_records_v1';
const SETTINGS_STORAGE_KEY = 'worktime_settings_v1';

export function loadRecords(): Record<string, AttendanceRecord> {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, AttendanceRecord>;
  } catch {
    return {};
  }
}

export function saveRecords(records: Record<string, AttendanceRecord>): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
  } catch (err) {
    console.error('Failed to persist attendance records:', err);
  }
}

export function loadSettings(): WorkSettings {
  const defaults = createDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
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

export function saveSettings(settings: WorkSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (err) {
    console.error('Failed to persist settings:', err);
  }
}
