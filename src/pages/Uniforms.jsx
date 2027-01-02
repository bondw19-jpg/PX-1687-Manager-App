import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight, Boxes, Car, ClipboardCheck,
  PackagePlus, Printer, Search, Shirt, UserRound, Warehouse,
} from 'lucide-react';
import Header from '../components/Header';
import DesktopPageHeader from '../components/DesktopPageHeader';
import { useAppStore } from '../store/appStore';
import { openPrintWindow, statsRowHtml } from '../lib/printReport';
import { colorOptionsFor, displayUniformMeta, normalizeUniformSize } from '../lib/uniformSku';
import { todayLocalDate } from '../lib/localDate';
import { toast, confirmDialog } from '../lib/uiDialog';
import { liveItems } from '../lib/softDelete';
import { isArchivedAssociate, pickerAssociates } from '../lib/associateArchive';
import { isAdminUser } from '../lib/roles';
import {
  buildUniformView,
  defaultReceiveLocationId,
  escapeHtml,
  finderResults,
  lowStockItems,
  resolveAssociateName,
  STORE_LOCATION_ID,
  uniformTotals,
} from '../lib/uniformStock';
import {
  ModalHeader,
  ModalFooter,
  Field,
  TabButton,
  UniformCard,
  StockCard,
  AssociateItemCard,
} from '../components/UniformComponents';

const UNIFORM_ITEMS = ['Hat / Cap', 'Shirt', 'Apron', 'Name Tag', 'Back Brace', 'Other'];
const SIZE_OPTIONS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'One Size', 'N/A'];
const ALL_COLORS = ['Black', 'Red', 'White', 'Gray', 'Khaki', 'Navy', 'Other'];

const ISSUE_TYPES = [
  { value: 'compliant', label: 'Compliant' },
  { value: 'incomplete', label: 'Incomplete Uniform' },
  { value: 'missing_item', label: 'Missing Item' },
  { value: 'wrong_item', label: 'Wrong Item / Color' },
  { value: 'damaged', label: 'Damaged / Worn Out' },
  { value: 'hygiene', label: 'Hygiene Standard' },
  { value: 'replacement_needed', label: 'Replacement Needed' },
];

const STATUS_META = {
  compliant: { label: 'Compliant' },
  open: { label: 'Open Issue' },
  needs_follow_up: { label: 'Follow Up' },
  resolved: { label: 'Resolved' },
};

function issueLabel(value) {
  return ISSUE_TYPES.find(i => i.value === value)?.label || value || 'Uniform Check';
}

function locationLabel(locations, id) {
  return locations.find(l => l.id === id)?.name || (id === STORE_LOCATION_ID ? 'Store closet' : id);
}

function defaultSizeForItem(item) {
  return item === 'Shirt' ? 'M' : 'One Size';
}

function ItemFields({ form, setField }) {
  return (
    <>
      <Field label="Uniform Item">
        <select
          value={form.item}
          onChange={e => {
            const item = e.target.value;
            setField('item', item);
            setField('size', defaultSizeForItem(item));
          }}
          className="form-select"
        >
          <option value="">Select item...</option>
          {UNIFORM_ITEMS.map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </Field>
      <Field label="Size">
        <select value={form.size} onChange={e => setField('size', e.target.value)} className="form-select">
          <option value="">One Size</option>
          {SIZE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
      </Field>
      {colorOptionsFor(form.item).length > 0 && (
        <Field label="Color">
          <select value={form.color} onChange={e => setField('color', e.target.value)} className="form-select">
            <option value="">Select color...</option>
            {colorOptionsFor(form.item).map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
      )}
    </>
  );
}

function SheetModal({ onClose, children }) {
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-t-2xl w-full animate-slide-up lg:rounded-2xl lg:max-w-xl lg:shadow-2xl">
        {children}
      </div>
    </div>
  );
}

function UniformModal({ record, associates, onClose }) {
  const { addUniformCheck, updateUniformCheck } = useAppStore();
  const options = useMemo(() => {
    const list = [...pickerAssociates(associates)].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    if (record?.associateId && !list.some(a => a.id === record.associateId)) {
      list.unshift({ id: record.associateId, name: record.associateName || 'Former associate', status: 'inactive' });
    }
    return list;
  }, [associates, record]);

  const [form, setForm] = useState(() => ({
    associateId: record?.associateId || '',
    date: record?.date || todayLocalDate(),
    item: record?.item || 'Shirt',
    issueType: record?.issueType || 'compliant',
    status: record?.status || 'compliant',
    sizeRequest: record?.sizeRequest || '',
    actionTaken: record?.actionTaken || '',
    notes: record?.notes || '',
  }));

  const setField = (field, value) => {
    setForm(prev => {
      const next = { ...prev, [field]: value };
      if (field === 'issueType' && value === 'compliant') next.status = 'compliant';
      if (field === 'issueType' && value !== 'compliant' && prev.status === 'compliant') next.status = 'open';
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.associateId) return toast('Please choose an associate.', { type: 'error' });
    if (!form.date) return toast('Please choose a check date.', { type: 'error' });
    const payload = {
      ...form,
      associateName: resolveAssociateName(associates, form.associateId, record?.associateName),
      updatedAt: new Date().toISOString(),
    };
    if (record?.id) updateUniformCheck(record.id, payload);
    else addUniformCheck(payload);
    onClose();
  };

  return (
    <SheetModal onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0 h-full">
        <ModalHeader icon={<Shirt size={20} />} title={record ? 'Edit Uniform Check' : 'New Uniform Check'} subtitle="Track compliance, replacements, and follow-up." onClose={onClose} />
        <div className="modal-body p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Associate">
              <select value={form.associateId} onChange={e => setField('associateId', e.target.value)} className="form-select">
                <option value="">Select associate...</option>
                {options.map(a => <option key={a.id} value={a.id}>{a.name}{a.status === 'inactive' ? ' (inactive)' : ''}</option>)}
              </select>
            </Field>
            <Field label="Check Date"><input type="date" value={form.date} onChange={e => setField('date', e.target.value)} className="form-input" /></Field>
            <Field label="Uniform Item"><select value={form.item} onChange={e => setField('item', e.target.value)} className="form-select">{['Full Uniform', ...UNIFORM_ITEMS].map(item => <option key={item} value={item}>{item}</option>)}</select></Field>
            <Field label="Issue Type"><select value={form.issueType} onChange={e => setField('issueType', e.target.value)} className="form-select">{ISSUE_TYPES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
            <Field label="Status"><select value={form.status} onChange={e => setField('status', e.target.value)} className="form-select">{Object.entries(STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}</select></Field>
            <Field label="Size / Replacement Request"><input value={form.sizeRequest} onChange={e => setField('sizeRequest', e.target.value)} placeholder="Example: Medium shirt, apron, or name tag" className="form-input" /></Field>
          </div>
          <Field label="Action Taken"><input value={form.actionTaken} onChange={e => setField('actionTaken', e.target.value)} placeholder="Example: coached associate, ordered replacement, resolved same day" className="form-input" /></Field>
          <Field label="Notes"><textarea rows={3} value={form.notes} onChange={e => setField('notes', e.target.value)} placeholder="Add manager notes or follow-up details..." className="form-textarea" /></Field>
        </div>
        <ModalFooter onClose={onClose} submitLabel="Save Uniform Check" />
      </form>
    </SheetModal>
  );
}

function StockModal({ mode, line, locations, defaultLocationId, onClose }) {
  const { receiveUniformStock, setUniformStockCount } = useAppStore();
  const [form, setForm] = useState(() => ({
    locationId: line?.locationId || defaultLocationId || '',
    item: line?.item || 'Shirt',
    size: line?.size || defaultSizeForItem(line?.item || 'Shirt'),
    color: line?.color || 'Black',
    qty: mode === 'set' ? String(line?.qty ?? 0) : '1',
    reorderPoint: line?.reorderPoint ? String(line.reorderPoint) : '',
    notes: line?.notes || '',
  }));
  const setField = (field, value) => setForm(prev => {
    const next = { ...prev, [field]: value };
    if (field === 'item' && !colorOptionsFor(value).includes(prev.color)) next.color = '';
    return next;
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = { ...form, size: normalizeUniformSize(form.size), qty: Number(form.qty), reorderPoint: form.reorderPoint === '' ? 0 : Number(form.reorderPoint) };
    const result = mode === 'set' ? setUniformStockCount(payload) : receiveUniformStock(payload);
    if (result?.error) return toast(result.error, { type: 'error' });
    toast(mode === 'set' ? 'Count updated.' : 'Stock added.', { type: 'success' });
    onClose();
  };

  const title = mode === 'set' ? 'Set count' : mode === 'receive' ? 'Receive order' : 'Add stock';
  const subtitle = mode === 'set'
    ? 'Set count replaces the quantity at this location. Use Add qty to increase stock.'
    : 'Adding stock increases the quantity already at that car or closet.';

  return (
    <SheetModal onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0 h-full">
        <ModalHeader icon={<PackagePlus size={20} />} title={title} subtitle={subtitle} onClose={onClose} />
        <div className="modal-body p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Location">
              <select value={form.locationId} onChange={e => setField('locationId', e.target.value)} className="form-select">
                <option value="">Select location...</option>
                {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
              </select>
            </Field>
            <Field label={mode === 'set' ? 'Set count' : 'Quantity to add'}>
              <input type="number" min={mode === 'set' ? '0' : '1'} value={form.qty} onChange={e => setField('qty', e.target.value)} className="form-input" />
            </Field>
            <ItemFields form={form} setField={setField} />
            <Field label="Reorder point (optional, per item)">
              <input type="number" min="0" value={form.reorderPoint} onChange={e => setField('reorderPoint', e.target.value)} className="form-input" />
            </Field>
          </div>
          <Field label="Notes"><textarea rows={2} value={form.notes} onChange={e => setField('notes', e.target.value)} className="form-textarea" /></Field>
        </div>
        <ModalFooter onClose={onClose} submitLabel={mode === 'set' ? 'Set count' : 'Add stock'} />
      </form>
    </SheetModal>
  );
}

function IssueModal({ associates, view, onClose }) {
  const { issueUniformToAssociate } = useAppStore();
  const [form, setForm] = useState({
    associateId: '',
    locationId: '',
    item: 'Shirt',
    size: 'M',
    color: 'Black',
    qty: '1',
    issuedDate: todayLocalDate(),
    notes: '',
  });
  const setField = (field, value) => setForm(prev => {
    const next = { ...prev, [field]: value };
    if (field === 'item' && !colorOptionsFor(value).includes(prev.color)) next.color = '';
    return next;
  });

  const sourceOptions = view.locations
    .map(loc => ({
      ...loc,
      qty: view.stock.filter(line => line.locationId === loc.id && line.item === form.item && normalizeUniformSize(line.size) === normalizeUniformSize(form.size) && (colorOptionsFor(form.item).length === 0 || line.color === form.color)).reduce((s, l) => s + Number(l.qty || 0), 0),
    }))
    .filter(loc => loc.qty > 0);

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = issueUniformToAssociate({ ...form, qty: Number(form.qty), date: form.issuedDate });
    if (result?.error) return toast(result.error, { type: 'error' });
    toast('Issued to associate.', { type: 'success' });
    onClose();
  };

  return (
    <SheetModal onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0 h-full">
        <ModalHeader icon={<UserRound size={20} />} title="Issue to associate" subtitle="Choose any car or the store closet that has this item." onClose={onClose} />
        <div className="modal-body p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Associate">
              <select value={form.associateId} onChange={e => setField('associateId', e.target.value)} className="form-select">
                <option value="">Select associate...</option>
                {[...pickerAssociates(associates)].sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <Field label="Quantity"><input type="number" min="1" value={form.qty} onChange={e => setField('qty', e.target.value)} className="form-input" /></Field>
            <ItemFields form={form} setField={setField} />
            <Field label="Issued Date"><input type="date" value={form.issuedDate} onChange={e => setField('issuedDate', e.target.value)} className="form-input" /></Field>
          </div>
          <Field label="Issue from">
            <select value={form.locationId} onChange={e => setField('locationId', e.target.value)} className="form-select">
              <option value="">Select car or store closet...</option>
              {sourceOptions.map(loc => <option key={loc.id} value={loc.id}>{loc.name} ({loc.qty} on hand)</option>)}
            </select>
            {sourceOptions.length === 0 && <p className="text-xs text-gray-400 mt-1">No location currently has this item, size, and color.</p>}
          </Field>
          <Field label="Notes"><textarea rows={2} value={form.notes} onChange={e => setField('notes', e.target.value)} className="form-textarea" /></Field>
        </div>
        <ModalFooter onClose={onClose} submitLabel="Issue item" />
      </form>
    </SheetModal>
  );
}

function TransferModal({ line, locations, onClose }) {
  const { transferUniformStock } = useAppStore();
  const [form, setForm] = useState({
    fromLocationId: line?.locationId || '',
    toLocationId: '',
    item: line?.item || 'Shirt',
    size: line?.size || defaultSizeForItem(line?.item || 'Shirt'),
    color: line?.color || '',
    qty: '1',
    notes: '',
  });
  const setField = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = transferUniformStock({ ...form, qty: Number(form.qty) });
    if (result?.error) return toast(result.error, { type: 'error' });
    toast('Stock transferred.', { type: 'success' });
    onClose();
  };

  return (
    <SheetModal onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0 h-full">
        <ModalHeader icon={<ArrowLeftRight size={20} />} title="Transfer stock" subtitle="Move uniforms between cars or the store closet." onClose={onClose} />
        <div className="modal-body p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="From">
              <select value={form.fromLocationId} onChange={e => setField('fromLocationId', e.target.value)} className="form-select">
                <option value="">Select location...</option>
                {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
              </select>
            </Field>
            <Field label="To">
              <select value={form.toLocationId} onChange={e => setField('toLocationId', e.target.value)} className="form-select">
                <option value="">Select location...</option>
                {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
              </select>
            </Field>
            <ItemFields form={form} setField={setField} />
            <Field label="Quantity"><input type="number" min="1" value={form.qty} onChange={e => setField('qty', e.target.value)} className="form-input" /></Field>
          </div>
          <Field label="Notes"><textarea rows={2} value={form.notes} onChange={e => setField('notes', e.target.value)} className="form-textarea" /></Field>
        </div>
        <ModalFooter onClose={onClose} submitLabel="Transfer" />
      </form>
    </SheetModal>
  );
}

function ReturnModal({ record, locations, onClose }) {
  const { returnUniformFromAssociate } = useAppStore();
  const [locationId, setLocationId] = useState(record?.sourceLocationId || record?.returnLocationId || STORE_LOCATION_ID);
  const [returnedDate, setReturnedDate] = useState(todayLocalDate());

  const handleSubmit = (e) => {
    e.preventDefault();
    const result = returnUniformFromAssociate({ associateItemId: record.id, locationId, date: returnedDate });
    if (result?.error) return toast(result.error, { type: 'error' });
    toast('Returned to stock.', { type: 'success' });
    onClose();
  };

  return (
    <SheetModal onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col min-h-0 h-full">
        <ModalHeader icon={<Warehouse size={20} />} title="Return uniform" subtitle="Choose which car or closet it goes back to." onClose={onClose} />
        <div className="modal-body p-4 space-y-4">
          <p className="text-sm text-gray-700">{record.associateName} · {record.item} · {displayUniformMeta(record.item, record.size, record.color)} · qty {record.qty}</p>
          <Field label="Return to">
            <select value={locationId} onChange={e => setLocationId(e.target.value)} className="form-select">
              {locations.map(loc => <option key={loc.id} value={loc.id}>{loc.name}</option>)}
            </select>
          </Field>
          <Field label="Returned Date"><input type="date" value={returnedDate} onChange={e => setReturnedDate(e.target.value)} className="form-input" /></Field>
        </div>
        <ModalFooter onClose={onClose} submitLabel="Return item" />
      </form>
    </SheetModal>
  );
}

function Uniforms() {
  const store = useAppStore();
  const {
    uniforms: allUniforms = [], uniformInventory = [], managerUniformStock = [], associateUniformItems = [],
    uniformStockMoves = [], associates: allAssociates = [], storeName, user,
    deleteUniformCheck, deleteUniformStockLine, deleteAssociateUniformItem,
    markUniformAssociateStatus, convertLegacyUniformRecords,
  } = store;

  const uniforms = liveItems(allUniforms);
  const associates = liveItems(allAssociates);

  const view = useMemo(() => buildUniformView({
    uniformInventory, managerUniformStock, associateUniformItems, associates, uniformStockMoves,
  }), [uniformInventory, managerUniformStock, associateUniformItems, associates, uniformStockMoves]);

  const totals = useMemo(() => uniformTotals(view), [view]);
  const lowStock = useMemo(() => lowStockItems(view), [view]);
  const defaultLocationId = defaultReceiveLocationId(view.locations, user, associates);

  const [activeTab, setActiveTab] = useState('cars');
  const [queries, setQueries] = useState({ cars: '', closet: '', associates: '', history: '', checks: '' });
  const [statusFilter, setStatusFilter] = useState('all');
  const [issueFilter, setIssueFilter] = useState('all');
  const [locatorItem, setLocatorItem] = useState('');
  const [locatorSize, setLocatorSize] = useState('');
  const [locatorColor, setLocatorColor] = useState('');
  const [modal, setModal] = useState(null);

  const query = queries[activeTab] || '';
  const setQuery = (value) => setQueries(prev => ({ ...prev, [activeTab]: value }));

  const checks = uniforms
    .filter(r => !isArchivedAssociate(associates.find(a => a.id === r.associateId)))
    .map(r => ({
      ...r,
      associateName: resolveAssociateName(associates, r.associateId, r.associateName),
    }));

  const filteredChecks = useMemo(() => {
    const q = (queries.checks || '').trim().toLowerCase();
    return checks.filter(r => {
      const matchesQuery = !q || [r.associateName, r.item, issueLabel(r.issueType), r.notes, r.actionTaken, r.sizeRequest].filter(Boolean).some(v => String(v).toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchesIssue = issueFilter === 'all' || r.issueType === issueFilter;
      return matchesQuery && matchesStatus && matchesIssue;
    });
  }, [checks, queries.checks, statusFilter, issueFilter]);

  const carStock = useMemo(() => {
    const q = (queries.cars || '').trim().toLowerCase();
    return view.stock.filter(line => line.locationId !== STORE_LOCATION_ID && line.qty > 0)
      .filter(line => !q || [locationLabel(view.locations, line.locationId), line.item, line.size, line.color, line.notes].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [view, queries.cars]);

  const closetStock = useMemo(() => {
    const q = (queries.closet || '').trim().toLowerCase();
    return view.stock.filter(line => line.locationId === STORE_LOCATION_ID && line.qty > 0)
      .filter(line => !q || [line.item, line.size, line.color, line.notes].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [view, queries.closet]);

  const associateRows = useMemo(() => {
    const q = (queries.associates || '').trim().toLowerCase();
    return view.associateItems.filter(r => !q || [r.associateName, r.item, r.size, r.color, r.status, r.sourceLocationName, r.sourceManagerName, r.notes].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [view.associateItems, queries.associates]);

  const historyRows = useMemo(() => {
    const q = (queries.history || '').trim().toLowerCase();
    return view.moves.filter(r => !q || [r.type, r.item, r.size, r.color, r.associateName, r.notes, locationLabel(view.locations, r.locationId)].filter(Boolean).some(v => String(v).toLowerCase().includes(q)));
  }, [view, queries.history]);

  const locatorHits = useMemo(() => finderResults(view, { item: locatorItem, size: locatorSize, color: locatorColor }), [view, locatorItem, locatorSize, locatorColor]);

  const cars = view.locations.filter(l => l.type === 'car');

  const handleDeleteCheck = async (record) => {
    const ok = await confirmDialog({ title: 'Delete this uniform check?', message: 'This cannot be undone.', confirmText: 'Delete', danger: true });
    if (ok) deleteUniformCheck(record.id);
  };
  const handleDeleteStock = async (line) => {
    const ok = await confirmDialog({ title: 'Delete this stock line?', message: 'This removes the count at this location.', confirmText: 'Delete', danger: true });
    if (ok) deleteUniformStockLine(line.locationId, line.skuKey);
  };
  const handleDeleteAssociateItem = async (record) => {
    const ok = await confirmDialog({ title: 'Delete this issued-item record?', message: 'This cannot be undone.', confirmText: 'Delete', danger: true });
    if (ok) deleteAssociateUniformItem(record.id);
  };
  const handleConvert = async () => {
    const ok = await confirmDialog({
      title: 'Convert old uniform records?',
      message: 'This updates existing rows with car and closet locations. It adds or updates records and never deletes them.',
      confirmText: 'Convert',
    });
    if (ok) {
      convertLegacyUniformRecords();
      toast('Old records converted. Nothing was deleted.', { type: 'success' });
    }
  };

  const primaryAdd = () => {
    if (activeTab === 'checks') setModal({ type: 'check' });
    else if (activeTab === 'associates') setModal({ type: 'issue' });
    else setModal({ type: 'receive' });
  };
  const addLabel = activeTab === 'checks' ? 'Uniform Check' : activeTab === 'associates' ? 'Issue Item' : 'Receive Order';

  const handlePrint = () => {
    let headers = [];
    let rows = [];
    let title = 'Uniform Tracker';
    if (activeTab === 'checks') {
      title = 'Uniform Checks';
      headers = ['Associate', 'Date', 'Item', 'Issue', 'Status', 'Size/Request', 'Action', 'Notes'];
      rows = filteredChecks.map(r => [r.associateName, r.date, r.item, issueLabel(r.issueType), STATUS_META[r.status]?.label || r.status, r.sizeRequest, r.actionTaken, r.notes]);
    } else if (activeTab === 'closet') {
      title = 'Store Closet';
      headers = ['Item', 'Size', 'Color', 'Qty', 'Notes'];
      rows = closetStock.map(r => [r.item, r.size, r.color, r.qty, r.notes]);
    } else if (activeTab === 'associates') {
      title = 'Associate Items';
      headers = ['Associate', 'Item', 'Size', 'Color', 'Qty', 'Status', 'Issued', 'From', 'Notes'];
      rows = associateRows.map(r => [r.associateName, r.item, r.size, r.color, r.qty, r.status, r.issuedDate, r.sourceLocationName || r.sourceManagerName, r.notes]);
    } else if (activeTab === 'history') {
      title = 'Uniform Stock History';
      headers = ['Date', 'Type', 'Item', 'Qty', 'Location', 'Associate', 'Notes'];
      rows = historyRows.map(r => [r.date, r.type, r.item, r.qty, locationLabel(view.locations, r.locationId), r.associateName, r.notes]);
    } else {
      title = 'Stock by Car';
      headers = ['Location', 'Item', 'Size', 'Color', 'Qty', 'Notes'];
      rows = carStock.map(r => [locationLabel(view.locations, r.locationId), r.item, r.size, r.color, r.qty, r.notes]);
    }

    const html = `
      ${statsRowHtml([
        { value: totals.inCars, label: 'In cars' },
        ...(totals.inStore > 0 ? [{ value: totals.inStore, label: 'In store closet' }] : []),
        { value: totals.withAssociates, label: 'With associates' },
        { value: totals.lost, label: 'Lost' },
      ])}
      <table>
        <thead><tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.map(r => `<tr>${r.map(v => `<td>${escapeHtml(v)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headers.length}">No rows</td></tr>`}
        </tbody>
      </table>
    `;
    openPrintWindow({ title, html });
  };

  return (
    <div className="page-container">
      <style>{`.form-input,.form-select,.form-textarea{width:100%;border-radius:0.75rem;border:1px solid #e5e7eb;padding:0.55rem 0.7rem;font-size:0.875rem;line-height:1.2}.form-input:focus,.form-select:focus,.form-textarea:focus{outline:none;border-color:#c8102e;box-shadow:0 0 0 2px rgba(200,16,46,.15)}.form-textarea{resize:none}`}</style>
      <Header title="Uniform Tracker" onAdd={primaryAdd} rightIcon={<Printer size={20} />} onRightClick={handlePrint} />
      <DesktopPageHeader title="Uniform Tracker" onAdd={primaryAdd} addLabel={addLabel} onPrint={handlePrint} />

      <main className="desktop-page-content p-4 lg:p-8 pb-28 lg:pb-8 space-y-5">
        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 lg:p-6 space-y-4">
          <h3 className="text-sm font-bold text-gray-700 uppercase tracking-wide">Uniform totals</h3>
          <div className={`grid grid-cols-2 ${totals.inStore > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
            <div className="bg-purple-50 rounded-xl p-3 border border-purple-100">
              <div className="text-xs text-purple-600 font-semibold">In cars</div>
              <div className="text-2xl font-bold text-purple-700 mt-1">{totals.inCars}</div>
            </div>
            {totals.inStore > 0 && (
              <div className="bg-blue-50 rounded-xl p-3 border border-blue-100">
                <div className="text-xs text-blue-600 font-semibold">In store closet</div>
                <div className="text-2xl font-bold text-blue-700 mt-1">{totals.inStore}</div>
              </div>
            )}
            <div className="bg-green-50 rounded-xl p-3 border border-green-100">
              <div className="text-xs text-green-600 font-semibold">With associates</div>
              <div className="text-2xl font-bold text-green-700 mt-1">{totals.withAssociates}</div>
            </div>
            <div className="bg-red-50 rounded-xl p-3 border border-red-100">
              <div className="text-xs text-red-600 font-semibold">Lost</div>
              <div className="text-2xl font-bold text-red-700 mt-1">{totals.lost}</div>
            </div>
          </div>
          {lowStock.length > 0 && (
            <p className="text-sm text-yellow-800 bg-yellow-50 border border-yellow-100 rounded-xl px-3 py-2">
              Low stock: {lowStock.map(row => `${row.item} (${row.qty} across all locations, reorder at ${row.reorderPoint})`).join(' · ')}
            </p>
          )}
        </section>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="border rounded-lg p-4 bg-blue-50 border-blue-200 text-blue-700"><p className="text-sm font-medium opacity-75">Total Checks</p><p className="text-3xl font-bold mt-2">{uniforms.length}</p></div>
          <div className="border rounded-lg p-4 bg-red-50 border-red-200 text-red-700"><p className="text-sm font-medium opacity-75">Open Issues</p><p className="text-3xl font-bold mt-2">{uniforms.filter(r => r.status === 'open').length}</p></div>
          <div className="border rounded-lg p-4 bg-yellow-50 border-yellow-200 text-yellow-700"><p className="text-sm font-medium opacity-75">Follow Up</p><p className="text-3xl font-bold mt-2">{uniforms.filter(r => r.status === 'needs_follow_up').length}</p></div>
          <div className="border rounded-lg p-4 bg-green-50 border-green-200 text-green-700"><p className="text-sm font-medium opacity-75">Low Stock Items</p><p className="text-3xl font-bold mt-2">{lowStock.length}</p></div>
        </section>

        <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-3 lg:p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <TabButton active={activeTab === 'cars'} onClick={() => setActiveTab('cars')}>Stock by car</TabButton>
            <TabButton active={activeTab === 'closet'} onClick={() => setActiveTab('closet')}>Store closet</TabButton>
            <TabButton active={activeTab === 'associates'} onClick={() => setActiveTab('associates')}>With associates</TabButton>
            <TabButton active={activeTab === 'history'} onClick={() => setActiveTab('history')}>History</TabButton>
            <TabButton active={activeTab === 'checks'} onClick={() => setActiveTab('checks')}>Uniform Checks</TabButton>
          </div>
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search this tab..." className="w-full rounded-xl border border-gray-200 pl-10 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary" />
            </div>
            {activeTab === 'checks' && (
              <div className="flex gap-2">
                <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="flex-1 lg:w-44 rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white">
                  <option value="all">All Statuses</option>
                  {Object.entries(STATUS_META).map(([value, meta]) => <option key={value} value={value}>{meta.label}</option>)}
                </select>
                <select value={issueFilter} onChange={e => setIssueFilter(e.target.value)} className="flex-1 lg:w-52 rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white">
                  <option value="all">All Issues</option>
                  {ISSUE_TYPES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setModal({ type: 'receive' })} className="inline-flex items-center gap-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-100 px-3 py-2 text-sm font-bold"><PackagePlus size={16} /> Receive order</button>
            <button onClick={() => setModal({ type: 'issue' })} className="inline-flex items-center gap-2 rounded-xl bg-red-50 text-primary border border-red-100 px-3 py-2 text-sm font-bold"><UserRound size={16} /> Issue to associate</button>
            <button onClick={() => setModal({ type: 'transfer' })} className="inline-flex items-center gap-2 rounded-xl bg-purple-50 text-purple-700 border border-purple-100 px-3 py-2 text-sm font-bold"><ArrowLeftRight size={16} /> Transfer</button>
            <button onClick={() => setModal({ type: 'check' })} className="inline-flex items-center gap-2 rounded-xl bg-red-50 text-primary border border-red-100 px-3 py-2 text-sm font-bold"><Shirt size={16} /> Add Check</button>
            {isAdminUser(user) && user?.uid !== 'demo_user' && (
              <button onClick={handleConvert} className="inline-flex items-center gap-2 rounded-xl bg-gray-50 text-gray-700 border border-gray-200 px-3 py-2 text-sm font-bold">Convert old records</button>
            )}
          </div>
        </section>

        {activeTab === 'cars' && (
          <section className="space-y-4">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Search size={16} className="text-primary" />
                <h3 className="font-bold text-gray-800 text-sm">Item finder — current qty per location</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <select value={locatorItem} onChange={e => setLocatorItem(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white">
                  <option value="">Select item...</option>
                  {UNIFORM_ITEMS.map(i => <option key={i} value={i}>{i}</option>)}
                </select>
                <select value={locatorSize} onChange={e => setLocatorSize(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white">
                  <option value="">Any size</option>
                  {SIZE_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select value={locatorColor} onChange={e => setLocatorColor(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-2.5 text-sm bg-white">
                  <option value="">Any color</option>
                  {ALL_COLORS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              {locatorItem && locatorHits.length === 0 && <p className="text-sm text-yellow-700">No location currently has that item.</p>}
              {locatorHits.map(hit => (
                <div key={hit.locationId} className="flex items-center justify-between rounded-xl border border-gray-100 px-3 py-2">
                  <span className="text-sm font-semibold text-gray-800">{hit.locationName}</span>
                  <span className="text-sm font-bold text-purple-700">{hit.qty}</span>
                </div>
              ))}
            </div>

            {cars.length === 0 && (
              <EmptyState icon={<Car size={28} />} title="Add managers first" text="Each manager, shift lead, or PIC gets a car location. Add those associates on the Team page." />
            )}

            {cars.map(car => {
              const lines = carStock.filter(line => line.locationId === car.id);
              return (
                <section key={car.id} className="space-y-3">
                  <div className="flex items-center gap-2 px-1">
                    <Car size={16} className="text-purple-600" />
                    <h3 className="text-sm font-bold text-gray-800 uppercase tracking-wide">{car.name}</h3>
                    <span className="text-xs font-semibold text-gray-500 bg-gray-100 rounded-full px-2 py-0.5">{lines.reduce((s, l) => s + l.qty, 0)}</span>
                    <div className="flex-1 h-px bg-gray-200" />
                  </div>
                  {lines.length === 0 ? (
                    <p className="text-sm text-gray-400 px-1">No uniforms in this car yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {lines.map(line => (
                        <StockCard
                          key={line.id}
                          line={line}
                          onAdd={(row) => setModal({ type: 'add', line: row })}
                          onSetCount={(row) => setModal({ type: 'set', line: row })}
                          onTransfer={(row) => setModal({ type: 'transfer', line: row })}
                          onDelete={handleDeleteStock}
                        />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </section>
        )}

        {activeTab === 'closet' && (
          closetStock.length > 0 ? (
            <section className="space-y-3">
              <p className="text-xs text-gray-500 px-1">Optional store closet. Hidden from totals when empty.</p>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {closetStock.map(line => (
                  <StockCard
                    key={line.id}
                    line={line}
                    locationName="Store closet"
                    onAdd={(row) => setModal({ type: 'add', line: row })}
                    onSetCount={(row) => setModal({ type: 'set', line: row })}
                    onTransfer={(row) => setModal({ type: 'transfer', line: row })}
                    onDelete={handleDeleteStock}
                  />
                ))}
              </div>
            </section>
          ) : <EmptyState icon={<Boxes size={28} />} title="Store closet is empty" text="Use this only if some uniforms stay in the store. Receive an order into the closet if you need it." action="Receive to closet" onClick={() => setModal({ type: 'receive', line: { locationId: STORE_LOCATION_ID } })} />
        )}

        {activeTab === 'associates' && (
          associateRows.length > 0 ? (
            <section className="space-y-5">
              <div>
                <h3 className="text-sm font-bold text-gray-800 mb-3">Currently with associates</h3>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {associateRows.filter(r => ['active', 'needs_replacement'].includes(r.status || 'active')).map(record => (
                    <AssociateItemCard
                      key={record.id}
                      record={record}
                      onReturn={(row) => setModal({ type: 'return', record: row })}
                      onLost={(row) => markUniformAssociateStatus({ associateItemId: row.id, status: 'lost' })}
                      onNeedsReplacement={(row) => markUniformAssociateStatus({ associateItemId: row.id, status: 'needs_replacement' })}
                      onDelete={handleDeleteAssociateItem}
                    />
                  ))}
                </div>
              </div>
              {associateRows.some(r => r.status === 'lost') && (
                <div>
                  <h3 className="text-sm font-bold text-gray-800 mb-3">Lost</h3>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {associateRows.filter(r => r.status === 'lost').map(record => (
                      <AssociateItemCard key={record.id} record={record} onReturn={() => {}} onLost={() => {}} onNeedsReplacement={() => {}} onDelete={handleDeleteAssociateItem} />
                    ))}
                  </div>
                </div>
              )}
              {associateRows.some(r => r.status === 'returned') && (
                <div>
                  <h3 className="text-sm font-bold text-gray-800 mb-3">Returned</h3>
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {associateRows.filter(r => r.status === 'returned').map(record => (
                      <AssociateItemCard key={record.id} record={record} onReturn={() => {}} onLost={() => {}} onNeedsReplacement={() => {}} onDelete={handleDeleteAssociateItem} />
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : <EmptyState icon={<UserRound size={28} />} title="No associate uniform items yet" text="Issue uniforms from a car or the store closet to track who has what." action="Issue to associate" onClick={() => setModal({ type: 'issue' })} />
        )}

        {activeTab === 'history' && (
          historyRows.length > 0 ? (
            <section className="bg-white rounded-2xl border border-gray-200 divide-y">
              {historyRows.map(move => (
                <div key={move.id} className="p-4">
                  <p className="text-sm font-bold text-gray-900 capitalize">{move.type} · {move.item} · {displayUniformMeta(move.item, move.size, move.color)}</p>
                  <p className="text-xs text-gray-500 mt-1">{move.date || ''} · qty {move.qty} · {locationLabel(view.locations, move.locationId)}{move.toLocationId ? ` → ${locationLabel(view.locations, move.toLocationId)}` : ''}{move.associateName ? ` · ${move.associateName}` : ''}</p>
                  {move.notes && <p className="text-xs text-gray-400 mt-1">{move.notes}</p>}
                </div>
              ))}
            </section>
          ) : <EmptyState icon={<ClipboardCheck size={28} />} title="No stock moves yet" text="Receiving, issuing, returning, transferring, and set-count changes show up here, newest first." />
        )}

        {activeTab === 'checks' && (
          filteredChecks.length > 0 ? (
            <section className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {filteredChecks.map(record => (
                <UniformCard key={record.id} record={record} issueLabel={issueLabel(record.issueType)} onEdit={(row) => setModal({ type: 'check', record: row })} onDelete={handleDeleteCheck} />
              ))}
            </section>
          ) : <EmptyState icon={<Shirt size={28} />} title="No uniform checks yet" text="Add the first uniform check to track compliance, replacement needs, and follow-up. Non-compliant records automatically create a key C Work File entry." action="Add Uniform Check" onClick={() => setModal({ type: 'check' })} />
        )}
      </main>

      {modal?.type === 'check' && <UniformModal record={modal.record} associates={associates} onClose={() => setModal(null)} />}
      {(modal?.type === 'receive' || modal?.type === 'add' || modal?.type === 'set') && (
        <StockModal
          mode={modal.type === 'set' ? 'set' : modal.type === 'receive' ? 'receive' : 'add'}
          line={modal.line}
          locations={view.locations}
          defaultLocationId={modal.line?.locationId || defaultLocationId}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === 'issue' && <IssueModal associates={associates} view={view} onClose={() => setModal(null)} />}
      {modal?.type === 'transfer' && <TransferModal line={modal.line} locations={view.locations} onClose={() => setModal(null)} />}
      {modal?.type === 'return' && <ReturnModal record={modal.record} locations={view.locations} onClose={() => setModal(null)} />}
    </div>
  );
}

function EmptyState({ icon, title, text, action, onClick }) {
  return (
    <section className="bg-white rounded-2xl border border-dashed border-gray-300 p-8 text-center">
      <div className="w-14 h-14 rounded-2xl bg-red-50 text-primary mx-auto flex items-center justify-center">{icon}</div>
      <h3 className="mt-4 font-bold text-gray-900">{title}</h3>
      <p className="mt-1 text-sm text-gray-500 max-w-md mx-auto">{text}</p>
      {action && <button onClick={onClick} className="mt-4 inline-flex items-center gap-2 bg-primary hover:bg-primary-dark text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm">{action}</button>}
    </section>
  );
}

export default Uniforms;
