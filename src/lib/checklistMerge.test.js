import { describe, it, expect } from 'vitest';
import {
  mergeChecklists,
  cloudDocsToChecklistMap,
  checklistItems,
} from './checklistMerge.js';

describe('checklist merge', () => {
  it('lets the newest updatedAt win per checklist/day', () => {
    const local = {
      '2027-01-01_opening': {
        items: [{ id: 0, text: 'Unlock', checked: true }],
        updatedAt: '2027-01-01T10:00:00.000Z',
      },
    };
    const cloud = {
      '2027-01-01_opening': {
        items: [{ id: 0, text: 'Unlock', checked: false }],
        updatedAt: '2027-01-01T12:00:00.000Z',
      },
    };
    const merged = mergeChecklists(local, cloud);
    expect(merged['2027-01-01_opening'].items[0].checked).toBe(false);
  });

  it('keeps a newer local checklist over an older cloud copy', () => {
    const local = {
      '2027-01-01_mid': {
        items: [{ id: 1, text: 'Temps', checked: true }],
        updatedAt: '2027-01-01T15:00:00.000Z',
      },
    };
    const cloud = {
      '2027-01-01_mid': {
        items: [{ id: 1, text: 'Temps', checked: false }],
        updatedAt: '2027-01-01T09:00:00.000Z',
      },
    };
    const merged = mergeChecklists(local, cloud);
    expect(merged['2027-01-01_mid'].items[0].checked).toBe(true);
  });

  it('keeps local-only days and loads cloud-only days', () => {
    const local = {
      '2027-01-01_opening': [{ id: 0, text: 'Unlock', checked: true }],
    };
    const cloud = cloudDocsToChecklistMap([
      {
        id: '2027-01-02_closing',
        date: '2027-01-02',
        shift: 'closing',
        items: [{ id: 0, text: 'Count drawer', checked: true }],
        updatedAt: '2027-01-02T22:00:00.000Z',
      },
    ]);
    const merged = mergeChecklists(local, cloud);
    expect(checklistItems(merged['2027-01-01_opening'])[0].checked).toBe(true);
    expect(merged['2027-01-02_closing'].items[0].checked).toBe(true);
  });

  it('reads Firestore timestamps when updatedAt is missing', () => {
    const cloud = cloudDocsToChecklistMap([
      {
        id: '2027-01-01_opening',
        items: [{ id: 0, checked: true }],
        _updatedAt: { seconds: 1798804800 },
      },
    ]);
    expect(cloud['2027-01-01_opening'].updatedAt).toBeTruthy();
  });
});
