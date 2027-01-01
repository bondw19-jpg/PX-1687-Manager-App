import { describe, it, expect } from 'vitest';
import {
  isDeleted,
  liveItems,
  liveCallIns,
  makeSoftDeletePatch,
  makeRestorePatch,
  canPermanentlyDelete,
  collectDeletedWorkFileRows,
} from './softDelete.js';

describe('soft delete and restore', () => {
  it('hides deleted items from live lists and keeps existing records visible', () => {
    const items = [
      { id: 'a', name: 'Alex' },
      { id: 'b', name: 'Blair', deleted: true, deletedAt: '2027-01-01T00:00:00.000Z' },
    ];
    expect(liveItems(items).map(i => i.id)).toEqual(['a']);
    expect(isDeleted(items[0])).toBe(false);
    expect(isDeleted(items[1])).toBe(true);
  });

  it('stamps deleted, deletedAt, and deletedBy, then clears them on restore', () => {
    const user = { uid: 'u1', name: 'Bond Manager' };
    const patch = makeSoftDeletePatch(user, new Date('2027-01-01T12:00:00.000Z'));
    expect(patch).toEqual({
      deleted: true,
      deletedAt: '2027-01-01T12:00:00.000Z',
      deletedBy: { uid: 'u1', name: 'Bond' },
    });
    expect(makeRestorePatch()).toEqual({
      deleted: false,
      deletedAt: null,
      deletedBy: null,
    });
  });

  it('hides call-ins for a soft-deleted associate without dropping the records', () => {
    const associates = [
      { id: 'assoc_1', name: 'Alex' },
      { id: 'assoc_2', name: 'Blair', deleted: true },
    ];
    const callIns = [
      { id: 'c1', associateId: 'assoc_1' },
      { id: 'c2', associateId: 'assoc_2' },
      { id: 'c3', associateId: 'assoc_1', deleted: true },
    ];
    expect(liveCallIns(callIns, associates).map(c => c.id)).toEqual(['c1']);
    expect(callIns).toHaveLength(3);
  });

  it('allows permanent delete only after 30 days', () => {
    const recent = { deleted: true, deletedAt: '2027-01-01T00:00:00.000Z' };
    const old = { deleted: true, deletedAt: '2026-11-01T00:00:00.000Z' };
    const now = new Date('2027-01-15T00:00:00.000Z');
    expect(canPermanentlyDelete(recent, now)).toBe(false);
    expect(canPermanentlyDelete(old, now)).toBe(true);
  });

  it('collects soft-deleted work file rows for Recently deleted', () => {
    const rows = collectDeletedWorkFileRows(
      {
        assoc_1: {
          rows: [
            { id: 'r1', details: 'Live' },
            { id: 'r2', details: 'Gone', deleted: true, deletedAt: '2027-01-01T00:00:00.000Z' },
          ],
        },
      },
      [{ id: 'assoc_1', name: 'Alex' }],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe('r2');
    expect(rows[0].associateName).toBe('Alex');
  });
});
