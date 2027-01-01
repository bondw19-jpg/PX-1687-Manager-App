/**
 * Car-based uniform stock model for Store #1687.
 *
 * Locations are manager cars plus an optional Store closet. Qty on a location
 * is the current count there. Legacy store-inventory and manager on-hand rows
 * convert in memory only — this module never writes or deletes records.
 */

import {
  colorOptionsFor,
  displayUniformMeta,
  normalizeUniformColor,
  normalizeUniformSize,
  uniformSkuKey,
} from './uniformSku.js';

export const STORE_LOCATION_ID = 'store';
export const STORE_LOCATION_NAME = 'Store closet';
export const STOCK_MODEL = 'car';

export const WITH_ASSOCIATE_STATUSES = ['active', 'needs_replacement'];
export const OFF_STOCK_STATUSES = ['active', 'needs_replacement', 'lost'];

export function num(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function newUniformId(prefix) {
  const rand = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveAssociateName(associates, associateId, savedName) {
  const match = (associates || []).find(a => a.id === associateId);
  if (match?.name) return match.name;
  if (savedName) return savedName;
  return associateId ? 'Former associate' : 'Unknown associate';
}

export function isManagerAssociate(associate) {
  if (!associate || associate.status === 'inactive') return false;
  const haystack = `${associate.name || ''} ${associate.position || ''} ${associate.role || ''} ${associate.title || ''}`.toLowerCase();
  return haystack.includes('manager') || haystack.includes('shift lead') || haystack.includes('pic');
}

function normName(value) {
  return String(value || '').trim().toLowerCase();
}

function recency(row) {
  const t = Date.parse(row?.updatedAt || row?.createdAt || '');
  return Number.isNaN(t) ? 0 : t;
}

function isCarModelRow(row) {
  return row?.stockModel === STOCK_MODEL || Boolean(row?.locationId);
}

function matchAssociateByName(associates, name) {
  const needle = normName(name);
  if (!needle) return null;
  return (associates || []).find(a => normName(a.name) === needle) || null;
}

export function carLocationIdForRow(row, associates = []) {
  if (row?.locationId && row.locationId !== STORE_LOCATION_ID) return row.locationId;
  if (row?.managerId) return row.managerId;
  const match = matchAssociateByName(associates, row?.managerName || row?.locationName);
  if (match) return match.id;
  const name = String(row?.managerName || row?.locationName || '').trim();
  return name ? `name:${normName(name)}` : 'name:unknown';
}

export function listUniformLocations(associates = [], extraCars = []) {
  const cars = [];
  const seen = new Set();
  (associates || []).filter(isManagerAssociate).forEach(associate => {
    cars.push({
      id: associate.id,
      type: 'car',
      name: `${associate.name}'s car`,
      managerId: associate.id,
      managerName: associate.name,
    });
    seen.add(associate.id);
  });
  extraCars.forEach(car => {
    if (!car?.id || seen.has(car.id)) return;
    cars.push(car);
    seen.add(car.id);
  });
  cars.sort((a, b) => String(a.managerName || a.name).localeCompare(String(b.managerName || b.name)));
  return [
    ...cars,
    {
      id: STORE_LOCATION_ID,
      type: 'store',
      name: STORE_LOCATION_NAME,
      managerId: '',
      managerName: STORE_LOCATION_NAME,
    },
  ];
}

export function defaultReceiveLocationId(locations, user, associates = []) {
  const cars = (locations || []).filter(l => l.type === 'car');
  const userName = normName(user?.name || user?.displayName || user?.email?.split('@')[0]);
  if (userName) {
    const byAssociate = (associates || []).find(a => isManagerAssociate(a) && (
      normName(a.name) === userName || normName(a.name).startsWith(`${userName} `) || userName.startsWith(normName(a.name))
    ));
    if (byAssociate && cars.some(c => c.id === byAssociate.id)) return byAssociate.id;
    const byCar = cars.find(c => normName(c.managerName) === userName);
    if (byCar) return byCar.id;
  }
  return cars[0]?.id || STORE_LOCATION_ID;
}

function cleanItemFields(input) {
  const item = String(input?.item || '').trim();
  const size = normalizeUniformSize(input?.size);
  const color = normalizeUniformColor(item, input?.color);
  return { item, size, color, skuKey: uniformSkuKey({ item, size, color }) };
}

function stockLineKey(locationId, skuKey) {
  return `${locationId}||${skuKey}`;
}

function issuedStillOut(associateItems, predicate) {
  return (associateItems || []).reduce((sum, item) => {
    if (!OFF_STOCK_STATUSES.includes(item.status || 'active')) return sum;
    if (item.stockDeducted) return sum;
    return predicate(item) ? sum + num(item.qty) : sum;
  }, 0);
}

function inventoryLocationId(row) {
  if (row?.locationId) return row.locationId;
  if (row?.locationType === 'car' && row?.managerId) return row.managerId;
  return STORE_LOCATION_ID;
}

function carQtyFromLegacy(row, associateItems) {
  const raw = num(row.qty);
  const deducted = issuedStillOut(associateItems, item => item.sourceManagerStockId === row.id);
  return Math.max(0, raw - deducted);
}

function extraCarFromRow(row, associates) {
  const id = carLocationIdForRow(row, associates);
  if ((associates || []).some(a => a.id === id)) return null;
  const managerName = row.managerName || row.locationName || 'Manager';
  return {
    id,
    type: 'car',
    name: `${managerName}'s car`,
    managerId: row.managerId || '',
    managerName,
  };
}

/**
 * Convert existing collections into the car/closet view. Pure and in-memory.
 */
export function buildUniformView({
  uniformInventory = [],
  managerUniformStock = [],
  associateUniformItems = [],
  associates = [],
  uniformStockMoves = [],
} = {}) {
  const extraCars = [];
  managerUniformStock.forEach(row => {
    const extra = extraCarFromRow(row, associates);
    if (extra) extraCars.push(extra);
  });
  associateUniformItems.forEach(item => {
    if (item.sourceLocationId && item.sourceLocationId !== STORE_LOCATION_ID) {
      const extra = extraCarFromRow({
        locationId: item.sourceLocationId,
        managerId: item.sourceManagerId,
        managerName: item.sourceManagerName || item.sourceLocationName,
      }, associates);
      if (extra) extraCars.push(extra);
    }
  });

  const locations = listUniformLocations(associates, extraCars);
  const locationById = Object.fromEntries(locations.map(l => [l.id, l]));

  const grouped = {};

  const addPiece = (piece) => {
    const key = stockLineKey(piece.locationId, piece.skuKey);
    (grouped[key] ||= []).push(piece);
  };

  uniformInventory.forEach(row => {
    if (row?.convertedInto) return;
    const fields = cleanItemFields(row);
    if (!fields.item) return;
    addPiece({
      recordId: row.id,
      collection: 'uniformInventory',
      locationId: inventoryLocationId(row),
      ...fields,
      qty: isCarModelRow(row) ? num(row.qty ?? row.onHandQty) : num(row.onHandQty ?? row.qty),
      reorderPoint: num(row.reorderPoint),
      notes: row.notes || '',
      carModel: isCarModelRow(row),
      recency: recency(row),
      legacy: !isCarModelRow(row),
      sourceRow: row,
    });
  });

  managerUniformStock.forEach(row => {
    if (row?.convertedInto) return;
    const fields = cleanItemFields(row);
    if (!fields.item) return;
    const locationId = carLocationIdForRow(row, associates);
    addPiece({
      recordId: row.id,
      collection: 'managerUniformStock',
      locationId,
      ...fields,
      qty: isCarModelRow(row) ? num(row.qty) : carQtyFromLegacy(row, associateUniformItems),
      reorderPoint: num(row.reorderPoint),
      notes: row.notes || '',
      carModel: isCarModelRow(row),
      recency: recency(row),
      legacy: !isCarModelRow(row),
      sourceRow: row,
    });
  });

  const closetLegacyDeductionBySku = {};
  const stock = Object.values(grouped).map(pieces => {
    const carModelPieces = pieces.filter(p => p.carModel);
    const chosen = carModelPieces.length > 0 ? carModelPieces : pieces;
    const first = chosen[0];
    let qty = chosen.reduce((sum, p) => sum + num(p.qty), 0);
    const reorderPoint = Math.max(0, ...chosen.map(p => num(p.reorderPoint)));
    const notes = chosen.map(p => p.notes).find(Boolean) || '';
    return {
      id: stockLineKey(first.locationId, first.skuKey),
      locationId: first.locationId,
      item: first.item,
      size: first.size,
      color: first.color,
      skuKey: first.skuKey,
      qty,
      reorderPoint,
      notes,
      recordIds: chosen.map(p => p.recordId),
      collection: first.collection,
      records: chosen,
      legacy: chosen.every(p => p.legacy),
    };
  }).filter(line => line.qty > 0 || line.reorderPoint > 0 || line.notes);

  // Subtract still-out store issues from closet SKUs once, using the first matching closet line.
  stock.forEach(line => {
    if (line.locationId !== STORE_LOCATION_ID || !line.legacy) return;
    if (closetLegacyDeductionBySku[line.skuKey]) return;
    closetLegacyDeductionBySku[line.skuKey] = true;
    const deducted = issuedStillOut(associateUniformItems, item =>
      !item.sourceManagerStockId && !item.sourceLocationId && uniformSkuKey(item) === line.skuKey
    );
    line.qty = Math.max(0, line.qty - deducted);
  });

  const associateItems = (associateUniformItems || []).map(item => ({
    ...item,
    associateName: resolveAssociateName(associates, item.associateId, item.associateName),
    size: normalizeUniformSize(item.size),
    color: normalizeUniformColor(item.item, item.color),
  }));

  const moves = [...(uniformStockMoves || [])].sort((a, b) => {
    const tb = Date.parse(b.createdAt || b.date || '') || 0;
    const ta = Date.parse(a.createdAt || a.date || '') || 0;
    return tb - ta;
  });

  return {
    locations,
    locationById,
    stock: stock.filter(line => line.qty > 0 || !line.legacy),
    associateItems,
    moves,
  };
}

export function qtyAtLocation(view, locationId, skuKey) {
  return (view.stock || [])
    .filter(line => line.locationId === locationId && line.skuKey === skuKey)
    .reduce((sum, line) => sum + num(line.qty), 0);
}

export function findStockLine(view, locationId, itemFields) {
  const skuKey = uniformSkuKey(itemFields);
  return (view.stock || []).find(line => line.locationId === locationId && line.skuKey === skuKey) || null;
}

export function locationsWithStock(view, itemFields) {
  const skuKey = uniformSkuKey(itemFields);
  return (view.locations || [])
    .map(location => ({
      ...location,
      qty: qtyAtLocation(view, location.id, skuKey),
    }))
    .filter(location => location.qty > 0);
}

function cloneView(view) {
  return {
    ...view,
    locations: [...(view.locations || [])],
    stock: (view.stock || []).map(line => ({ ...line })),
    associateItems: (view.associateItems || []).map(item => ({ ...item })),
    moves: [...(view.moves || [])],
  };
}

function upsertLine(view, locationId, fields, qty, extra = {}) {
  const cleaned = cleanItemFields(fields);
  const existing = view.stock.find(line => line.locationId === locationId && line.skuKey === cleaned.skuKey);
  if (existing) {
    existing.qty = qty;
    if (extra.reorderPoint != null && extra.reorderPoint !== '') existing.reorderPoint = num(extra.reorderPoint);
    if (extra.notes != null) existing.notes = extra.notes;
    return existing;
  }
  const line = {
    id: stockLineKey(locationId, cleaned.skuKey),
    locationId,
    ...cleaned,
    qty,
    reorderPoint: num(extra.reorderPoint),
    notes: extra.notes || '',
    recordIds: [],
    collection: locationId === STORE_LOCATION_ID ? 'uniformInventory' : 'managerUniformStock',
    records: [],
    legacy: false,
  };
  view.stock.push(line);
  return line;
}

function pushMove(view, move) {
  view.moves = [move, ...(view.moves || [])];
  return move;
}

export function applyAddStock(view, input) {
  const next = cloneView(view);
  const qty = num(input.qty);
  if (!input.locationId) return { error: 'Choose a location.' };
  if (!input.item) return { error: 'Choose a uniform item.' };
  if (qty <= 0) return { error: 'Quantity must be at least 1.' };
  const cleaned = cleanItemFields(input);
  const current = qtyAtLocation(next, input.locationId, cleaned.skuKey);
  upsertLine(next, input.locationId, cleaned, current + qty, input);
  const move = pushMove(next, {
    type: input.moveType || 'receive',
    locationId: input.locationId,
    ...cleaned,
    qty,
    date: input.date,
    notes: input.notes || '',
  });
  return { view: next, move, added: qty, newQty: current + qty };
}

export function applySetCount(view, input) {
  const next = cloneView(view);
  const qty = num(input.qty);
  if (!input.locationId) return { error: 'Choose a location.' };
  if (!input.item) return { error: 'Choose a uniform item.' };
  if (qty < 0) return { error: 'Count cannot be negative.' };
  const cleaned = cleanItemFields(input);
  upsertLine(next, input.locationId, cleaned, qty, input);
  const move = pushMove(next, {
    type: 'adjust',
    locationId: input.locationId,
    ...cleaned,
    qty,
    date: input.date,
    notes: input.notes || 'Set count',
  });
  return { view: next, move, newQty: qty };
}

export function applyIssue(view, input) {
  const next = cloneView(view);
  const qty = num(input.qty);
  if (!input.associateId) return { error: 'Choose an associate.' };
  if (!input.locationId) return { error: 'Choose which car or the store closet to issue from.' };
  if (!input.item) return { error: 'Choose a uniform item.' };
  if (qty <= 0) return { error: 'Quantity must be at least 1.' };
  const cleaned = cleanItemFields(input);
  const available = qtyAtLocation(next, input.locationId, cleaned.skuKey);
  if (qty > available) {
    return { error: `Only ${available} available at that location.` };
  }
  upsertLine(next, input.locationId, cleaned, available - qty);
  const associateItem = {
    associateId: input.associateId,
    associateName: input.associateName || '',
    sourceLocationId: input.locationId,
    sourceLocationName: input.locationName || '',
    sourceManagerId: input.locationId === STORE_LOCATION_ID ? '' : input.locationId,
    sourceManagerName: input.locationId === STORE_LOCATION_ID ? '' : (input.managerName || input.locationName || ''),
    ...cleaned,
    qty,
    status: 'active',
    issuedDate: input.date,
    returnedDate: '',
    notes: input.notes || '',
    stockDeducted: true,
  };
  next.associateItems = [associateItem, ...next.associateItems];
  const move = pushMove(next, {
    type: 'issue',
    locationId: input.locationId,
    associateId: input.associateId,
    associateName: input.associateName || '',
    ...cleaned,
    qty,
    date: input.date,
    notes: input.notes || '',
  });
  return { view: next, move, associateItem };
}

export function applyReturn(view, input) {
  const next = cloneView(view);
  const item = next.associateItems.find(row => row.id === input.associateItemId);
  if (!item) return { error: 'Issued item not found.' };
  if ((item.status || 'active') === 'returned') return { error: 'This item is already returned.' };
  const locationId = input.locationId || item.sourceLocationId || STORE_LOCATION_ID;
  const qty = num(item.qty);
  const cleaned = cleanItemFields(item);
  const current = qtyAtLocation(next, locationId, cleaned.skuKey);
  upsertLine(next, locationId, cleaned, current + qty);
  item.status = 'returned';
  item.returnedDate = input.date;
  item.returnLocationId = locationId;
  item.returnLocationName = input.locationName || '';
  const move = pushMove(next, {
    type: 'return',
    locationId,
    associateId: item.associateId,
    associateName: item.associateName || '',
    ...cleaned,
    qty,
    date: input.date,
    notes: input.notes || '',
  });
  return { view: next, move, associateItem: item };
}

export function applyAssociateStatus(view, input) {
  const next = cloneView(view);
  const item = next.associateItems.find(row => row.id === input.associateItemId);
  if (!item) return { error: 'Issued item not found.' };
  const status = input.status;
  if (!['lost', 'needs_replacement', 'active'].includes(status)) {
    return { error: 'Choose Lost or Needs replacement.' };
  }
  item.status = status;
  if (input.notes != null) item.notes = input.notes;
  const move = pushMove(next, {
    type: status === 'lost' ? 'lost' : 'adjust',
    locationId: item.sourceLocationId || '',
    associateId: item.associateId,
    associateName: item.associateName || '',
    ...cleanItemFields(item),
    qty: num(item.qty),
    date: input.date,
    notes: status === 'lost' ? 'Marked lost' : 'Needs replacement',
  });
  return { view: next, move, associateItem: item };
}

export function applyTransfer(view, input) {
  const next = cloneView(view);
  const qty = num(input.qty);
  if (!input.fromLocationId || !input.toLocationId) return { error: 'Choose both locations.' };
  if (input.fromLocationId === input.toLocationId) return { error: 'Choose two different locations.' };
  if (!input.item) return { error: 'Choose a uniform item.' };
  if (qty <= 0) return { error: 'Quantity must be at least 1.' };
  const cleaned = cleanItemFields(input);
  const available = qtyAtLocation(next, input.fromLocationId, cleaned.skuKey);
  if (qty > available) return { error: `Only ${available} available to transfer.` };
  upsertLine(next, input.fromLocationId, cleaned, available - qty);
  const destQty = qtyAtLocation(next, input.toLocationId, cleaned.skuKey);
  upsertLine(next, input.toLocationId, cleaned, destQty + qty);
  const move = pushMove(next, {
    type: 'transfer',
    locationId: input.fromLocationId,
    toLocationId: input.toLocationId,
    ...cleaned,
    qty,
    date: input.date,
    notes: input.notes || '',
  });
  return { view: next, move };
}

export function uniformTotals(view) {
  const inCars = (view.stock || [])
    .filter(line => line.locationId !== STORE_LOCATION_ID)
    .reduce((sum, line) => sum + num(line.qty), 0);
  const inStore = (view.stock || [])
    .filter(line => line.locationId === STORE_LOCATION_ID)
    .reduce((sum, line) => sum + num(line.qty), 0);
  const withAssociates = (view.associateItems || [])
    .filter(item => WITH_ASSOCIATE_STATUSES.includes(item.status || 'active'))
    .reduce((sum, item) => sum + num(item.qty), 0);
  const lost = (view.associateItems || [])
    .filter(item => item.status === 'lost')
    .reduce((sum, item) => sum + num(item.qty), 0);
  return { inCars, inStore, withAssociates, lost };
}

export function itemTotalsAcrossLocations(view) {
  const totals = {};
  (view.stock || []).forEach(line => {
    const key = line.item || 'Other';
    if (!totals[key]) totals[key] = { item: key, qty: 0, reorderPoint: 0 };
    totals[key].qty += num(line.qty);
    totals[key].reorderPoint = Math.max(totals[key].reorderPoint, num(line.reorderPoint));
  });
  return Object.values(totals);
}

export function lowStockItems(view) {
  return itemTotalsAcrossLocations(view).filter(row => row.reorderPoint > 0 && row.qty < row.reorderPoint);
}

export function finderResults(view, { item, size, color } = {}) {
  if (!item) return [];
  const wantedSku = (size || color)
    ? uniformSkuKey({ item, size: size || '', color: color || '' })
    : null;
  const lines = (view.stock || []).filter(line => {
    if (line.item !== item) return false;
    if (size && normalizeUniformSize(line.size) !== normalizeUniformSize(size)) return false;
    if (color && colorOptionsFor(item).length > 0 && normalizeUniformColor(item, line.color) !== normalizeUniformColor(item, color)) return false;
    if (wantedSku && size && color && line.skuKey !== wantedSku) return false;
    return num(line.qty) > 0;
  });
  const byLocation = {};
  lines.forEach(line => {
    const loc = view.locationById?.[line.locationId] || { id: line.locationId, name: line.locationId };
    if (!byLocation[line.locationId]) {
      byLocation[line.locationId] = {
        locationId: line.locationId,
        locationName: loc.name,
        qty: 0,
        lines: [],
      };
    }
    byLocation[line.locationId].qty += num(line.qty);
    byLocation[line.locationId].lines.push(line);
  });
  return Object.values(byLocation).sort((a, b) => String(a.locationName).localeCompare(String(b.locationName)));
}

export function formatStockLabel(line) {
  return `${line.item} · ${displayUniformMeta(line.item, line.size, line.color)}`;
}

export function findUniformWorkFileRows(rows, check) {
  if (!check || !Array.isArray(rows)) return [];
  const linked = rows.filter(row => row.uniformCheckId && row.uniformCheckId === check.id);
  if (linked.length > 0) return linked;

  const candidates = rows.filter(row =>
    !row.uniformCheckId &&
    row.key === 'C' &&
    row.date === check.date &&
    typeof row.details === 'string' &&
    row.details.startsWith('Auto [Uniform Tracker]:') &&
    (!check.item || row.details.includes(check.item))
  );
  if (candidates.length === 1) return candidates;
  return [];
}

export function uniformWorkFileDetails(check) {
  const issue = check.issueType ? String(check.issueType).replace(/_/g, ' ') : 'issue';
  return `Auto [Uniform Tracker]: ${check.item || 'Uniform'} — ${issue}${check.sizeRequest ? ' | Request: ' + check.sizeRequest : ''}${check.actionTaken ? ' | Action: ' + check.actionTaken : ''}${check.notes ? ' | Notes: ' + check.notes : ''}`;
}

export function isNonCompliantCheck(check) {
  return Boolean(check?.associateId) && check.issueType !== 'compliant' && check.status !== 'compliant';
}
