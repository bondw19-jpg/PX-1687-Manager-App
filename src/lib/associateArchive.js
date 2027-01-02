/**
 * Associate archive is a view derived from existing status fields.
 * Inactive and terminated associates leave the day-to-day roster.
 * On leave stays on the Team list. Missing status counts as active.
 * Nothing here writes, migrates, or deletes Firestore documents.
 */

const LEAVE_DATE_FIELDS = [
  'lastDay',
  'lastDayWorked',
  'terminationDate',
  'terminatedAt',
  'inactiveDate',
  'leaveDate',
  'endDate',
];

function norm(value) {
  return String(value || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function associateStatusValue(associate) {
  const status = norm(associate?.status);
  return status || 'active';
}

export function isTerminatedAssociate(associate) {
  if (!associate) return false;
  if (associateStatusValue(associate) === 'terminated') return true;
  return norm(associate.cleanStatus) === 'terminated';
}

export function isOnLeaveAssociate(associate) {
  if (!associate || isArchivedAssociate(associate)) return false;
  return associateStatusValue(associate) === 'on_leave';
}

/** Inactive or terminated. On leave is not archived. Missing status is active. */
export function isArchivedAssociate(associate) {
  if (!associate) return false;
  if (isTerminatedAssociate(associate)) return true;
  return associateStatusValue(associate) === 'inactive';
}

export function isRosterAssociate(associate) {
  return !!associate && !isArchivedAssociate(associate);
}

export function rosterAssociates(associates) {
  return (Array.isArray(associates) ? associates : []).filter(isRosterAssociate);
}

export function archivedAssociates(associates) {
  return (Array.isArray(associates) ? associates : []).filter(isArchivedAssociate);
}

/** Pickers for new records: active, on leave, and missing-status associates. */
export function pickerAssociates(associates) {
  return rosterAssociates(associates);
}

export function associateDisplayStatus(associate) {
  if (isTerminatedAssociate(associate)) return 'Terminated';
  if (isArchivedAssociate(associate)) return 'Inactive';
  if (isOnLeaveAssociate(associate)) return 'On Leave';
  return 'Active';
}

export function associateLeaveDate(associate) {
  if (!associate) return '';
  for (const field of LEAVE_DATE_FIELDS) {
    const value = associate[field];
    if (value) return String(value).slice(0, 10);
  }
  return '';
}

export function findAssociateForRecord(record, associates) {
  if (!record) return null;
  const list = Array.isArray(associates) ? associates : [];
  if (record.associateId) {
    const byId = list.find(a => a.id === record.associateId);
    if (byId) return byId;
  }
  const name = String(record.associateName || record.assignee || '').trim().toLowerCase();
  if (!name) return null;
  return list.find(a => String(a.name || '').trim().toLowerCase() === name) || null;
}

export function recordBelongsToArchivedAssociate(record, associates) {
  const assoc = findAssociateForRecord(record, associates);
  return assoc ? isArchivedAssociate(assoc) : false;
}

export function filterRecordsByArchive(records, associates, includeArchived = false) {
  const list = Array.isArray(records) ? records : [];
  if (includeArchived) return list;
  return list.filter(record => !recordBelongsToArchivedAssociate(record, associates));
}

export function didMoveToArchive(before, after) {
  return !isArchivedAssociate(before) && isArchivedAssociate(after);
}

/** Existing status update path: set status back to active. Clear terminated clean status so they leave the archive. */
export function reactivateAssociatePatch(associate) {
  const patch = { status: 'active' };
  if (norm(associate?.cleanStatus) === 'terminated') {
    patch.cleanStatus = 'clean';
  }
  return patch;
}

export function mentionsAssociate(text, associate) {
  const name = String(associate?.name || '').trim();
  if (!name) return false;
  return String(text || '').toLowerCase().includes(name.toLowerCase());
}

export function collectArchivedAssociateRecord(associate, {
  callIns = [],
  workFiles = {},
  uniforms = [],
  associateUniformItems = [],
  reviews = [],
  tasks = [],
  teamNotes = [],
  interviews = [],
  candidates = [],
} = {}) {
  if (!associate) {
    return {
      callIns: [],
      workFileRows: [],
      uniforms: [],
      uniformItems: [],
      reviews: [],
      tasks: [],
      notes: [],
      interviews: [],
    };
  }

  const id = associate.id;
  const name = String(associate.name || '').trim().toLowerCase();
  const matchesName = (value) => String(value || '').trim().toLowerCase() === name;

  const linkedCandidateIds = new Set(
    (candidates || [])
      .filter(c => c.associateId === id || matchesName(c.name))
      .map(c => c.id)
  );

  return {
    callIns: (callIns || []).filter(c => c.associateId === id || matchesName(c.associateName)),
    workFileRows: workFiles?.[id]?.rows || [],
    uniforms: (uniforms || []).filter(u => u.associateId === id || matchesName(u.associateName)),
    uniformItems: (associateUniformItems || []).filter(u => u.associateId === id || matchesName(u.associateName)),
    reviews: (reviews || []).filter(r => r.associateId === id || matchesName(r.associateName)),
    tasks: (tasks || []).filter(t =>
      t.associateId === id || matchesName(t.assignee) || mentionsAssociate(`${t.title || ''} ${t.description || ''}`, associate)
    ),
    notes: (teamNotes || []).filter(n =>
      n.associateId === id || mentionsAssociate(`${n.title || ''} ${n.body || ''}`, associate)
    ),
    interviews: (interviews || []).filter(iv =>
      iv.associateId === id
      || matchesName(iv.candidateName)
      || linkedCandidateIds.has(iv.candidateId)
    ),
  };
}
