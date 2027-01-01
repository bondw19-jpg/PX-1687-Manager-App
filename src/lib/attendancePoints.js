/**
 * Shared PX attendance point math for Store #1687.
 *
 * One source of truth for:
 *   - stored points (always win over legacy type maps)
 *   - 180-day rolling window
 *   - 60/120-day clean-streak recovery (−0.5 / −1.0, floor 0)
 *   - standing levels at 2 / 4 / 6 / 8
 *
 * Policy numbers are not defined here as "new" values — they match the
 * existing Call-ins recovery rules and must not be changed.
 */

import {
  parseLocalDate,
  localDaysBetween,
  todayLocalDate,
} from './localDate.js';

export const ATTENDANCE_WINDOW_DAYS = 180;
export const RECOVERY_HALF_DAYS = 60;
export const RECOVERY_FULL_DAYS = 120;
export const RECOVERY_HALF_POINTS = 0.5;
export const RECOVERY_FULL_POINTS = 1.0;

export const LEGACY_POINTS_BY_TYPE = {
  'No-Show': 3,
  Unexcused: 2,
  'Late/Tardy': 1,
  Excused: 0,
};

export const SUBTYPE_POINTS = {
  tardy_minor: 0.5,
  tardy_moderate: 1,
  tardy_severe: 1.5,
  early_partial: 1,
  early_walkout: 2,
  absence_excused: 1,
  absence_unexcused: 2,
  absence_noshow: 3,
  protected_fmla: 0,
  protected_jury: 0,
  protected_military: 0,
  protected_bereavement: 0,
  protected_psl: 0,
  protected_pto: 0,
  protected_workers_comp: 0,
  protected_illness_policy: 0,
  protected_healthcode: 0,
  protected_other: 0,
  emergency_medical: 0,
  emergency_accident: 0,
  emergency_family: 0,
  emergency_discretion: 0,
};

/**
 * Display labels only. Stored subtype ids stay the same so old records
 * keep matching (absence_excused still means a 1-pt called-in absence).
 */
export const SUBTYPE_DISPLAY_LABELS = {
  tardy_minor: 'Minor (6–30 min late)',
  tardy_moderate: 'Moderate (31–60 min late)',
  tardy_severe: 'Severe (60+ min late)',
  early_partial: 'Left early (with notice)',
  early_walkout: 'Left early (without notice)',
  absence_excused: 'Called-in absence',
  absence_unexcused: 'Unexcused absence (no call/no show)',
  absence_noshow: 'No-Show (missed, no contact)',
  protected_fmla: 'FMLA / Medical Leave',
  protected_jury: 'Jury Duty / Civic Duty',
  protected_military: 'Military Service',
  protected_bereavement: 'Bereavement Leave',
  protected_psl: 'Paid sick leave (PSL)',
  protected_pto: 'Approved PTO / vacation',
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
export const TARDY_GRACE_NOTE = 'Late 5 minutes or less is not logged.';
export const EMERGENCY_DOC_HINT = 'Describe the documentation (doctor note, police report, etc.)';
export const PROTECTED_ZERO_POINT_LINE =
  'FMLA / Jury / Military / Bereavement / Paid sick leave / Approved PTO / Workers’ comp / Illness Policy: 0 pts';
export const RECOVERY_120_LINE =
  '120-day clean streak: −1.0 pt recovery (replaces the 60-day, not added to it)';
export const POINTS_EXPIRE_LINE = 'All points expire after 6 months on a rolling basis.';

export const DISCIPLINE_LEVELS = [
  { min: 0,   max: 1.9, label: 'Good Standing',         color: 'text-green-700',  bg: 'bg-green-50',  border: 'border-green-200', emoji: '✅', action: 'No action required' },
  { min: 2,   max: 3.9, label: 'Coaching',               color: 'text-blue-700',   bg: 'bg-blue-50',   border: 'border-blue-200',  emoji: '💬', action: 'Verbal coaching conversation' },
  { min: 4,   max: 5.9, label: 'First Written Warning',  color: 'text-yellow-700', bg: 'bg-yellow-50', border: 'border-yellow-200', emoji: '📋', action: 'Issue First Written Warning' },
  { min: 6,   max: 7.9, label: 'Final Written Warning',  color: 'text-orange-700', bg: 'bg-orange-50', border: 'border-orange-200', emoji: '⚠️', action: 'Issue Final Written Warning' },
  { min: 8,   max: Infinity, label: 'Termination Eligible', color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200', emoji: '🔴', action: 'Eligible for termination per policy' },
];

/** First Written Warning starts at 4 points. */
export const AT_RISK_POINTS = 4;
/** Coaching starts at 2 points. */
export const COACHING_POINTS = 2;

/**
 * Stored `points` always wins, including 0.
 * Legacy type maps are used only when the record has no points field.
 */
export function getCallInPoints(callIn) {
  if (!callIn) return 0;
  if (callIn.points !== undefined && callIn.points !== null && callIn.points !== '') {
    const n = Number(callIn.points);
    return Number.isFinite(n) ? n : 0;
  }
  if (callIn.subtypeId && SUBTYPE_POINTS[callIn.subtypeId] !== undefined) {
    return SUBTYPE_POINTS[callIn.subtypeId];
  }
  return LEGACY_POINTS_BY_TYPE[callIn.type] ?? 0;
}

/** True when this record is the 1-pt called-in absence (legacy id absence_excused). */
export function isCalledInAbsence(callIn) {
  if (!callIn) return false;
  if (callIn.subtypeId === 'absence_excused') return true;
  if (callIn.categoryId === 'absence' && callIn.type === 'Excused') return true;
  return callIn.type === 'Excused' && getCallInPoints(callIn) === 1;
}

export function isEmergencyZeroPoint(callIn) {
  if (!callIn) return false;
  if (callIn.categoryId === 'emergency') return true;
  return typeof callIn.subtypeId === 'string' && callIn.subtypeId.startsWith('emergency_');
}

/**
 * Emergency 0-pt saves need a non-empty documentation or notes field.
 * Existing stored records are not re-validated.
 */
export function emergencyDocumentationText(form) {
  if (!form) return '';
  return String(form.documentation || form.reason || '').trim();
}

export function isEmergencyDocumentationMissing(form) {
  return isEmergencyZeroPoint(form) && !emergencyDocumentationText(form);
}

/**
 * Human label for lists, Dashboard, printouts, and work-file text.
 * Legacy type "Excused" stays readable; 1-pt called-in records show
 * "Called-in absence".
 */
export function getCallInDisplayLabel(callIn) {
  if (!callIn) return '';
  if (callIn.subtypeId && SUBTYPE_DISPLAY_LABELS[callIn.subtypeId]) {
    return SUBTYPE_DISPLAY_LABELS[callIn.subtypeId];
  }
  if (isCalledInAbsence(callIn)) return CALLED_IN_ABSENCE_LABEL;
  return callIn.type || '';
}

export function getDisciplineLevel(pts) {
  const n = Number(pts) || 0;
  return DISCIPLINE_LEVELS.find(d => n >= d.min && n <= d.max) || DISCIPLINE_LEVELS[0];
}

export function pointsColor(pts) {
  const d = getDisciplineLevel(pts);
  return `${d.color} ${d.bg} ${d.border}`;
}

export function pointsEmoji(pts) {
  if (pts < 2) return '✅';
  if (pts < 4) return '💬';
  if (pts < 6) return '📋';
  if (pts < 8) return '⚠️';
  return '🔴';
}

export function isAtRiskStanding(pts) {
  return Number(pts) >= AT_RISK_POINTS;
}

export function isCoachingStanding(pts) {
  const n = Number(pts) || 0;
  return n >= COACHING_POINTS && n < AT_RISK_POINTS;
}

/** Inactive or terminated associates stay on their record but drop out of alerts. */
export function isAttendanceAlertEligible(associate) {
  if (!associate) return false;
  if (associate.deleted) return false;
  if (associate.status === 'inactive') return false;
  if (associate.cleanStatus === 'terminated') return false;
  return true;
}

function asOfDate(asOf) {
  if (!asOf) return parseLocalDate(todayLocalDate());
  return parseLocalDate(asOf) || new Date();
}

function inWindow(callIn, associateId, asOf) {
  if (!callIn || callIn.deleted || callIn.associateId !== associateId) return false;
  const incident = parseLocalDate(callIn.date);
  if (!incident) return false;
  const daysAgo = localDaysBetween(incident, asOf);
  return daysAgo >= 0 && daysAgo <= ATTENDANCE_WINDOW_DAYS;
}

/** Call-ins for this associate inside the 180-day local window. */
export function getWindowCallIns(callIns, associateId, asOf) {
  const asOfD = asOfDate(asOf);
  return (callIns || []).filter(c => inWindow(c, associateId, asOfD));
}

/** Raw 180-day sum with no recovery applied. */
export function getRawWindowPoints(callIns, associateId, asOf) {
  return getWindowCallIns(callIns, associateId, asOf)
    .reduce((sum, c) => sum + getCallInPoints(c), 0);
}

function mostRecentIncidentDate(recent) {
  return recent
    .map(c => parseLocalDate(c.date))
    .filter(Boolean)
    .reduce((latest, d) => (d > latest ? d : latest), null);
}

export function getRecoveryForCleanDays(cleanDays) {
  if (cleanDays >= RECOVERY_FULL_DAYS) return RECOVERY_FULL_POINTS;
  if (cleanDays >= RECOVERY_HALF_DAYS) return RECOVERY_HALF_POINTS;
  return 0;
}

/**
 * Effective points = 180-day raw sum minus 60/120 recovery, floored at 0.
 * This is the number every screen should use for standing.
 */
export function getEffectivePoints(callIns, associateId, asOf) {
  const recent = getWindowCallIns(callIns, associateId, asOf);
  if (recent.length === 0) return 0;

  const rawPts = recent.reduce((sum, c) => sum + getCallInPoints(c), 0);
  if (rawPts <= 0) return 0;

  const lastDate = mostRecentIncidentDate(recent);
  if (!lastDate) return Math.max(0, Math.round(rawPts * 10) / 10);

  const cleanDays = localDaysBetween(lastDate, asOfDate(asOf));
  const recovery = getRecoveryForCleanDays(cleanDays);
  return Math.max(0, Math.round((rawPts - recovery) * 10) / 10);
}

/**
 * Current 6-month standing for one associate.
 * Uses the same effective-points, recovery, and discipline helpers as the rest of the app.
 * Does not change point values, wording, or thresholds.
 */
export function getAssociateStanding(callIns, associateId, asOf) {
  const points = getEffectivePoints(callIns, associateId, asOf);
  const rawPoints = getRawWindowPoints(callIns, associateId, asOf);
  const streak = getCleanStreak(callIns, associateId, asOf);
  const discipline = getDisciplineLevel(points);
  return { points, rawPoints, streak, discipline };
}

export function getCleanStreak(callIns, associateId, asOf) {
  const recent = getWindowCallIns(callIns, associateId, asOf);
  if (recent.length === 0) return { days: ATTENDANCE_WINDOW_DAYS, recovery: 0, label: '180+ days clean ✅' };

  const lastDate = mostRecentIncidentDate(recent);
  const days = lastDate ? localDaysBetween(lastDate, asOfDate(asOf)) : 0;
  let recovery = 0;
  let label = '';

  if (days >= RECOVERY_FULL_DAYS) {
    recovery = RECOVERY_FULL_POINTS;
    label = `${days}-day clean streak → −1.0 pt applied ✅`;
  } else if (days >= RECOVERY_HALF_DAYS) {
    recovery = RECOVERY_HALF_POINTS;
    label = `${days}-day clean streak → −0.5 pt applied ✅`;
  } else if (days > 0) {
    const next = RECOVERY_HALF_DAYS - days;
    label = `${days}-day clean streak · ${next} day${next !== 1 ? 's' : ''} until −0.5 pt recovery`;
  } else {
    label = 'Incident today — recovery streak reset';
  }

  return { days, recovery, label };
}

/**
 * Work-file key for a new auto row.
 * A is reserved for true no-call / no-show. A called-in absence is coded E
 * (policy violation) with the subtype written in the description, because the
 * legend has no "called in" letter. B is only "call less than 2 hours before
 * shift", which this module does not record as its own subtype.
 */
export function getWorkFileKey(callIn) {
  if (!callIn) return '';
  const subtype = callIn.subtypeId || '';
  const category = callIn.categoryId || '';

  if (category === 'protected' || category === 'emergency') return '';
  if (subtype.startsWith('protected_') || subtype.startsWith('emergency_')) return '';
  if (SUBTYPE_POINTS[subtype] === 0) return '';

  if (subtype === 'absence_noshow' || subtype === 'absence_unexcused') return 'A';
  if (subtype === 'absence_excused') return 'E';
  if (category === 'tardiness' || subtype.startsWith('tardy_')) return 'F';
  if (category === 'early_departure' || subtype.startsWith('early_')) return 'E';
  if (category === 'absence') {
    if (callIn.type === 'No-Show' || callIn.type === 'Unexcused') return 'A';
    return 'E';
  }

  const LEGACY_KEY = { 'No-Show': 'A', Unexcused: 'A', 'Late/Tardy': 'F', Excused: '' };
  if (callIn.type && LEGACY_KEY[callIn.type] !== undefined) return LEGACY_KEY[callIn.type];
  return 'E';
}

export function isAutoAttendanceWorkFileRow(row) {
  if (!row) return false;
  if (row.autoGenerated === true && row.source === 'attendance') return true;
  if (row.callInId) return true;
  return typeof row.details === 'string' && row.details.startsWith('Auto [PX Policy]:');
}

/**
 * Find work-file rows to remove with a deleted call-in.
 * New rows match on callInId. Old rows without a link are removed only when
 * exactly one auto attendance row exists for that associate + date.
 */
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

// Back-compat aliases used by older Call-ins / Team imports.
export const get90DayCallIns = getWindowCallIns;
export const get90DayPoints = getRawWindowPoints;
