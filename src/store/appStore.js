import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { normalizeUserProfile } from '../lib/roles';
import { uniformSkuKey } from '../lib/uniformSku';
import {
  applyAddStock,
  applyAssociateStatus,
  applyIssue,
  applyReturn,
  applySetCount,
  applyTransfer,
  buildUniformView,
  findUniformWorkFileRows,
  isNonCompliantCheck,
  newUniformId,
  resolveAssociateName,
  STORE_LOCATION_ID,
  STOCK_MODEL,
  uniformWorkFileDetails,
} from '../lib/uniformStock';
import {
  getCallInPoints,
  getEffectivePoints,
  getWindowCallIns,
  getDisciplineLevel,
  getWorkFileKey,
  findWorkFileRowsForDeletedCallIn,
  getCallInDisplayLabel,
} from '../lib/attendancePoints';
import { todayLocalDate, isFutureLocalDate } from '../lib/localDate';
import { checklistItems } from '../lib/checklistMerge';
import { mergeWorkFileRows } from '../lib/workFileMerge';
import {
  liveWorkFileRows,
  makeRestorePatch,
  makeSoftDeletePatch,
} from '../lib/softDelete';
import {
  REAL_BACKUP_KEY,
  REAL_STORAGE_KEY,
  clearDemoStorage,
  cloudAccessBlocked,
  createIsolatedStorage,
  endDemoSession,
  isDemoSession,
  readJson,
  startDemoSession,
  localStore,
  DEMO_STORAGE_KEY,
} from '../lib/demoMode';
import { buildDemoSeed, DEMO_USER } from '../lib/demoSeed';

// Returns only the first name (first word) from a full name string
function firstName(str) {
  if (!str) return 'Unknown';
  return str.trim().split(/\s+/)[0];
}

// ─────────────────────────────────────────────────────────────────────────────
// AUTO-RECOVERY: if primary storage is missing, restore from rolling backup
// ─────────────────────────────────────────────────────────────────────────────
(function recoverStorageIfNeeded() {
  try {
    if (isDemoSession()) return;
    if (!localStorage.getItem(REAL_STORAGE_KEY)) {
      const backup = localStorage.getItem(REAL_BACKUP_KEY);
      if (backup) {
        console.log('[PandaStore] 🔄 Restoring from backup...');
        localStorage.setItem(REAL_STORAGE_KEY, backup);
      }
    }
  } catch {}
})();

// ─────────────────────────────────────────────────────────────────────────────
// SAFE STORAGE: writes to both primary key and a rolling backup key
// ─────────────────────────────────────────────────────────────────────────────
function createBackupStorage() {
  return createIsolatedStorage();
}

// ─────────────────────────────────────────────────────────────────────────────
// DEFAULT SEED DATA
// ─────────────────────────────────────────────────────────────────────────────
const defaultContacts = [
  { id: 'contact_1', name: 'District Manager',  role: 'District Manager',  phone: '', email: '', description: 'Add your DM contact info',        icon: 'building' },
  { id: 'contact_2', name: 'Health Department',  role: 'Health Department', phone: '', email: '', description: 'Local health inspection contact',   icon: 'hospital' },
  { id: 'contact_3', name: 'Panda Corporate HR', role: 'HR',               phone: '1-800-877-8988', email: 'hr@pandaexpress.com', description: 'Corporate HR line', icon: 'hr' },
  { id: 'contact_4', name: 'IT Support',         role: 'IT Support',       phone: '', email: '', description: 'Add IT support contact info',       icon: 'computer' },
];

const openingChecklist = [
  'Unlock & secure building, check exterior', 'Check alarm and security system',
  'Turn on all equipment (woks, fryers, steam tables)', 'Complete food safety temperature log',
  'Prep all required menu items per par levels', 'Set up front line with hot & cold food',
  'Stock serving utensils, trays, napkins, chopsticks', 'Set up drinks station (fountain, cups, lids, straws)',
  'Sanitize prep surfaces, line, and register area', 'Count and verify cash drawer',
  'Check online order tablets & kiosk operational', 'Verify team assignments and positions',
  'Confirm uniform compliance for all associates', "Brief team on daily specials and 86'd items",
  'Confirm manager on duty contact info posted',
];
const midChecklist = [
  'Check all food temperatures (hot & cold)', 'Restock front line items as needed',
  'Verify drink station supplies (cups, lids, straws)', 'Review and enforce break schedule',
  'Check dining room cleanliness', 'Restock napkins, utensils, chopsticks',
  'Monitor online order queue and tablets', 'Check restroom cleanliness and supplies',
  'Review labor and sales performance', 'Conduct mid-shift food safety check',
  'Confirm all equipment functioning properly', 'Address any customer complaints or issues',
];
const closingChecklist = [
  'Count and verify cash drawer & safe', 'Complete end-of-day sales report',
  'Shut down all cooking equipment safely', 'Cool and properly store all food items',
  'Complete thorough kitchen cleaning', 'Mop all floor areas',
  'Empty and clean all trash cans', 'Sanitize all prep surfaces and equipment',
  'Secure all doors and windows', 'Set alarm system',
  'Complete closing manager log', 'Verify all team members have clocked out',
  'Submit daily report to district manager',
];

// ─────────────────────────────────────────────────────────────────────────────
// STORE
// ─────────────────────────────────────────────────────────────────────────────
export const useAppStore = create(
  persist(
    (set, get) => {

      // ── Firestore write helpers ─────────────────────────────────────────────
      // Each helper checks dbMode first — if not 'firestore', it's a no-op.
      // The dynamic import is cached by the browser after the first call.
      // Shared collection helpers (stores/store_1687/…)
      const fsWrite = (coll, id, data) => {
        if (cloudAccessBlocked() || get().dbMode !== 'firestore') return;
        import('../lib/firestoreSync')
          .then(({ fsSetItem }) => fsSetItem(coll, id, data))
          .catch(() => {});
      };
      const fsUpdate = (coll, id, data) => {
        if (cloudAccessBlocked() || get().dbMode !== 'firestore') return;
        import('../lib/firestoreSync')
          .then(({ fsUpdateItem }) => fsUpdateItem(coll, id, data))
          .catch(() => {});
      };
      const fsDel = (coll, id) => {
        if (cloudAccessBlocked() || get().dbMode !== 'firestore') return;
        import('../lib/firestoreSync')
          .then(({ fsDeleteItem }) => fsDeleteItem(coll, id))
          .catch(() => {});
      };
      // Private user collection helpers (users/{uid}/…)
      // IMPORTANT: Private writes go to Firestore whenever the user is a real
      // signed-in account — regardless of dbMode. This ensures:
      // 1. PWA context (which starts in 'local' mode until auto-connect fires)
      //    still writes private notes to Firestore immediately.
      // 2. Writes that happen before the 800ms auto-connect delay still persist.
      // The firestoreSync module is lazy-loaded and has its own connection logic.
      const isRealUser = () => {
        const uid = get().user?.uid;
        return uid && uid !== 'demo_user';
      };
      const getPrivateOwner = () => {
        const user = get().user;
        const uid = user?.uid;
        if (!uid || uid === 'demo_user') return null;
        return { uid, email: user?.email || null };
      };
      const fsWritePrivate = (coll, id, data) => {
        if (cloudAccessBlocked()) return;
        const owner = getPrivateOwner();
        if (!owner) return;
        const payload = { ...data, ownerUid: owner.uid, ownerEmail: owner.email };
        import('../lib/firestoreSync')
          .then(({ fsSetPrivateItem }) => fsSetPrivateItem(coll, id, payload, owner.uid))
          .catch(() => {});
      };
      const fsUpdatePrivate = (coll, id, data) => {
        if (cloudAccessBlocked()) return;
        const owner = getPrivateOwner();
        if (!owner) return;
        const payload = { ...data, ownerUid: owner.uid, ownerEmail: owner.email };
        import('../lib/firestoreSync')
          .then(({ fsUpdatePrivateItem }) => fsUpdatePrivateItem(coll, id, payload, owner.uid))
          .catch(() => {});
      };
      const fsDelPrivate = (coll, id) => {
        if (cloudAccessBlocked() || !isRealUser()) return;
        const uid = get().user.uid;
        import('../lib/firestoreSync')
          .then(({ fsDeletePrivateItem }) => fsDeletePrivateItem(coll, id, uid))
          .catch(() => {});
      };

      const saveWorkFileState = (associateId, fileData) => {
        if (!associateId) return;
        set(s => ({ workFiles: { ...s.workFiles, [associateId]: fileData } }));
        if (!cloudAccessBlocked() && get().dbMode === 'firestore') {
          import('../lib/firestoreSync')
            .then(({ fsSaveWorkFile }) => fsSaveWorkFile(associateId, fileData))
            .catch(() => {});
        }
      };

      const stampDelete = () => makeSoftDeletePatch(get().user);
      const stampRestore = () => makeRestorePatch();

      const softDeleteShared = (stateKey, coll, id) => {
        const patch = stampDelete();
        set(s => ({
          [stateKey]: (s[stateKey] || []).map(item => item.id === id ? { ...item, ...patch } : item),
        }));
        fsUpdate(coll, id, patch);
      };

      const restoreShared = (stateKey, coll, id) => {
        const patch = stampRestore();
        set(s => ({
          [stateKey]: (s[stateKey] || []).map(item => item.id === id ? { ...item, ...patch } : item),
        }));
        fsUpdate(coll, id, patch);
      };

      const syncUniformCheckWorkFile = (check, previousCheck) => {
        if (!check) return;
        const associateIds = Array.from(new Set([check.associateId, previousCheck?.associateId].filter(Boolean)));
        associateIds.forEach(associateId => {
          const existing = get().workFiles[associateId] || { rows: [] };
          const rows = [...(existing.rows || [])];
          const linked = findUniformWorkFileRows(rows, { ...check, associateId, id: check.id, date: previousCheck?.date || check.date, item: previousCheck?.item || check.item });
          const shouldKeep = associateId === check.associateId && isNonCompliantCheck(check);
          if (shouldKeep) {
            const u = get().user;
            const nextRow = {
              id: linked[0]?.id || newUniformId('wf'),
              date: check.date,
              key: 'C',
              uniformCheckId: check.id,
              autoGenerated: true,
              source: 'uniform',
              details: uniformWorkFileDetails(check),
              addedBy: linked[0]?.addedBy || (u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null),
            };
            const without = rows.filter(row => !linked.some(match => match.id === row.id));
            saveWorkFileState(associateId, { ...existing, rows: [...without, nextRow], savedAt: new Date().toISOString() });
          } else if (linked.length > 0) {
            const removeIds = new Set(linked.map(row => row.id));
            saveWorkFileState(associateId, {
              ...existing,
              rows: rows.filter(row => !removeIds.has(row.id)),
              savedAt: new Date().toISOString(),
            });
          }
        });
      };

      const currentUniformView = () => buildUniformView({
        uniformInventory: get().uniformInventory || [],
        managerUniformStock: get().managerUniformStock || [],
        associateUniformItems: get().associateUniformItems || [],
        associates: get().associates || [],
        uniformStockMoves: get().uniformStockMoves || [],
      });

      const persistStockLine = (line, locations) => {
        const location = (locations || []).find(l => l.id === line.locationId);
        const isStore = line.locationId === STORE_LOCATION_ID;
        const collection = isStore ? 'uniformInventory' : 'managerUniformStock';
        const rows = isStore ? (get().uniformInventory || []) : (get().managerUniformStock || []);
        const skuKey = line.skuKey || uniformSkuKey(line);
        const matches = rows.filter(row => {
          if (row.convertedInto) return false;
          const rowSku = row.skuKey || uniformSkuKey(row);
          if (rowSku !== skuKey) return false;
          if (isStore) return !row.locationId || row.locationId === STORE_LOCATION_ID;
          const rowLoc = row.locationId || row.managerId || '';
          if (rowLoc && rowLoc === line.locationId) return true;
          return String(row.managerName || '').trim().toLowerCase() === String(location?.managerName || '').trim().toLowerCase();
        });
        const preferred = matches.find(row => row.stockModel === STOCK_MODEL || row.locationId) || matches[0];
        const payloadBase = {
          item: line.item,
          size: line.size,
          color: line.color || '',
          skuKey,
          qty: line.qty,
          onHandQty: line.qty,
          reorderPoint: line.reorderPoint || 0,
          notes: line.notes || '',
          stockModel: STOCK_MODEL,
          locationId: line.locationId,
          locationType: isStore ? 'store' : 'car',
          locationName: location?.name || (isStore ? 'Store closet' : ''),
          managerId: isStore ? '' : (location?.managerId || line.locationId),
          managerName: isStore ? '' : (location?.managerName || ''),
          updatedAt: new Date().toISOString(),
        };
        if (preferred) {
          if (isStore) {
            set(s => ({ uniformInventory: (s.uniformInventory || []).map(r => r.id === preferred.id ? { ...r, ...payloadBase } : r) }));
          } else {
            set(s => ({ managerUniformStock: (s.managerUniformStock || []).map(r => r.id === preferred.id ? { ...r, ...payloadBase } : r) }));
          }
          fsUpdate(collection, preferred.id, payloadBase);
          matches.filter(row => row.id !== preferred.id).forEach(dup => {
            const stamp = { convertedInto: preferred.id, updatedAt: new Date().toISOString() };
            if (isStore) {
              set(s => ({ uniformInventory: (s.uniformInventory || []).map(r => r.id === dup.id ? { ...r, ...stamp } : r) }));
            } else {
              set(s => ({ managerUniformStock: (s.managerUniformStock || []).map(r => r.id === dup.id ? { ...r, ...stamp } : r) }));
            }
            fsUpdate(collection, dup.id, stamp);
          });
          return preferred.id;
        }
        const doc = {
          id: newUniformId(isStore ? 'uniform_inventory' : 'manager_uniform_stock'),
          ...payloadBase,
          createdAt: new Date().toISOString(),
        };
        if (isStore) set(s => ({ uniformInventory: [doc, ...(s.uniformInventory || [])] }));
        else set(s => ({ managerUniformStock: [doc, ...(s.managerUniformStock || [])] }));
        fsWrite(collection, doc.id, doc);
        return doc.id;
      };

      const persistUniformMoves = (moves, previousMoves) => {
        const prevIds = new Set((previousMoves || []).map(m => m.id).filter(Boolean));
        (moves || []).forEach(move => {
          if (move.id && prevIds.has(move.id)) return;
          const doc = {
            ...move,
            id: move.id || newUniformId('uniform_move'),
            createdAt: move.createdAt || new Date().toISOString(),
          };
          set(s => ({ uniformStockMoves: [doc, ...(s.uniformStockMoves || []).filter(m => m.id !== doc.id)] }));
          fsWrite('uniformStockMoves', doc.id, doc);
        });
      };

      const persistAssociateItems = (items) => {
        (items || []).forEach(item => {
          if (!item.id) return;
          const existing = (get().associateUniformItems || []).find(row => row.id === item.id);
          if (!existing) {
            set(s => ({ associateUniformItems: [item, ...(s.associateUniformItems || [])] }));
            fsWrite('associateUniformItems', item.id, item);
          } else {
            set(s => ({ associateUniformItems: (s.associateUniformItems || []).map(row => row.id === item.id ? { ...row, ...item } : row) }));
            fsUpdate('associateUniformItems', item.id, item);
          }
        });
      };

      const commitUniformMutation = (result, { persistAllStock = false, changedLocationIds = [] } = {}) => {
        if (result?.error) return result;
        const view = result.view;
        const previousMoves = get().uniformStockMoves || [];
        const toPersist = persistAllStock
          ? view.stock
          : view.stock.filter(line => changedLocationIds.includes(line.locationId));
        toPersist.forEach(line => persistStockLine(line, view.locations));
        persistAssociateItems(view.associateItems);
        persistUniformMoves(view.moves, previousMoves);
        return result;
      };

      return {
      // ── Auth / Store Info ─────────────────────────────────────────────────
      user: null,
      storeId: 'store_1687',
      storeName: 'PANDA EXPRESS 1687',
      isOnline: true,
      setUser:      (user) => {
        const current = get();
        const normalized = user ? normalizeUserProfile(user, current.user) : null;
        const previousUid = current.user?.uid || null;
        const nextUid = normalized?.uid || null;
        const accountChanged = previousUid !== nextUid;

        if (accountChanged) {
          import('../lib/firestoreSync')
            .then(({ disconnectFirestore }) => disconnectFirestore(set))
            .catch(() => {});
        }

        set({
          user: normalized,
          // Private notes/calendar must never carry over between signed-in accounts.
          // Firestore will hydrate the correct user's data from users/{uid}/myNotes
          // and users/{uid}/myEvents after connectFirestore runs.
          ...(accountChanged ? {
            myNotes: [],
            myEvents: [],
            noteUploads: {},
            dbReady: false,
            dbMode: 'local',
            dbConnecting: false,
            needsRelogin: false,
          } : {}),
        });
      },
      setStoreId:   (id)   => set({ storeId: id }),
      setStoreName: (name) => set({ storeName: name }),
      setOnline:  (v)    => set({ isOnline: v }),

      // ── Mobile side-drawer open state (ephemeral, not persisted) ──────────
      mobileMenuOpen: false,
      setMobileMenuOpen: (v) => set({ mobileMenuOpen: v }),

      // ── Note attachment upload tracking ───────────────────────────────────
      // noteUploads: { [noteId]: { noteTitle, files: [{name, pct, done, error}], allDone } }
      noteUploads: {},
      _startNoteUpload: (noteId, noteTitle, fileNames) => {
        set(s => ({
          noteUploads: {
            ...s.noteUploads,
            [noteId]: {
              noteTitle,
              files: fileNames.map(name => ({ name, pct: 0, done: false, error: false })),
              allDone: false,
            },
          },
        }));
      },
      _updateNoteUploadFile: (noteId, fileName, pct, done = false, error = false, errorMsg = '') => {
        set(s => {
          const entry = s.noteUploads[noteId];
          if (!entry) return {};
          const files = entry.files.map(f =>
            f.name === fileName ? { ...f, pct: done ? 100 : pct, done, error, errorMsg } : f
          );
          const allDone = files.every(f => f.done || f.error);
          return { noteUploads: { ...s.noteUploads, [noteId]: { ...entry, files, allDone } } };
        });
      },
      _clearNoteUpload: (noteId) => {
        set(s => {
          const uploads = { ...s.noteUploads };
          delete uploads[noteId];
          return { noteUploads: uploads };
        });
      },

      // ── Associates ────────────────────────────────────────────────────────
      associates: [],
      addAssociate: (a) => {
        const u   = get().user;
        const doc = { ...a, id: `assoc_${Date.now()}`, createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null };
        set(s => ({ associates: [...s.associates, doc] }));
        fsWrite('associates', doc.id, doc);
      },
      updateAssociate: (id, d) => {
        set(s => ({ associates: s.associates.map(a => a.id === id ? { ...a, ...d } : a) }));
        fsUpdate('associates', id, d);
      },
      deleteAssociate: (id) => {
        // Soft-delete the associate only. Call-ins and the work file stay stored
        // and come back together when the associate is restored.
        softDeleteShared('associates', 'associates', id);
      },

      // ── Work Files (SHARED — synced to Firestore when connected) ─────────
      workFiles: {},
      saveWorkFile: (associateId, fileData) => {
        const u = get().user;
        const latest = get().workFiles[associateId] || { rows: [] };
        const incomingRows = Array.isArray(fileData?.rows) ? fileData.rows : (latest.rows || []);
        const openedRowIds = fileData?.openedRowIds || incomingRows.map(r => r.id);
        const mergedRows = mergeWorkFileRows({
          latestRows: latest.rows || [],
          openedRowIds,
          editedRows: incomingRows,
          deletedRowIds: fileData?.deletedRowIds || [],
          deletedRows: fileData?.deletedRows || [],
        });
        const enriched = {
          ...latest,
          ...fileData,
          rows: mergedRows,
          savedBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        delete enriched.openedRowIds;
        delete enriched.deletedRowIds;
        delete enriched.deletedRows;
        saveWorkFileState(associateId, enriched);
      },
      restoreWorkFileRow: (associateId, rowId) => {
        const existing = get().workFiles[associateId];
        if (!existing) return;
        const patch = stampRestore();
        const rows = (existing.rows || []).map(r => String(r.id) === String(rowId) ? { ...r, ...patch } : r);
        saveWorkFileState(associateId, { ...existing, rows, savedAt: new Date().toISOString() });
      },
      permanentlyDeleteWorkFileRow: (associateId, rowId) => {
        const existing = get().workFiles[associateId];
        if (!existing) return;
        const rows = (existing.rows || []).filter(r => String(r.id) !== String(rowId));
        saveWorkFileState(associateId, { ...existing, rows, savedAt: new Date().toISOString() });
      },

      // ── Call-Ins ──────────────────────────────────────────────────────────
      callIns: [],
      addCallIn: (c) => {
        if (isFutureLocalDate(c?.date)) return;
        const u   = get().user;
        const doc = { ...c, date: c.date || todayLocalDate(), id: `callin_${Date.now()}`, createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null };
        set(s => ({ callIns: [doc, ...s.callIns] }));
        fsWrite('callIns', doc.id, doc);

        // ── Auto Work File entry: log EVERY non-protected attendance event ──
        // Every call-in/attendance record (with points > 0) is automatically
        // written to the associate's Work File so managers always have a paper
        // trail — regardless of whether a discipline threshold has been crossed.
        // Protected / emergency categories (0 pts) are skipped.
        if (doc.associateId) {
          const catKey = getWorkFileKey(doc);
          // Skip protected / emergency (0 pts, no catKey)
          if (catKey) {
            const recent = getWindowCallIns(get().callIns, doc.associateId);
            const count  = recent.length;
            const pts    = getEffectivePoints(get().callIns, doc.associateId);
            const rawPts = recent.reduce((s, x) => s + getCallInPoints(x), 0);
            const recovery = Math.max(0, Math.round((rawPts - pts) * 10) / 10);

            const subtypeLabel = getCallInDisplayLabel(doc) || doc.type;
            const recoveryNote = recovery > 0 ? ` (−${recovery} pt recovery applied)` : '';
            const standing = getDisciplineLevel(pts);
            const disciplineNote = pts > 0 ? ` — ${standing.label}` : '';

            const newRow = {
              id:      Date.now() + Math.random(),
              date:    doc.date,
              key:     catKey,
              callInId: doc.id,
              autoGenerated: true,
              source: 'attendance',
              details: `Auto [PX Policy]: ${subtypeLabel} — incident #${count} / ${pts} pts in 6 months${recoveryNote}${disciplineNote}.${doc.reason ? ' Reason: ' + doc.reason : ''}${doc.managerNote ? ' Note: ' + doc.managerNote : ''}`,
              addedBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
            };
            const existing    = get().workFiles[doc.associateId] || { rows: [] };
            const updatedFile = { ...existing, rows: [...(existing.rows || []), newRow], savedAt: new Date().toISOString() };
            set(s => ({ workFiles: { ...s.workFiles, [doc.associateId]: updatedFile } }));
            if (!cloudAccessBlocked() && get().dbMode === 'firestore') {
              import('../lib/firestoreSync')
                .then(({ fsSaveWorkFile }) => fsSaveWorkFile(doc.associateId, updatedFile))
                .catch(() => {});
            }
          }
        }
      },
      deleteCallIn: (id) => {
        const callIn = get().callIns.find(c => c.id === id);
        softDeleteShared('callIns', 'callIns', id);

        if (callIn?.associateId) {
          const existing = get().workFiles[callIn.associateId];
          if (existing?.rows?.length) {
            const toRemove = findWorkFileRowsForDeletedCallIn(liveWorkFileRows(existing.rows), callIn);
            if (toRemove.length > 0) {
              const removeIds = new Set(toRemove.map(r => r.id));
              const patch = stampDelete();
              const updatedFile = {
                ...existing,
                rows: existing.rows.map(r => removeIds.has(r.id) ? { ...r, ...patch, callInId: r.callInId || callIn.id } : r),
                savedAt: new Date().toISOString(),
              };
              saveWorkFileState(callIn.associateId, updatedFile);
            }
          }
        }
      },

      // ── Lend / Borrow (SHARED) ────────────────────────────────────────────
      // Products lent to / borrowed from other Panda Express stores.
      // Records stay 'open' until settled as paid back or transferred.
      lendBorrow: [],
      addLendBorrow: (r) => {
        const u   = get().user;
        const doc = {
          direction: 'lent', otherStore: '', items: [], date: '', notes: '',
          ...r,
          status: 'open', settleMethod: null, settledAt: null, settledBy: null,
          id: `lb_${Date.now()}`, createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        set(s => ({ lendBorrow: [...s.lendBorrow, doc] }));
        fsWrite('lendBorrow', doc.id, doc);
      },
      updateLendBorrow: (id, d) => {
        set(s => ({ lendBorrow: s.lendBorrow.map(r => r.id === id ? { ...r, ...d } : r) }));
        fsUpdate('lendBorrow', id, d);
      },
      settleLendBorrow: (id, method) => {
        // Settle the WHOLE record. method: 'paid_back' | 'transferred'
        // Any items not yet individually settled are stamped with this method.
        const u  = get().user;
        const by = u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null;
        const at = new Date().toISOString();
        const r  = get().lendBorrow.find(x => x.id === id);
        if (!r) return;
        const items = (r.items || []).map(it =>
          it.settled ? it : { ...it, settled: { method, at, by } });
        const methods = [...new Set(items.map(it => it.settled.method))];
        const d = {
          items, status: 'settled',
          settleMethod: methods.length === 1 ? methods[0] : 'mixed',
          settledAt: at, settledBy: by,
        };
        set(s => ({ lendBorrow: s.lendBorrow.map(x => x.id === id ? { ...x, ...d } : x) }));
        fsUpdate('lendBorrow', id, d);
      },
      settleLendBorrowItem: (id, index, method) => {
        // Settle ONE item. If it was the last open item, the record settles too.
        // A record settled item-by-item with mixed methods gets settleMethod 'mixed'.
        const u  = get().user;
        const by = u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null;
        const at = new Date().toISOString();
        const r  = get().lendBorrow.find(x => x.id === id);
        if (!r) return;
        const items = (r.items || []).map((it, i) =>
          i === index ? { ...it, settled: { method, at, by } } : it);
        const allDone = items.length > 0 && items.every(it => it.settled);
        const methods = [...new Set(items.filter(it => it.settled).map(it => it.settled.method))];
        const d = allDone
          ? { items, status: 'settled',
              settleMethod: methods.length === 1 ? methods[0] : 'mixed',
              settledAt: at, settledBy: by }
          : { items };
        set(s => ({ lendBorrow: s.lendBorrow.map(x => x.id === id ? { ...x, ...d } : x) }));
        fsUpdate('lendBorrow', id, d);
      },
      unsettleLendBorrowItem: (id, index) => {
        // Undo a single item's settlement; the record reopens if it was settled.
        const r = get().lendBorrow.find(x => x.id === id);
        if (!r) return;
        const items = (r.items || []).map((it, i) => {
          if (i !== index) return it;
          const { settled, ...rest } = it;
          return rest;
        });
        const d = { items, status: 'open', settleMethod: null, settledAt: null, settledBy: null };
        set(s => ({ lendBorrow: s.lendBorrow.map(x => x.id === id ? { ...x, ...d } : x) }));
        fsUpdate('lendBorrow', id, d);
      },
      reopenLendBorrow: (id) => {
        // Reopen the whole record, clearing every item's settlement.
        const r = get().lendBorrow.find(x => x.id === id);
        if (!r) return;
        const items = (r.items || []).map(({ settled, ...rest }) => rest);
        const d = { items, status: 'open', settleMethod: null, settledAt: null, settledBy: null };
        set(s => ({ lendBorrow: s.lendBorrow.map(x => x.id === id ? { ...x, ...d } : x) }));
        fsUpdate('lendBorrow', id, d);
      },
      deleteLendBorrow: (id) => {
        softDeleteShared('lendBorrow', 'lendBorrow', id);
      },

      // ── Loomis Change Orders (SHARED) ─────────────────────────────────────
      // Change funds ordered from Loomis. Orders stay 'ordered' until the
      // drop-off is confirmed as received (stamps who confirmed and when).
      changeOrders: [],
      addChangeOrder: (o) => {
        const u   = get().user;
        const doc = {
          amountCents: 0, denominations: [], deliveryDate: '', notes: '',
          ...o,
          status: 'ordered', receivedAt: null, receivedBy: null,
          id: `co_${Date.now()}`, createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        set(s => ({ changeOrders: [...s.changeOrders, doc] }));
        fsWrite('changeOrders', doc.id, doc);
      },
      updateChangeOrder: (id, d) => {
        set(s => ({ changeOrders: s.changeOrders.map(o => o.id === id ? { ...o, ...d } : o) }));
        fsUpdate('changeOrders', id, d);
      },
      receiveChangeOrder: (id) => {
        const u = get().user;
        const d = {
          status: 'received', receivedAt: new Date().toISOString(),
          receivedBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        set(s => ({ changeOrders: s.changeOrders.map(o => o.id === id ? { ...o, ...d } : o) }));
        fsUpdate('changeOrders', id, d);
      },
      unreceiveChangeOrder: (id) => {
        const d = { status: 'ordered', receivedAt: null, receivedBy: null };
        set(s => ({ changeOrders: s.changeOrders.map(o => o.id === id ? { ...o, ...d } : o) }));
        fsUpdate('changeOrders', id, d);
      },
      deleteChangeOrder: (id) => {
        softDeleteShared('changeOrders', 'changeOrders', id);
      },

      // ── Calendar ──────────────────────────────────────────────────────────
      // teamEvents = SHARED (synced to stores/{storeId}/teamEvents)
      // myEvents   = PRIVATE (synced to users/{uid}/myEvents — per-account cloud backup)
      teamEvents: [], myEvents: [],
      addTeamEvent: (e) => {
        const u   = get().user;
        const doc = { ...e, id: `event_${Date.now()}`, createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null };
        set(s => ({ teamEvents: [...s.teamEvents, doc] }));
        fsWrite('teamEvents', doc.id, doc);
      },
      updateTeamEvent: (id, d) => {
        set(s => ({ teamEvents: s.teamEvents.map(e => e.id === id ? { ...e, ...d } : e) }));
        fsUpdate('teamEvents', id, d);
      },
      deleteTeamEvent: (id) => {
        set(s => ({ teamEvents: s.teamEvents.filter(e => e.id !== id) }));
        fsDel('teamEvents', id);
      },
      // myEvents — PRIVATE cloud backup (users/{uid}/myEvents)
      addMyEvent: (e) => {
        const owner = getPrivateOwner();
        if (!owner) return;
        const doc = { ...e, id: `myevent_${Date.now()}`, createdAt: new Date().toISOString(), ownerUid: owner.uid, ownerEmail: owner.email };
        set(s => ({ myEvents: [...s.myEvents, doc] }));
        fsWritePrivate('myEvents', doc.id, doc);
      },
      deleteMyEvent: (id) => {
        set(s => ({ myEvents: s.myEvents.filter(e => e.id !== id) }));
        fsDelPrivate('myEvents', id);
      },

      // ── Checklists (SHARED) ───────────────────────────────────────────────
      checklists: {},
      customChecklists: [],          // user-created checklists
      checklistDefaults: { opening: openingChecklist, mid: midChecklist, closing: closingChecklist },
      getChecklist: (date, shift) => {
        const key = `${date}_${shift}`;
        const stored = get().checklists[key];
        if (stored) return checklistItems(stored);
        const defaults = shift === 'opening' ? openingChecklist : shift === 'mid' ? midChecklist : closingChecklist;
        return defaults.map((text, i) => ({ id: i, text, checked: false }));
      },
      saveChecklist: (date, shift, items) => {
        const updatedAt = new Date().toISOString();
        const record = { items, updatedAt };
        set(s => ({ checklists: { ...s.checklists, [`${date}_${shift}`]: record } }));
        if (get().dbMode === 'firestore') {
          import('../lib/firestoreSync')
            .then(({ fsSaveChecklist }) => fsSaveChecklist(date, shift, items, updatedAt))
            .catch(() => {});
        }
      },

      // Custom checklists CRUD
      saveCustomChecklist: (cl) => {
        // cl = { id, name, items: [{id, text, checked}], createdAt, updatedAt }
        const enriched = { ...cl, updatedAt: new Date().toISOString() };
        set(s => ({
          customChecklists: s.customChecklists.some(c => c.id === enriched.id)
            ? s.customChecklists.map(c => c.id === enriched.id ? enriched : c)
            : [...s.customChecklists, enriched],
        }));
        if (get().dbMode === 'firestore') {
          import('../lib/firestoreSync')
            .then(({ fsSaveCustomChecklist }) => fsSaveCustomChecklist(enriched))
            .catch(() => {});
        }
      },
      deleteCustomChecklist: (id) => {
        const patch = stampDelete();
        set(s => ({
          customChecklists: s.customChecklists.map(c => c.id === id ? { ...c, ...patch } : c),
        }));
        if (get().dbMode === 'firestore') {
          import('../lib/firestoreSync')
            .then(({ fsSaveCustomChecklist }) => {
              const cl = get().customChecklists.find(c => c.id === id);
              if (cl) fsSaveCustomChecklist(cl);
            })
            .catch(() => {});
        }
      },

      // ── Notes ─────────────────────────────────────────────────────────────
      // teamNotes = SHARED (synced to stores/{storeId}/teamNotes)
      // myNotes   = PRIVATE (synced to users/{uid}/myNotes — per-account cloud backup)
      //
      // Attachment strategy:
      //  1. Note added to Zustand state immediately WITH dataUrl → instant preview
      //  2. Note written to Firestore immediately WITHOUT dataUrl (stripped) → note
      //     always exists after reload even before Storage upload finishes
      //  3. Storage upload runs in background; when done, Firestore doc is patched
      //     with storageUrl on each attachment → previews survive reload permanently
      teamNotes: [], myNotes: [],
      addTeamNote: (n) => {
        const u   = get().user;
        const doc = { ...n, id: `note_${Date.now()}`, createdAt: new Date().toISOString(), pinned: !!n.pinned, attachments: n.attachments || [],
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null };
        // Step 1: add to state immediately (with dataUrl for instant preview)
        set(s => ({ teamNotes: [doc, ...s.teamNotes] }));
        // Step 2: write to Firestore immediately (strips dataUrl — note persists even if Storage fails)
        fsWrite('teamNotes', doc.id, doc);
        // Step 3: upload attachments to Storage in background, then patch Firestore with storageUrls
        if (get().dbMode === 'firestore' && doc.attachments.some(a => a.dataUrl)) {
          const fileNames = doc.attachments.filter(a => a.dataUrl).map(a => a.name);
          get()._startNoteUpload(doc.id, doc.title, fileNames);
          import('../lib/firestoreSync').then(async ({ uploadNoteAttachments, fsUpdateItem }) => {
            const enriched = await uploadNoteAttachments(doc, 'team', (name, pct, done, error, errorMsg) => {
              get()._updateNoteUploadFile(doc.id, name, pct, done, error, errorMsg);
            });
            set(s => ({ teamNotes: s.teamNotes.map(n => n.id === doc.id ? { ...n, attachments: enriched.attachments } : n) }));
            fsUpdateItem('teamNotes', doc.id, { attachments: enriched.attachments });
            setTimeout(() => get()._clearNoteUpload(doc.id), 2500);
          }).catch(() => { get()._clearNoteUpload(doc.id); });
        }
      },
      updateTeamNote: (id, d) => {
        set(s => ({ teamNotes: s.teamNotes.map(n => n.id === id ? { ...n, ...d } : n) }));
        // Write to Firestore immediately (strips dataUrl)
        fsUpdate('teamNotes', id, d);
        // Upload any new attachments that have dataUrl but no storageUrl yet
        if (get().dbMode === 'firestore' && Array.isArray(d.attachments) && d.attachments.some(a => a.dataUrl && !a.storageUrl)) {
          const noteTitle = get().teamNotes.find(n => n.id === id)?.title || 'Note';
          const fileNames = d.attachments.filter(a => a.dataUrl && !a.storageUrl).map(a => a.name);
          get()._startNoteUpload(id, noteTitle, fileNames);
          import('../lib/firestoreSync').then(async ({ uploadNoteAttachments, fsUpdateItem }) => {
            const enriched = await uploadNoteAttachments({ id, attachments: d.attachments }, 'team', (name, pct, done, error, errorMsg) => {
              get()._updateNoteUploadFile(id, name, pct, done, error, errorMsg);
            });
            set(s => ({ teamNotes: s.teamNotes.map(n => n.id === id ? { ...n, attachments: enriched.attachments } : n) }));
            fsUpdateItem('teamNotes', id, { attachments: enriched.attachments });
            setTimeout(() => get()._clearNoteUpload(id), 2500);
          }).catch(() => { get()._clearNoteUpload(id); });
        }
      },
      deleteTeamNote: (id) => {
        softDeleteShared('teamNotes', 'teamNotes', id);
      },
      // myNotes — PRIVATE cloud backup (users/{uid}/myNotes)
      addMyNote: (n) => {
        const owner = getPrivateOwner();
        const isDemo = get().user?.uid === 'demo_user';
        if (!owner && !isDemo) return;
        const doc = {
          ...n,
          id: `mynote_${Date.now()}`,
          createdAt: new Date().toISOString(),
          pinned: !!n.pinned,
          attachments: n.attachments || [],
          ownerUid: owner?.uid || 'demo_user',
          ownerEmail: owner?.email || get().user?.email || null,
        };
        // Step 1 & 2: state update + immediate Firestore write (no dataUrl)
        set(s => ({ myNotes: [doc, ...s.myNotes] }));
        fsWritePrivate('myNotes', doc.id, doc);
        // Step 3: background Storage upload → patch storageUrls
        if (isRealUser() && doc.attachments.some(a => a.dataUrl)) {
          const uid = get().user.uid;
          const fileNames = doc.attachments.filter(a => a.dataUrl).map(a => a.name);
          get()._startNoteUpload(doc.id, doc.title, fileNames);
          import('../lib/firestoreSync').then(async ({ uploadNoteAttachments, fsUpdatePrivateItem }) => {
            const enriched = await uploadNoteAttachments(doc, 'my', (name, pct, done, error, errorMsg) => {
              get()._updateNoteUploadFile(doc.id, name, pct, done, error, errorMsg);
            }, uid);
            set(s => ({ myNotes: s.myNotes.map(n => n.id === doc.id ? { ...n, attachments: enriched.attachments } : n) }));
            fsUpdatePrivateItem('myNotes', doc.id, { attachments: enriched.attachments }, uid);
            setTimeout(() => get()._clearNoteUpload(doc.id), 2500);
          }).catch(() => { get()._clearNoteUpload(doc.id); });
        }
      },
      updateMyNote: (id, d) => {
        set(s => ({ myNotes: s.myNotes.map(n => n.id === id ? { ...n, ...d } : n) }));
        fsUpdatePrivate('myNotes', id, d);
        if (isRealUser() && Array.isArray(d.attachments) && d.attachments.some(a => a.dataUrl && !a.storageUrl)) {
          const uid = get().user.uid;
          const noteTitle = get().myNotes.find(n => n.id === id)?.title || 'Note';
          const fileNames = d.attachments.filter(a => a.dataUrl && !a.storageUrl).map(a => a.name);
          get()._startNoteUpload(id, noteTitle, fileNames);
          import('../lib/firestoreSync').then(async ({ uploadNoteAttachments, fsUpdatePrivateItem }) => {
            const enriched = await uploadNoteAttachments({ id, attachments: d.attachments }, 'my', (name, pct, done, error, errorMsg) => {
              get()._updateNoteUploadFile(id, name, pct, done, error, errorMsg);
            }, uid);
            set(s => ({ myNotes: s.myNotes.map(n => n.id === id ? { ...n, attachments: enriched.attachments } : n) }));
            fsUpdatePrivateItem('myNotes', id, { attachments: enriched.attachments }, uid);
            setTimeout(() => get()._clearNoteUpload(id), 2500);
          }).catch(() => { get()._clearNoteUpload(id); });
        }
      },
      deleteMyNote: (id) => {
        const patch = stampDelete();
        set(s => ({ myNotes: s.myNotes.map(n => n.id === id ? { ...n, ...patch } : n) }));
        fsUpdatePrivate('myNotes', id, patch);
      },

      // ── Reviews ───────────────────────────────────────────────────────────
      reviews: [],
      addReview: (r) => {
        const doc = { ...r, id: `review_${Date.now()}`, createdAt: new Date().toISOString() };
        set(s => ({ reviews: [doc, ...s.reviews] }));
        fsWrite('reviews', doc.id, doc);
      },
      updateReview: (id, d) => {
        set(s => ({ reviews: s.reviews.map(r => r.id === id ? { ...r, ...d } : r) }));
        fsUpdate('reviews', id, d);
      },
      deleteReview: (id) => {
        softDeleteShared('reviews', 'reviews', id);
      },

      // ── Candidates & Interviews ───────────────────────────────────────────
      candidates: [],
      interviews: [],
      addCandidate: (c) => {
        const u = get().user;
        const doc = {
          ...c,
          id: `candidate_${Date.now()}`,
          status: c.status || 'new',
          archived: false,
          createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        set(s => ({ candidates: [doc, ...(s.candidates || [])] }));
        fsWrite('candidates', doc.id, doc);
        return doc;
      },
      updateCandidate: (id, d) => {
        const payload = { ...d, updatedAt: new Date().toISOString() };
        set(s => ({ candidates: (s.candidates || []).map(c => c.id === id ? { ...c, ...payload } : c) }));
        fsUpdate('candidates', id, payload);
      },
      // Soft-archive only — never hard-delete candidate data.
      archiveCandidate: (id) => {
        const payload = { archived: true, updatedAt: new Date().toISOString() };
        set(s => ({ candidates: (s.candidates || []).map(c => c.id === id ? { ...c, ...payload } : c) }));
        fsUpdate('candidates', id, payload);
      },
      restoreCandidate: (id) => {
        const payload = { archived: false, updatedAt: new Date().toISOString() };
        set(s => ({ candidates: (s.candidates || []).map(c => c.id === id ? { ...c, ...payload } : c) }));
        fsUpdate('candidates', id, payload);
      },
      addInterview: (entry) => {
        const u = get().user;
        const doc = {
          ...entry,
          id: `interview_${Date.now()}`,
          createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        set(s => ({ interviews: [doc, ...(s.interviews || [])] }));
        fsWrite('interviews', doc.id, doc);
        // Moving a candidate into the pipeline when their first interview is logged.
        if (doc.candidateId) {
          const cand = (get().candidates || []).find(c => c.id === doc.candidateId);
          if (cand && (cand.status === 'new' || !cand.status)) {
            get().updateCandidate(doc.candidateId, { status: 'interviewing' });
          }
        }
        return doc;
      },
      updateInterview: (id, d) => {
        const payload = { ...d, updatedAt: new Date().toISOString() };
        set(s => ({ interviews: (s.interviews || []).map(i => i.id === id ? { ...i, ...payload } : i) }));
        fsUpdate('interviews', id, payload);
      },
      // Soft-archive only — never hard-delete interview history.
      archiveInterview: (id) => {
        const payload = { archived: true, updatedAt: new Date().toISOString() };
        set(s => ({ interviews: (s.interviews || []).map(i => i.id === id ? { ...i, ...payload } : i) }));
        fsUpdate('interviews', id, payload);
      },
      restoreInterview: (id) => {
        const payload = { archived: false, updatedAt: new Date().toISOString() };
        set(s => ({ interviews: (s.interviews || []).map(i => i.id === id ? { ...i, ...payload } : i) }));
        fsUpdate('interviews', id, payload);
      },
      deleteInterview: (id) => {
        softDeleteShared('interviews', 'interviews', id);
      },

      // ── Tasks ─────────────────────────────────────────────────────────────
      tasks: [],
      addTask: (t) => {
        const doc = { ...t, id: `task_${Date.now()}`, createdAt: new Date().toISOString() };
        set(s => ({ tasks: [doc, ...s.tasks] }));
        fsWrite('tasks', doc.id, doc);
      },
      updateTask: (id, d) => {
        set(s => ({ tasks: s.tasks.map(t => t.id === id ? { ...t, ...d } : t) }));
        fsUpdate('tasks', id, d);
      },
      deleteTask: (id) => {
        softDeleteShared('tasks', 'tasks', id);
      },

      // ── Uniforms ──────────────────────────────────────────────────────────
      uniforms: [],
      uniformInventory: [],
      managerUniformStock: [],
      associateUniformItems: [],
      uniformStockMoves: [],
      addUniformCheck: (entry) => {
        const u = get().user;
        const doc = {
          ...entry,
          id: newUniformId('uniform'),
          createdAt: new Date().toISOString(),
          createdBy: u ? { uid: u.uid, name: firstName(u.name || u.email?.split('@')[0]) } : null,
        };
        set(s => ({ uniforms: [doc, ...(s.uniforms || [])] }));
        fsWrite('uniforms', doc.id, doc);
        syncUniformCheckWorkFile(doc, null);
      },
      updateUniformCheck: (id, d) => {
        const previous = (get().uniforms || []).find(r => r.id === id) || null;
        const payload = { ...d, updatedAt: new Date().toISOString() };
        set(s => ({ uniforms: (s.uniforms || []).map(r => r.id === id ? { ...r, ...payload } : r) }));
        fsUpdate('uniforms', id, payload);
        const next = (get().uniforms || []).find(r => r.id === id);
        syncUniformCheckWorkFile(next, previous);
      },
      deleteUniformCheck: (id) => {
        const previous = (get().uniforms || []).find(r => r.id === id) || null;
        softDeleteShared('uniforms', 'uniforms', id);
        if (previous) syncUniformCheckWorkFile({ ...previous, issueType: 'compliant', status: 'compliant' }, previous);
      },
      addUniformInventoryItem: (entry) => {
        const base = { id: newUniformId('uniform_inventory'), ...entry, createdAt: new Date().toISOString() };
        const doc = { ...base, skuKey: uniformSkuKey(base) };
        set(s => ({ uniformInventory: [doc, ...(s.uniformInventory || [])] }));
        fsWrite('uniformInventory', doc.id, doc);
      },
      updateUniformInventoryItem: (id, d) => {
        const existing = (get().uniformInventory || []).find(r => r.id === id);
        const merged = { ...(existing || {}), ...d };
        const payload = { ...d, skuKey: uniformSkuKey(merged), updatedAt: new Date().toISOString() };
        set(s => ({ uniformInventory: (s.uniformInventory || []).map(r => r.id === id ? { ...r, ...payload } : r) }));
        fsUpdate('uniformInventory', id, payload);
      },
      deleteUniformInventoryItem: (id) => {
        set(s => ({ uniformInventory: (s.uniformInventory || []).filter(r => r.id !== id) }));
        fsDel('uniformInventory', id);
      },
      addManagerUniformStock: (entry) => {
        const base = { ...entry, id: newUniformId('manager_uniform_stock'), createdAt: new Date().toISOString() };
        const doc = { ...base, skuKey: uniformSkuKey(base) };
        set(s => ({ managerUniformStock: [doc, ...(s.managerUniformStock || [])] }));
        fsWrite('managerUniformStock', doc.id, doc);
      },
      updateManagerUniformStock: (id, d) => {
        const existing = (get().managerUniformStock || []).find(r => r.id === id);
        const merged = { ...(existing || {}), ...d };
        const payload = { ...d, skuKey: uniformSkuKey(merged), updatedAt: new Date().toISOString() };
        set(s => ({ managerUniformStock: (s.managerUniformStock || []).map(r => r.id === id ? { ...r, ...payload } : r) }));
        fsUpdate('managerUniformStock', id, payload);
      },
      deleteManagerUniformStock: (id) => {
        set(s => ({ managerUniformStock: (s.managerUniformStock || []).filter(r => r.id !== id) }));
        fsDel('managerUniformStock', id);
      },
      addAssociateUniformItem: (entry) => {
        const doc = { ...entry, id: newUniformId('associate_uniform_item'), createdAt: new Date().toISOString() };
        set(s => ({ associateUniformItems: [doc, ...(s.associateUniformItems || [])] }));
        fsWrite('associateUniformItems', doc.id, doc);
      },
      updateAssociateUniformItem: (id, d) => {
        const payload = { ...d, updatedAt: new Date().toISOString() };
        set(s => ({ associateUniformItems: (s.associateUniformItems || []).map(r => r.id === id ? { ...r, ...payload } : r) }));
        fsUpdate('associateUniformItems', id, payload);
      },
      deleteAssociateUniformItem: (id) => {
        set(s => ({ associateUniformItems: (s.associateUniformItems || []).filter(r => r.id !== id) }));
        fsDel('associateUniformItems', id);
      },
      receiveUniformStock: (entry) => {
        const view = currentUniformView();
        const result = applyAddStock(view, { ...entry, moveType: 'receive', date: entry.date || todayLocalDate() });
        return commitUniformMutation(result, { changedLocationIds: [entry.locationId] });
      },
      addUniformStock: (entry) => {
        const view = currentUniformView();
        const result = applyAddStock(view, { ...entry, moveType: 'receive', date: entry.date || todayLocalDate() });
        return commitUniformMutation(result, { changedLocationIds: [entry.locationId] });
      },
      setUniformStockCount: (entry) => {
        const view = currentUniformView();
        const result = applySetCount(view, { ...entry, date: entry.date || todayLocalDate() });
        return commitUniformMutation(result, { changedLocationIds: [entry.locationId] });
      },
      issueUniformToAssociate: (entry) => {
        const view = currentUniformView();
        const associateName = resolveAssociateName(get().associates, entry.associateId, entry.associateName);
        const location = view.locations.find(l => l.id === entry.locationId);
        const result = applyIssue(view, {
          ...entry,
          associateName,
          locationName: location?.name || entry.locationName,
          managerName: location?.managerName || '',
          date: entry.date || todayLocalDate(),
        });
        if (result.error) return result;
        result.associateItem.id = newUniformId('associate_uniform_item');
        result.associateItem.createdAt = new Date().toISOString();
        result.view.associateItems[0] = result.associateItem;
        return commitUniformMutation(result, { changedLocationIds: [entry.locationId] });
      },
      returnUniformFromAssociate: (entry) => {
        const view = currentUniformView();
        const item = view.associateItems.find(row => row.id === entry.associateItemId);
        const locationId = entry.locationId || item?.sourceLocationId || STORE_LOCATION_ID;
        const location = view.locations.find(l => l.id === locationId);
        const result = applyReturn(view, {
          ...entry,
          locationId,
          locationName: location?.name || '',
          date: entry.date || todayLocalDate(),
        });
        return commitUniformMutation(result, { changedLocationIds: [locationId] });
      },
      markUniformAssociateStatus: (entry) => {
        const view = currentUniformView();
        const result = applyAssociateStatus(view, { ...entry, date: entry.date || todayLocalDate() });
        return commitUniformMutation(result, { changedLocationIds: [] });
      },
      transferUniformStock: (entry) => {
        const view = currentUniformView();
        const result = applyTransfer(view, { ...entry, date: entry.date || todayLocalDate() });
        return commitUniformMutation(result, { changedLocationIds: [entry.fromLocationId, entry.toLocationId] });
      },
      deleteUniformStockLine: (locationId, skuKey) => {
        const view = currentUniformView();
        const line = view.stock.find(row => row.locationId === locationId && row.skuKey === skuKey);
        if (!line) return { error: 'Stock line not found.' };
        (line.recordIds || []).forEach(id => {
          if (locationId === STORE_LOCATION_ID) {
            set(s => ({ uniformInventory: (s.uniformInventory || []).filter(r => r.id !== id) }));
            fsDel('uniformInventory', id);
          } else {
            set(s => ({ managerUniformStock: (s.managerUniformStock || []).filter(r => r.id !== id) }));
            fsDel('managerUniformStock', id);
          }
        });
        return { ok: true };
      },
      convertLegacyUniformRecords: () => {
        if (cloudAccessBlocked() || isDemoSession()) return { error: 'Not available in demo.' };
        const view = currentUniformView();
        view.stock.forEach(line => persistStockLine(line, view.locations));
        return { ok: true, converted: view.stock.length };
      },

      // ── Contacts ──────────────────────────────────────────────────────────
      contacts: defaultContacts,
      addContact: (c) => {
        const doc = { ...c, id: `contact_${Date.now()}` };
        set(s => ({ contacts: [...s.contacts, doc] }));
        fsWrite('contacts', doc.id, doc);
      },
      updateContact: (id, d) => {
        set(s => ({ contacts: s.contacts.map(c => c.id === id ? { ...c, ...d } : c) }));
        fsUpdate('contacts', id, d);
      },
      deleteContact: (id) => {
        softDeleteShared('contacts', 'contacts', id);
      },

      // ── Announcements ─────────────────────────────────────────────────────
      announcements: [],
      addAnnouncement: (a) => {
        const doc = { ...a, id: `ann_${Date.now()}`, createdAt: new Date().toISOString() };
        set(s => ({ announcements: [doc, ...s.announcements] }));
        fsWrite('announcements', doc.id, doc);
      },
      deleteAnnouncement: (id) => {
        softDeleteShared('announcements', 'announcements', id);
      },

      // ── 5P7A local cache (survives reload / offline) ──────────────────────
      dailyPlans: {},
      saveDailyPlanLocal: (date, data) => {
        if (!date) return;
        const updatedAt = data?.updatedAt || new Date().toISOString();
        set(s => ({
          dailyPlans: {
            ...(s.dailyPlans || {}),
            [date]: {
              points: data?.points || {},
              actions: data?.actions || {},
              updatedAt,
            },
          },
        }));
      },

      // ── Recently deleted (restore / admin permanent delete) ───────────────
      restoreDeleted: (kind, id, extra = {}) => {
        const patch = stampRestore();
        if (kind === 'workFileRow') {
          get().restoreWorkFileRow(extra.associateId, id);
          return;
        }
        if (kind === 'myNotes') {
          set(s => ({ myNotes: (s.myNotes || []).map(n => n.id === id ? { ...n, ...patch } : n) }));
          fsUpdatePrivate('myNotes', id, patch);
          return;
        }
        if (kind === 'customChecklists') {
          set(s => ({
            customChecklists: (s.customChecklists || []).map(c => c.id === id ? { ...c, ...patch } : c),
          }));
          const cl = get().customChecklists.find(c => c.id === id);
          if (cl && get().dbMode === 'firestore') {
            import('../lib/firestoreSync').then(({ fsSaveCustomChecklist }) => fsSaveCustomChecklist(cl)).catch(() => {});
          }
          return;
        }
        if (kind === 'callIns') {
          restoreShared('callIns', 'callIns', id);
          const callIn = get().callIns.find(c => c.id === id);
          if (callIn?.associateId) {
            const existing = get().workFiles[callIn.associateId];
            if (existing?.rows?.length) {
              const rows = existing.rows.map(r => (
                r.deleted && (r.callInId === id || findWorkFileRowsForDeletedCallIn([r], callIn).length)
                  ? { ...r, ...patch }
                  : r
              ));
              saveWorkFileState(callIn.associateId, { ...existing, rows, savedAt: new Date().toISOString() });
            }
          }
          return;
        }
        const collMap = {
          associates: 'associates',
          teamNotes: 'teamNotes',
          tasks: 'tasks',
          announcements: 'announcements',
          reviews: 'reviews',
          contacts: 'contacts',
          interviews: 'interviews',
          changeOrders: 'changeOrders',
          uniforms: 'uniforms',
          lendBorrow: 'lendBorrow',
        };
        if (collMap[kind]) restoreShared(kind, collMap[kind], id);
      },
      permanentlyDelete: (kind, id, extra = {}) => {
        if (cloudAccessBlocked() || isDemoSession()) return;
        if (kind === 'workFileRow') {
          get().permanentlyDeleteWorkFileRow(extra.associateId, id);
          return;
        }
        if (kind === 'myNotes') {
          set(s => ({ myNotes: (s.myNotes || []).filter(n => n.id !== id) }));
          fsDelPrivate('myNotes', id);
          return;
        }
        if (kind === 'customChecklists') {
          set(s => ({ customChecklists: (s.customChecklists || []).filter(c => c.id !== id) }));
          if (get().dbMode === 'firestore') {
            import('../lib/firestoreSync').then(({ fsDeleteCustomChecklist }) => fsDeleteCustomChecklist(id)).catch(() => {});
          }
          return;
        }
        if (kind === 'associates') {
          const callInIds = (get().callIns || []).filter(c => c.associateId === id).map(c => c.id);
          set(s => ({
            associates: (s.associates || []).filter(a => a.id !== id),
            callIns: (s.callIns || []).filter(c => c.associateId !== id),
          }));
          fsDel('associates', id);
          callInIds.forEach(cid => fsDel('callIns', cid));
          if (get().workFiles?.[id] && get().dbMode === 'firestore') {
            import('../lib/firestoreSync').then(({ fsDeleteItem }) => fsDeleteItem('workFiles', id)).catch(() => {});
          }
          set(s => {
            const next = { ...(s.workFiles || {}) };
            delete next[id];
            return { workFiles: next };
          });
          return;
        }
        const collMap = {
          callIns: 'callIns',
          teamNotes: 'teamNotes',
          tasks: 'tasks',
          announcements: 'announcements',
          reviews: 'reviews',
          contacts: 'contacts',
          interviews: 'interviews',
          changeOrders: 'changeOrders',
          uniforms: 'uniforms',
          lendBorrow: 'lendBorrow',
        };
        if (!collMap[kind]) return;
        set(s => ({ [kind]: (s[kind] || []).filter(item => item.id !== id) }));
        fsDel(collMap[kind], id);
      },

      // ── Firebase sync status ──────────────────────────────────────────────
      dbReady: false,
      dbMode: 'local',      // 'local' | 'firestore'
      dbConnecting: false,  // true while the initial Firestore handshake is in progress
      needsRelogin: false,  // true if Firebase session expired (PWA needs re-login)

      enterDemoMode: () => {
        if (cloudAccessBlocked()) {
          const existing = readJson(localStore(), DEMO_STORAGE_KEY);
          if (existing?.state?.user?.uid === 'demo_user') return { ok: true };
        }
        startDemoSession();
        import('../lib/firestoreSync')
          .then(({ disconnectFirestore }) => disconnectFirestore(set))
          .catch(() => {});
        const saved = readJson(localStore(), DEMO_STORAGE_KEY);
        const savedState = saved?.state ?? saved;
        if (savedState?.user?.uid === 'demo_user' && Array.isArray(savedState.associates)) {
          set({
            ...buildDemoSeed(),
            ...savedState,
            user: DEMO_USER,
            dbReady: false,
            dbMode: 'local',
            dbConnecting: false,
          });
        } else {
          set(buildDemoSeed());
        }
        return { ok: true };
      },
      exitDemoMode: async () => {
        clearDemoStorage();
        endDemoSession();
        try {
          await useAppStore.persist.rehydrate();
        } catch {}
        const restored = useAppStore.getState();
        if (restored.user?.uid === 'demo_user') {
          set({ user: null, myNotes: [], myEvents: [], dbReady: false, dbMode: 'local' });
        } else {
          set({ dbReady: false, dbMode: 'local', dbConnecting: false });
        }
      },

      connectFirestore: async () => {
        if (cloudAccessBlocked() || get().user?.uid === 'demo_user') {
          set({ dbReady: false, dbMode: 'local', dbConnecting: false });
          return;
        }
        // Guard: don't start a second connection attempt while one is running
        if (get().dbConnecting) return;
        set({ dbConnecting: true, needsRelogin: false });
        try {
          const { initFirestoreSync } = await import('../lib/firestoreSync');
          await initFirestoreSync(set, get);
        } catch (e) {
          console.warn('[PandaStore] Firestore connect failed:', e?.message);
          // If the error is auth-related, set needsRelogin flag
          const code = e?.code || e?.message || '';
          if (code.includes('permission') || code.includes('auth') || code.includes('unauthenticated')) {
            set({ needsRelogin: true });
          }
        } finally {
          set({ dbConnecting: false });
        }
      },
    };
    },
    {
      name: 'panda-manager-storage',
      storage: createBackupStorage(),
      version: 12,
      migrate: (persistedState, fromVersion) => {
        const state = { ...(persistedState || {}) };
        if ((fromVersion ?? -1) < 1) {
          const posMap = { 'Team Member': 'FOH', 'Crew': 'BOH', 'Other': 'FOH' };
          if (Array.isArray(state.associates))
            state.associates = state.associates.map(a => ({ ...a, position: posMap[a.position] || a.position }));
        }
        if ((fromVersion ?? -1) < 2) {
          const addAtt = (notes) => Array.isArray(notes) ? notes.map(n => ({ attachments: [], ...n })) : [];
          state.teamNotes = addAtt(state.teamNotes);
          state.myNotes   = addAtt(state.myNotes);
        }
        if ((fromVersion ?? -1) < 3) {
          ['associates','callIns','teamEvents','myEvents','teamNotes','myNotes','reviews','tasks','uniforms','uniformInventory','managerUniformStock','associateUniformItems','contacts','announcements']
            .forEach(k => { if (!Array.isArray(state[k])) state[k] = []; });
          if (!state.checklists || typeof state.checklists !== 'object') state.checklists = {};
          if (!state.workFiles  || typeof state.workFiles  !== 'object') state.workFiles  = {};
          if (!Array.isArray(state.customChecklists)) state.customChecklists = [];
        }
        if ((fromVersion ?? -1) < 5) {
          state.user = state.user ? normalizeUserProfile(state.user) : null;
        }
        if ((fromVersion ?? -1) < 6) {
          // Privacy hardening: previous versions stored My Notes/My Calendar in
          // one shared browser cache. Clear legacy cached private data so it can
          // never appear under a different signed-in user after account switching.
          state.myNotes = [];
          state.myEvents = [];
        }
        if ((fromVersion ?? -1) < 7) {
          // Backfill a stable SKU key onto every uniform row so identity no longer
          // relies on live text matching. Idempotent and quantity-preserving: it
          // only adds/refreshes the skuKey field and never sums or removes rows.
          if (Array.isArray(state.uniformInventory))
            state.uniformInventory = state.uniformInventory.map(r => ({ ...r, skuKey: uniformSkuKey(r) }));
          if (Array.isArray(state.managerUniformStock))
            state.managerUniformStock = state.managerUniformStock.map(r => ({ ...r, skuKey: uniformSkuKey(r) }));
        }
        if ((fromVersion ?? -1) < 8) {
          // Candidate Interview Module: ensure the new shared arrays exist.
          if (!Array.isArray(state.candidates)) state.candidates = [];
          if (!Array.isArray(state.interviews)) state.interviews = [];
        }
        if ((fromVersion ?? -1) < 9) {
          // Lend/Borrow tracker: ensure the new shared array exists.
          if (!Array.isArray(state.lendBorrow)) state.lendBorrow = [];
        }
        if ((fromVersion ?? -1) < 10) {
          // Loomis change orders: ensure the new shared array exists.
          if (!Array.isArray(state.changeOrders)) state.changeOrders = [];
        }
        if ((fromVersion ?? -1) < 11) {
          if (!Array.isArray(state.uniformStockMoves)) state.uniformStockMoves = [];
        }
        if ((fromVersion ?? -1) < 12) {
          if (!state.dailyPlans || typeof state.dailyPlans !== 'object') state.dailyPlans = {};
        }
        return state;
      },
      merge: (persisted, current) => ({
        ...current,
        ...persisted,
        user: (() => {
          const raw = persisted?.user ? normalizeUserProfile(persisted.user, current.user) : current.user;
          if (!isDemoSession() && raw?.uid === 'demo_user') return null;
          return raw;
        })(),
        associates:    Array.isArray(persisted?.associates)    ? persisted.associates    : current.associates,
        callIns:       Array.isArray(persisted?.callIns)       ? persisted.callIns       : current.callIns,
        teamEvents:    Array.isArray(persisted?.teamEvents)    ? persisted.teamEvents    : current.teamEvents,
        teamNotes:     Array.isArray(persisted?.teamNotes)     ? persisted.teamNotes     : current.teamNotes,
        reviews:       Array.isArray(persisted?.reviews)       ? persisted.reviews       : current.reviews,
        candidates:    Array.isArray(persisted?.candidates)    ? persisted.candidates    : current.candidates,
        interviews:    Array.isArray(persisted?.interviews)    ? persisted.interviews    : current.interviews,
        lendBorrow:    Array.isArray(persisted?.lendBorrow)    ? persisted.lendBorrow    : current.lendBorrow,
        changeOrders:  Array.isArray(persisted?.changeOrders)  ? persisted.changeOrders  : current.changeOrders,
        tasks:         Array.isArray(persisted?.tasks)         ? persisted.tasks         : current.tasks,
        contacts:      Array.isArray(persisted?.contacts)      ? persisted.contacts      : current.contacts,
        uniforms:      Array.isArray(persisted?.uniforms)      ? persisted.uniforms      : current.uniforms,
        uniformInventory: Array.isArray(persisted?.uniformInventory) ? persisted.uniformInventory : current.uniformInventory,
        managerUniformStock: Array.isArray(persisted?.managerUniformStock) ? persisted.managerUniformStock : current.managerUniformStock,
        associateUniformItems: Array.isArray(persisted?.associateUniformItems) ? persisted.associateUniformItems : current.associateUniformItems,
        uniformStockMoves: Array.isArray(persisted?.uniformStockMoves) ? persisted.uniformStockMoves : current.uniformStockMoves,
        announcements: Array.isArray(persisted?.announcements) ? persisted.announcements : current.announcements,
        checklists:       (persisted?.checklists && typeof persisted.checklists === 'object') ? persisted.checklists : current.checklists,
        workFiles:        (persisted?.workFiles  && typeof persisted.workFiles  === 'object') ? persisted.workFiles  : current.workFiles,
        customChecklists: Array.isArray(persisted?.customChecklists) ? persisted.customChecklists : current.customChecklists,
        dailyPlans: (persisted?.dailyPlans && typeof persisted.dailyPlans === 'object') ? persisted.dailyPlans : current.dailyPlans,
        myNotes: isDemoSession() && Array.isArray(persisted?.myNotes) ? persisted.myNotes : current.myNotes,
        myEvents: isDemoSession() && Array.isArray(persisted?.myEvents) ? persisted.myEvents : current.myEvents,
      }),
      partialize: (state) => {
        // Strip base64 dataUrl from note attachments before writing to
        // localStorage — dataUrls can be several MB each and will quickly
        // exhaust the 5 MB localStorage quota, causing a QuotaExceededError
        // that silently corrupts the persisted store and makes notes disappear.
        // We keep all other attachment metadata (id, name, type, size) so the
        // UI can still display a placeholder for stored attachments.
        const stripDataUrls = (notes) =>
          Array.isArray(notes)
            ? notes.map(n => ({
                ...n,
                attachments: Array.isArray(n.attachments)
                  ? n.attachments.map(({ dataUrl: _dropped, ...rest }) => rest)
                  : [],
              }))
            : [];

        return {
          user:          state.user,
          storeId:       state.storeId,
          storeName:     state.storeName,
          associates:    state.associates,
          workFiles:     state.workFiles,
          callIns:       state.callIns,
          teamEvents:    state.teamEvents,
          checklists:       state.checklists,
          customChecklists: state.customChecklists,
          teamNotes:     stripDataUrls(state.teamNotes),
          reviews:       state.reviews,
          candidates:    state.candidates,
          interviews:    state.interviews,
          lendBorrow:    state.lendBorrow,
          changeOrders:  state.changeOrders,
          tasks:         state.tasks,
          uniforms:      state.uniforms,
          uniformInventory: state.uniformInventory,
          managerUniformStock: state.managerUniformStock,
          associateUniformItems: state.associateUniformItems,
          uniformStockMoves: state.uniformStockMoves,
          contacts:      state.contacts,
          announcements: state.announcements,
          dailyPlans:    state.dailyPlans,
          ...(isDemoSession() ? { myNotes: stripDataUrls(state.myNotes), myEvents: state.myEvents } : {}),
        };
      },
    }
  )
);
