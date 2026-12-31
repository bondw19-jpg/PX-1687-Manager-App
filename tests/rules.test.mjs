import { readFileSync } from 'node:fs';
import { describe, it, before, after, beforeEach } from 'node:test';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from '@firebase/rules-unit-testing';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
} from 'firebase/firestore';
import { ref, uploadString, getBytes } from 'firebase/storage';

const STORE = 'store_1687';
const PROJECT_ID = 'demo-px-1687';

const ADMIN_UID = 'admin_bond';
const MANAGER_UID = 'manager_1';
const SHIFT_UID = 'shift_1';
const PENDING_UID = 'pending_1';
const STRANGER_UID = 'stranger_1';
const PRESENCE_UID = 'presence_only';

let testEnv;

function memberDoc(uid, overrides = {}) {
  return {
    uid,
    email: `${uid}@example.com`,
    name: uid,
    role: 'manager',
    storeId: STORE,
    status: 'active',
    disabled: false,
    ...overrides,
  };
}

async function seed() {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, 'stores', STORE, 'members', ADMIN_UID), memberDoc(ADMIN_UID, {
      email: 'bondw19@gmail.com',
      role: 'admin',
    }));
    await setDoc(doc(db, 'stores', STORE, 'members', MANAGER_UID), memberDoc(MANAGER_UID, {
      role: 'manager',
    }));
    await setDoc(doc(db, 'stores', STORE, 'members', SHIFT_UID), memberDoc(SHIFT_UID, {
      role: 'shift_lead',
    }));
    await setDoc(doc(db, 'stores', STORE, 'members', PENDING_UID), memberDoc(PENDING_UID, {
      role: 'manager',
      status: 'pending',
      disabled: true,
    }));
    await setDoc(doc(db, 'stores', STORE, 'presence', PRESENCE_UID), {
      uid: PRESENCE_UID,
      email: 'presence@example.com',
      role: 'admin',
      online: true,
    });
    await setDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1'), {
      id: 'assoc_1',
      name: 'Alex Associate',
    });
    await setDoc(doc(db, 'stores', STORE, 'workFiles', 'assoc_1'), {
      associateId: 'assoc_1',
      notes: 'confidential',
    });
    await setDoc(doc(db, 'stores', STORE, 'tasks', 'task_1'), {
      id: 'task_1',
      title: 'Restock cups',
    });
    await setDoc(doc(db, 'stores', STORE, 'checklists', '2026-12-31_opening'), {
      date: '2026-12-31',
      shift: 'opening',
      items: [],
    });
    await setDoc(doc(db, 'users', MANAGER_UID, 'myNotes', 'note_1'), {
      id: 'note_1',
      body: 'private',
    });
  });
}

function authed(uid, email) {
  return testEnv.authenticatedContext(uid, { email });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
    storage: {
      rules: readFileSync('storage.rules', 'utf8'),
      host: '127.0.0.1',
      port: 9199,
    },
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
  await seed();
});

describe('member creation and self-promotion', () => {
  it('blocks a new signup from creating an active admin member record', async () => {
    const db = authed(STRANGER_UID, 'stranger@example.com').firestore();
    await assertFails(setDoc(doc(db, 'stores', STORE, 'members', STRANGER_UID), memberDoc(STRANGER_UID, {
      email: 'stranger@example.com',
      role: 'admin',
      status: 'active',
      disabled: false,
    })));
  });

  it('blocks a new signup from creating an active manager member record', async () => {
    const db = authed(STRANGER_UID, 'stranger@example.com').firestore();
    await assertFails(setDoc(doc(db, 'stores', STORE, 'members', STRANGER_UID), memberDoc(STRANGER_UID, {
      email: 'stranger@example.com',
      role: 'manager',
      status: 'active',
      disabled: false,
    })));
  });

  it('allows a new signup to create only a pending no-access request', async () => {
    const db = authed(STRANGER_UID, 'stranger@example.com').firestore();
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'members', STRANGER_UID), memberDoc(STRANGER_UID, {
      email: 'stranger@example.com',
      role: 'manager',
      status: 'pending',
      disabled: true,
    })));
  });

  it('blocks a pending user from promoting themselves to active admin', async () => {
    const db = authed(PENDING_UID, `${PENDING_UID}@example.com`).firestore();
    await assertFails(updateDoc(doc(db, 'stores', STORE, 'members', PENDING_UID), {
      role: 'admin',
      status: 'active',
      disabled: false,
    }));
  });

  it('blocks an active manager from changing their own role', async () => {
    const db = authed(MANAGER_UID, `${MANAGER_UID}@example.com`).firestore();
    await assertFails(updateDoc(doc(db, 'stores', STORE, 'members', MANAGER_UID), {
      role: 'admin',
    }));
  });
});

describe('store data access', () => {
  it('blocks a signed-in non-member from reading store data', async () => {
    const db = authed(STRANGER_UID, 'stranger@example.com').firestore();
    await assertFails(getDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1')));
    await assertFails(getDocs(collection(db, 'stores', STORE, 'workFiles')));
  });

  it('blocks a presence-only user from reading store data', async () => {
    const db = authed(PRESENCE_UID, 'presence@example.com').firestore();
    await assertFails(getDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1')));
    await assertFails(getDoc(doc(db, 'stores', STORE, 'workFiles', 'assoc_1')));
    await assertFails(setDoc(doc(db, 'stores', STORE, 'presence', PRESENCE_UID), {
      uid: PRESENCE_UID,
      online: true,
    }, { merge: true }));
  });

  it('blocks a pending member from reading store data', async () => {
    const db = authed(PENDING_UID, `${PENDING_UID}@example.com`).firestore();
    await assertFails(getDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1')));
    await assertSucceeds(getDoc(doc(db, 'stores', STORE, 'members', PENDING_UID)));
  });
});

describe('admin member management', () => {
  it('lets an admin list members, change roles, approve pending users, and create members', async () => {
    const db = authed(ADMIN_UID, 'bondw19@gmail.com').firestore();
    await assertSucceeds(getDocs(collection(db, 'stores', STORE, 'members')));
    await assertSucceeds(updateDoc(doc(db, 'stores', STORE, 'members', MANAGER_UID), {
      role: 'shift_lead',
    }));
    await assertSucceeds(updateDoc(doc(db, 'stores', STORE, 'members', PENDING_UID), {
      status: 'active',
      disabled: false,
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'members', 'new_hire'), memberDoc('new_hire', {
      email: 'newhire@example.com',
      role: 'shift_lead',
    })));
    await assertSucceeds(deleteDoc(doc(db, 'stores', STORE, 'members', 'new_hire')));
  });

  it('blocks a manager from changing another member role', async () => {
    const db = authed(MANAGER_UID, `${MANAGER_UID}@example.com`).firestore();
    await assertFails(updateDoc(doc(db, 'stores', STORE, 'members', SHIFT_UID), {
      role: 'manager',
    }));
  });
});

describe('manager and shift lead daily work', () => {
  it('lets a manager read and write operational store data', async () => {
    const db = authed(MANAGER_UID, `${MANAGER_UID}@example.com`).firestore();
    await assertSucceeds(getDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1')));
    await assertSucceeds(getDoc(doc(db, 'stores', STORE, 'workFiles', 'assoc_1')));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'callIns', 'call_1'), {
      id: 'call_1',
      associateId: 'assoc_1',
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'tasks', 'task_1'), {
      id: 'task_1',
      title: 'Restock cups',
      status: 'Done',
    }, { merge: true }));
  });

  it('lets a shift lead use checklist, tasks, announcements, interviews, and 5P7A data', async () => {
    const db = authed(SHIFT_UID, `${SHIFT_UID}@example.com`).firestore();
    await assertSucceeds(getDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1')));
    await assertSucceeds(getDoc(doc(db, 'stores', STORE, 'tasks', 'task_1')));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'tasks', 'task_2'), {
      id: 'task_2',
      title: 'Wipe tables',
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'checklists', '2026-12-31_opening'), {
      date: '2026-12-31',
      shift: 'opening',
      items: [{ id: 1, checked: true }],
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'dailyPlan', '2026-12-31'), {
      date: '2026-12-31',
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'announcements', 'ann_1'), {
      id: 'ann_1',
      title: 'Huddle at 2',
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'candidates', 'cand_1'), {
      id: 'cand_1',
      name: 'Jamie',
    }));
    await assertSucceeds(setDoc(doc(db, 'stores', STORE, 'interviews', 'int_1'), {
      id: 'int_1',
      candidateId: 'cand_1',
    }));
  });

  it('blocks a shift lead from reading work files or writing associate records', async () => {
    const db = authed(SHIFT_UID, `${SHIFT_UID}@example.com`).firestore();
    await assertFails(getDoc(doc(db, 'stores', STORE, 'workFiles', 'assoc_1')));
    await assertFails(setDoc(doc(db, 'stores', STORE, 'associates', 'assoc_1'), {
      id: 'assoc_1',
      name: 'Changed',
    }));
    await assertFails(getDocs(collection(db, 'stores', STORE, 'members')));
  });
});

describe('private user data and storage', () => {
  it('keeps private users/{uid} data owner-only', async () => {
    const ownerDb = authed(MANAGER_UID, `${MANAGER_UID}@example.com`).firestore();
    const otherDb = authed(SHIFT_UID, `${SHIFT_UID}@example.com`).firestore();
    await assertSucceeds(getDoc(doc(ownerDb, 'users', MANAGER_UID, 'myNotes', 'note_1')));
    await assertFails(getDoc(doc(otherDb, 'users', MANAGER_UID, 'myNotes', 'note_1')));
  });

  it('lets active members use team attachments and blocks non-members', async () => {
    const managerStorage = authed(MANAGER_UID, `${MANAGER_UID}@example.com`).storage();
    const strangerStorage = authed(STRANGER_UID, 'stranger@example.com').storage();
    const pendingStorage = authed(PENDING_UID, `${PENDING_UID}@example.com`).storage();
    const teamRef = ref(managerStorage, 'noteAttachments/team/note_1/file_1');

    await assertSucceeds(uploadString(teamRef, 'hello team'));
    await assertSucceeds(getBytes(teamRef));
    await assertFails(uploadString(ref(strangerStorage, 'noteAttachments/team/note_1/file_2'), 'nope'));
    await assertFails(getBytes(ref(strangerStorage, 'noteAttachments/team/note_1/file_1')));
    await assertFails(getBytes(ref(pendingStorage, 'noteAttachments/team/note_1/file_1')));
  });

  it('keeps private note attachments owner-only', async () => {
    const ownerStorage = authed(MANAGER_UID, `${MANAGER_UID}@example.com`).storage();
    const otherStorage = authed(ADMIN_UID, 'bondw19@gmail.com').storage();
    const privateRef = ref(ownerStorage, `noteAttachments/my/${MANAGER_UID}/note_1/file_1`);
    await assertSucceeds(uploadString(privateRef, 'secret'));
    await assertFails(getBytes(ref(otherStorage, `noteAttachments/my/${MANAGER_UID}/note_1/file_1`)));
  });
});
