import { describe, expect, it } from 'vitest';
import { mergeRecordsForSync } from './supabaseSync';
import { AttendanceRecord } from '../types';

describe('mergeRecordsForSync', () => {
  it('merges local-only, remote-only, and conflicting records using updatedAt and punch completeness', () => {
    const local: Record<string, AttendanceRecord> = {
      '2026-12-14': {
        date: '2026-12-14',
        morningIn: 1000,
        lunchOut: 2000,
        lunchIn: null,
        dayOut: null,
        updatedAt: 5000,
      },
      '2026-12-15': {
        date: '2026-12-15',
        morningIn: 1000,
        lunchOut: 2000,
        lunchIn: 3000,
        dayOut: 4000,
        updatedAt: 9000, // newer than remote
      },
    };

    const remote: Record<string, AttendanceRecord> = {
      '2026-12-15': {
        date: '2026-12-15',
        morningIn: 1000,
        lunchOut: 2000,
        lunchIn: null,
        dayOut: null,
        updatedAt: 6000,
      },
      '2026-12-16': {
        date: '2026-12-16',
        morningIn: 1000,
        lunchOut: 2000,
        lunchIn: 3000,
        dayOut: 4000,
        updatedAt: 7000,
      },
    };

    const { merged, toPush } = mergeRecordsForSync(local, remote);
    expect(Object.keys(merged).sort()).toEqual(['2026-12-14', '2026-12-15', '2026-12-16']);
    expect(merged['2026-12-15'].dayOut).toBe(4000);
    expect(merged['2026-12-16'].dayOut).toBe(4000);
    expect(toPush.map((r) => r.date).sort()).toEqual(['2026-12-14', '2026-12-15']);
  });
});
