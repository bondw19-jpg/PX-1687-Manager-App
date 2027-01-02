/**
 * Shared PX attendance standing for Store #1687.
 *
 * Bond's Hub rule (2027-01-01): keep points, matched to the official
 * Panda Attendance Policy. 1 point = 1 occurrence.
 *
 * Standing is computed in memory from existing call-in records.
 * Stored `points` on old documents are ignored. Nothing is rewritten.
 *
 * Regional "next level" language: a later tardy, absence, or NCNS moves
 * the associate to the next disciplinary level. NCNS and walk-off floors
 * can jump standing higher than the raw count. After a floor is applied,
 * each later occurrence still adds +1 on top of the current standing,
 * capped at 5 / Discharge.
 */

import {
  parseLocalDate,
  localDaysBetween,
  todayLocalDate,
  addCalendarMonths,
  isAfterCalendarMonths,
  formatLocalDate,
} from './localDate.js';

export const ATTENDANCE_RESET_MONTHS = 6;
/** @deprecated Rolling 180-day expiry is no longer used. Kept for older imports. */
export const ATTENDANCE_WINDOW_DAYS = 180;
export const RECOVERY_HALF_DAYS = 60;
export const RECOVERY_FULL_DAYS = 120;
export const RECOVERY_HALF_POINTS = 0;
export const RECOVERY_FULL_POINTS = 0;

export const MAX_STANDING = 5;
export const WALKOFF_FLOOR = 4;
export const NCNS_FLOORS = { 1: 3, 2: 4, 3: 5 };

export const OCCURRENCE = {
  TARDY: 'tardy',
  ABSENCE: 'absence',
  NCNS: 'ncns',
  WALKOFF: 'walkoff',
  EXCUSED: 'excused',
};

/**
 * Legacy stored point maps are kept only so old screens that still read
 * SUBTYPE_POINTS do not crash. Standing no longer uses these values.
 */
export const LEGACY_POINTS_BY_TYPE = {
  'No-Show': 1,
  Unexcused: 1,
  'Late/Tardy': 1,
  Excused: 0,
};

export const SUBTYPE_POINTS = {
  tardy: 1,
  tardy_minor: 1,
  tardy_moderate: 1,
  tardy_severe: 1,
  tardy_over_two_hours: 1,
  early_partial: 0,
  early_departure_notice: 0,
  early_approved: 0,
  early_walkout: 1,
  absence_called_in: 1,
  absence_excused: 1,
  absence_unexcused: 1,
  absence_noshow: 1,
  absence_ncns: 1,
  protected_fmla: 0,
  protected_jury: 0,
  protected_military: 0,
  protected_bereavement: 0,
  protected_psl: 0,
  protected_pto: 0,
  protected_shift_swap: 0,
  protected_ada: 0,
  protected_workers_comp: 0,
  protected_illness_policy: 0,
  protected_healthcode: 0,
  protected_other: 0,
  emergency_medical: 0,
  emergency_accident: 0,
  emergency_family: 0,
  emergency_discretion: 0,
};

export const SUBTYPE_DISPLAY_LABELS = {
  tardy: 'Tardy (6 min–2 hours late)',
  tardy_minor: 'Tardy (legacy minor, 6–30 min)',
  tardy_moderate: 'Tardy (legacy moderate, 31–60 min)',
  tardy_severe: 'Tardy (legacy severe, 60+ min)',
  tardy_over_two_hours: 'More than 2 hours late (absence)',
  early_partial: 'Left early - manager approved (0)',
  early_departure_notice: 'Left early - manager approved (0)',
  early_approved: 'Left early - manager approved (0)',
  early_walkout: 'Left early / walked out (without approval)',
  absence_called_in: 'Called-in unexcused absence',
  absence_excused: 'Called-in absence',
  absence_unexcused: 'Unexcused absence',
  absence_noshow: 'No call, no show',
  absence_ncns: 'No call, no show',
  protected_fmla: 'FMLA / Medical Leave',
  protected_jury: 'Jury Duty / Civic Duty',
  protected_military: 'Military Service',
  protected_bereavement: 'Bereavement Leave',
  protected_psl: 'Paid sick and safe time (PSL)',
  protected_pto: 'Approved PTO / vacation',
  protected_shift_swap: 'Approved shift swap',
  protected_ada: 'ADA / accommodation leave',
  protected_workers_comp: 'Workers’ comp injury',
  protected_illness_policy: 'Illness Policy send-home',
  protected_healthcode: 'Health Code Related',
  protected_other: 'Other Protected (manager approved)',
  emergency_medical: 'Medical Emergency (w/ records)',
  emergency_accident: 'Accident / Police Report',
  emergency_family: 'Family Emergency (documented)',
  emergency_discretion: 'Manager Discretion Waiver',
};

export const CALLED_IN_ABSENCE_LABEL = 'Called-in absence';
export const TARDY_GRACE_NOTE = 'Late 5 minutes or less is not logged. Tardy is 6 minutes up to 2 hours, based on clock-in.';
export const EMERGENCY_DOC_HINT = 'Describe the documentation (doctor note, police report, etc.)';
export const PROTECTED_ZERO_POINT_LINE =
  'Excused (0 points, not an occurrence): pre-approved PTO, approved shift swaps, paid sick & safe time, protected leave (FMLA, jury, military, ADA accommodation), workers’ comp.';
export const POINTS_EXPIRE_LINE =
  'All points reset to 0 only after 6 calendar months with no new occurrence. Each new occurrence restarts the 6-month clock.';
export const WORKDAY_REMINDER = 'Also record this occurrence in Workday.';
export const EXCUSED_NO_LOG_NOTE =
  'Excused time does not need to be logged. If you note it here, it stays at 0 points and does not count as an occurrence. Do not record authorized absences in Workday.';
export const ASSOCIATES_ONLY_NOTE =
  'Attendance points apply to associates only. Managers, shift leads, and PIC-level staff are excluded.';
export const JOB_ABANDONMENT_FLAG = 'Possible job abandonment';

export const DISCIPLINE_LEVELS = [
  { min: 0, max: 0, label: 'Good Standing', color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-200', emoji: '✅', action: 'No action required' },
  { min: 1, max: 1, label: 'Coaching', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', emoji: '💬', action: 'Coaching conversation' },
  { min: 2, max: 2, label: 'Verbal Warning', color: 'text-sky-700', bg: 'bg-sky-50', border: 'border-sky-200', emoji: '🗣️', action: 'Issue Verbal Warning' },
  { min: 3, max: 3, label: 'Written Warning', color: 'text-yellow-700', bg: 'bg-yellow-50', border: 'border-yellow-200', emoji: '📋', action: 'Issue Written Warning' },
  { min: 4, max: 4, label: 'Final Warning', color: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-200', emoji: '⚠️', action: 'Issue Final Warning' },
  { min: 5, max: Infinity, label: 'Discharge', color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', emoji: '🔴', action: 'Discharge per attendance policy' },
];

/** Written Warning and above. */
export const AT_RISK_POINTS = 3;
/** Coaching starts at 1 point. */
export const COACHING_POINTS = 1;

const TARDY_SUBTYPES = new Set(['tardy', 'tardy_minor', 'tardy_moderate', 'tardy_severe']);
const NCNS_SUBTYPES = new Set(['absence_noshow', 'absence_ncns']);
const WALKOFF_SUBTYPES = new Set(['early_walkout']);
const ABSENCE_SUBTYPES = new Set([
  'absence_called_in',
  'absence_excused',
  'absence_unexcused',
  'tardy_over_two_hours',
]);
const APPROVED_EARLY_SUBTYPES = new Set([
  'early_partial',
  'early_departure_notice',
  'early_approved',
]);
const EXCUSED_SUBTYPES = new Set([
  'early_approved',
  'early_partial',
  'early_departure_notice',
  'protected_fmla',
  'protected_jury',
  'protected_military',
  'protected_bereavement',
  'protected_psl',
  'protected_pto',
  'protected_shift_swap',
  'protected_ada',
  'protected_workers_comp',
  'protected_illness_policy',
  'protected_healthcode',
  'protected_other',
  'emergency_medical',
  'emergency_accident',
  'emergency_family',
  'emergency_discretion',
]);

const MANAGER_POSITION_RE =
  /\b(manager|shift[\s_-]*lead|pic|person[\s_-]*in[\s_-]*charge|general[\s_-]*manager|assistant[\s_-]*manager|\bgm\b|\bam\b|chef|team[\s_-]*leader|\btl\b)\b/i;

/**
 * Classify a call-in under the new occurrence rules.
 * Stored points on the document are ignored.
 *
 * Bond 2027-01-02:
 *   - early departure WITH notice / manager approved → 0
 *   - emergency with documentation → 0
 *   - bereavement → 0
 *   - Illness Policy send-home → 0
 */
export function classifyCallIn(callIn) {
  if (!callIn) {
    return { kind: OCCURRENCE.EXCUSED, points: 0, countsAsOccurrence: false, ncns: false, walkoff: false, excused: true };
  }

  // Manager-approved early departure wins over a stored occurrenceType from
  // the first Hub draft, so old with-notice records stay at 0 in memory.
  if (APPROVED_EARLY_SUBTYPES.has(callIn.subtypeId || '')) {
    return { kind: OCCURRENCE.EXCUSED, points: 0, countsAsOccurrence: false, ncns: false, walkoff: false, excused: true };
  }

  const storedKind = String(callIn.occurrenceType || '').toLowerCase();
  if (Object.values(OCCURRENCE).includes(storedKind)) {
    if (storedKind === OCCURRENCE.EXCUSED) {
      return { kind: storedKind, points: 0, countsAsOccurrence: false, ncns: false, walkoff: false, excused: true };
    }
    return {
      kind: storedKind,
      points: 1,
      countsAsOccurrence: true,
      ncns: storedKind === OCCURRENCE.NCNS,
      walkoff: storedKind === OCCURRENCE.WALKOFF,
      excused: false,
    };
  }

  const subtype = callIn.subtypeId || '';
  const category = callIn.categoryId || '';
  const type = callIn.type || '';

  if (EXCUSED_SUBTYPES.has(subtype) || category === 'protected' || category === 'emergency') {
    return { kind: OCCURRENCE.EXCUSED, points: 0, countsAsOccurrence: false, ncns: false, walkoff: false, excused: true };
  }
  if (NCNS_SUBTYPES.has(subtype) || type === 'No-Show') {
    return { kind: OCCURRENCE.NCNS, points: 1, countsAsOccurrence: true, ncns: true, walkoff: false, excused: false };
  }
  if (WALKOFF_SUBTYPES.has(subtype)) {
    return { kind: OCCURRENCE.WALKOFF, points: 1, countsAsOccurrence: true, ncns: false, walkoff: true, excused: false };
  }
  if (TARDY_SUBTYPES.has(subtype) || category === 'tardiness' || type === 'Late/Tardy') {
    return { kind: OCCURRENCE.TARDY, points: 1, countsAsOccurrence: true, ncns: false, walkoff: false, excused: false };
  }
  if (ABSENCE_SUBTYPES.has(subtype) || category === 'absence' || category === 'early_departure' || type === 'Unexcused') {
    return { kind: OCCURRENCE.ABSENCE, points: 1, countsAsOccurrence: true, ncns: false, walkoff: false, excused: false };
  }
  if (type === 'Excused') {
    return { kind: OCCURRENCE.EXCUSED, points: 0, countsAsOccurrence: false, ncns: false, walkoff: false, excused: true };
  }

  return { kind: OCCURRENCE.ABSENCE, points: 1, countsAsOccurrence: true, ncns: false, walkoff: false, excused: false };
}

/**
 * Occurrence points for one record: 1 or 0.
 * Stored `points` on old docs are no longer used.
 */
export function getCallInPoints(callIn) {
  return classifyCallIn(callIn).points;
}

export function isCalledInAbsence(callIn) {
  if (!callIn) return false;
  if (callIn.subtypeId === 'absence_excused' || callIn.subtypeId === 'absence_called_in') return true;
  if (callIn.categoryId === 'absence' && callIn.type === 'Excused') return true;
  return false;
}

export function isEmergencyZeroPoint(callIn) {
  if (!callIn) return false;
  if (callIn.categoryId === 'emergency') return true;
  return typeof callIn.subtypeId === 'string' && callIn.subtypeId.startsWith('emergency_');
}

export function emergencyDocumentationText(form) {
  if (!form) return '';
  return String(form.documentation || form.reason || '').trim();
}

export function isEmergencyDocumentationMissing(form) {
  return isEmergencyZeroPoint(form) && !emergencyDocumentationText(form);
}

export function getCallInDisplayLabel(callIn) {
  if (!callIn) return '';
  if (callIn.subtypeId && SUBTYPE_DISPLAY_LABELS[callIn.subtypeId]) {
    return SUBTYPE_DISPLAY_LABELS[callIn.subtypeId];
  }
  if (isCalledInAbsence(callIn)) return CALLED_IN_ABSENCE_LABEL;
  return callIn.type || '';
}

export function getDisciplineLevel(pts) {
  const n = Math.max(0, Math.min(MAX_STANDING, Math.floor(Number(pts) || 0)));
  return DISCIPLINE_LEVELS.find(d => n >= d.min && n <= d.max) || DISCIPLINE_LEVELS[0];
}

export function pointsColor(pts) {
  const d = getDisciplineLevel(pts);
  return `${d.color} ${d.bg} ${d.border}`;
}

export function pointsEmoji(pts) {
  return getDisciplineLevel(pts).emoji;
}

export function isAtRiskStanding(pts) {
  return Number(pts) >= AT_RISK_POINTS;
}

export function isCoachingStanding(pts) {
  const n = Number(pts) || 0;
  return n >= COACHING_POINTS && n < AT_RISK_POINTS;
}

export function isAttendancePointsSubject(associate) {
  if (!associate) return false;
  const position = String(associate.position || '').trim();
  if (position && MANAGER_POSITION_RE.test(position)) return false;
  const role = String(associate.role || associate.storeRole || '').trim().toLowerCase();
  if (role && /(admin|manager|shift[\s_-]*lead)/.test(role)) return false;
  return true;
}

/** Inactive, terminated, deleted, or manager/PIC staff drop out of alerts. */
export function isAttendanceAlertEligible(associate) {
  if (!associate) return false;
  if (associate.deleted) return false;
  if (associate.status === 'inactive') return false;
  if (associate.cleanStatus === 'terminated') return false;
  if (!isAttendancePointsSubject(associate)) return false;
  return true;
}

function asOfDate(asOf) {
  if (!asOf) return parseLocalDate(todayLocalDate());
  return parseLocalDate(asOf) || new Date();
}

function recordTime(callIn) {
  const created = callIn?.createdAt ? Date.parse(callIn.createdAt) : 0;
  return Number.isFinite(created) ? created : 0;
}

function sortRecords(a, b) {
  const da = parseLocalDate(a.date);
  const db = parseLocalDate(b.date);
  const dayDiff = (da?.getTime() || 0) - (db?.getTime() || 0);
  if (dayDiff !== 0) return dayDiff;
  return recordTime(a) - recordTime(b);
}

function associateRecords(callIns, associateId, asOf) {
  const asOfD = asOfDate(asOf);
  return (callIns || [])
    .filter(c => {
      if (!c || c.deleted || c.associateId !== associateId) return false;
      const incident = parseLocalDate(c.date);
      if (!incident) return false;
      return localDaysBetween(incident, asOfD) >= 0;
    })
    .sort(sortRecords);
}

function countingOccurrences(records) {
  return records.filter(c => classifyCallIn(c).countsAsOccurrence);
}

/**
 * Counting occurrences that still sit inside the current 6-month clock.
 * A gap of more than 6 calendar months starts a new streak. After the
 * latest occurrence, the whole standing resets once asOf is past that
 * 6-month anniversary.
 */
export function getActiveOccurrences(callIns, associateId, asOf) {
  const counting = countingOccurrences(associateRecords(callIns, associateId, asOf));
  let streak = [];
  for (const occ of counting) {
    if (streak.length > 0) {
      const last = streak[streak.length - 1];
      if (isAfterCalendarMonths(last.date, occ.date, ATTENDANCE_RESET_MONTHS)) {
        streak = [];
      }
    }
    streak.push(occ);
  }
  if (streak.length === 0) return [];
  const last = streak[streak.length - 1];
  if (isAfterCalendarMonths(last.date, asOfDate(asOf), ATTENDANCE_RESET_MONTHS)) return [];
  return streak;
}

/** All records (including excused notes) from the start of the active streak. */
export function getWindowCallIns(callIns, associateId, asOf) {
  const active = getActiveOccurrences(callIns, associateId, asOf);
  if (active.length === 0) return [];
  const start = parseLocalDate(active[0].date);
  return associateRecords(callIns, associateId, asOf).filter(c => {
    const d = parseLocalDate(c.date);
    return d && localDaysBetween(start, d) >= 0;
  });
}

export function getOccurrenceCount(callIns, associateId, asOf) {
  return getActiveOccurrences(callIns, associateId, asOf).length;
}

/** Raw occurrence count in the active period (each counting record = 1). */
export function getRawWindowPoints(callIns, associateId, asOf) {
  return getOccurrenceCount(callIns, associateId, asOf);
}

function ncnsFloor(ncnsCount) {
  if (ncnsCount <= 0) return 0;
  if (ncnsCount === 1) return NCNS_FLOORS[1];
  if (ncnsCount === 2) return NCNS_FLOORS[2];
  return NCNS_FLOORS[3];
}

/**
 * Walk the active occurrences in date order.
 * standing = max(previous standing + 1, NCNS floor, walk-off floor), cap 5.
 */
export function computeStandingFromOccurrences(occurrences) {
  let standing = 0;
  let ncnsCount = 0;
  let walkoff = false;
  for (const occ of occurrences || []) {
    const c = classifyCallIn(occ);
    if (!c.countsAsOccurrence) continue;
    if (c.ncns) {
      ncnsCount += 1;
      standing = Math.max(standing + 1, ncnsFloor(ncnsCount));
    } else if (c.walkoff) {
      walkoff = true;
      standing = Math.max(standing + 1, WALKOFF_FLOOR);
    } else {
      standing = standing + 1;
    }
    standing = Math.min(MAX_STANDING, standing);
  }
  return { standing, ncnsCount, walkoff };
}

export function getRecoveryForCleanDays() {
  return 0;
}

/**
 * Current standing (0–5). This is the number every screen should use.
 */
export function getEffectivePoints(callIns, associateId, asOf) {
  const active = getActiveOccurrences(callIns, associateId, asOf);
  return computeStandingFromOccurrences(active).standing;
}

export function getResetDate(callIns, associateId, asOf) {
  const active = getActiveOccurrences(callIns, associateId, asOf);
  if (active.length === 0) return null;
  const last = active[active.length - 1];
  const anniversary = addCalendarMonths(last.date, ATTENDANCE_RESET_MONTHS);
  if (!anniversary) return null;
  const reset = new Date(anniversary.getFullYear(), anniversary.getMonth(), anniversary.getDate() + 1);
  return formatLocalDate(reset);
}

export function hasPossibleJobAbandonment(callIns, associateId, asOf) {
  const dates = [...new Set(
    getActiveOccurrences(callIns, associateId, asOf)
      .filter(c => classifyCallIn(c).ncns)
      .map(c => c.date)
      .filter(Boolean)
  )].sort();
  for (let i = 0; i <= dates.length - 3; i++) {
    const d0 = parseLocalDate(dates[i]);
    const d1 = parseLocalDate(dates[i + 1]);
    const d2 = parseLocalDate(dates[i + 2]);
    if (!d0 || !d1 || !d2) continue;
    if (localDaysBetween(d0, d1) === 1 && localDaysBetween(d1, d2) === 1) return true;
  }
  return false;
}

export function getCleanStreak(callIns, associateId, asOf) {
  const active = getActiveOccurrences(callIns, associateId, asOf);
  if (active.length === 0) {
    return { days: 0, recovery: 0, label: 'No active occurrences — standing is 0', resetDate: null };
  }
  const lastDate = parseLocalDate(active[active.length - 1].date);
  const days = lastDate ? localDaysBetween(lastDate, asOfDate(asOf)) : 0;
  const resetDate = getResetDate(callIns, associateId, asOf);
  const label = days === 0
    ? `Occurrence today — 6-month clock restarted${resetDate ? ` · resets ${resetDate} if no new occurrence` : ''}`
    : `${days}-day clean streak · all points reset ${resetDate || 'after 6 months'} if no new occurrence`;
  return { days, recovery: 0, label, resetDate };
}

export function getAssociateStanding(callIns, associateId, asOf) {
  const active = getActiveOccurrences(callIns, associateId, asOf);
  const computed = computeStandingFromOccurrences(active);
  const points = computed.standing;
  const rawPoints = active.length;
  const streak = getCleanStreak(callIns, associateId, asOf);
  const discipline = getDisciplineLevel(points);
  const possibleJobAbandonment = hasPossibleJobAbandonment(callIns, associateId, asOf);
  return {
    points,
    rawPoints,
    occurrenceCount: rawPoints,
    ncnsCount: computed.ncnsCount,
    walkoff: computed.walkoff,
    streak,
    discipline,
    possibleJobAbandonment,
    resetDate: streak.resetDate,
  };
}

/**
 * Work-file key for a new auto row.
 * A = no call, no show
 * B = called less than 2 hours before shift (when the log records that)
 * F = tardiness
 * E = other unauthorized attendance (called-in absence, unexcused absence, walk-off)
 */
export function getWorkFileKey(callIn) {
  if (!callIn) return '';
  const classified = classifyCallIn(callIn);
  if (!classified.countsAsOccurrence) return '';

  if (classified.ncns) return 'A';
  if (callIn.calledLessThan2Hours === true || callIn.subtypeId === 'absence_late_call') return 'B';
  if (classified.kind === OCCURRENCE.TARDY) return 'F';
  return 'E';
}

export function isAutoAttendanceWorkFileRow(row) {
  if (!row) return false;
  if (row.autoGenerated === true && row.source === 'attendance') return true;
  if (row.callInId) return true;
  return typeof row.details === 'string' && row.details.startsWith('Auto [PX Policy]:');
}

export function findWorkFileRowsForDeletedCallIn(rows, callIn) {
  if (!callIn || !Array.isArray(rows)) return [];
  const linked = rows.filter(r => r.callInId && r.callInId === callIn.id);
  if (linked.length > 0) return linked;

  const candidates = rows.filter(r =>
    !r.callInId &&
    r.date === callIn.date &&
    isAutoAttendanceWorkFileRow(r)
  );
  if (candidates.length === 1) return candidates;
  return [];
}

export const get90DayCallIns = getWindowCallIns;
export const get90DayPoints = getRawWindowPoints;
