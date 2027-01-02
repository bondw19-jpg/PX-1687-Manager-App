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
    associateUniformItems: [],
    uniformStockMoves: [],
    reviews: [],
    candidates: [],
    interviews: [],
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
