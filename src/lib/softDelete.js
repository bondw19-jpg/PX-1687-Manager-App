/**
 * Soft-delete helpers. Existing records without `deleted` stay visible.
 * Nothing here removes documents — callers stamp deleted/deletedAt/deletedBy.
 */

export const SOFT_DELETE_RETENTION_DAYS = 30;

export function isDeleted(item) {
  return !!(item && item.deleted === true);
}

export function liveItems(items) {
  return (Array.isArray(items) ? items : []).filter(item => !isDeleted(item));
}

export function deletedItems(items) {
  return (Array.isArray(items) ? items : []).filter(isDeleted);
}

export function actorStamp(user) {
  if (!user) return null;
  const name = (user.name || user.email?.split('@')[0] || 'Unknown').trim().split(/\s+/)[0];
  return { uid: user.uid || null, name };
}

export function makeSoftDeletePatch(user, now = new Date()) {
  return {
    deleted: true,
    deletedAt: now.toISOString(),
    deletedBy: actorStamp(user),
  };
}

export function makeRestorePatch() {
  return {
    deleted: false,
    deletedAt: null,
    deletedBy: null,
  };
}

export function daysSinceDeleted(item, now = new Date()) {
  if (!item?.deletedAt) return 0;
  const then = new Date(item.deletedAt);
  if (Number.isNaN(then.getTime())) return 0;
  return Math.floor((now.getTime() - then.getTime()) / 86400000);
}

export function canPermanentlyDelete(item, now = new Date()) {
  return isDeleted(item) && daysSinceDeleted(item, now) >= SOFT_DELETE_RETENTION_DAYS;
}

/** Call-ins stay stored when an associate is deleted, but drop out of live lists. */
export function liveCallIns(callIns, associates) {
  const deletedAssociateIds = new Set(
    (associates || []).filter(isDeleted).map(a => a.id)
  );
  return liveItems(callIns).filter(c => !c.associateId || !deletedAssociateIds.has(c.associateId));
}

export function liveWorkFileRows(rows) {
  return liveItems(rows);
}

export function collectDeletedWorkFileRows(workFiles, associates) {
  const names = {};
  (associates || []).forEach(a => { if (a?.id) names[a.id] = a.name; });
  const out = [];
  Object.entries(workFiles || {}).forEach(([associateId, file]) => {
    (file?.rows || []).forEach(row => {
      if (!isDeleted(row)) return;
      out.push({
        ...row,
        associateId,
        associateName: names[associateId] || associateId,
        _kind: 'workFileRow',
      });
    });
  });
  return out;
}
