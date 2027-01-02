import { describe, it, expect } from 'vitest';
import {
  getCallInPoints,
  getEffectivePoints,
  getRawWindowPoints,
  getDisciplineLevel,
  getWorkFileKey,
  findWorkFileRowsForDeletedCallIn,
  isAttendanceAlertEligible,
  isAttendancePointsSubject,
  getCallInDisplayLabel,
  isCalledInAbsence,
  isEmergencyDocumentationMissing,
  getAssociateStanding,
  classifyCallIn,
  hasPossibleJobAbandonment,
  computeStandingFromOccurrences,
  OCCURRENCE,
} from './attendancePoints.js';
import { formatLocalDate, parseLocalDate, addCalendarMonths } from './localDate.js';

function daysAgo(n, asOf = '2026-12-31') {
  const d = parseLocalDate(asOf);
  d.setDate(d.getDate() - n);
  return formatLocalDate(d);
}

function rec(associateId, date, extra = {}) {
  return {
    id: extra.id || `c_${date}_${extra.subtypeId || extra.occurrenceType || 'x'}`,
    associateId,
    date,
    createdAt: extra.createdAt || `${date}T12:00:00.000Z`,
    ...extra,
  };
}

describe('stored points are ignored; classification drives occurrence points', () => {
  it('maps a legacy tardy with stored 0.5 pts to 1 occurrence', () => {
    expect(getCallInPoints({ subtypeId: 'tardy_minor', points: 0.5, type: 'Late/Tardy' })).toBe(1);
    expect(classifyCallIn({ subtypeId: 'tardy_severe', points: 1.5 }).kind).toBe(OCCURRENCE.TARDY);
  });

  it('maps called-in and unexcused absences to +1 and no-show to NCNS', () => {
    expect(classifyCallIn({ subtypeId: 'absence_excused', type: 'Excused', points: 1 }).kind).toBe(OCCURRENCE.ABSENCE);
    expect(getCallInPoints({ subtypeId: 'absence_unexcused', points: 2 })).toBe(1);
    expect(classifyCallIn({ subtypeId: 'absence_noshow', points: 3 }).kind).toBe(OCCURRENCE.NCNS);
    expect(classifyCallIn({ type: 'No-Show' }).kind).toBe(OCCURRENCE.NCNS);
  });

  it('maps walk-off without notice to the walk-off kind', () => {
    expect(classifyCallIn({ subtypeId: 'early_walkout', points: 2 }).kind).toBe(OCCURRENCE.WALKOFF);
  });

  it('maps protected, PTO, PSL, workers’ comp, and illness policy to 0', () => {
    expect(getCallInPoints({ subtypeId: 'protected_psl', points: 0 })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_pto' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_workers_comp' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_illness_policy' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_fmla' })).toBe(0);
    expect(classifyCallIn({ type: 'Excused' }).countsAsOccurrence).toBe(false);
  });
});

describe('legacy mapping after Bond decisions', () => {
  it('treats manager-approved early departure with notice as 0, including legacy ids', () => {
    expect(classifyCallIn({ subtypeId: 'early_partial', points: 1 }).kind).toBe(OCCURRENCE.EXCUSED);
    expect(getCallInPoints({ subtypeId: 'early_partial', points: 1 })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'early_departure_notice' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'early_approved' })).toBe(0);
    expect(classifyCallIn({ subtypeId: 'early_partial', occurrenceType: 'absence', points: 1 }).countsAsOccurrence).toBe(false);
    expect(getCallInDisplayLabel({ subtypeId: 'early_partial' })).toBe('Left early - manager approved (0)');
  });

  it('does not let a manager-approved early departure change standing', () => {
    const asOf = '2026-12-31';
    const callIns = [
      rec('a1', daysAgo(4, asOf), { subtypeId: 'tardy' }),
      rec('a1', daysAgo(1, asOf), { subtypeId: 'early_partial', categoryId: 'early_departure', points: 1 }),
    ];
    expect(getEffectivePoints(callIns, 'a1', asOf)).toBe(1);
  });

  it('keeps walk-out without approval on the floor of 4', () => {
    expect(classifyCallIn({ subtypeId: 'early_walkout' }).kind).toBe(OCCURRENCE.WALKOFF);
    expect(getEffectivePoints([
      rec('a1', '2026-12-30', { subtypeId: 'early_walkout', categoryId: 'early_departure' }),
    ], 'a1', '2026-12-31')).toBe(4);
  });

  it('keeps emergency, bereavement, and illness policy at 0', () => {
    expect(getCallInPoints({ subtypeId: 'emergency_medical', categoryId: 'emergency' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_bereavement' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_illness_policy' })).toBe(0);
  });
});

describe('standing ladder', () => {
  it('uses 1 Coaching through 5 Discharge', () => {
    expect(getDisciplineLevel(0).label).toBe('Good Standing');
    expect(getDisciplineLevel(1).label).toBe('Coaching');
    expect(getDisciplineLevel(2).label).toBe('Verbal Warning');
    expect(getDisciplineLevel(3).label).toBe('Written Warning');
    expect(getDisciplineLevel(4).label).toBe('Final Warning');
    expect(getDisciplineLevel(5).label).toBe('Discharge');
  });

  it('counts each tardy or absence as +1 on the shared ladder', () => {
    const asOf = '2026-12-31';
    const assoc = 'a1';
    const callIns = [
      rec(assoc, daysAgo(10, asOf), { subtypeId: 'tardy_minor', categoryId: 'tardiness' }),
      rec(assoc, daysAgo(8, asOf), { subtypeId: 'absence_excused', categoryId: 'absence', type: 'Excused' }),
    ];
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(2);
    expect(getDisciplineLevel(2).label).toBe('Verbal Warning');
  });
});

describe('NCNS floors 3/4/5', () => {
  const asOf = '2026-12-31';
  const assoc = 'a1';

  it('sets standing to at least 3 on the first NCNS', () => {
    const callIns = [rec(assoc, daysAgo(3, asOf), { subtypeId: 'absence_noshow', categoryId: 'absence' })];
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(3);
    expect(getAssociateStanding(callIns, assoc, asOf).discipline.label).toBe('Written Warning');
  });

  it('sets standing to at least 4 on the second NCNS', () => {
    const callIns = [
      rec(assoc, daysAgo(10, asOf), { subtypeId: 'absence_noshow' }),
      rec(assoc, daysAgo(4, asOf), { subtypeId: 'absence_ncns' }),
    ];
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(4);
  });

  it('sets standing to at least 5 on the third NCNS', () => {
    const callIns = [
      rec(assoc, daysAgo(12, asOf), { type: 'No-Show' }),
      rec(assoc, daysAgo(8, asOf), { subtypeId: 'absence_noshow' }),
      rec(assoc, daysAgo(2, asOf), { subtypeId: 'absence_noshow' }),
    ];
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(5);
  });

  it('moves to the next level after an NCNS floor when a later tardy is logged', () => {
    const callIns = [
      rec(assoc, daysAgo(10, asOf), { subtypeId: 'absence_noshow' }),
      rec(assoc, daysAgo(2, asOf), { subtypeId: 'tardy', categoryId: 'tardiness' }),
    ];
    // First NCNS → 3, later tardy → next level 4
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(4);
  });
});

describe('walk-off floor 4', () => {
  it('sets standing to at least 4 for leaving without approval', () => {
    const asOf = '2026-12-31';
    const callIns = [rec('a1', daysAgo(1, asOf), { subtypeId: 'early_walkout', categoryId: 'early_departure' })];
    expect(getEffectivePoints(callIns, 'a1', asOf)).toBe(4);
    expect(getDisciplineLevel(4).label).toBe('Final Warning');
  });

  it('still adds +1 after a walk-off floor, capped at 5', () => {
    const asOf = '2026-12-31';
    const callIns = [
      rec('a1', daysAgo(5, asOf), { subtypeId: 'early_walkout' }),
      rec('a1', daysAgo(1, asOf), { subtypeId: 'tardy_minor' }),
    ];
    expect(getEffectivePoints(callIns, 'a1', asOf)).toBe(5);
  });
});

describe('6-month full reset and clock restart', () => {
  const assoc = 'a1';

  it('keeps all points through the 6-month anniversary of the latest occurrence', () => {
    const callIns = [
      rec(assoc, '2026-06-15', { subtypeId: 'tardy_minor' }),
      rec(assoc, '2026-07-01', { subtypeId: 'absence_unexcused' }),
    ];
    expect(getEffectivePoints(callIns, assoc, '2027-01-01')).toBe(2);
  });

  it('resets ALL points the day after 6 calendar months with no new occurrence', () => {
    const callIns = [
      rec(assoc, '2026-06-15', { subtypeId: 'tardy_minor' }),
      rec(assoc, '2026-07-01', { subtypeId: 'absence_unexcused' }),
    ];
    expect(getEffectivePoints(callIns, assoc, '2027-01-02')).toBe(0);
    expect(getRawWindowPoints(callIns, assoc, '2027-01-02')).toBe(0);
  });

  it('restarts the 6-month clock when a new occurrence is logged', () => {
    const callIns = [
      rec(assoc, '2026-07-01', { subtypeId: 'tardy_minor' }),
      rec(assoc, '2026-12-15', { subtypeId: 'tardy_moderate' }),
    ];
    expect(getEffectivePoints(callIns, assoc, '2027-06-15')).toBe(2);
    expect(getEffectivePoints(callIns, assoc, '2027-06-16')).toBe(0);
  });

  it('does not keep an older streak after a gap of more than 6 months', () => {
    const callIns = [
      rec(assoc, '2026-01-01', { subtypeId: 'absence_noshow' }),
      rec(assoc, '2026-08-02', { subtypeId: 'tardy_minor' }),
    ];
    // Jan 1 + 6 months = Jul 1; Aug 2 is after that, so only the August tardy counts
    expect(getEffectivePoints(callIns, assoc, '2026-08-02')).toBe(1);
  });

  it('does not expire points one-by-one inside the active clock', () => {
    const callIns = [
      rec(assoc, '2026-02-01', { subtypeId: 'tardy_minor' }),
      rec(assoc, '2026-07-15', { subtypeId: 'tardy_minor' }),
    ];
    // Feb 1 is more than 180 days before Dec 31, but July 15 restarted the clock
    expect(getEffectivePoints(callIns, assoc, '2026-12-31')).toBe(2);
  });

  it('does not let an excused note restart the clock', () => {
    const callIns = [
      rec(assoc, '2026-07-01', { subtypeId: 'tardy_minor' }),
      rec(assoc, '2026-12-20', { subtypeId: 'protected_pto', categoryId: 'protected' }),
    ];
    expect(getEffectivePoints(callIns, assoc, '2027-01-02')).toBe(0);
  });
});

describe('excused time is 0 and not an occurrence', () => {
  it('does not change standing when PTO or PSL is noted', () => {
    const asOf = '2026-12-31';
    const callIns = [
      rec('a1', daysAgo(4, asOf), { subtypeId: 'tardy' }),
      rec('a1', daysAgo(2, asOf), { subtypeId: 'protected_pto', categoryId: 'protected' }),
      rec('a1', daysAgo(1, asOf), { subtypeId: 'protected_psl', categoryId: 'protected' }),
    ];
    expect(getEffectivePoints(callIns, 'a1', asOf)).toBe(1);
    expect(getRawWindowPoints(callIns, 'a1', asOf)).toBe(1);
  });
});

describe('managers excluded', () => {
  it('excludes Manager, Shift Lead, and PIC-level positions from points alerts', () => {
    expect(isAttendancePointsSubject({ position: 'FOH' })).toBe(true);
    expect(isAttendancePointsSubject({ position: 'Cook' })).toBe(true);
    expect(isAttendancePointsSubject({ position: 'Manager' })).toBe(false);
    expect(isAttendancePointsSubject({ position: 'Shift Lead' })).toBe(false);
    expect(isAttendancePointsSubject({ position: 'PIC' })).toBe(false);
    expect(isAttendanceAlertEligible({ status: 'active', cleanStatus: 'clean', position: 'Manager' })).toBe(false);
    expect(isAttendanceAlertEligible({ status: 'active', cleanStatus: 'clean', position: 'FOH' })).toBe(true);
  });

  it('still excludes inactive and terminated associates', () => {
    expect(isAttendanceAlertEligible({ status: 'inactive', cleanStatus: 'clean', position: 'FOH' })).toBe(false);
    expect(isAttendanceAlertEligible({ status: 'active', cleanStatus: 'terminated', position: 'FOH' })).toBe(false);
  });
});

describe('3 consecutive NCNS flag', () => {
  it('flags possible job abandonment after 3 consecutive NCNS calendar days', () => {
    const callIns = [
      rec('a1', '2026-12-10', { subtypeId: 'absence_noshow' }),
      rec('a1', '2026-12-11', { subtypeId: 'absence_noshow' }),
      rec('a1', '2026-12-12', { subtypeId: 'absence_noshow' }),
    ];
    expect(hasPossibleJobAbandonment(callIns, 'a1', '2026-12-12')).toBe(true);
    expect(getAssociateStanding(callIns, 'a1', '2026-12-12').possibleJobAbandonment).toBe(true);
  });

  it('does not flag 3 NCNS dates that are not consecutive', () => {
    const callIns = [
      rec('a1', '2026-12-01', { subtypeId: 'absence_noshow' }),
      rec('a1', '2026-12-05', { subtypeId: 'absence_noshow' }),
      rec('a1', '2026-12-10', { subtypeId: 'absence_noshow' }),
    ];
    expect(hasPossibleJobAbandonment(callIns, 'a1', '2026-12-10')).toBe(false);
  });
});

describe('work file keys', () => {
  it('uses A for NCNS, F for tardiness, B when the call was less than 2 hours before shift', () => {
    expect(getWorkFileKey({ subtypeId: 'absence_noshow', categoryId: 'absence' })).toBe('A');
    expect(getWorkFileKey({ subtypeId: 'tardy_minor', categoryId: 'tardiness' })).toBe('F');
    expect(getWorkFileKey({ subtypeId: 'absence_called_in', calledLessThan2Hours: true })).toBe('B');
  });

  it('does not code a called-in absence as A', () => {
    expect(getWorkFileKey({ subtypeId: 'absence_excused', categoryId: 'absence' })).toBe('E');
    expect(getWorkFileKey({ subtypeId: 'absence_unexcused', categoryId: 'absence' })).toBe('E');
  });

  it('does not write a work-file row for excused subtypes', () => {
    expect(getWorkFileKey({ subtypeId: 'protected_psl', categoryId: 'protected' })).toBe('');
    expect(getWorkFileKey({ subtypeId: 'protected_pto', categoryId: 'protected' })).toBe('');
  });
});

describe('delete call-in work file matching', () => {
  it('removes a row linked by callInId', () => {
    const rows = [
      { id: 1, date: '2026-12-01', callInId: 'callin_1', details: 'Auto [PX Policy]: x' },
      { id: 2, date: '2026-12-01', details: 'Manual note' },
    ];
    const found = findWorkFileRowsForDeletedCallIn(rows, { id: 'callin_1', date: '2026-12-01' });
    expect(found.map(r => r.id)).toEqual([1]);
  });

  it('matches one old auto row on date when there is no link', () => {
    const rows = [
      { id: 1, date: '2026-12-01', details: 'Auto [PX Policy]: absence' },
      { id: 2, date: '2026-12-02', details: 'Auto [PX Policy]: other' },
    ];
    const found = findWorkFileRowsForDeletedCallIn(rows, { id: 'callin_old', date: '2026-12-01' });
    expect(found.map(r => r.id)).toEqual([1]);
  });

  it('leaves old rows alone when more than one auto row shares the date', () => {
    const rows = [
      { id: 1, date: '2026-12-01', details: 'Auto [PX Policy]: first' },
      { id: 2, date: '2026-12-01', details: 'Auto [PX Policy]: second' },
    ];
    const found = findWorkFileRowsForDeletedCallIn(rows, { id: 'callin_old', date: '2026-12-01' });
    expect(found).toEqual([]);
  });
});

describe('called-in absence labels', () => {
  it('still displays Called-in absence for the legacy absence_excused id', () => {
    expect(getCallInDisplayLabel({ subtypeId: 'absence_excused', type: 'Excused', points: 1 })).toBe('Called-in absence');
    expect(isCalledInAbsence({ subtypeId: 'absence_excused', type: 'Excused', points: 1 })).toBe(true);
  });
});

describe('emergency documentation', () => {
  it('requires documentation or notes for emergency 0-pt subtypes', () => {
    expect(isEmergencyDocumentationMissing({ categoryId: 'emergency', subtypeId: 'emergency_medical', documentation: '', reason: '' })).toBe(true);
    expect(isEmergencyDocumentationMissing({ categoryId: 'emergency', subtypeId: 'emergency_medical', documentation: 'ER note 1/1', reason: '' })).toBe(false);
  });
});

describe('computeStandingFromOccurrences shared count', () => {
  it('uses max(count, floors) with next-level +1 after a floor', () => {
    const result = computeStandingFromOccurrences([
      { subtypeId: 'tardy_minor' },
      { subtypeId: 'absence_noshow' },
      { subtypeId: 'tardy' },
    ]);
    // tardy → 1; NCNS → max(2, 3) = 3; tardy → 4
    expect(result.standing).toBe(4);
    expect(result.ncnsCount).toBe(1);
  });
});

describe('calendar month helper used by the reset clock', () => {
  it('adds 6 calendar months on local dates', () => {
    expect(formatLocalDate(addCalendarMonths('2026-07-01', 6))).toBe('2027-01-01');
    expect(formatLocalDate(addCalendarMonths('2026-08-31', 6))).toBe('2027-02-28');
  });
});
