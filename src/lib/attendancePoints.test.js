import { describe, it, expect } from 'vitest';
import {
  getCallInPoints,
  getEffectivePoints,
  getRawWindowPoints,
  getRecoveryForCleanDays,
  getDisciplineLevel,
  getWorkFileKey,
  findWorkFileRowsForDeletedCallIn,
  isAttendanceAlertEligible,
  getCallInDisplayLabel,
  isCalledInAbsence,
  isEmergencyDocumentationMissing,
  getAssociateStanding,
  SUBTYPE_POINTS,
} from './attendancePoints.js';
import { formatLocalDate, parseLocalDate } from './localDate.js';

function daysAgo(n, asOf = '2026-12-31') {
  const d = parseLocalDate(asOf);
  d.setDate(d.getDate() - n);
  return formatLocalDate(d);
}

function incident(associateId, date, points = 2) {
  return { id: `c_${date}_${points}`, associateId, date, points, categoryId: 'absence', subtypeId: 'absence_unexcused' };
}

describe('stored points always win', () => {
  it('uses the stored points field even when the legacy type says Excused = 0', () => {
    expect(getCallInPoints({ type: 'Excused', points: 1, subtypeId: 'absence_excused' })).toBe(1);
    expect(getCallInPoints({ type: 'Excused', points: 0 })).toBe(0);
  });

  it('falls back to subtype, then legacy type, only when points is missing', () => {
    expect(getCallInPoints({ subtypeId: 'absence_excused', type: 'Excused' })).toBe(1);
    expect(getCallInPoints({ type: 'Excused' })).toBe(0);
    expect(getCallInPoints({ type: 'No-Show' })).toBe(3);
  });
});

describe('60/120 recovery', () => {
  const asOf = '2026-12-31';
  const assoc = 'a1';

  it('applies no recovery at 59 clean days', () => {
    const callIns = [incident(assoc, daysAgo(59, asOf), 2)];
    expect(getRecoveryForCleanDays(59)).toBe(0);
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(2);
  });

  it('applies −0.5 at 60 clean days', () => {
    const callIns = [incident(assoc, daysAgo(60, asOf), 2)];
    expect(getRecoveryForCleanDays(60)).toBe(0.5);
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(1.5);
  });

  it('still applies −0.5 at 119 clean days', () => {
    const callIns = [incident(assoc, daysAgo(119, asOf), 2)];
    expect(getRecoveryForCleanDays(119)).toBe(0.5);
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(1.5);
  });

  it('applies −1.0 at 120 clean days', () => {
    const callIns = [incident(assoc, daysAgo(120, asOf), 2)];
    expect(getRecoveryForCleanDays(120)).toBe(1);
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(1);
  });

  it('floors effective points at 0', () => {
    const callIns = [incident(assoc, daysAgo(120, asOf), 0.5)];
    expect(getRawWindowPoints(callIns, assoc, asOf)).toBe(0.5);
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(0);
  });

  it('drops incidents older than 180 local days', () => {
    const callIns = [incident(assoc, daysAgo(181, asOf), 3)];
    expect(getEffectivePoints(callIns, assoc, asOf)).toBe(0);
  });
});

describe('standing levels', () => {
  it('keeps the 2/4/6/8 thresholds', () => {
    expect(getDisciplineLevel(1.9).label).toBe('Good Standing');
    expect(getDisciplineLevel(2).label).toBe('Coaching');
    expect(getDisciplineLevel(4).label).toBe('First Written Warning');
    expect(getDisciplineLevel(6).label).toBe('Final Written Warning');
    expect(getDisciplineLevel(8).label).toBe('Termination Eligible');
  });
});

describe('work file keys', () => {
  it('uses A only for no-call / no-show', () => {
    expect(getWorkFileKey({ subtypeId: 'absence_noshow', categoryId: 'absence' })).toBe('A');
    expect(getWorkFileKey({ subtypeId: 'absence_unexcused', categoryId: 'absence' })).toBe('A');
  });

  it('does not code a called-in absence as A', () => {
    expect(getWorkFileKey({ subtypeId: 'absence_excused', categoryId: 'absence' })).toBe('E');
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

describe('called-in absence labels and legacy ids', () => {
  it('keeps absence_excused at 1 pt and displays Called-in absence', () => {
    expect(SUBTYPE_POINTS.absence_excused).toBe(1);
    expect(getCallInPoints({ subtypeId: 'absence_excused', type: 'Excused' })).toBe(1);
    expect(getCallInPoints({ type: 'Excused', points: 1, subtypeId: 'absence_excused' })).toBe(1);
    expect(getCallInDisplayLabel({ subtypeId: 'absence_excused', type: 'Excused', points: 1 })).toBe('Called-in absence');
    expect(isCalledInAbsence({ subtypeId: 'absence_excused', type: 'Excused', points: 1 })).toBe(true);
  });

  it('still reads a legacy Excused type with stored 1 pt as Called-in absence', () => {
    expect(getCallInPoints({ type: 'Excused', points: 1 })).toBe(1);
    expect(getCallInDisplayLabel({ type: 'Excused', points: 1 })).toBe('Called-in absence');
  });

  it('keeps a true legacy Excused record with no points field readable', () => {
    expect(getCallInPoints({ type: 'Excused' })).toBe(0);
    expect(getCallInDisplayLabel({ type: 'Excused' })).toBe('Excused');
  });
});

describe('new protected subtypes', () => {
  it('scores paid sick leave, PTO, workers’ comp, and illness policy at 0 pts', () => {
    expect(getCallInPoints({ subtypeId: 'protected_psl' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_pto' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_workers_comp' })).toBe(0);
    expect(getCallInPoints({ subtypeId: 'protected_illness_policy' })).toBe(0);
    expect(SUBTYPE_POINTS.protected_psl).toBe(0);
    expect(SUBTYPE_POINTS.protected_pto).toBe(0);
    expect(SUBTYPE_POINTS.protected_workers_comp).toBe(0);
    expect(SUBTYPE_POINTS.protected_illness_policy).toBe(0);
  });

  it('does not write a work-file row for the new protected subtypes', () => {
    expect(getWorkFileKey({ subtypeId: 'protected_psl', categoryId: 'protected' })).toBe('');
    expect(getWorkFileKey({ subtypeId: 'protected_pto', categoryId: 'protected' })).toBe('');
    expect(getWorkFileKey({ subtypeId: 'protected_workers_comp', categoryId: 'protected' })).toBe('');
    expect(getWorkFileKey({ subtypeId: 'protected_illness_policy', categoryId: 'protected' })).toBe('');
  });

  it('shows the new protected display labels', () => {
    expect(getCallInDisplayLabel({ subtypeId: 'protected_psl' })).toBe('Paid sick leave (PSL)');
    expect(getCallInDisplayLabel({ subtypeId: 'protected_pto' })).toBe('Approved PTO / vacation');
    expect(getCallInDisplayLabel({ subtypeId: 'protected_workers_comp' })).toBe('Workers’ comp injury');
    expect(getCallInDisplayLabel({ subtypeId: 'protected_illness_policy' })).toBe('Illness Policy send-home');
  });
});

describe('emergency documentation', () => {
  it('requires documentation or notes for emergency 0-pt subtypes', () => {
    expect(isEmergencyDocumentationMissing({ categoryId: 'emergency', subtypeId: 'emergency_medical', documentation: '', reason: '' })).toBe(true);
    expect(isEmergencyDocumentationMissing({ categoryId: 'emergency', subtypeId: 'emergency_medical', documentation: 'ER note 1/1', reason: '' })).toBe(false);
    expect(isEmergencyDocumentationMissing({ categoryId: 'emergency', subtypeId: 'emergency_family', documentation: '', reason: 'Police report on file' })).toBe(false);
  });

  it('does not require documentation for non-emergency saves', () => {
    expect(isEmergencyDocumentationMissing({ categoryId: 'absence', subtypeId: 'absence_excused', documentation: '', reason: '' })).toBe(false);
  });
});

describe('tardiness labels', () => {
  it('labels minor tardiness as 6–30 min late', () => {
    expect(getCallInDisplayLabel({ subtypeId: 'tardy_minor' })).toBe('Minor (6–30 min late)');
  });
});

describe('associate 6-month standing', () => {
  const asOf = '2026-12-31';
  const assoc = 'a1';

  it('returns effective points and the matching discipline level', () => {
    const callIns = [
      incident(assoc, daysAgo(10, asOf), 2),
      incident(assoc, daysAgo(20, asOf), 2),
    ];
    const standing = getAssociateStanding(callIns, assoc, asOf);
    expect(standing.points).toBe(4);
    expect(standing.rawPoints).toBe(4);
    expect(standing.discipline.label).toBe('First Written Warning');
  });

  it('does not treat a single incident as the associate standing', () => {
    const callIns = [
      incident(assoc, daysAgo(5, asOf), 1),
      incident(assoc, daysAgo(8, asOf), 2),
    ];
    const standing = getAssociateStanding(callIns, assoc, asOf);
    expect(standing.points).toBe(3);
    expect(standing.discipline.label).toBe('Coaching');
    expect(getDisciplineLevel(1).label).toBe('Good Standing');
  });
});

describe('alert eligibility', () => {
  it('excludes inactive and terminated associates', () => {
    expect(isAttendanceAlertEligible({ status: 'active', cleanStatus: 'clean' })).toBe(true);
    expect(isAttendanceAlertEligible({ status: 'inactive', cleanStatus: 'clean' })).toBe(false);
    expect(isAttendanceAlertEligible({ status: 'active', cleanStatus: 'terminated' })).toBe(false);
  });
});
