/**
 * Local calendar-date helpers for attendance records.
 *
 * Date-only strings like "2026-12-31" must be treated as the store's local
 * calendar day. `new Date('YYYY-MM-DD')` parses as UTC midnight, which is the
 * previous evening in US Central time and can shift the displayed/logged day.
 * `toISOString()` has the same problem after about 6 PM Central.
 */

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Format a Date as local YYYY-MM-DD (never UTC / toISOString). */
export function formatLocalDate(date = new Date()) {
  const d = date instanceof Date ? date : parseLocalDate(date);
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Today's local calendar date as YYYY-MM-DD. */
export function todayLocalDate(now = new Date()) {
  return formatLocalDate(now);
}

/**
 * Parse a date-only YYYY-MM-DD string as local midnight.
 * Other values fall back to the Date constructor.
 */
export function parseLocalDate(value) {
  if (!value && value !== 0) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const str = String(value).trim();
  const m = DATE_ONLY.exec(str);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
      return null;
    }
    return d;
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Whole local calendar days from `from` to `to` (positive if `to` is later). */
export function localDaysBetween(from, to) {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

/** True when the date-only string is after today's local calendar day. */
export function isFutureLocalDate(dateStr, now = new Date()) {
  const d = parseLocalDate(dateStr);
  if (!d) return false;
  return localDaysBetween(now, d) > 0;
}

/** Local YYYY-MM for "this month" filters. */
export function currentLocalMonth(now = new Date()) {
  return formatLocalDate(now).slice(0, 7);
}

/** True when a YYYY-MM-DD date falls in the given month (1-12) and year. */
export function dateMatchesMonthYear(dateStr, monthIndex1to12, year) {
  const d = parseLocalDate(dateStr);
  if (!d) return false;
  return d.getMonth() + 1 === Number(monthIndex1to12) && d.getFullYear() === Number(year);
}

/**
 * Add calendar months on the local calendar. Month-end dates clamp
 * (Jan 31 + 1 month → Feb 28/29) so a 6-month attendance clock stays
 * on a real local day.
 */
export function addCalendarMonths(value, months) {
  const d = parseLocalDate(value);
  if (!d) return null;
  const year = d.getFullYear();
  const month = d.getMonth();
  const day = d.getDate();
  const target = new Date(year, month + Number(months), 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, lastDay));
  return target;
}

/**
 * True when `later` is strictly after `from` plus `months` calendar months.
 * The anniversary date itself is still inside the period.
 */
export function isAfterCalendarMonths(from, later, months = 6) {
  const expiry = addCalendarMonths(from, months);
  const end = parseLocalDate(later);
  if (!expiry || !end) return false;
  return localDaysBetween(expiry, end) > 0;
}
