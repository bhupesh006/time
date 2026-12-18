export type PunchField = 'morningIn' | 'lunchOut' | 'lunchIn' | 'dayOut';

export interface AttendanceRecord {
  /** Local date key in YYYY-MM-DD format */
  date: string;
  /** Epoch milliseconds for each biometric event */
  morningIn: number | null;
  lunchOut: number | null;
  lunchIn: number | null;
  dayOut: number | null;
  /** Optional note for the day */
  note?: string;
  /** Epoch milliseconds when this record was last modified (used for cloud sync) */
  updatedAt?: number;
}

export interface WorkSettings {
  totalRequiredHours: number;
  totalRequiredDays: number;
  /** Daily target in minutes (default 524 ~= 8h 44m) */
  dailyTargetMinutes: number;
  /** Mandatory window start in HH:MM (default 10:00) */
  mandatoryStart: string;
  /** Mandatory window end in HH:MM (default 17:00) */
  mandatoryEnd: string;
  /** Informational lunch duration in minutes (default 60) */
  infoLunchMinutes: number;
  /** Weekday numbers (0=Sun..6=Sat) treated as weekly holidays */
  weeklyHolidays: number[];
  /** Which Saturday occurrences in a month are holidays (default [2, 4]) */
  offSaturdayOrdinals: number[];
  /** Start date (YYYY-MM-DD) of the current 11-working-day cycle */
  cycleStartDate: string;
  /** Optional custom holiday dates YYYY-MM-DD -> label */
  customHolidays: Record<string, string>;
}

export type DayStatus = 'completed' | 'partial' | 'missing' | 'holiday' | 'future' | 'in_progress';

export interface DailyDurationBreakdown {
  morningMinutes: number;
  afternoonMinutes: number;
  lunchMinutes: number;
  totalMinutes: number;
  isComplete: boolean;
  hasAnyPunch: boolean;
  completedPunchCount: number;
  flexibleMinutes: number;
  coreWindowMet: boolean;
}

export interface CycleDayInfo {
  date: string;
  workingDayNumber: number | null;
  isWorkingDay: boolean;
  holidayReason: string | null;
  saturdayOrdinal: number | null;
}

export interface SmartCalculatorMetrics {
  completedBeforeTodayMinutes: number;
  todayWorkedMinutes: number;
  totalCompletedMinutes: number;
  remainingHoursMinutes: number;
  totalRequiredMinutes: number;
  progressPercent: number;
  completedDaysCount: number;
  currentWorkingDayNumber: number;
  remainingWorkingDaysIncludingToday: number;
  remainingUpcomingDaysAfterToday: number;
  todayTargetMinutes: number;
  upcomingDailyAverageMinutes: number;
  extraMinutesToday: number;
  netCycleExtraMinutes: number;
  netCycleShortfallMinutes: number;
  predictedDayOutTimestamp: number | null;
}
