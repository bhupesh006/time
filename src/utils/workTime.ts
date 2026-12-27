import {
  AttendanceRecord,
  CycleDayInfo,
  DailyDurationBreakdown,
  DayStatus,
  PunchField,
  SmartCalculatorMetrics,
  WorkSettings,
} from '../types';

export const PUNCH_SEQUENCE: PunchField[] = ['morningIn', 'lunchOut', 'lunchIn', 'dayOut'];

export const PUNCH_LABELS: Record<PunchField, string> = {
  morningIn: 'Morning In',
  lunchOut: 'Lunch Out',
  lunchIn: 'Lunch In',
  dayOut: 'Day Out',
};

export function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

export function formatDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function addDaysToKey(dateKey: string, offset: number): string {
  const d = parseDateKey(dateKey);
  if (!d) return dateKey;
  d.setDate(d.getDate() + offset);
  return formatDateKey(d);
}

export function getSuggestedCycleStart(referenceDateKey: string): string {
  const d = parseDateKey(referenceDateKey);
  if (!d) return referenceDateKey;
  const dow = d.getDay();
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysToKey(referenceDateKey, diffToMonday);
}

export function createDefaultSettings(referenceDate = new Date()): WorkSettings {
  const todayKey = formatDateKey(referenceDate);
  return {
    totalRequiredHours: 96,
    totalRequiredDays: 11,
    dailyTargetMinutes: 524, // ~8h 44m (96 * 60 / 11 = 523.64)
    mandatoryStart: '10:00',
    mandatoryEnd: '17:00',
    infoLunchMinutes: 60,
    weeklyHolidays: [0], // Sunday
    offSaturdayOrdinals: [2, 4], // 2nd & 4th Saturday
    cycleStartDate: getSuggestedCycleStart(todayKey),
    customHolidays: {},
  };
}

export function parseHHMMToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function buildTimestampForDate(dateKey: string, hhmm: string, nextDay = false): number | null {
  const d = parseDateKey(dateKey);
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!d || !match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  if (nextDay) d.setDate(d.getDate() + 1);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

export function timestampToHHMM(ts: number | null): string {
  if (ts == null || !Number.isFinite(ts)) return '';
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatTimeDisplay(ts: number | null, includeSeconds = false): string {
  if (ts == null || !Number.isFinite(ts)) return '—';
  const d = new Date(ts);
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
  });
}

export function formatMinutesAsDuration(totalMinutes: number, options?: { signed?: boolean }): string {
  const rounded = Math.round(totalMinutes);
  const sign = rounded < 0 ? '-' : options?.signed && rounded > 0 ? '+' : '';
  const abs = Math.abs(rounded);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m}m`;
  return `${sign}${h}h ${pad2(m)}m`;
}

export function getSaturdayOrdinal(dateKey: string): number | null {
  const d = parseDateKey(dateKey);
  if (!d || d.getDay() !== 6) return null;
  return Math.ceil(d.getDate() / 7);
}

function ordinalLabel(n: number): string {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

export function classifyDay(dateKey: string, settings: WorkSettings): {
  isWorkingDay: boolean;
  holidayReason: string | null;
  saturdayOrdinal: number | null;
} {
  const d = parseDateKey(dateKey);
  if (!d) return { isWorkingDay: false, holidayReason: 'Invalid date', saturdayOrdinal: null };

  const dow = d.getDay();
  const satOrd = dow === 6 ? Math.ceil(d.getDate() / 7) : null;

  if (settings.weeklyHolidays.includes(dow)) {
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return { isWorkingDay: false, holidayReason: dayNames[dow], saturdayOrdinal: satOrd };
  }

  if (satOrd !== null && settings.offSaturdayOrdinals.includes(satOrd)) {
    return {
      isWorkingDay: false,
      holidayReason: `${ordinalLabel(satOrd)} Saturday`,
      saturdayOrdinal: satOrd,
    };
  }

  if (settings.customHolidays && settings.customHolidays[dateKey]) {
    return {
      isWorkingDay: false,
      holidayReason: settings.customHolidays[dateKey],
      saturdayOrdinal: satOrd,
    };
  }

  return { isWorkingDay: true, holidayReason: null, saturdayOrdinal: satOrd };
}

export function generateCycleDays(settings: WorkSettings): CycleDayInfo[] {
  const result: CycleDayInfo[] = [];
  let workingCount = 0;
  let cursor = settings.cycleStartDate;
  const maxSpan = Math.max(settings.totalRequiredDays * 4, 60);

  for (let i = 0; i < maxSpan && workingCount < settings.totalRequiredDays; i++) {
    const info = classifyDay(cursor, settings);
    if (info.isWorkingDay) {
      workingCount += 1;
      result.push({
        date: cursor,
        workingDayNumber: workingCount,
        isWorkingDay: true,
        holidayReason: null,
        saturdayOrdinal: info.saturdayOrdinal,
      });
    } else {
      result.push({
        date: cursor,
        workingDayNumber: null,
        isWorkingDay: false,
        holidayReason: info.holidayReason,
        saturdayOrdinal: info.saturdayOrdinal,
      });
    }
    cursor = addDaysToKey(cursor, 1);
  }

  return result;
}

/**
 * Overlap in milliseconds between [startA, endA] and [startB, endB].
 */
function intervalOverlapMs(startA: number, endA: number, startB: number, endB: number): number {
  const start = Math.max(startA, startB);
  const end = Math.min(endA, endB);
  return Math.max(0, end - start);
}

/**
 * Calculates working hours from biometric timestamps.
 * Lunch break is NEVER included in working hours.
 * If `nowMs` is passed for an active today shift, ongoing morning/afternoon sessions are measured up to `nowMs`.
 */
export function calculateDailyBreakdown(
  record: AttendanceRecord | undefined,
  settings: WorkSettings,
  nowMs?: number
): DailyDurationBreakdown {
  if (!record) {
    return {
      morningMinutes: 0,
      afternoonMinutes: 0,
      lunchMinutes: 0,
      totalMinutes: 0,
      isComplete: false,
      hasAnyPunch: false,
      completedPunchCount: 0,
      flexibleMinutes: 0,
      coreWindowMet: false,
    };
  }

  const count = PUNCH_SEQUENCE.filter((f) => record[f] != null).length;
  const hasAnyPunch = count > 0;
  const isComplete = count === 4;

  let morningMs = 0;
  if (record.morningIn != null) {
    if (record.lunchOut != null) {
      morningMs = Math.max(0, record.lunchOut - record.morningIn);
    } else if (nowMs != null) {
      morningMs = Math.max(0, nowMs - record.morningIn);
    }
  }

  let lunchMs = 0;
  if (record.lunchOut != null) {
    if (record.lunchIn != null) {
      lunchMs = Math.max(0, record.lunchIn - record.lunchOut);
    } else if (nowMs != null) {
      lunchMs = Math.max(0, nowMs - record.lunchOut);
    }
  }

  let afternoonMs = 0;
  if (record.lunchIn != null) {
    if (record.dayOut != null) {
      afternoonMs = Math.max(0, record.dayOut - record.lunchIn);
    } else if (nowMs != null) {
      afternoonMs = Math.max(0, nowMs - record.lunchIn);
    }
  }

  const morningMinutes = Math.floor(morningMs / 60000);
  const afternoonMinutes = Math.floor(afternoonMs / 60000);
  const lunchMinutes = Math.floor(lunchMs / 60000);
  const totalMinutes = morningMinutes + afternoonMinutes;

  // Mandatory 10:00 AM - 5:00 PM window & flexible hours calculation
  const mandatoryStartMs = buildTimestampForDate(record.date, settings.mandatoryStart);
  const mandatoryEndMs = buildTimestampForDate(record.date, settings.mandatoryEnd);

  let flexibleMinutes = 0;
  let coreWindowMet = false;

  if (mandatoryStartMs != null && mandatoryEndMs != null) {
    let flexMs = 0;
    if (record.morningIn != null) {
      const mEnd = record.lunchOut ?? nowMs ?? record.morningIn;
      if (mEnd > record.morningIn) {
        const insideCore = intervalOverlapMs(record.morningIn, mEnd, mandatoryStartMs, mandatoryEndMs);
        flexMs += Math.max(0, (mEnd - record.morningIn) - insideCore);
      }
    }
    if (record.lunchIn != null) {
      const aEnd = record.dayOut ?? nowMs ?? record.lunchIn;
      if (aEnd > record.lunchIn) {
        const insideCore = intervalOverlapMs(record.lunchIn, aEnd, mandatoryStartMs, mandatoryEndMs);
        flexMs += Math.max(0, (aEnd - record.lunchIn) - insideCore);
      }
    }
    flexibleMinutes = Math.floor(flexMs / 60000);

    if (record.morningIn != null && record.dayOut != null) {
      coreWindowMet = record.morningIn <= mandatoryStartMs && record.dayOut >= mandatoryEndMs;
    }
  }

  return {
    morningMinutes,
    afternoonMinutes,
    lunchMinutes,
    totalMinutes,
    isComplete,
    hasAnyPunch,
    completedPunchCount: count,
    flexibleMinutes,
    coreWindowMet,
  };
}

export function getNextExpectedPunch(record: AttendanceRecord | undefined): PunchField | null {
  if (!record) return 'morningIn';
  for (const field of PUNCH_SEQUENCE) {
    if (record[field] == null) return field;
  }
  return null;
}

export function validatePunchSequence(record: AttendanceRecord): string | null {
  const ordered: Array<{ field: PunchField; val: number | null }> = PUNCH_SEQUENCE.map((f) => ({
    field: f,
    val: record[f],
  }));

  // Ensure no later punch exists without earlier punch
  let seenNull = false;
  for (const item of ordered) {
    if (item.val == null) {
      seenNull = true;
    } else if (seenNull) {
      return `${PUNCH_LABELS[item.field]} cannot be recorded before earlier punches.`;
    }
  }

  // Ensure chronological order
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const curr = ordered[i];
    if (prev.val != null && curr.val != null && curr.val < prev.val) {
      return `${PUNCH_LABELS[curr.field]} cannot be earlier than ${PUNCH_LABELS[prev.field]}.`;
    }
  }

  return null;
}

export function getDayStatus(
  dateKey: string,
  todayKey: string,
  record: AttendanceRecord | undefined,
  settings: WorkSettings
): DayStatus {
  const classification = classifyDay(dateKey, settings);
  if (!classification.isWorkingDay) return 'holiday';

  const breakdown = calculateDailyBreakdown(record, settings);
  if (breakdown.isComplete) {
    return breakdown.totalMinutes >= settings.dailyTargetMinutes ? 'completed' : 'partial';
  }

  if (dateKey > todayKey) return 'future';

  if (dateKey === todayKey) {
    return breakdown.hasAnyPunch ? 'in_progress' : 'future';
  }

  // Past working day with 0 punches or incomplete punches -> missing (Red)
  return 'missing';
}

export function computeSmartMetrics(
  recordsByDate: Record<string, AttendanceRecord>,
  settings: WorkSettings,
  todayKey: string,
  nowMs: number
): SmartCalculatorMetrics {
  const cycleDays = generateCycleDays(settings);
  const workingCycleDays = cycleDays.filter((d) => d.isWorkingDay);
  const cycleDateSet = new Set(workingCycleDays.map((d) => d.date));

  let completedBeforeTodayMinutes = 0;
  let completedDaysCount = 0;
  let netCycleExtraMinutes = 0;
  let netCycleShortfallMinutes = 0;

  for (const day of workingCycleDays) {
    if (day.date === todayKey) continue;
    const rec = recordsByDate[day.date];
    const b = calculateDailyBreakdown(rec, settings);
    if (b.isComplete) {
      completedBeforeTodayMinutes += b.totalMinutes;
      completedDaysCount += 1;
      const diff = b.totalMinutes - settings.dailyTargetMinutes;
      if (diff >= 0) netCycleExtraMinutes += diff;
      else netCycleShortfallMinutes += Math.abs(diff);
    }
  }

  // Also include any completed extra working days logged outside generated cycle within the same month
  // if needed? No — keep cycle calculation exact to the active 11-working-day cycle (and count today).
  const todayRec = recordsByDate[todayKey];
  const todayBreakdown = calculateDailyBreakdown(todayRec, settings, nowMs);
  const todayWorkedMinutes = todayBreakdown.totalMinutes;
  const isTodayInCycle = cycleDateSet.has(todayKey);
  const isTodayFinished = todayBreakdown.isComplete;

  if (isTodayInCycle && isTodayFinished) {
    completedDaysCount += 1;
    const diff = todayWorkedMinutes - settings.dailyTargetMinutes;
    if (diff >= 0) netCycleExtraMinutes += diff;
    else netCycleShortfallMinutes += Math.abs(diff);
  }

  const totalCompletedMinutes = completedBeforeTodayMinutes + todayWorkedMinutes;
  const totalRequiredMinutes = Math.max(60, Math.round(settings.totalRequiredHours * 60));
  const remainingHoursMinutes = Math.max(0, totalRequiredMinutes - totalCompletedMinutes);
  const progressPercent = Math.min(
    100,
    Math.round((totalCompletedMinutes / totalRequiredMinutes) * 1000) / 10
  );

  // Determine current working day counter (e.g. Day 4 of 11)
  const todayCycleEntry = workingCycleDays.find((d) => d.date === todayKey);
  let currentWorkingDayNumber = todayCycleEntry?.workingDayNumber ?? 0;
  if (currentWorkingDayNumber === 0) {
    const pastOrPresent = workingCycleDays.filter((d) => d.date <= todayKey);
    currentWorkingDayNumber = pastOrPresent.length > 0
      ? pastOrPresent[pastOrPresent.length - 1].workingDayNumber || 1
      : 1;
  }

  // Remaining working days count:
  // Any working day in the cycle that hasn't been completed yet (not counting finished past days).
  const remainingCycleDaysExcludingToday = workingCycleDays.filter((d) => {
    if (d.date === todayKey) return false;
    const rec = recordsByDate[d.date];
    const b = calculateDailyBreakdown(rec, settings);
    return !b.isComplete && d.date >= todayKey;
  }).length;

  // Fallback if today is outside cycle or user missed earlier days: ensure count reflects (totalRequiredDays - completedDaysCount)
  const uncompletedByCount = Math.max(0, settings.totalRequiredDays - completedDaysCount);
  const remainingWorkingDaysIncludingToday =
    isTodayInCycle && !isTodayFinished
      ? Math.max(1, Math.min(uncompletedByCount, 1 + remainingCycleDaysExcludingToday))
      : uncompletedByCount;

  const remainingBeforeToday = Math.max(0, totalRequiredMinutes - completedBeforeTodayMinutes);
  const todayTargetMinutes =
    isTodayInCycle && !isTodayFinished && remainingWorkingDaysIncludingToday > 0
      ? Math.ceil(remainingBeforeToday / remainingWorkingDaysIncludingToday)
      : settings.dailyTargetMinutes;

  const remainingUpcomingDaysAfterToday = Math.max(
    0,
    isTodayInCycle && !isTodayFinished
      ? remainingWorkingDaysIncludingToday - 1
      : remainingWorkingDaysIncludingToday
  );

  // If today is finished, upcoming avg = remainingHoursMinutes / remainingUpcomingDaysAfterToday.
  // If today is in progress, show upcoming avg assuming today hits todayTargetMinutes (or current remaining if already exceeded!)
  const projectedRemainingAfterToday = isTodayFinished
    ? remainingHoursMinutes
    : Math.max(
        0,
        totalRequiredMinutes - (completedBeforeTodayMinutes + Math.max(todayWorkedMinutes, todayTargetMinutes))
      );

  const upcomingDailyAverageMinutes =
    remainingUpcomingDaysAfterToday > 0
      ? Math.ceil(projectedRemainingAfterToday / remainingUpcomingDaysAfterToday)
      : 0;

  const extraMinutesToday = Math.max(0, todayWorkedMinutes - todayTargetMinutes);

  // Predict Day Out timestamp if Morning In is punched and Day Out is not yet punched
  let predictedDayOutTimestamp: number | null = null;
  if (todayRec?.morningIn != null && todayRec.dayOut == null && todayTargetMinutes > 0) {
    const neededTotalMs = todayTargetMinutes * 60000;
    if (todayRec.lunchOut != null && todayRec.lunchIn != null) {
      const morningMs = Math.max(0, todayRec.lunchOut - todayRec.morningIn);
      const remainingAfterMorning = Math.max(0, neededTotalMs - morningMs);
      predictedDayOutTimestamp = todayRec.lunchIn + remainingAfterMorning;
    } else if (todayRec.lunchOut != null && todayRec.lunchIn == null) {
      // Currently on lunch: estimate using current elapsed or info lunch
      const morningMs = Math.max(0, todayRec.lunchOut - todayRec.morningIn);
      const currentLunchEnd = Math.max(nowMs, todayRec.lunchOut + settings.infoLunchMinutes * 60000);
      predictedDayOutTimestamp = currentLunchEnd + Math.max(0, neededTotalMs - morningMs);
    } else {
      // Before lunch: Morning In + informational lunch + todayTarget
      predictedDayOutTimestamp =
        todayRec.morningIn + settings.infoLunchMinutes * 60000 + neededTotalMs;
    }
  }

  return {
    completedBeforeTodayMinutes,
    todayWorkedMinutes,
    totalCompletedMinutes,
    remainingHoursMinutes,
    totalRequiredMinutes,
    progressPercent,
    completedDaysCount,
    currentWorkingDayNumber,
    remainingWorkingDaysIncludingToday,
    remainingUpcomingDaysAfterToday,
    todayTargetMinutes,
    upcomingDailyAverageMinutes,
    extraMinutesToday,
    netCycleExtraMinutes,
    netCycleShortfallMinutes,
    predictedDayOutTimestamp,
  };
}

export function buildAttendanceCSV(
  recordsByDate: Record<string, AttendanceRecord>,
  settings: WorkSettings
): string {
  const headers = [
    'Date',
    'Day',
    'Morning In',
    'Lunch Out',
    'Lunch In',
    'Day Out',
    'Morning Work (mins)',
    'Afternoon Work (mins)',
    'Lunch Break (mins)',
    'Total Work (mins)',
    'Total Work (HH:MM)',
    'Flexible Work (mins)',
    'Note',
  ];

  const dates = Object.keys(recordsByDate).sort();
  const rows = dates.map((dateKey) => {
    const rec = recordsByDate[dateKey];
    const d = parseDateKey(dateKey);
    const dayName = d ? d.toLocaleDateString('en-US', { weekday: 'short' }) : '';
    const b = calculateDailyBreakdown(rec, settings);
    const hh = Math.floor(b.totalMinutes / 60);
    const mm = b.totalMinutes % 60;
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

    return [
      dateKey,
      dayName,
      timestampToHHMM(rec.morningIn),
      timestampToHHMM(rec.lunchOut),
      timestampToHHMM(rec.lunchIn),
      timestampToHHMM(rec.dayOut),
      String(b.morningMinutes),
      String(b.afternoonMinutes),
      String(b.lunchMinutes),
      String(b.totalMinutes),
      `${pad2(hh)}:${pad2(mm)}`,
      String(b.flexibleMinutes),
      escapeCsv(rec.note || ''),
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export interface ReferenceLeaveOutcome {
  projectedTodayMinutes: number;
  balanceMinutes: number;
  projectedRemainingCycleMinutes: number;
  projectedUpcomingAvgMinutes: number;
}

export function calculateReferenceLeaveOutcome(params: {
  todayRecord: AttendanceRecord | undefined;
  todayKey: string;
  refMorningInHHMM: string;
  refLeaveHHMM: string;
  todayTargetMinutes: number;
  completedBeforeTodayMinutes: number;
  totalRequiredMinutes: number;
  remainingUpcomingDaysAfterToday: number;
  infoLunchMinutes: number;
}): ReferenceLeaveOutcome | null {
  const {
    todayRecord,
    todayKey,
    refMorningInHHMM,
    refLeaveHHMM,
    todayTargetMinutes,
    completedBeforeTodayMinutes,
    totalRequiredMinutes,
    remainingUpcomingDaysAfterToday,
    infoLunchMinutes,
  } = params;

  const effectiveMorningIn =
    todayRecord?.morningIn ?? buildTimestampForDate(todayKey, refMorningInHHMM);
  const leaveTs = buildTimestampForDate(todayKey, refLeaveHHMM);
  if (effectiveMorningIn == null || leaveTs == null) return null;

  let projectedTodayMinutes = 0;
  if (todayRecord?.morningIn != null && todayRecord.lunchOut != null && todayRecord.lunchIn != null) {
    const morningMs = Math.max(0, todayRecord.lunchOut - todayRecord.morningIn);
    const afternoonMs = Math.max(0, leaveTs - todayRecord.lunchIn);
    projectedTodayMinutes = Math.floor((morningMs + afternoonMs) / 60000);
  } else if (todayRecord?.morningIn != null && todayRecord.lunchOut != null && todayRecord.lunchIn == null) {
    const morningMs = Math.max(0, todayRecord.lunchOut - todayRecord.morningIn);
    const estLunchIn = todayRecord.lunchOut + infoLunchMinutes * 60000;
    const afternoonMs = Math.max(0, leaveTs - estLunchIn);
    projectedTodayMinutes = Math.floor((morningMs + afternoonMs) / 60000);
  } else {
    const grossMinutes = Math.floor(Math.max(0, leaveTs - effectiveMorningIn) / 60000);
    projectedTodayMinutes = Math.max(0, grossMinutes - infoLunchMinutes);
  }

  const balanceMinutes = projectedTodayMinutes - todayTargetMinutes;
  const projectedRemainingCycleMinutes = Math.max(
    0,
    totalRequiredMinutes - (completedBeforeTodayMinutes + projectedTodayMinutes)
  );
  const projectedUpcomingAvgMinutes =
    remainingUpcomingDaysAfterToday > 0
      ? Math.ceil(projectedRemainingCycleMinutes / remainingUpcomingDaysAfterToday)
      : 0;

  return {
    projectedTodayMinutes,
    balanceMinutes,
    projectedRemainingCycleMinutes,
    projectedUpcomingAvgMinutes,
  };
}
