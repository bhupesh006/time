import { describe, expect, it } from 'vitest';
import {
  buildAttendanceCSV,
  buildTimestampForDate,
  calculateDailyBreakdown,
  calculateReferenceLeaveOutcome,
  classifyDay,
  computeSmartMetrics,
  createDefaultSettings,
  generateCycleDays,
  getDayStatus,
  getNextExpectedPunch,
  validatePunchSequence,
} from './workTime';
import { AttendanceRecord } from '../types';

describe('WorkTime business logic', () => {
  const settings = {
    ...createDefaultSettings(new Date(2026, 11, 18)), // Dec 18, 2026
    cycleStartDate: '2026-12-14',
  };

  it('marks Sundays, 2nd Saturday, and 4th Saturday as holidays while 1st/3rd/5th Saturdays are working', () => {
    expect(classifyDay('2026-12-05', settings).isWorkingDay).toBe(true); // 1st Sat
    expect(classifyDay('2026-12-06', settings).isWorkingDay).toBe(false); // Sunday
    expect(classifyDay('2026-12-12', settings).isWorkingDay).toBe(false); // 2nd Sat
    expect(classifyDay('2026-12-12', settings).holidayReason).toBe('2nd Saturday');
    expect(classifyDay('2026-12-19', settings).isWorkingDay).toBe(true); // 3rd Sat
    expect(classifyDay('2026-12-26', settings).isWorkingDay).toBe(false); // 4th Sat
    expect(classifyDay('2026-12-26', settings).holidayReason).toBe('4th Saturday');
    expect(classifyDay('2026-10-31', settings).isWorkingDay).toBe(true); // 5th Sat
  });

  it('generates 11 working days excluding Sundays and 2nd/4th Saturdays', () => {
    const cycle = generateCycleDays(settings);
    const working = cycle.filter((d) => d.isWorkingDay);
    expect(working).toHaveLength(11);
    expect(working[0].date).toBe('2026-12-14');
    expect(working[5].date).toBe('2026-12-19'); // 3rd Sat working
    expect(working[10].date).toBe('2026-12-25');
  });

  it('calculates morning + afternoon sessions excluding lunch and counting flexible hours (prompt example)', () => {
    // 9:00 AM -> 1:00 PM (4h), 2:00 PM -> 7:44 PM (5h 44m) => Total 9h 44m (584 mins)
    const record: AttendanceRecord = {
      date: '2026-12-14',
      morningIn: buildTimestampForDate('2026-12-14', '09:00'),
      lunchOut: buildTimestampForDate('2026-12-14', '13:00'),
      lunchIn: buildTimestampForDate('2026-12-14', '14:00'),
      dayOut: buildTimestampForDate('2026-12-14', '19:44'),
    };
    const b = calculateDailyBreakdown(record, settings);
    expect(b.isComplete).toBe(true);
    expect(b.morningMinutes).toBe(240);
    expect(b.lunchMinutes).toBe(60);
    expect(b.afternoonMinutes).toBe(344);
    expect(b.totalMinutes).toBe(584); // 9h 44m
    // Flexible: 09:00-10:00 (60m) + 17:00-19:44 (164m) = 224m
    expect(b.flexibleMinutes).toBe(224);
    expect(b.coreWindowMet).toBe(true);
  });

  it('enforces biometric punch sequence and prevents negative durations', () => {
    const partial: AttendanceRecord = {
      date: '2026-12-18',
      morningIn: buildTimestampForDate('2026-12-18', '09:30'),
      lunchOut: null,
      lunchIn: null,
      dayOut: null,
    };
    expect(getNextExpectedPunch(partial)).toBe('lunchOut');

    const outOfOrder: AttendanceRecord = {
      date: '2026-12-18',
      morningIn: buildTimestampForDate('2026-12-18', '10:00'),
      lunchOut: buildTimestampForDate('2026-12-18', '09:30'),
      lunchIn: null,
      dayOut: null,
    };
    expect(validatePunchSequence(outOfOrder)).not.toBeNull();
    expect(calculateDailyBreakdown(outOfOrder, settings).totalMinutes).toBe(0);
  });

  it('dynamically rebalances remaining daily hours when extra hours are worked', () => {
    // Day 1 worked 9h 44m (584m = +60m over 8h44m). Remaining 10 days need (5760 - 584)/10 = 517.6m -> 518m (8h 38m)
    const records: Record<string, AttendanceRecord> = {
      '2026-12-14': {
        date: '2026-12-14',
        morningIn: buildTimestampForDate('2026-12-14', '09:00'),
        lunchOut: buildTimestampForDate('2026-12-14', '13:00'),
        lunchIn: buildTimestampForDate('2026-12-14', '14:00'),
        dayOut: buildTimestampForDate('2026-12-14', '19:44'),
      },
    };
    const nowMs = buildTimestampForDate('2026-12-15', '09:00')!;
    const metrics = computeSmartMetrics(records, settings, '2026-12-15', nowMs);

    expect(metrics.totalCompletedMinutes).toBe(584);
    expect(metrics.remainingHoursMinutes).toBe(5760 - 584);
    expect(metrics.completedDaysCount).toBe(1);
    expect(metrics.remainingWorkingDaysIncludingToday).toBe(10);
    expect(metrics.todayTargetMinutes).toBe(518); // 8h 38m
  });

  it('classifies calendar day statuses accurately', () => {
    const records: Record<string, AttendanceRecord> = {
      '2026-12-14': {
        date: '2026-12-14',
        morningIn: buildTimestampForDate('2026-12-14', '09:00'),
        lunchOut: buildTimestampForDate('2026-12-14', '13:00'),
        lunchIn: buildTimestampForDate('2026-12-14', '14:00'),
        dayOut: buildTimestampForDate('2026-12-14', '19:00'), // 9h > 8h44m
      },
      '2026-12-15': {
        date: '2026-12-15',
        morningIn: buildTimestampForDate('2026-12-15', '10:00'),
        lunchOut: buildTimestampForDate('2026-12-15', '13:00'),
        lunchIn: buildTimestampForDate('2026-12-15', '14:00'),
        dayOut: buildTimestampForDate('2026-12-15', '17:30'), // 6h30m < 8h44m
      },
      '2026-12-16': {
        date: '2026-12-16',
        morningIn: buildTimestampForDate('2026-12-16', '09:30'),
        lunchOut: null,
        lunchIn: null,
        dayOut: null,
      },
    };

    expect(getDayStatus('2026-12-14', '2026-12-18', records['2026-12-14'], settings)).toBe('completed');
    expect(getDayStatus('2026-12-15', '2026-12-18', records['2026-12-15'], settings)).toBe('partial');
    expect(getDayStatus('2026-12-16', '2026-12-18', records['2026-12-16'], settings)).toBe('missing'); // incomplete past
    expect(getDayStatus('2026-12-17', '2026-12-18', undefined, settings)).toBe('missing'); // missing past
    expect(getDayStatus('2026-12-20', '2026-12-18', undefined, settings)).toBe('holiday'); // Sunday
    expect(getDayStatus('2026-12-21', '2026-12-18', undefined, settings)).toBe('future');
  });

  it('builds CSV export with calculated durations', () => {
    const csv = buildAttendanceCSV(
      {
        '2026-12-14': {
          date: '2026-12-14',
          morningIn: buildTimestampForDate('2026-12-14', '09:00'),
          lunchOut: buildTimestampForDate('2026-12-14', '13:00'),
          lunchIn: buildTimestampForDate('2026-12-14', '14:00'),
          dayOut: buildTimestampForDate('2026-12-14', '19:44'),
          note: 'Release day',
        },
      },
      settings
    );
    expect(csv).toContain('2026-12-14,Mon,09:00,13:00,14:00,19:44,240,344,60,584,09:44,224,"Release day"');
  });

  it('computes positive and negative balance hours for reference leave timing', () => {
    const todayRec: AttendanceRecord = {
      date: '2026-12-18',
      morningIn: buildTimestampForDate('2026-12-18', '09:30'),
      lunchOut: buildTimestampForDate('2026-12-18', '13:00'), // 3h 30m (210m)
      lunchIn: buildTimestampForDate('2026-12-18', '14:00'),
      dayOut: null,
    };

    // Leave early at 18:00 -> afternoon 4h (240m) -> total 450m vs 524m target = -74m (-1h 14m)
    const early = calculateReferenceLeaveOutcome({
      todayRecord: todayRec,
      todayKey: '2026-12-18',
      refMorningInHHMM: '09:30',
      refLeaveHHMM: '18:00',
      todayTargetMinutes: 524,
      completedBeforeTodayMinutes: 0,
      totalRequiredMinutes: 5760,
      remainingUpcomingDaysAfterToday: 10,
      infoLunchMinutes: 60,
    });
    expect(early?.projectedTodayMinutes).toBe(450);
    expect(early?.balanceMinutes).toBe(-74);

    // Leave late at 19:44 -> afternoon 5h 44m (344m) -> total 554m vs 524m target = +30m
    const late = calculateReferenceLeaveOutcome({
      todayRecord: todayRec,
      todayKey: '2026-12-18',
      refMorningInHHMM: '09:30',
      refLeaveHHMM: '19:44',
      todayTargetMinutes: 524,
      completedBeforeTodayMinutes: 0,
      totalRequiredMinutes: 5760,
      remainingUpcomingDaysAfterToday: 10,
      infoLunchMinutes: 60,
    });
    expect(late?.projectedTodayMinutes).toBe(554);
    expect(late?.balanceMinutes).toBe(30);
  });
});
