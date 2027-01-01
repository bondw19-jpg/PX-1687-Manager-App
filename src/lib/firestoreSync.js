import { loadOrCreateMemberProfile } from './memberRoles';
import { normalizeUserProfile } from './roles';
import { notifySaveError, notifySaveSuccess } from './saveToast';
import { cloudDocsToChecklistMap, mergeChecklists } from './checklistMerge';
import { cloudAccessBlocked } from './demoMode';

function demoBlocksCloud() {
  return cloudAccessBlocked();
}
// firestoreSync.js
// ─────────────────────────────────────────────────────────────────────────────
// Loaded dynamically the first time the user connects Firebase.
//
// KEY DESIGN DECISIONS:
// • Firestore is ALWAYS the source of truth once connected.
// • Private collections (myNotes, myEvents) are stored under users/{uid}/
//   so they are per-user and invisible to other team members.
// • Migration runs once PER UID (key includes uid) so each device/PWA
//   context only migrates its own localStorage data once. It never
//   overwrites existing Firestore docs (uses create-if-missing logic).
// • onSnapshot always applies Firestore data to state — no guards that
//   block updates when collections are empty. This ensures the PWA
//   (which has its own isolated localStorage) always loads from Firestore.
//
// STORAGE PATHS:
//   SHARED  (all team members):
//     stores/store_1687/associates/{id}
//     stores/store_1687/callIns/{id}
//     stores/store_1687/teamEvents/{id}
//     stores/store_1687/teamNotes/{id}
//     stores/store_1687/reviews/{id}
//     stores/store_1687/tasks/{id}
//     stores/store_1687/contacts/{id}
//     stores/store_1687/announcements/{id}
//     stores/store_1687/workFiles/{associateId}
//     stores/store_1687/checklists/{date_shift}
//
//   PRIVATE (per-user, only the owner can read/write):
//     users/{uid}/myNotes/{id}
//     users/{uid}/myEvents/{id}
// ─────────────────────────────────────────────────────────────────────────────

const STORE_ID = 'store_1687';

// Strip base64 dataUrls from attachment arrays before writing to Firestore.
// Firestore documents have a 1 MB size limit; a single base64-encoded image
// easily exceeds that and causes the write to fail silently, making the note
// disappear when onSnapshot overwrites state with the server's (broken) copy.
// We keep all other metadata (id, name, type, size, storageUrl) for display.
function stripAttachmentDataUrls(data) {
  if (!data || typeof data !== 'object') return data;
  if (!Array.isArray(data.attachments) || data.attachments.length === 0) return data;
  return {
    ...data,
    attachments: data.attachments.map(({ dataUrl: _dropped, ...rest }) => rest),
  };
}

// ── Firebase Storage upload ───────────────────────────────────────────────────
// Uploads a single attachment (base64 dataUrl) to Firebase Storage and returns
// the permanent public download URL.  Stored at:
//   team: noteAttachments/team/{noteId}/{attachmentId}
//   my:   noteAttachments/my/{uid}/{noteId}/{attachmentId}
// The uid-scoped private path lets Storage rules enforce that only the owner can
// read/write My Notes attachments.
//
// Returns { ...attachment, storageUrl } on success, or the original attachment
// on failure (non-fatal — preview will fall back to in-memory dataUrl).
// onProgress(pct: 0-100) is called during upload if provided.
export async function uploadNoteAttachment(attachment, noteId, scope = 'team', onProgress, uidOverride) {
  if (demoBlocksCloud()) return attachment;
  if (!attachment.dataUrl) return attachment; // nothing to upload
  try {
    const { ref, uploadBytesResumable, getDownloadURL } = await import('firebase/storage');
    const { getFirebaseModules } = await import('./firebase');
    const { storage } = await getFirebaseModules();
    if (!storage) {
      console.warn('[Storage] storage instance not available');
      return { ...attachment, _uploadError: true, _uploadErrorMsg: 'Storage not initialised' };
    }

    // Convert dataUrl → Blob for uploadBytesResumable (gives us progress events)
    const res  = await fetch(attachment.dataUrl);
    const blob = await res.blob();

    const ownerUid = uidOverride || _uid;
    const path = scope === 'my'
      ? `noteAttachments/my/${ownerUid}/${noteId}/${attachment.id}`
      : `noteAttachments/${scope}/${noteId}/${attachment.id}`;
    if (scope === 'my' && !ownerUid) {
      console.warn('[Storage] private note attachment upload skipped: no uid');
      return { ...attachment, _uploadError: true, _uploadErrorMsg: 'missing-user-id' };
    }
    const storageRef = ref(storage, path);
    const task       = uploadBytesResumable(storageRef, blob, { contentType: attachment.type });

    const storageUrl = await new Promise((resolve, reject) => {
      task.on(
        'state_changed',
        snap => {
          const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
          onProgress?.(pct);
        },
        (err) => {
          // Surface the exact Firebase Storage error code so it shows in the UI
          console.error('[Storage] upload error:', err?.code, err?.message);
          reject(err);
        },
        async () => {
          try { resolve(await getDownloadURL(task.snapshot.ref)); }
          catch (e) { reject(e); }
        }
      );
    });

    return { ...attachment, storageUrl };
  } catch (e) {
    const code = e?.code || e?.message || 'unknown';
    console.error('[Storage] uploadNoteAttachment failed:', code);
    return { ...attachment, _uploadError: true, _uploadErrorMsg: code };
  }
}

// Upload all attachments in a note that don't yet have a storageUrl.
// onFileProgress(fileName, pct, done, error) is called for each file.
// Returns the note with updated attachments (storageUrl added where uploaded).
export async function uploadNoteAttachments(note, scope = 'team', onFileProgress, uidOverride) {
  if (!Array.isArray(note.attachments) || note.attachments.length === 0) return note;
  const uploadedAttachments = await Promise.all(
    note.attachments.map(att => {
      if (att.storageUrl) return att; // already uploaded
      return uploadNoteAttachment(
        att, note.id, scope,
        pct => onFileProgress?.(att.name, pct, false, false, ''),
        uidOverride
      ).then(result => {
        const isError = !!result._uploadError;
        onFileProgress?.(att.name, 100, !isError, isError, result._uploadErrorMsg || '');
        return result;
      });
    })
  );
  return { ...note, attachments: uploadedAttachments };
}

let _db            = null;
let _uid           = null;
let _syncActive    = false;
let _unsubscribers = [];
let _heartbeatTimer = null; // interval ID for presence heartbeat

// ── Lazy Firebase init ────────────────────────────────────────────────────────
async function getDb() {
  if (_db) return _db;
  const { getFirebaseModules } = await import('./firebase');
  const { db } = await getFirebaseModules();
  _db = db;
  return _db;
}

export function getCurrentUid() { return _uid; }

// ── Shared collection path helpers ───────────────────────────────────────────
async function storeColl(name) {
  const { collection } = await import('firebase/firestore');
  const db = await getDb();
  return collection(db, 'stores', STORE_ID, name);
}

async function storeItem(name, id) {
  const { doc } = await import('firebase/firestore');
  const db = await getDb();
  return doc(db, 'stores', STORE_ID, name, id);
}

// ── Private user path helpers (users/{uid}/…) ─────────────────────────────────
async function userColl(uid, name) {
  const { collection } = await import('firebase/firestore');
  const db = await getDb();
  return collection(db, 'users', uid, name);
}

async function userItem(uid, name, id) {
  const { doc } = await import('firebase/firestore');
  const db = await getDb();
  return doc(db, 'users', uid, name, id);
}

// ── SHARED write helpers ──────────────────────────────────────────────────────

export async function fsSetItem(collName, id, data) {
  if (demoBlocksCloud()) return;
  try {
    const { setDoc, serverTimestamp } = await import('firebase/firestore');
    const ref = await storeItem(collName, id);
    const safe = stripAttachmentDataUrls(data);
    await setDoc(ref, { ...safe, _updatedAt: serverTimestamp() }, { merge: true });
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] set(${collName}/${id}):`, e?.code || e?.message);
    notifySaveError();
  }
}

export async function fsUpdateItem(collName, id, data) {
  if (demoBlocksCloud()) return;
  const safe = stripAttachmentDataUrls(data);
  try {
    const { updateDoc, serverTimestamp } = await import('firebase/firestore');
    const ref = await storeItem(collName, id);
    await updateDoc(ref, { ...safe, _updatedAt: serverTimestamp() });
    notifySaveSuccess();
  } catch {
    try {
      const { setDoc, serverTimestamp } = await import('firebase/firestore');
      const ref = await storeItem(collName, id);
      await setDoc(ref, { ...safe, _updatedAt: serverTimestamp() }, { merge: true });
      notifySaveSuccess();
    } catch (e2) {
      console.warn(`[FS] update(${collName}/${id}):`, e2?.code || e2?.message);
      notifySaveError();
    }
  }
}

export async function fsDeleteItem(collName, id) {
  if (demoBlocksCloud()) return;
  try {
    const { deleteDoc } = await import('firebase/firestore');
    const ref = await storeItem(collName, id);
    await deleteDoc(ref);
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] delete(${collName}/${id}):`, e?.code || e?.message);
    notifySaveError();
  }
}

// ── PRIVATE write helpers (users/{uid}/…) ─────────────────────────────────────

export async function fsSetPrivateItem(collName, id, data, uidOverride) {
  if (demoBlocksCloud()) return;
  const uid = uidOverride || _uid;
  if (!uid) {
    console.warn(`[FS] setPrivate(${collName}/${id}): no uid — skipping`);
    return;
  }
  try {
    const { setDoc, serverTimestamp } = await import('firebase/firestore');
    const ref = await userItem(uid, collName, id);
    const safe = stripAttachmentDataUrls(data);
    await setDoc(ref, { ...safe, _updatedAt: serverTimestamp() }, { merge: true });
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] setPrivate(${collName}/${id}):`, e?.code || e?.message);
    notifySaveError();
  }
}

export async function fsUpdatePrivateItem(collName, id, data, uidOverride) {
  if (demoBlocksCloud()) return;
  const uid = uidOverride || _uid;
  if (!uid) return;
  const safe = stripAttachmentDataUrls(data);
  try {
    const { updateDoc, serverTimestamp } = await import('firebase/firestore');
    const ref = await userItem(uid, collName, id);
    await updateDoc(ref, { ...safe, _updatedAt: serverTimestamp() });
    notifySaveSuccess();
  } catch {
    try {
      const { setDoc, serverTimestamp } = await import('firebase/firestore');
      const ref = await userItem(uid, collName, id);
      await setDoc(ref, { ...safe, _updatedAt: serverTimestamp() }, { merge: true });
      notifySaveSuccess();
    } catch (e2) {
      console.warn(`[FS] updatePrivate(${collName}/${id}):`, e2?.code || e2?.message);
      notifySaveError();
    }
  }
}

export async function fsDeletePrivateItem(collName, id, uidOverride) {
  if (demoBlocksCloud()) return;
  const uid = uidOverride || _uid;
  if (!uid) return;
  try {
    const { deleteDoc } = await import('firebase/firestore');
    const ref = await userItem(uid, collName, id);
    await deleteDoc(ref);
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] deletePrivate(${collName}/${id}):`, e?.code || e?.message);
    notifySaveError();
  }
}

// ── Checklist & WorkFile (special-shape shared docs) ─────────────────────────

export async function fsSaveChecklist(date, shift, items, updatedAt) {
  if (demoBlocksCloud()) return;
  try {
    const { setDoc, serverTimestamp, doc } = await import('firebase/firestore');
    const db = await getDb();
    const ref = doc(db, 'stores', STORE_ID, 'checklists', `${date}_${shift}`);
    await setDoc(ref, {
      date,
      shift,
      items,
      updatedAt: updatedAt || new Date().toISOString(),
      _updatedAt: serverTimestamp(),
    });
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] saveChecklist(${date}/${shift}):`, e?.code || e?.message);
    notifySaveError();
  }
}

export async function fsSaveCustomChecklist(cl) {
  if (demoBlocksCloud()) return;
  try {
    const { setDoc, serverTimestamp, doc } = await import('firebase/firestore');
    const db = await getDb();
    const ref = doc(db, 'stores', STORE_ID, 'customChecklists', cl.id);
    await setDoc(ref, { ...cl, _updatedAt: serverTimestamp() });
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] saveCustomChecklist(${cl.id}):`, e?.code || e?.message);
    notifySaveError();
  }
}

export async function fsDeleteCustomChecklist(id) {
  if (demoBlocksCloud()) return;
  try {
    const { deleteDoc, doc } = await import('firebase/firestore');
    const db = await getDb();
    await deleteDoc(doc(db, 'stores', STORE_ID, 'customChecklists', id));
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] deleteCustomChecklist(${id}):`, e?.code || e?.message);
    notifySaveError();
  }
}

export async function fsSaveWorkFile(associateId, fileData) {
  if (demoBlocksCloud()) return;
  try {
    const { setDoc, serverTimestamp, doc } = await import('firebase/firestore');
    const db = await getDb();
    const ref = doc(db, 'stores', STORE_ID, 'workFiles', associateId);
    await setDoc(ref, { associateId, ...fileData, _updatedAt: serverTimestamp() });
    notifySaveSuccess();
  } catch (e) {
    console.warn(`[FS] saveWorkFile(${associateId}):`, e?.code || e?.message);
    notifySaveError();
  }
}

// ── Presence system ────────────────────────────────────────────────────────────
// Writes a presence doc to stores/store_1687/presence/{uid} whenever the user
// is connected. The Admin panel subscribes to this collection live to show
// who is online.
//
// Fields written:
//   uid, name, email, role, isOnline, lastSeen (serverTimestamp), storeId
//
// "Online" = lastSeen within the last 3 minutes (heartbeat every 60s)
// ─────────────────────────────────────────────────────────────────────────────

export async function writePresence(uid, profile, isOnline = true) {
  if (demoBlocksCloud() || !uid) return;
  try {
    const { setDoc, serverTimestamp, doc } = await import('firebase/firestore');
    const db = await getDb();
    const ref = doc(db, 'stores', STORE_ID, 'presence', uid);
    await setDoc(ref, {
      uid,
      name:     (profile.name || profile.displayName || profile.email?.split('@')[0] || 'Unknown').trim().split(/\s+/)[0],
      email:    profile.email || '',
      role:     profile.role  || 'manager',
      storeId:  STORE_ID,
      isOnline,
      lastSeen: serverTimestamp(),
    }, { merge: true });
  } catch (e) {
    // Non-fatal — presence is best-effort
    console.warn('[FS] writePresence failed:', e?.code || e?.message);
  }
}

export async function writePresenceOffline(uid) {
  if (demoBlocksCloud() || !uid) return;
  try {
    const { updateDoc, serverTimestamp, doc } = await import('firebase/firestore');
    const db = await getDb();
    const ref = doc(db, 'stores', STORE_ID, 'presence', uid);
    await updateDoc(ref, { isOnline: false, lastSeen: serverTimestamp() });
  } catch {
    // Ignore — user may be offline anyway
  }
}

export function startPresenceHeartbeat(uid, profile) {
  stopPresenceHeartbeat(); // clear any existing timer
  if (!uid) return;
  // Write immediately, then every 60 seconds
  writePresence(uid, profile, true);
  _heartbeatTimer = setInterval(() => {
    writePresence(uid, profile, true);
  }, 60_000);
}

export function stopPresenceHeartbeat() {
  if (_heartbeatTimer) {
    clearInterval(_heartbeatTimer);
    _heartbeatTimer = null;
  }
}

// ── Batch import (first-time migration) ───────────────────────────────────────
// IMPORTANT: Uses { merge: false } equivalent — only sets docs that don't exist
// yet via getDoc check, so it never overwrites data already in Firestore.
// This is safe to run from any device (browser, PWA, new phone) without
// clobbering another device's more recent data.
export async function batchImportToFirestore(data, uid) {
  if (demoBlocksCloud()) return 0;
  const { setDoc, getDoc, serverTimestamp, doc } = await import('firebase/firestore');
  const db = await getDb();
  let count = 0;

  // Helper: only write if doc doesn't exist yet in Firestore
  async function writeIfMissing(ref, payload) {
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, { ...payload, _updatedAt: serverTimestamp() });
        count++;
      }
    } catch {}
  }

  // Shared collections
  const SHARED_COLLS = [
    'associates', 'callIns', 'teamEvents',
    'teamNotes', 'reviews', 'candidates', 'interviews', 'tasks', 'lendBorrow', 'changeOrders', 'uniforms', 'uniformInventory', 'managerUniformStock', 'associateUniformItems', 'uniformStockMoves', 'contacts', 'announcements',
  ];
  for (const coll of SHARED_COLLS) {
    const items = data[coll];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!item?.id) continue;
      const ref = doc(db, 'stores', STORE_ID, coll, item.id);
      await writeIfMissing(ref, item);
    }
  }

  // workFiles map
  if (data.workFiles && typeof data.workFiles === 'object') {
    for (const [associateId, fileData] of Object.entries(data.workFiles)) {
      if (!associateId || !fileData) continue;
      const ref = doc(db, 'stores', STORE_ID, 'workFiles', associateId);
      await writeIfMissing(ref, { associateId, ...fileData });
    }
  }

  // Private collections (only if uid available)
  if (uid) {
    for (const coll of ['myNotes', 'myEvents']) {
      const items = data[coll];
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (!item?.id) continue;
        const ref = doc(db, 'users', uid, coll, item.id);
        await writeIfMissing(ref, item);
      }
    }
  }

  return count;
}

// ── Batch FORCE import (used after restore/import) ────────────────────────────
// Same as batchImportToFirestore but ALWAYS overwrites — uses setDoc with merge:true
// so imported/restored data replaces whatever was in Firestore before.
// This is the correct behaviour after a manual import or restore from backup.
export async function batchForceToFirestore(data, uid) {
  if (demoBlocksCloud()) return 0;
  const { setDoc, serverTimestamp, doc } = await import('firebase/firestore');
  const db = await getDb();
  let count = 0;

  async function forceWrite(ref, payload) {
    try {
      await setDoc(ref, { ...payload, _updatedAt: serverTimestamp() }, { merge: true });
      count++;
    } catch (e) {
      console.warn('[FS] forceWrite failed:', e?.code || e?.message);
    }
  }

  const SHARED_COLLS = [
    'associates', 'callIns', 'teamEvents',
    'teamNotes', 'reviews', 'candidates', 'interviews', 'tasks', 'lendBorrow', 'changeOrders', 'uniforms', 'uniformInventory', 'managerUniformStock', 'associateUniformItems', 'uniformStockMoves', 'contacts', 'announcements',
  ];
  for (const coll of SHARED_COLLS) {
    const items = data[coll];
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!item?.id) continue;
      const ref = doc(db, 'stores', STORE_ID, coll, item.id);
      await forceWrite(ref, item);
    }
  }

  if (data.workFiles && typeof data.workFiles === 'object') {
    for (const [associateId, fileData] of Object.entries(data.workFiles)) {
      if (!associateId || !fileData) continue;
      const ref = doc(db, 'stores', STORE_ID, 'workFiles', associateId);
      await forceWrite(ref, { associateId, ...fileData });
    }
  }

  if (uid) {
    for (const coll of ['myNotes', 'myEvents']) {
      const items = data[coll];
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (!item?.id) continue;
        const ref = doc(db, 'users', uid, coll, item.id);
        await forceWrite(ref, item);
      }
    }
  }

  return count;
}

// ── Clear ALL private data for a user (emergency cleanup) ─────────────────────
// Deletes every document in users/{uid}/myNotes and users/{uid}/myEvents.
// Used when a prior race-condition bug wrote another user's content into this
// user's private Firestore collections. Safe to call while signed in — the
// onSnapshot listener will immediately fire and update state to [].
export async function clearAllPrivateData(uid) {
  if (demoBlocksCloud()) return 0;
  if (!uid) throw new Error('clearAllPrivateData: uid is required');
  const { getDocs, deleteDoc } = await import('firebase/firestore');

  let deleted = 0;
  for (const collName of ['myNotes', 'myEvents']) {
    try {
      const coll = await userColl(uid, collName);
      const snap = await getDocs(coll);
      await Promise.all(snap.docs.map(async (d) => {
        try { await deleteDoc(d.ref); deleted++; } catch (e) {
          console.warn(`[FS] clearPrivate delete(${collName}/${d.id}):`, e?.code || e?.message);
        }
      }));
    } catch (e) {
      console.warn(`[FS] clearPrivate getDocs(${collName}):`, e?.code || e?.message);
    }
  }
  console.log(`[FS] 🧹 clearAllPrivateData: deleted ${deleted} doc(s) for uid ${uid}`);
  return deleted;
}

// ── Cloud Snapshots (automatic full-state backups) ────────────────────────────
// A snapshot is a single point-in-time copy of all shared store data, written to:
//   stores/store_1687/backups/{id}     ← heavy: full data blob + metadata
//   stores/store_1687/backupMeta/{id}  ← light: metadata only (fast listing)
// Auto snapshots use a deterministic id `auto_YYYY-MM-DD`, so at most ONE is kept
// per calendar day (re-running the same day overwrites that day's doc). Manual
// snapshots use `manual_<timestamp>`. Snapshots are NEVER auto-deleted — old
// days accumulate so historical data is always recoverable.

const SNAPSHOT_COLLS = [
  'associates', 'callIns', 'teamEvents', 'teamNotes', 'reviews',
  'candidates', 'interviews', 'tasks', 'lendBorrow', 'changeOrders',
  'uniforms', 'uniformInventory', 'managerUniformStock', 'associateUniformItems', 'uniformStockMoves',
  'contacts', 'announcements',
];

// localStorage guard: remembers the last day this device wrote a daily snapshot.
const SNAPSHOT_LAST_KEY = 'panda-cloud-snapshot-last';

function ymdLocal(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildSnapshotPayload(state) {
  const data = {};
  for (const coll of SNAPSHOT_COLLS) {
    data[coll] = Array.isArray(state[coll]) ? state[coll].map(stripAttachmentDataUrls) : [];
  }
  data.workFiles = (state.workFiles && typeof state.workFiles === 'object') ? state.workFiles : {};
  data.checklists = (state.checklists && typeof state.checklists === 'object') ? state.checklists : {};
  data.customChecklists = Array.isArray(state.customChecklists) ? state.customChecklists : [];
  return data;
}

function snapshotCounts(data) {
  const counts = {};
  for (const coll of SNAPSHOT_COLLS) counts[coll] = Array.isArray(data[coll]) ? data[coll].length : 0;
  counts.workFiles = data.workFiles ? Object.keys(data.workFiles).length : 0;
  counts.customChecklists = Array.isArray(data.customChecklists) ? data.customChecklists.length : 0;
  return counts;
}

function snapshotTotal(counts) {
  return Object.values(counts).reduce((s, n) => s + (typeof n === 'number' ? n : 0), 0);
}

// Write a full-state snapshot to Firestore. Returns { id, recordTotal, counts, createdAt }.
export async function writeCloudSnapshot(state, meta = {}) {
  if (demoBlocksCloud()) return null;
  const { setDoc, serverTimestamp, doc } = await import('firebase/firestore');
  const db = await getDb();
  const now = new Date();
  const auto = !!meta.auto;
  const dayKey = meta.dayKey || ymdLocal(now);
  const id = auto ? `auto_${dayKey}` : `manual_${now.getTime()}`;

  const data = buildSnapshotPayload(state);
  const counts = snapshotCounts(data);
  const recordTotal = snapshotTotal(counts);

  const metaDoc = {
    id,
    auto,
    dayKey,
    createdAt: now.toISOString(),
    appVersion: meta.appVersion || '',
    createdBy: meta.createdBy || null,
    counts,
    recordTotal,
  };

  // Heavy doc: full data blob + metadata (read only on restore).
  await setDoc(doc(db, 'stores', STORE_ID, 'backups', id), {
    ...metaDoc,
    data,
    _updatedAt: serverTimestamp(),
  });
  // Light doc: metadata only, used for fast listing without downloading blobs.
  await setDoc(doc(db, 'stores', STORE_ID, 'backupMeta', id), {
    ...metaDoc,
    _updatedAt: serverTimestamp(),
  });

  console.log(`[FS] ☁️ Cloud snapshot written: ${id} (${recordTotal} records)`);
  return { id, recordTotal, counts, createdAt: metaDoc.createdAt };
}

// Write at most one automatic snapshot per calendar day per device.
export async function maybeWriteDailySnapshot(state, meta = {}) {
  if (demoBlocksCloud()) return null;
  try {
    const today = ymdLocal();
    if (localStorage.getItem(SNAPSHOT_LAST_KEY) === today) return null;
    const result = await writeCloudSnapshot(state, { ...meta, auto: true, dayKey: today });
    localStorage.setItem(SNAPSHOT_LAST_KEY, today);
    return result;
  } catch (e) {
    console.warn('[FS] daily snapshot skipped:', e?.code || e?.message);
    return null;
  }
}

// List snapshot metadata (newest first). Lightweight — no data blobs downloaded.
export async function listCloudSnapshots(max = 90) {
  if (demoBlocksCloud()) return [];
  const { getDocs, query, orderBy, limit, collection } = await import('firebase/firestore');
  const db = await getDb();
  const q = query(
    collection(db, 'stores', STORE_ID, 'backupMeta'),
    orderBy('createdAt', 'desc'),
    limit(max),
  );
  const snap = await getDocs(q);
  return snap.docs.map(d => d.data());
}

// Fetch a single snapshot's full data blob for restore.
export async function getCloudSnapshot(id) {
  if (demoBlocksCloud()) return null;
  const { getDoc, doc } = await import('firebase/firestore');
  const db = await getDb();
  const s = await getDoc(doc(db, 'stores', STORE_ID, 'backups', id));
  return s.exists() ? s.data() : null;
}

// ── Snapshot helpers ──────────────────────────────────────────────────────────
function subscribeCollection(collName, callback) {
  let unsub = () => {};
  if (demoBlocksCloud()) return () => {};
  (async () => {
    try {
      const { onSnapshot } = await import('firebase/firestore');
      const coll = await storeColl(collName);
      unsub = onSnapshot(
        coll,
        (snap) => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        (err)  => console.warn(`[FS] snapshot(${collName}):`, err?.code || err?.message)
      );
    } catch (e) {
      console.warn(`[FS] subscribe(${collName}):`, e?.message);
    }
  })();
  return () => unsub();
}

function subscribeUserCollection(uid, collName, callback) {
  let unsub = () => {};
  if (demoBlocksCloud()) return () => {};
  (async () => {
    try {
      const { onSnapshot } = await import('firebase/firestore');
      const coll = await userColl(uid, collName);
      unsub = onSnapshot(
        coll,
        (snap) => callback(snap.docs.map(d => ({ id: d.id, ...d.data() }))),
        (err)  => console.warn(`[FS] snapshot(users/${uid}/${collName}):`, err?.code || err?.message)
      );
    } catch (e) {
      console.warn(`[FS] subscribe(users/${uid}/${collName}):`, e?.message);
    }
  })();
  return () => unsub();
}

function subscribeWorkFiles(callback) {
  let unsub = () => {};
  if (demoBlocksCloud()) return () => {};
  (async () => {
    try {
      const { onSnapshot } = await import('firebase/firestore');
      const coll = await storeColl('workFiles');
      unsub = onSnapshot(
        coll,
        (snap) => {
          const map = {};
          snap.docs.forEach(d => { map[d.id] = d.data(); });
          callback(map);
        },
        (err) => console.warn(`[FS] snapshot(workFiles):`, err?.code || err?.message)
      );
    } catch (e) {
      console.warn(`[FS] subscribe(workFiles):`, e?.message);
    }
  })();
  return () => unsub();
}

// ── Main: init Firestore sync ─────────────────────────────────────────────────
export async function initFirestoreSync(set, get) {
  if (demoBlocksCloud() || get?.()?.user?.uid === 'demo_user') {
    if (set) set({ dbReady: false, dbMode: 'local', dbConnecting: false });
    return;
  }
  // Tear down any existing listeners (handles logout → login re-connect)
  if (_syncActive) {
    disconnectFirestore(set);
    // ── CRITICAL: Reset the auth-ready cache synchronously ───────────────────
    // disconnectFirestore() resets the cache asynchronously (via dynamic import
    // promise), which creates a race: the very next waitForAuthReady() call
    // below could still find the previous user's cached result and subscribe to
    // their private collections — making the new user see another account's
    // private notes and calendar events.
    // Awaiting resetAuthReadyPromise() here ensures the cache is cleared before
    // waitForAuthReady() is called, so it always produces a fresh auth result.
    const { resetAuthReadyPromise } = await import('./firebase');
    resetAuthReadyPromise();
  }

  try {
    console.log('[FS] Connecting…');

    // ── CRITICAL: Wait for Firebase Auth to restore the persisted session ────
    // In a PWA (or after any page reload) Firebase Auth needs ~100–2000ms to
    // read the session from IndexedDB and restore auth.currentUser.
    // If we start Firestore listeners BEFORE this completes, every read against
    // users/{uid}/myNotes hits PERMISSION DENIED (request.auth is null) and
    // the onSnapshot error handler silently swallows it — leaving myNotes empty.
    //
    // waitForAuthReady() waits for onAuthStateChanged to fire once, which is
    // the definitive signal that auth restoration is complete.
    const { waitForAuthReady, getFirebaseModules } = await import('./firebase');
    const firebaseUser = await waitForAuthReady();
    console.log('[FS] Auth confirmed:', firebaseUser?.uid || 'no firebase user');

    await getDb();

    // ── Use auth.currentUser as the authoritative UID ─────────────────────────
    // auth.currentUser is always live — it reflects whoever is actually signed
    // in right now, even if waitForAuthReady() somehow returned a stale cached
    // result from a prior session. This is the critical second line of defence
    // against one user's private data leaking to another account.
    const { auth } = await getFirebaseModules();
    const uid = auth.currentUser?.uid || firebaseUser?.uid || get().user?.uid || null;
    const currentEmail = auth.currentUser?.email || firebaseUser?.email || get().user?.email || null;
    _uid = uid;
    console.log('[FS] uid =', uid || '(none — shared data only)');

    // Clear private in-memory data before subscribing to the signed-in user's
    // private collections. This prevents a previous account's cached My Notes or
    // My Calendar entries from being visible while the new user's snapshots load.
    set({ myNotes: [], myEvents: [] });

    // If we have a uid from Firebase Auth but Zustand state has an older uid,
    // make sure Zustand user uid matches Firebase Auth uid.
    if (firebaseUser?.uid && get().user?.uid && firebaseUser.uid !== get().user?.uid) {
      console.warn('[FS] uid mismatch — Firebase:', firebaseUser.uid, '| Zustand:', get().user?.uid, '— using Firebase uid');
    }

    // ── Database-backed role profile ─────────────────────────────────────────
    // Hydrate the current signed-in user's role from stores/store_1687/members/{uid}.
    // Existing manager users default to Manager; the configured admin email defaults to Admin.
    if (firebaseUser?.uid) {
      try {
        const memberProfile = await loadOrCreateMemberProfile(firebaseUser, get().user || {});
        set(s => ({ user: normalizeUserProfile(memberProfile, s.user) }));
        console.log('[FS] Role profile loaded:', memberProfile.role);
      } catch (roleErr) {
        console.warn('[FS] Role profile load failed:', roleErr?.code || roleErr?.message);
        if (
          roleErr?.code === 'account-disabled' || roleErr?.message === 'account-disabled'
          || roleErr?.code === 'account-pending' || roleErr?.message === 'account-pending'
        ) {
          set({ needsRelogin: true, dbReady: false, dbMode: 'local' });
          throw roleErr;
        }
      }
    }

    // Migration key is PER UID so each user/device migrates independently
    // and a fresh PWA context for the same user doesn't re-run migration.
    const MIGRATED_KEY = uid
      ? `panda-fs-migrated-v4-${uid}`
      : 'panda-fs-migrated-v4-anon';
    const alreadyMigrated = !!localStorage.getItem(MIGRATED_KEY);

    // ── Shared collections ────────────────────────────────────────────────────
    const COLL_MAP = {
      associates:    'associates',
      callIns:       'callIns',
      teamEvents:    'teamEvents',
      teamNotes:     'teamNotes',
      reviews:       'reviews',
      candidates:    'candidates',
      interviews:    'interviews',
      lendBorrow:    'lendBorrow',
      changeOrders:  'changeOrders',
      tasks:         'tasks',
      uniforms:      'uniforms',
      uniformInventory: 'uniformInventory',
      managerUniformStock: 'managerUniformStock',
      associateUniformItems: 'associateUniformItems',
      uniformStockMoves: 'uniformStockMoves',
      contacts:      'contacts',
      announcements: 'announcements',
    };

    let snapshotsFired = 0;
    const TOTAL = Object.keys(COLL_MAP).length;

    for (const [stateKey, collName] of Object.entries(COLL_MAP)) {
      const unsub = subscribeCollection(collName, (items) => {
        // ALWAYS apply Firestore data — Firestore is the source of truth.
        // Before migration: keep local data if Firestore is empty (items=[])
        //   so existing local data isn't wiped before migration uploads it.
        // After migration: always apply even if empty (user deleted everything).
        if (items.length > 0 || alreadyMigrated) {
          // For note collections: preserve in-memory dataUrls.
          // Firestore strips dataUrls (1MB limit) so when onSnapshot fires
          // immediately after a write it would erase the attachment previews
          // that are still live in memory.  We merge by restoring any dataUrl
          // from the current state for items that share the same id.
          if (stateKey === 'teamNotes') {
            const existing = get().teamNotes || [];
            const dataUrlMap = {};
            existing.forEach(n => {
              if (Array.isArray(n.attachments)) {
                n.attachments.forEach(a => { if (a.id && a.dataUrl) dataUrlMap[a.id] = a.dataUrl; });
              }
            });
            const merged = items.map(n => ({
              ...n,
              attachments: Array.isArray(n.attachments)
                ? n.attachments.map(a => ({ ...a, dataUrl: a.dataUrl || dataUrlMap[a.id] || undefined }))
                : [],
            }));
            set({ teamNotes: merged });
          } else {
            set({ [stateKey]: items });
          }
        }

        snapshotsFired++;
        if (snapshotsFired === 1) {
          set({ dbReady: true, dbMode: 'firestore' });
          console.log('[FS] ✅ Connected — live sync active.');
        }
        if (snapshotsFired === TOTAL) {
          console.log('[FS] All shared collections loaded.');
        }
      });
      _unsubscribers.push(unsub);
    }

    // workFiles (shared)
    _unsubscribers.push(
      subscribeWorkFiles((map) => set({ workFiles: map }))
    );

    // checklists (shared) — previously written but never subscribed, so phones
    // could not see each other's shift-checklist progress.
    _unsubscribers.push(
      subscribeCollection('checklists', (docs) => {
        const cloudMap = cloudDocsToChecklistMap(docs);
        const merged = mergeChecklists(get().checklists, cloudMap);
        set({ checklists: merged });
      })
    );

    // customChecklists (shared)
    _unsubscribers.push(
      subscribeCollection('customChecklists', (items) => {
        if (items.length > 0 || alreadyMigrated) set({ customChecklists: items });
      })
    );

    // ── Private collections (users/{uid}/…) ──────────────────────────────────
    // Auth is confirmed ready above — onSnapshot for private collections will
    // succeed because Firebase Auth has already restored the token.
    // Firestore is unconditionally authoritative for private data:
    //   - items non-empty → update state with cloud notes ✅
    //   - items empty     → user has no cloud notes (correct — show empty) ✅
    //
    // OWNERSHIP FILTER: Due to a past race condition, items belonging to a
    // different user could have been written into this user's Firestore path
    // (users/{uid}/myNotes or myEvents). We classify every loaded item as
    // owned or contaminated using two explicit signals — checked in order:
    //   1. ownerUid present but ≠ uid           → contaminated (wrong account)
    //   2. ownerEmail present but ≠ currentEmail → contaminated (email cross-check)
    // Items with NEITHER field set are legacy data written before ownership
    // fields existed — they are assumed to belong to the path owner and kept.
    // Contaminated docs are silently deleted from Firestore and never shown.
    function classifyPrivateItems(items) {
      const owned = [];
      const contaminated = [];
      for (const item of items) {
        if (item.ownerUid && item.ownerUid !== uid) {
          contaminated.push(item); continue;
        }
        if (item.ownerEmail && currentEmail && item.ownerEmail !== currentEmail) {
          contaminated.push(item); continue;
        }
        owned.push(item);
      }
      return { owned, contaminated };
    }

    async function purgeContaminatedDocs(collName, contaminatedItems) {
      if (!contaminatedItems.length) return;
      console.warn(`[FS] 🧹 Auto-purging ${contaminatedItems.length} contaminated doc(s) from users/${uid}/${collName}`);
      const { deleteDoc } = await import('firebase/firestore');
      await Promise.all(
        contaminatedItems.map(async (item) => {
          try {
            const ref = await userItem(uid, collName, item.id);
            await deleteDoc(ref);
          } catch (e) {
            console.warn(`[FS] purge(${collName}/${item.id}):`, e?.code || e?.message);
          }
        })
      );
    }

    if (uid) {
      _unsubscribers.push(
        subscribeUserCollection(uid, 'myNotes', (items) => {
          const { owned, contaminated } = classifyPrivateItems(items);
          if (contaminated.length) purgeContaminatedDocs('myNotes', contaminated);

          // Same dataUrl-preservation logic as teamNotes above
          const existing = get().myNotes || [];
          const dataUrlMap = {};
          existing.forEach(n => {
            if (Array.isArray(n.attachments)) {
              n.attachments.forEach(a => { if (a.id && a.dataUrl) dataUrlMap[a.id] = a.dataUrl; });
            }
          });
          const merged = owned.map(n => ({
            ...n,
            attachments: Array.isArray(n.attachments)
              ? n.attachments.map(a => ({ ...a, dataUrl: a.dataUrl || dataUrlMap[a.id] || undefined }))
              : [],
          }));
          set({ myNotes: merged });
          console.log(`[FS] 🔒 myNotes loaded from cloud: ${owned.length} note(s)${contaminated.length ? ` (${contaminated.length} auto-purged)` : ''}`);
        })
      );
      _unsubscribers.push(
        subscribeUserCollection(uid, 'myEvents', (items) => {
          const { owned, contaminated } = classifyPrivateItems(items);
          if (contaminated.length) purgeContaminatedDocs('myEvents', contaminated);
          set({ myEvents: owned });
          console.log(`[FS] 🔒 myEvents loaded from cloud: ${owned.length} event(s)${contaminated.length ? ` (${contaminated.length} auto-purged)` : ''}`);
        })
      );
      console.log(`[FS] 🔒 Subscribed to private collections for uid: ${uid}`);
    } else {
      console.log('[FS] No uid — private collections (myNotes/myEvents) not subscribed.');
    }

    _syncActive = true;

    // ── Presence heartbeat ────────────────────────────────────────────────────
    // Write the user's presence immediately and refresh every 60 seconds.
    // This powers the "Who is online" list in the Admin panel.
    if (uid) {
      const userProfile = get().user || {};
      startPresenceHeartbeat(uid, userProfile);

      // Mark offline when the tab/PWA is closed or navigated away
      const handleOffline = () => writePresenceOffline(uid).catch(() => {});
      window.addEventListener('beforeunload', handleOffline);
      window.addEventListener('pagehide',     handleOffline);
      // Store cleanup ref so disconnectFirestore can remove it
      _unsubscribers.push(() => {
        window.removeEventListener('beforeunload', handleOffline);
        window.removeEventListener('pagehide',     handleOffline);
      });
    }

    // ── One-time migration per uid: upload local data that isn't in Firestore ─
    // Runs once per uid per browser context (browser and PWA each have their
    // own localStorage, so each will migrate its own local data independently).
    // Uses writeIfMissing so it never overwrites newer Firestore data.
    if (!alreadyMigrated) {
      try {
        const raw = localStorage.getItem('panda-manager-storage');
        if (raw) {
          const parsed = JSON.parse(raw);
          const data   = parsed?.state ?? parsed;
          const hasData = [
            'associates', 'callIns', 'teamNotes',
            'reviews', 'candidates', 'interviews', 'tasks', 'lendBorrow', 'changeOrders', 'uniforms', 'uniformInventory', 'managerUniformStock', 'associateUniformItems', 'uniformStockMoves', 'contacts', 'announcements',
          ].some(k => Array.isArray(data[k]) && data[k].length > 0);

          if (hasData) {
            console.log('[FS] Migrating shared local data → Firestore (create-only, no overwrites)…');
            // Do not migrate legacy flat-cache private data. Older versions stored
            // My Notes/My Calendar in shared browser storage with no reliable owner
            // marker, so importing those arrays during a different user's login can
            // copy one account's private data into another account.
            const dataWithoutLegacyPrivateCache = { ...data, myNotes: [], myEvents: [] };
            const count = await batchImportToFirestore(dataWithoutLegacyPrivateCache, uid);
            console.log(`[FS] ✅ Migrated ${count} new shared records.`);
          }
        }
        // Mark migration done for this uid in this browser context
        localStorage.setItem(MIGRATED_KEY, '1');
      } catch (me) {
        console.warn('[FS] Migration error (non-fatal):', me?.message);
      }
    }

  } catch (e) {
    console.warn('[FS] Connection failed:', e?.code || e?.message);
    set({ dbReady: false, dbMode: 'local' });
    _syncActive = false;
    throw e;
  }
}

// ── Disconnect ────────────────────────────────────────────────────────────────
export function disconnectFirestore(set) {
  // Stop heartbeat and mark user offline before tearing down listeners
  stopPresenceHeartbeat();
  if (_uid) writePresenceOffline(_uid).catch(() => {});

  _unsubscribers.forEach(fn => { try { fn(); } catch {} });
  _unsubscribers = [];
  _syncActive    = false;
  _db            = null;
  _uid           = null;
  if (set) set({ dbReady: false, dbMode: 'local' });
  // Reset auth-ready promise so the next sign-in gets a fresh auth check
  import('./firebase').then(({ resetAuthReadyPromise }) => resetAuthReadyPromise()).catch(() => {});
  console.log('[FS] Disconnected.');
}
