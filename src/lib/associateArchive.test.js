import { describe, expect, it } from 'vitest';
import { buildDemoSeed } from './demoSeed.js';
import {
  archivedAssociates,
  associateDisplayStatus,
  associateLeaveDate,
  collectArchivedAssociateRecord,
  didMoveToArchive,
  filterRecordsByArchive,
  isArchivedAssociate,
  isOnLeaveAssociate,
  isRosterAssociate,
  pickerAssociates,
  reactivateAssociatePatch,
  rosterAssociates,
} from './associateArchive.js';

const roster = [
  { id: 'a1', name: 'Alex', status: 'active' },
  { id: 'a2', name: 'Blair' },
  { id: 'a3', name: 'Casey', status: 'on_leave' },
  { id: 'a4', name: 'Dana', status: 'inactive', lastDay: '2026-11-15' },
  { id: 'a5', name: 'Evan', status: 'active', cleanStatus: 'terminated', terminationDate: '2026-10-01' },
  { id: 'a6', name: 'Fran', status: 'terminated' },
];

describe('associate archive split', () => {
  it('treats missing status as active and keeps on leave on the roster', () => {
    expect(isRosterAssociate(roster[0])).toBe(true);
    expect(isRosterAssociate(roster[1])).toBe(true);
    expect(isOnLeaveAssociate(roster[2])).toBe(true);
    expect(isArchivedAssociate(roster[2])).toBe(false);
    expect(associateDisplayStatus(roster[1])).toBe('Active');
    expect(associateDisplayStatus(roster[2])).toBe('On Leave');
  });

  it('archives inactive and terminated associates without deleting them', () => {
    expect(isArchivedAssociate(roster[3])).toBe(true);
    expect(isArchivedAssociate(roster[4])).toBe(true);
    expect(isArchivedAssociate(roster[5])).toBe(true);
    expect(associateDisplayStatus(roster[3])).toBe('Inactive');
    expect(associateDisplayStatus(roster[4])).toBe('Terminated');
    expect(associateLeaveDate(roster[3])).toBe('2026-11-15');
    expect(associateLeaveDate(roster[4])).toBe('2026-10-01');
    expect(rosterAssociates(roster).map(a => a.id)).toEqual(['a1', 'a2', 'a3']);
    expect(archivedAssociates(roster).map(a => a.id)).toEqual(['a4', 'a5', 'a6']);
    expect(roster).toHaveLength(6);
  });

  it('moves an associate to archive when status or clean status becomes inactive/terminated', () => {
    expect(didMoveToArchive({ status: 'active' }, { status: 'inactive' })).toBe(true);
    expect(didMoveToArchive({ status: 'on_leave' }, { status: 'inactive' })).toBe(true);
    expect(didMoveToArchive({ status: 'active', cleanStatus: 'clean' }, { status: 'active', cleanStatus: 'terminated' })).toBe(true);
    expect(didMoveToArchive({ status: 'active' }, { status: 'on_leave' })).toBe(false);
    expect(didMoveToArchive({ status: 'inactive' }, { status: 'inactive' })).toBe(false);
  });
});

describe('call-ins default filter and pickers', () => {
  const callIns = [
    { id: 'c1', associateId: 'a1', associateName: 'Alex' },
    { id: 'c2', associateId: 'a3', associateName: 'Casey' },
    { id: 'c3', associateId: 'a4', associateName: 'Dana' },
    { id: 'c4', associateId: 'a5', associateName: 'Evan' },
    { id: 'c5', associateName: 'Unknown walk-in' },
  ];

  it('hides archived associates from the default call-in list and counts', () => {
    expect(filterRecordsByArchive(callIns, roster, false).map(c => c.id)).toEqual(['c1', 'c2', 'c5']);
    expect(filterRecordsByArchive(callIns, roster, true).map(c => c.id)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5']);
  });

  it('excludes archived associates from pickers used for new records', () => {
    expect(pickerAssociates(roster).map(a => a.id)).toEqual(['a1', 'a2', 'a3']);
    expect(pickerAssociates(roster).some(a => a.id === 'a4' || a.id === 'a5')).toBe(false);
  });
});

describe('reactivate', () => {
  it('sets status back to active and clears a terminated clean status', () => {
    expect(reactivateAssociatePatch({ status: 'inactive', cleanStatus: 'warning' })).toEqual({ status: 'active' });
    expect(reactivateAssociatePatch({ status: 'inactive', cleanStatus: 'terminated' })).toEqual({
      status: 'active',
      cleanStatus: 'clean',
    });
  });

  it('returns a reactivated associate to the roster view', () => {
    const archived = { id: 'a4', name: 'Dana', status: 'inactive', cleanStatus: 'terminated' };
    const restored = { ...archived, ...reactivateAssociatePatch(archived) };
    expect(isArchivedAssociate(restored)).toBe(false);
    expect(isRosterAssociate(restored)).toBe(true);
  });
});

describe('demo archive samples', () => {
  it('includes inactive and terminated demo associates with kept records', () => {
    const seed = buildDemoSeed(new Date('2027-01-02T12:00:00.000Z'));
    const evan = seed.associates.find(a => a.id === 'demo_assoc_evan');
    const fran = seed.associates.find(a => a.id === 'demo_assoc_fran');
    expect(evan.status).toBe('inactive');
    expect(fran.cleanStatus).toBe('terminated');
    expect(seed.callIns.some(c => c.associateId === evan.id)).toBe(true);
    expect(seed.workFiles[evan.id].rows.length).toBeGreaterThan(0);
    expect(seed.reviews.some(r => r.associateId === fran.id)).toBe(true);
    expect(seed.associateUniformItems.some(i => i.associateId === fran.id)).toBe(true);
  });
});

describe('archived associate record', () => {
  it('gathers kept history for an archived associate', () => {
    const associate = roster[3];
    const record = collectArchivedAssociateRecord(associate, {
      callIns: [{ id: 'c3', associateId: 'a4', associateName: 'Dana' }],
      workFiles: { a4: { rows: [{ id: 'w1', details: 'Left early' }] } },
      uniforms: [{ id: 'u1', associateId: 'a4' }],
      associateUniformItems: [{ id: 'ui1', associateId: 'a4', status: 'returned' }],
      reviews: [{ id: 'r1', associateId: 'a4' }],
      tasks: [{ id: 't1', assignee: 'Dana', title: 'Collect shirts' }],
      teamNotes: [{ id: 'n1', title: 'HR', body: 'Dana last day 2026-11-15' }],
      interviews: [{ id: 'i1', candidateName: 'Dana' }],
      candidates: [{ id: 'cand1', name: 'Dana' }],
    });
    expect(record.callIns).toHaveLength(1);
    expect(record.workFileRows).toHaveLength(1);
    expect(record.uniformItems[0].status).toBe('returned');
    expect(record.reviews).toHaveLength(1);
    expect(record.tasks).toHaveLength(1);
    expect(record.notes).toHaveLength(1);
    expect(record.interviews).toHaveLength(1);
  });
});
