/**
 * Demo-mode isolation for Panda Manager Hub.
 *
 * Demo never talks to Firebase. It also never reads or writes the real
 * persisted store cache. Real data stays under panda-manager-storage;
 * demo data lives under panda-manager-demo-storage.
 */

export const DEMO_UID = 'demo_user';
export const REAL_STORAGE_KEY = 'panda-manager-storage';
export const REAL_BACKUP_KEY = 'panda-manager-backup';
export const DEMO_STORAGE_KEY = 'panda-manager-demo-storage';
export const DEMO_BACKUP_KEY = 'panda-manager-demo-backup';
export const DEMO_SESSION_KEY = 'panda-demo-session';

const memorySession = new Map();
const memoryLocal = new Map();

function sessionStore() {
  try {
    if (typeof sessionStorage !== 'undefined') return sessionStorage;
  } catch {}
  return {
    getItem: (k) => (memorySession.has(k) ? memorySession.get(k) : null),
    setItem: (k, v) => { memorySession.set(k, String(v)); },
    removeItem: (k) => { memorySession.delete(k); },
  };
}

export function localStore() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {}
  return {
    getItem: (k) => (memoryLocal.has(k) ? memoryLocal.get(k) : null),
    setItem: (k, v) => { memoryLocal.set(k, String(v)); },
    removeItem: (k) => { memoryLocal.delete(k); },
  };
}

export function isDemoUser(user) {
  return user?.uid === DEMO_UID;
}

export function isDemoSession() {
  try {
    return sessionStore().getItem(DEMO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function startDemoSession() {
  sessionStore().setItem(DEMO_SESSION_KEY, '1');
}

export function endDemoSession() {
  sessionStore().removeItem(DEMO_SESSION_KEY);
}

export function clearDemoStorage(storage = localStore()) {
  try { storage.removeItem(DEMO_STORAGE_KEY); } catch {}
  try { storage.removeItem(DEMO_BACKUP_KEY); } catch {}
}

export function readJson(storage, key) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeJson(storage, key, value) {
  storage.setItem(key, JSON.stringify(value));
}

/** True when cloud reads/writes/listeners must be refused. */
export function cloudAccessBlocked() {
  return isDemoSession();
}

/**
 * Isolated persist adapter. Zustand passes the persist name, but this
 * adapter always reads/writes the active namespace so demo can never
 * land in the real cache.
 */
export function createIsolatedStorage(storage = localStore()) {
  const activeKey = () => (isDemoSession() ? DEMO_STORAGE_KEY : REAL_STORAGE_KEY);
  const activeBackup = () => (isDemoSession() ? DEMO_BACKUP_KEY : REAL_BACKUP_KEY);

  return {
    getItem: () => readJson(storage, activeKey()),
    setItem: (_name, value) => {
      try {
        writeJson(storage, activeKey(), value);
        writeJson(storage, activeBackup(), value);
      } catch (e) {
        console.warn('[PandaStore] Storage quota warning:', e?.message);
      }
    },
    removeItem: () => {
      try { storage.removeItem(activeKey()); } catch {}
    },
  };
}

export function realCachedAssociates(storage = localStore()) {
  const parsed = readJson(storage, REAL_STORAGE_KEY);
  const state = parsed?.state ?? parsed;
  return Array.isArray(state?.associates) ? state.associates : [];
}
