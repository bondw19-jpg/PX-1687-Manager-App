/**
 * Merge a work-file save against the latest stored rows so a stale modal
 * cannot drop rows that arrived while it was open (for example auto call-in rows).
 *
 * openedRowIds: row ids present when the modal opened
 * editedRows:   rows currently in the modal (including new blank rows)
 * deletedRowIds: ids the user removed in this modal session
 */

function rowId(row) {
  return row && row.id != null ? String(row.id) : '';
}

export function mergeWorkFileRows({
  latestRows = [],
  openedRowIds = [],
  editedRows = [],
  deletedRowIds = [],
  deletedRows = [],
} = {}) {
  const opened = new Set((openedRowIds || []).map(String));
  const deleted = new Set((deletedRowIds || []).map(String));
  const editedById = new Map();
  (editedRows || []).forEach(row => {
    const id = rowId(row);
    if (id) editedById.set(id, row);
  });

  const result = [];
  const seen = new Set();

  (latestRows || []).forEach(row => {
    const id = rowId(row);
    if (!id || seen.has(id)) return;
    seen.add(id);

    if (deleted.has(id)) {
      const deletedCopy = (deletedRows || []).find(r => rowId(r) === id) || row;
      result.push({
        ...row,
        ...deletedCopy,
        id: row.id,
        deleted: true,
        deletedAt: row.deletedAt || deletedCopy.deletedAt || new Date().toISOString(),
      });
      return;
    }

    if (!opened.has(id)) {
      // Added after the modal opened — keep the latest copy.
      result.push(row);
      return;
    }

    if (editedById.has(id)) {
      const edited = editedById.get(id);
      result.push({ ...row, ...edited, id: row.id });
      return;
    }

    // Opened, still in latest, missing from the modal, and not explicitly deleted:
    // keep it so a stale save cannot wipe it.
    result.push(row);
  });

  (editedRows || []).forEach(row => {
    const id = rowId(row);
    if (!id || seen.has(id) || deleted.has(id)) return;
    seen.add(id);
    result.push(row);
  });

  // Rows deleted before they were ever saved still need a recoverable record.
  (deletedRows || []).forEach(row => {
    const id = rowId(row);
    if (!id || seen.has(id)) return;
    seen.add(id);
    result.push({
      ...row,
      deleted: true,
      deletedAt: row.deletedAt || new Date().toISOString(),
    });
  });
  deleted.forEach(id => {
    if (seen.has(id)) return;
    seen.add(id);
    result.push({
      id,
      deleted: true,
      deletedAt: new Date().toISOString(),
    });
  });

  return result;
}
