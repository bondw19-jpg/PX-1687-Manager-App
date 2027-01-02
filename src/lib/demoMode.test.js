import { beforeEach, describe, expect, it, vi } from 'vitest';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => { map.clear(); },
  };
}

describe('demo isolation', () => {
  beforeEach(() => {
    globalThis.localStorage = memoryStorage();
    globalThis.sessionStorage = memoryStorage();
    vi.resetModules();
  });

  it('uses a different persistence key for demo than for the real store', async () => {
    const demo = await import('./demoMode.js');
    expect(demo.DEMO_STORAGE_KEY).not.toBe(demo.REAL_STORAGE_KEY);
    expect(demo.DEMO_STORAGE_KEY).toBe('panda-manager-demo-storage');
    expect(demo.REAL_STORAGE_KEY).toBe('panda-manager-storage');
  });

  it('never calls Firestore write or subscribe helpers while demo is active', async () => {
    const demo = await import('./demoMode.js');
    demo.startDemoSession();
    const fs = await import('./firestoreSync.js');

    await expect(fs.fsSetItem('associates', 'x', { id: 'x' })).resolves.toBeUndefined();
    await expect(fs.fsUpdateItem('associates', 'x', { name: 'Nope' })).resolves.toBeUndefined();
    await expect(fs.fsDeleteItem('associates', 'x')).resolves.toBeUndefined();
    await expect(fs.fsSaveChecklist('2027-01-01', 'opening', [])).resolves.toBeUndefined();
    await expect(fs.fsSaveWorkFile('demo_assoc_alex', { rows: [] })).resolves.toBeUndefined();
    await expect(fs.writePresence('demo_user', { name: 'Demo' })).resolves.toBeUndefined();
    await expect(fs.writeCloudSnapshot({ associates: [] })).resolves.toBeNull();
    await expect(fs.listCloudSnapshots()).resolves.toEqual([]);
    await expect(fs.getCloudSnapshot('auto_2027-01-01')).resolves.toBeNull();
    await expect(fs.initFirestoreSync(() => {}, () => ({ user: { uid: 'demo_user' } }))).resolves.toBeUndefined();
    await expect(fs.uploadNoteAttachment({ dataUrl: 'data:text/plain,hi' }, 'n1')).resolves.toEqual({ dataUrl: 'data:text/plain,hi' });
  });

  it('shows only sample data when demo starts with real cached data present', async () => {
    const demo = await import('./demoMode.js');
    const realPayload = {
      state: {
        user: null,
        associates: [{ id: 'real_1', name: 'Real Person' }],
        callIns: [{ id: 'real_call', associateName: 'Real Person' }],
      },
      version: 12,
    };
    localStorage.setItem(demo.REAL_STORAGE_KEY, JSON.stringify(realPayload));

    const { useAppStore } = await import('../store/appStore.js');
    useAppStore.getState().enterDemoMode();

    const names = useAppStore.getState().associates.map(a => a.name);
    expect(names).toContain('Demo Alex');
    expect(names).toContain('Demo Evan');
    expect(names).toContain('Demo Fran');
    expect(names).not.toContain('Real Person');
    expect(useAppStore.getState().user.uid).toBe('demo_user');

    const realAfter = JSON.parse(localStorage.getItem(demo.REAL_STORAGE_KEY));
    expect(realAfter.state.associates[0].name).toBe('Real Person');
  });

  it('leaves real cached data untouched after exiting demo', async () => {
    const demo = await import('./demoMode.js');
    const realPayload = {
      state: {
        user: null,
        associates: [{ id: 'real_1', name: 'Real Person' }],
        callIns: [],
      },
      version: 12,
    };
    localStorage.setItem(demo.REAL_STORAGE_KEY, JSON.stringify(realPayload));
    localStorage.setItem(demo.REAL_BACKUP_KEY, JSON.stringify(realPayload));

    const { useAppStore } = await import('../store/appStore.js');
    useAppStore.getState().enterDemoMode();
    useAppStore.getState().addAssociate({ name: 'Demo Temp', status: 'active' });
    await useAppStore.getState().exitDemoMode();

    const realAfter = JSON.parse(localStorage.getItem(demo.REAL_STORAGE_KEY));
    expect(realAfter.state.associates.map(a => a.name)).toEqual(['Real Person']);
    expect(localStorage.getItem(demo.DEMO_STORAGE_KEY)).toBeNull();
    expect(demo.isDemoSession()).toBe(false);
  });
});
