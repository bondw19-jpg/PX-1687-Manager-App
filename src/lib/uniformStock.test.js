import { describe, it, expect } from 'vitest';
import {
  applyAddStock,
  applyIssue,
  applyReturn,
  applyTransfer,
  buildUniformView,
  finderResults,
  lowStockItems,
  qtyAtLocation,
  STORE_LOCATION_ID,
  uniformTotals,
} from './uniformStock.js';
import { uniformSkuKey } from './uniformSku.js';

const associates = [
  { id: 'mgr_bond', name: 'Bond', position: 'Manager', status: 'active' },
  { id: 'mgr_lee', name: 'Lee', position: 'Shift Lead', status: 'active' },
  { id: 'assoc_ana', name: 'Ana', position: 'FOH', status: 'active' },
];

function emptyView() {
  return buildUniformView({ associates });
}

const shirtM = { item: 'Shirt', size: 'M', color: 'Black' };
const shirtSku = uniformSkuKey(shirtM);

describe('uniform stock math', () => {
  it('adds quantity onto an existing item at a location', () => {
    let view = emptyView();
    view = applyAddStock(view, { locationId: 'mgr_bond', ...shirtM, qty: 2, date: '2026-12-31' }).view;
    const second = applyAddStock(view, { locationId: 'mgr_bond', ...shirtM, qty: 3, date: '2026-12-31' });
    expect(second.error).toBeUndefined();
    expect(qtyAtLocation(second.view, 'mgr_bond', shirtSku)).toBe(5);
  });

  it('issue subtracts from the chosen source location', () => {
    let view = emptyView();
    view = applyAddStock(view, { locationId: STORE_LOCATION_ID, ...shirtM, qty: 4 }).view;
    view = applyAddStock(view, { locationId: 'mgr_bond', ...shirtM, qty: 2 }).view;
    const issued = applyIssue(view, {
      associateId: 'assoc_ana',
      associateName: 'Ana',
      locationId: STORE_LOCATION_ID,
      locationName: 'Store closet',
      ...shirtM,
      qty: 1,
      date: '2026-12-31',
    });
    expect(issued.error).toBeUndefined();
    expect(qtyAtLocation(issued.view, STORE_LOCATION_ID, shirtSku)).toBe(3);
    expect(qtyAtLocation(issued.view, 'mgr_bond', shirtSku)).toBe(2);
    expect(issued.associateItem.sourceLocationId).toBe(STORE_LOCATION_ID);
  });

  it('return adds the item back to the chosen location', () => {
    let view = emptyView();
    view = applyAddStock(view, { locationId: 'mgr_bond', ...shirtM, qty: 2 }).view;
    const issued = applyIssue(view, {
      associateId: 'assoc_ana',
      associateName: 'Ana',
      locationId: 'mgr_bond',
      ...shirtM,
      qty: 1,
      date: '2026-12-31',
    });
    issued.associateItem.id = 'issue_1';
    issued.view.associateItems[0].id = 'issue_1';
    const returned = applyReturn(issued.view, {
      associateItemId: 'issue_1',
      locationId: 'mgr_lee',
      date: '2027-01-01',
    });
    expect(returned.error).toBeUndefined();
    expect(qtyAtLocation(returned.view, 'mgr_bond', shirtSku)).toBe(1);
    expect(qtyAtLocation(returned.view, 'mgr_lee', shirtSku)).toBe(1);
    expect(returned.associateItem.status).toBe('returned');
  });

  it('transfers quantity between cars and the store closet', () => {
    let view = emptyView();
    view = applyAddStock(view, { locationId: 'mgr_bond', ...shirtM, qty: 5 }).view;
    const moved = applyTransfer(view, {
      fromLocationId: 'mgr_bond',
      toLocationId: STORE_LOCATION_ID,
      ...shirtM,
      qty: 2,
      date: '2026-12-31',
    });
    expect(moved.error).toBeUndefined();
    expect(qtyAtLocation(moved.view, 'mgr_bond', shirtSku)).toBe(3);
    expect(qtyAtLocation(moved.view, STORE_LOCATION_ID, shirtSku)).toBe(2);
  });

  it('flags low stock from the item total across all locations', () => {
    let view = emptyView();
    view = applyAddStock(view, { locationId: 'mgr_bond', ...shirtM, qty: 1, reorderPoint: 4 }).view;
    view = applyAddStock(view, { locationId: 'mgr_lee', item: 'Shirt', size: 'L', color: 'Red', qty: 1, reorderPoint: 4 }).view;
    view = applyAddStock(view, { locationId: STORE_LOCATION_ID, item: 'Hat / Cap', size: '', color: 'Black', qty: 1, reorderPoint: 3 }).view;
    const low = lowStockItems(view);
    expect(low.find(row => row.item === 'Shirt')?.qty).toBe(2);
    expect(low.find(row => row.item === 'Hat / Cap')?.qty).toBe(1);
    expect(low.find(row => row.item === 'Shirt')).toBeTruthy();
  });
});

describe('legacy conversion in memory', () => {
  it('maps manager on-hand rows to that manager car and store onHandQty to the closet', () => {
    const view = buildUniformView({
      associates,
      uniformInventory: [
        { id: 'inv_1', item: 'Shirt', size: 'M', color: 'Black', onHandQty: 6, reorderPoint: 2 },
      ],
      managerUniformStock: [
        { id: 'mgrstock_1', managerName: 'Bond', item: 'Shirt', size: 'M', color: 'Black', qty: 3 },
        { id: 'mgrstock_2', managerName: 'Lee', item: 'Apron', size: '', color: 'Black', qty: 2 },
      ],
      associateUniformItems: [
        {
          id: 'issued_1',
          associateId: 'assoc_ana',
          associateName: 'Ana',
          sourceManagerStockId: 'mgrstock_1',
          item: 'Shirt',
          size: 'M',
          color: 'Black',
          qty: 1,
          status: 'active',
        },
      ],
    });

    expect(qtyAtLocation(view, 'mgr_bond', shirtSku)).toBe(2);
    expect(qtyAtLocation(view, STORE_LOCATION_ID, shirtSku)).toBe(6);
    expect(qtyAtLocation(view, 'mgr_lee', uniformSkuKey({ item: 'Apron', size: 'One Size', color: '' }))).toBe(2);

    const totals = uniformTotals(view);
    expect(totals.inCars).toBe(4);
    expect(totals.inStore).toBe(6);
    expect(totals.withAssociates).toBe(1);
    expect(totals.lost).toBe(0);

    const found = finderResults(view, { item: 'Shirt', size: 'M', color: 'Black' });
    expect(found.find(row => row.locationId === 'mgr_bond')?.qty).toBe(2);
    expect(found.find(row => row.locationId === STORE_LOCATION_ID)?.qty).toBe(6);
  });

  it('does not count lost items as still with the associate', () => {
    const view = buildUniformView({
      associates,
      associateUniformItems: [
        { id: 'lost_1', associateId: 'assoc_ana', item: 'Hat / Cap', size: 'One Size', qty: 1, status: 'lost', stockDeducted: true },
        { id: 'need_1', associateId: 'assoc_ana', item: 'Apron', size: 'One Size', qty: 1, status: 'needs_replacement', stockDeducted: true },
      ],
    });
    const totals = uniformTotals(view);
    expect(totals.withAssociates).toBe(1);
    expect(totals.lost).toBe(1);
  });
});
