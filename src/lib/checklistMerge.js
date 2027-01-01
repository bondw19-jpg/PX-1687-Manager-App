/**
 * Merge local and cloud shift checklists.
 * Newest updatedAt wins per checklist/day key (`YYYY-MM-DD_shift`).
 * Legacy local values may be a bare items array.
 */

export function checklistItems(value) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.items)) return value.items;
  return [];
}

export function checklistUpdatedAt(value) {
  if (!value || Array.isArray(value)) return '';
  return value.updatedAt || timestampToIso(value._updatedAt) || '';
}

export function timestampToIso(value) {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value.toDate === 'function') {
    try { return value.toDate().toISOString(); } catch { return ''; }
  }
  if (typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000).toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return '';
}

export function normalizeChecklistRecord(value, fallbackUpdatedAt = '') {
  return {
    items: checklistItems(value),
    updatedAt: checklistUpdatedAt(value) || fallbackUpdatedAt || '',
  };
}

export function cloudDocsToChecklistMap(docs) {
  const map = {};
  (docs || []).forEach(doc => {
    if (!doc) return;
    const key = doc.id || (doc.date && doc.shift ? `${doc.date}_${doc.shift}` : '');
    if (!key) return;
    map[key] = {
      items: Array.isArray(doc.items) ? doc.items : [],
      updatedAt: doc.updatedAt || timestampToIso(doc._updatedAt) || '',
    };
  });
  return map;
}

/**
 * Merge two checklist maps. For each key, the record with the newer updatedAt wins.
 * If timestamps are missing or equal, keep the local copy when it has items,
 * otherwise take cloud. Local-only keys are kept (no automatic cloud overwrite).
 */
export function mergeChecklists(localMap, cloudMap) {
  const local = localMap && typeof localMap === 'object' ? localMap : {};
  const cloud = cloudMap && typeof cloudMap === 'object' ? cloudMap : {};
  const keys = new Set([...Object.keys(local), ...Object.keys(cloud)]);
  const merged = {};

  keys.forEach(key => {
    const hasLocal = Object.prototype.hasOwnProperty.call(local, key);
    const hasCloud = Object.prototype.hasOwnProperty.call(cloud, key);
    if (hasLocal && !hasCloud) {
      merged[key] = normalizeChecklistRecord(local[key]);
      return;
    }
    if (!hasLocal && hasCloud) {
      merged[key] = normalizeChecklistRecord(cloud[key]);
      return;
    }

    const localRec = normalizeChecklistRecord(local[key]);
    const cloudRec = normalizeChecklistRecord(cloud[key]);
    const localTs = localRec.updatedAt || '';
    const cloudTs = cloudRec.updatedAt || '';

    if (localTs && cloudTs) {
      merged[key] = cloudTs > localTs ? cloudRec : localRec;
      return;
    }
    if (cloudTs && !localTs) {
      merged[key] = cloudRec;
      return;
    }
    if (localTs && !cloudTs) {
      merged[key] = localRec;
      return;
    }
    merged[key] = localRec.items.length ? localRec : cloudRec;
  });

  return merged;
}
