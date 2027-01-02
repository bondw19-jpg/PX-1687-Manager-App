/**
 * Obviously fake sample data for Demo mode. Names are labeled Demo so a
 * manager can tell this is not the live store roster.
 */

import { todayLocalDate } from './localDate.js';

export const DEMO_USER = {
  uid: 'demo_user',
  email: 'demo@px1687.com',
  name: 'Demo Manager',
  role: 'manager',
  storeId: 'store_1687',
};

export function buildDemoSeed(now = new Date()) {
  const today = todayLocalDate(now);
  const associates = [
    { id: 'demo_assoc_alex', name: 'Demo Alex', employeeId: 'D-1001', position: 'FOH', status: 'active', cleanStatus: 'clean', telephone: '', birthday: '', hireDate: '2026-01-15' },
    { id: 'demo_assoc_blair', name: 'Demo Blair', employeeId: 'D-1002', position: 'BOH', status: 'active', cleanStatus: 'clean', telephone: '', birthday: '', hireDate: '2026-03-02' },
    { id: 'demo_assoc_casey', name: 'Demo Casey', employeeId: 'D-1003', position: 'Cook', status: 'active', cleanStatus: 'clean', telephone: '', birthday: '', hireDate: '2025-11-20' },
    { id: 'demo_assoc_dana', name: 'Demo Dana', employeeId: 'D-1004', position: 'Shift Lead', status: 'active', cleanStatus: 'clean', telephone: '', birthday: '', hireDate: '2025-08-10' },
    { id: 'demo_assoc_harper', name: 'Demo Harper', employeeId: 'D-1005', position: 'FOH', status: 'on_leave', cleanStatus: 'clean', telephone: '', birthday: '', hireDate: '2025-06-01' },
    { id: 'demo_assoc_evan', name: 'Demo Evan', employeeId: 'D-1006', position: 'BOH', status: 'inactive', cleanStatus: 'clean', telephone: '', birthday: '', hireDate: '2025-04-12', lastDay: '2026-11-15' },
    { id: 'demo_assoc_fran', name: 'Demo Fran', employeeId: 'D-1007', position: 'Cook', status: 'inactive', cleanStatus: 'terminated', telephone: '', birthday: '', hireDate: '2024-09-03', lastDay: '2026-10-01', terminationDate: '2026-10-01' },
  ];

  return {
    user: DEMO_USER,
    storeId: 'store_1687',
    storeName: 'PANDA EXPRESS 1687',
    associates,
    callIns: [
      {
        id: 'demo_callin_1',
        associateId: 'demo_assoc_alex',
        associateName: 'Demo Alex',
        date: today,
        categoryId: 'tardiness',
        subtypeId: 'tardy_minor',
        occurrenceType: 'tardy',
        type: 'Late/Tardy',
        points: 1,
        reason: 'Demo sample: arrived late',
        createdAt: now.toISOString(),
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
      {
        id: 'demo_callin_2',
        associateId: 'demo_assoc_blair',
        associateName: 'Demo Blair',
        date: today,
        categoryId: 'absence',
        subtypeId: 'absence_noshow',
        occurrenceType: 'ncns',
        type: 'No-Show',
        points: 1,
        reason: 'Demo sample: no call, no show',
        createdAt: now.toISOString(),
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
      {
        id: 'demo_callin_3',
        associateId: 'demo_assoc_casey',
        associateName: 'Demo Casey',
        date: today,
        categoryId: 'early_departure',
        subtypeId: 'early_walkout',
        occurrenceType: 'walkoff',
        type: 'Unexcused',
        points: 1,
        reason: 'Demo sample: left without approval',
        createdAt: now.toISOString(),
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
      {
        id: 'demo_callin_4',
        associateId: 'demo_assoc_dana',
        associateName: 'Demo Dana',
        date: today,
        categoryId: 'tardiness',
        subtypeId: 'tardy',
        occurrenceType: 'tardy',
        type: 'Late/Tardy',
        points: 1,
        reason: 'Demo sample: shift lead late — excluded from associate points',
        createdAt: now.toISOString(),
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
      {
        id: 'demo_callin_evan',
        associateId: 'demo_assoc_evan',
        associateName: 'Demo Evan',
        date: '2026-11-10',
        categoryId: 'tardiness',
        subtypeId: 'tardy',
        occurrenceType: 'tardy',
        type: 'Late/Tardy',
        points: 1,
        reason: 'Demo sample: archived associate tardy',
        createdAt: '2026-11-10T15:00:00.000Z',
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
      {
        id: 'demo_callin_fran',
        associateId: 'demo_assoc_fran',
        associateName: 'Demo Fran',
        date: '2026-09-20',
        categoryId: 'absence',
        subtypeId: 'absence_noshow',
        occurrenceType: 'ncns',
        type: 'No-Show',
        points: 1,
        reason: 'Demo sample: archived associate no-show',
        createdAt: '2026-09-20T15:00:00.000Z',
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
    ],
    workFiles: {
      demo_assoc_alex: {
        associateId: 'demo_assoc_alex',
        rows: [
          {
            id: 'demo_wf_1',
            date: today,
            key: 'F',
            details: 'Demo sample work-file row for Demo Alex',
            addedBy: { uid: 'demo_user', name: 'Demo' },
          },
        ],
        savedAt: now.toISOString(),
      },
      demo_assoc_evan: {
        associateId: 'demo_assoc_evan',
        rows: [
          {
            id: 'demo_wf_evan',
            date: '2026-11-10',
            key: 'F',
            details: 'Demo sample work-file row for archived Demo Evan',
            addedBy: { uid: 'demo_user', name: 'Demo' },
          },
        ],
        savedAt: '2026-11-15T12:00:00.000Z',
      },
      demo_assoc_fran: {
        associateId: 'demo_assoc_fran',
        rows: [
          {
            id: 'demo_wf_fran',
            date: '2026-09-20',
            key: 'A',
            details: 'Demo sample work-file row for terminated Demo Fran',
            addedBy: { uid: 'demo_user', name: 'Demo' },
          },
        ],
        savedAt: '2026-10-01T12:00:00.000Z',
      },
    },
    teamNotes: [
      {
        id: 'demo_note_1',
        title: 'Demo team note',
        category: 'General',
        body: 'This note exists only in Demo mode. Tap a photo to open it, then pinch to zoom.',
        pinned: true,
        attachments: [
          {
            id: 'demo_att_walkin',
            name: 'demo-walk-in.png',
            type: 'image/png',
            size: 18420,
            storageUrl: '/demo/note-photo-walkin.png',
          },
          {
            id: 'demo_att_prep',
            name: 'demo-prep-table.png',
            type: 'image/png',
            size: 17610,
            storageUrl: '/demo/note-photo-prep.png',
          },
        ],
        createdAt: now.toISOString(),
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
      {
        id: 'demo_note_evan',
        title: 'Demo Evan last day',
        category: 'HR',
        body: 'Demo Evan last day was 2026-11-15. Records stay in Archive.',
        pinned: false,
        attachments: [],
        createdAt: '2026-11-15T12:00:00.000Z',
        createdBy: { uid: 'demo_user', name: 'Demo' },
      },
    ],
    myNotes: [
      {
        id: 'demo_mynote_1',
        title: 'Demo my note',
        category: 'Reminder',
        body: 'Private demo note stored only in demo storage. Tap the photo to try the viewer.',
        pinned: false,
        attachments: [
          {
            id: 'demo_att_label',
            name: 'demo-label.png',
            type: 'image/png',
            size: 15200,
            storageUrl: '/demo/note-photo-label.png',
          },
        ],
        createdAt: now.toISOString(),
        ownerUid: 'demo_user',
        ownerEmail: 'demo@px1687.com',
      },
    ],
    tasks: [
      {
        id: 'demo_task_1',
        title: 'Demo task: restock sample cups',
        status: 'To Do',
        priority: 'Medium',
        assignee: 'Demo Blair',
        createdAt: now.toISOString(),
      },
      {
        id: 'demo_task_evan',
        title: 'Collect Demo Evan uniforms',
        status: 'To Do',
        priority: 'Medium',
        assignee: 'Demo Evan',
        createdAt: '2026-11-15T12:00:00.000Z',
      },
    ],
    announcements: [
      {
        id: 'demo_ann_1',
        title: 'Demo announcement',
        body: 'Sample announcement for Demo mode only.',
        priority: 'Normal',
        createdAt: now.toISOString(),
      },
    ],
    checklists: {
      [`${today}_opening`]: {
        items: [
          { id: 0, text: 'Demo: unlock sample building', checked: true },
          { id: 1, text: 'Demo: check sample temperatures', checked: false },
        ],
        updatedAt: now.toISOString(),
      },
    },
    customChecklists: [],
    uniforms: [
      {
        id: 'demo_uniform_1',
        associateId: 'demo_assoc_casey',
        associateName: 'Demo Casey',
        date: today,
        item: 'Shirt',
        status: 'open',
        issueType: 'missing',
        createdAt: now.toISOString(),
      },
    ],
    uniformInventory: [],
    managerUniformStock: [],
    associateUniformItems: [
      {
        id: 'demo_uitem_evan',
        associateId: 'demo_assoc_evan',
        associateName: 'Demo Evan',
        item: 'Shirt',
        size: 'M',
        color: 'Black',
        qty: 1,
        status: 'returned',
        issuedDate: '2026-05-01',
        returnedDate: '2026-11-15',
      },
      {
        id: 'demo_uitem_fran',
        associateId: 'demo_assoc_fran',
        associateName: 'Demo Fran',
        item: 'Apron',
        size: 'One Size',
        color: 'Black',
        qty: 1,
        status: 'returned',
        issuedDate: '2025-01-10',
        returnedDate: '2026-10-01',
      },
    ],
    uniformStockMoves: [],
    reviews: [
      {
        id: 'demo_review_evan',
        associateId: 'demo_assoc_evan',
        associateName: 'Demo Evan',
        date: '2026-08-01',
        overallRating: 3,
        categories: { Attendance: 3, Attitude: 4, Performance: 3, Teamwork: 3, 'Food Safety': 4 },
        comments: 'Demo sample review for archived Demo Evan',
        createdAt: '2026-08-01T12:00:00.000Z',
      },
      {
        id: 'demo_review_fran',
        associateId: 'demo_assoc_fran',
        associateName: 'Demo Fran',
        date: '2026-06-15',
        overallRating: 2,
        categories: { Attendance: 2, Attitude: 3, Performance: 2, Teamwork: 3, 'Food Safety': 3 },
        comments: 'Demo sample review for terminated Demo Fran',
        createdAt: '2026-06-15T12:00:00.000Z',
      },
    ],
    candidates: [
      { id: 'demo_cand_fran', name: 'Demo Fran', position: 'Cook', status: 'hired', date: '2024-08-20' },
    ],
    interviews: [
      {
        id: 'demo_interview_fran',
        candidateId: 'demo_cand_fran',
        candidateName: 'Demo Fran',
        position: 'Cook',
        date: '2024-08-22',
        interviewerName: 'Demo Manager',
      },
    ],
    lendBorrow: [],
    changeOrders: [],
    contacts: [
      { id: 'demo_contact_1', name: 'Demo District Manager', role: 'District Manager', phone: '', email: '', description: 'Sample contact', icon: 'building' },
    ],
    teamEvents: [],
    myEvents: [],
    dailyPlans: {},
    dbReady: false,
    dbMode: 'local',
    dbConnecting: false,
    needsRelogin: false,
  };
}

const DEMO_ARCHIVE_IDS = ['demo_assoc_harper', 'demo_assoc_evan', 'demo_assoc_fran'];

function mergeById(existing, incoming) {
  const list = Array.isArray(existing) ? [...existing] : [];
  const ids = new Set(list.map(item => item?.id).filter(Boolean));
  (incoming || []).forEach(item => {
    if (item?.id && !ids.has(item.id)) {
      list.push(item);
      ids.add(item.id);
    }
  });
  return list;
}

/** Add archive sample associates to an older demo session without touching live data. */
export function ensureDemoArchiveSeed(state, now = new Date()) {
  if (!state || !Array.isArray(state.associates)) return state;
  const seed = buildDemoSeed(now);
  const missingAssociates = seed.associates.filter(a =>
    DEMO_ARCHIVE_IDS.includes(a.id) && !state.associates.some(existing => existing.id === a.id)
  );
  if (missingAssociates.length === 0) return state;

  const workFiles = { ...(state.workFiles || {}) };
  missingAssociates.forEach(a => {
    if (seed.workFiles[a.id] && !workFiles[a.id]) workFiles[a.id] = seed.workFiles[a.id];
  });

  return {
    ...state,
    associates: [...state.associates, ...missingAssociates],
    callIns: mergeById(state.callIns, seed.callIns.filter(c => DEMO_ARCHIVE_IDS.includes(c.associateId))),
    workFiles,
    teamNotes: mergeById(state.teamNotes, seed.teamNotes.filter(n => n.id === 'demo_note_evan')),
    tasks: mergeById(state.tasks, seed.tasks.filter(t => t.id === 'demo_task_evan')),
    associateUniformItems: mergeById(state.associateUniformItems, seed.associateUniformItems),
    reviews: mergeById(state.reviews, seed.reviews),
    candidates: mergeById(state.candidates, seed.candidates),
    interviews: mergeById(state.interviews, seed.interviews),
  };
}
