import { describe, it, expect } from 'vitest';
import {
  parseLocalDate,
  formatLocalDate,
  todayLocalDate,
  localDaysBetween,
  isFutureLocalDate,
  dateMatchesMonthYear,
} from './localDate.js';

describe('local date parsing', () => {
  it('parses YYYY-MM-DD as the local calendar day, not UTC midnight', () => {
    const d = parseLocalDate('2026-12-31');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(31);
    expect(d.getHours()).toBe(0);
  });

  it('keeps a 7 PM Central log on the same local day', () => {
    // Run under TZ=America/Chicago. 7:00 PM Central on Dec 31 is already Jan 1 UTC.
    const eveningCentral = new Date('2026-12-31T19:00:00-06:00');
    expect(eveningCentral.toISOString().slice(0, 10)).toBe('2027-01-01');
    expect(formatLocalDate(eveningCentral)).toBe('2026-12-31');
    expect(todayLocalDate(eveningCentral)).toBe('2026-12-31');
  });

  it('does not treat new Date(YYYY-MM-DD) as the source of truth', () => {
    const utcParsed = new Date('2026-07-04');
    const localParsed = parseLocalDate('2026-07-04');
    expect(formatLocalDate(localParsed)).toBe('2026-07-04');
    // UTC parse can land on the previous local evening in US timezones.
    if (utcParsed.getTimezoneOffset() > 0) {
      expect(utcParsed.getDate()).not.toBe(localParsed.getDate());
    }
  });

  it('counts whole local days between date-only strings', () => {
    expect(localDaysBetween('2026-10-02', '2026-12-31')).toBe(90);
    expect(localDaysBetween('2026-12-31', '2026-12-31')).toBe(0);
  });

  it('flags future local dates and matches month AND year', () => {
    const now = parseLocalDate('2026-12-31');
    expect(isFutureLocalDate('2027-01-01', now)).toBe(true);
    expect(isFutureLocalDate('2026-12-31', now)).toBe(false);
    expect(dateMatchesMonthYear('2026-03-15', 3, 2026)).toBe(true);
    expect(dateMatchesMonthYear('2025-03-15', 3, 2026)).toBe(false);
  });
});

describe('calendar month math', () => {
  it('adds months on the local calendar and clamps month-end', async () => {
    const { addCalendarMonths, isAfterCalendarMonths, formatLocalDate } = await import('./localDate.js');
    expect(formatLocalDate(addCalendarMonths('2026-07-15', 6))).toBe('2027-01-15');
    expect(formatLocalDate(addCalendarMonths('2026-08-31', 6))).toBe('2027-02-28');
    expect(isAfterCalendarMonths('2026-07-01', '2027-01-01', 6)).toBe(false);
    expect(isAfterCalendarMonths('2026-07-01', '2027-01-02', 6)).toBe(true);
  });
});
