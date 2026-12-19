import { describe, expect, test } from 'vitest';

import { dayOf, daysOf, formatDate, formatMonth, monthOf, startOf, today } from '@/lib/dates';

describe('days', () => {
  test('today is the day on the local calendar', () => {
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(today(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });

  test('a time from the API falls on its day in UTC, the day formatDate shows', () => {
    expect(dayOf('2026-12-01T23:30:00Z')).toBe('2026-12-01');
    expect(dayOf('2026-12-02T00:30:00+02:00')).toBe('2026-12-01');
    expect(formatDate('2026-12-01T23:30:00Z', 'en-US')).toBe('Dec 1, 2026');
  });

  test('a day is sent as its start in UTC, and comes back as the same day', () => {
    expect(startOf('2026-12-01')).toBe('2026-12-01T00:00:00Z');
    expect(dayOf(startOf('2026-12-01'))).toBe('2026-12-01');
  });
});

describe('months', () => {
  test('the month of a moment is its month in UTC, as the summaries count months', () => {
    expect(monthOf(new Date('2026-12-31T23:30:00Z'))).toBe('2026-12');
    expect(monthOf(new Date('2027-01-01T00:30:00+02:00'))).toBe('2026-12');
  });

  test('the days of a month, leap years too', () => {
    expect(daysOf('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(daysOf('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(daysOf('2026-04')).toEqual({ from: '2026-04-01', to: '2026-04-30' });
  });

  test('a month written out', () => {
    expect(formatMonth('2026-12', 'short', 'en-US')).toBe('Dec');
    expect(formatMonth('2026-01', 'long', 'en-US')).toBe('January 2026');
  });
});
