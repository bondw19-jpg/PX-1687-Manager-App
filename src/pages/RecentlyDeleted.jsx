import React, { useMemo, useState } from 'react';
import { RotateCcw, Trash2, Archive } from 'lucide-react';
import Header from '../components/Header';
import DesktopPageHeader from '../components/DesktopPageHeader';
import { useAppStore } from '../store/appStore';
import { isAdminUser, isManagerUser } from '../lib/roles';
import { confirmDialog, toast } from '../lib/uiDialog';
import {
  canPermanentlyDelete,
  collectDeletedWorkFileRows,
  daysSinceDeleted,
  deletedItems,
} from '../lib/softDelete';

const KIND_LABELS = {
  associates: 'Associate',
  callIns: 'Call-in',
  workFileRow: 'Work file row',
  teamNotes: 'Team note',
  myNotes: 'My note',
  tasks: 'Task',
  announcements: 'Announcement',
  reviews: 'Review',
  contacts: 'Contact',
  interviews: 'Interview',
  changeOrders: 'Change order',
  uniforms: 'Uniform check',
  lendBorrow: 'Lend / borrow',
  customChecklists: 'Team checklist',
};

function itemTitle(kind, item) {
  if (kind === 'associates') return item.name || 'Associate';
  if (kind === 'callIns') return `${item.associateName || 'Associate'} · ${item.date || ''}`.trim();
  if (kind === 'workFileRow') return `${item.associateName || 'Work file'} · ${item.details || item.key || 'Row'}`;
  if (kind === 'teamNotes' || kind === 'myNotes') return item.title || 'Note';
  if (kind === 'tasks') return item.title || 'Task';
  if (kind === 'announcements') return item.title || 'Announcement';
  if (kind === 'reviews') return item.associateName || 'Review';
  if (kind === 'contacts') return item.name || 'Contact';
  if (kind === 'interviews') return item.candidateName || item.title || 'Interview';
  if (kind === 'changeOrders') return item.deliveryDate ? `Change order · ${item.deliveryDate}` : 'Change order';
  if (kind === 'uniforms') return item.associateName || item.item || 'Uniform check';
  if (kind === 'lendBorrow') return item.otherStore || 'Lend / borrow';
  if (kind === 'customChecklists') return item.name || 'Checklist';
  return item.name || item.title || item.id;
}

export default function RecentlyDeleted() {
  const store = useAppStore();
  const { user, restoreDeleted, permanentlyDelete } = store;
  const isAdmin = isAdminUser(user);
  const isManager = isManagerUser(user);
  const [busyId, setBusyId] = useState(null);

  const rows = useMemo(() => {
    const list = [];
    const push = (kind, items) => {
      deletedItems(items).forEach(item => list.push({ kind, item, id: item.id }));
    };
    push('associates', store.associates);
    push('callIns', store.callIns);
    collectDeletedWorkFileRows(store.workFiles, store.associates).forEach(item => {
      list.push({ kind: 'workFileRow', item, id: item.id, associateId: item.associateId });
    });
    push('teamNotes', store.teamNotes);
    push('myNotes', store.myNotes);
    push('tasks', store.tasks);
    push('announcements', store.announcements);
    push('reviews', store.reviews);
    push('contacts', store.contacts);
    push('interviews', store.interviews);
    push('changeOrders', store.changeOrders);
    push('uniforms', store.uniforms);
    push('lendBorrow', store.lendBorrow);
    push('customChecklists', store.customChecklists);
    return list.sort((a, b) => String(b.item.deletedAt || '').localeCompare(String(a.item.deletedAt || '')));
  }, [store]);

  if (!isManager) {
    return (
      <div className="min-h-screen bg-background">
        <Header title="Recently deleted" />
        <div className="p-6 text-center text-sm text-gray-500">Only managers can view Recently deleted.</div>
      </div>
    );
  }

  const handleRestore = async (row) => {
    const extra = row.kind === 'associates'
      ? ' Their call-ins and work file will show again too.'
      : '';
    const ok = await confirmDialog({
      title: `Restore this ${KIND_LABELS[row.kind] || 'item'}?`,
      message: extra.trim() || undefined,
      confirmText: 'Restore',
    });
    if (!ok) return;
    setBusyId(`${row.kind}_${row.id}`);
    restoreDeleted(row.kind, row.id, { associateId: row.associateId });
    toast('Restored', { type: 'success' });
    setBusyId(null);
  };

  const handlePermanent = async (row) => {
    const extra = row.kind === 'associates'
      ? ' This also permanently removes their call-ins and work file.'
      : '';
    const ok = await confirmDialog({
      title: 'Permanently delete?',
      message: `This cannot be undone.${extra}`,
      confirmText: 'Permanently delete',
      danger: true,
    });
    if (!ok) return;
    setBusyId(`${row.kind}_${row.id}`);
    permanentlyDelete(row.kind, row.id, { associateId: row.associateId });
    toast('Permanently deleted', { type: 'success' });
    setBusyId(null);
  };

  return (
    <div className="min-h-screen bg-background">
      <Header title="Recently deleted" />
      <DesktopPageHeader title="Recently deleted" subtitle="Restore items, or permanently delete after 30 days" />

      <div className="desktop-page-content p-4 lg:p-0 space-y-3">
        <div className="bg-amber-50 border border-amber-100 rounded-xl px-3 py-2.5 text-xs text-amber-800">
          Deleted items stay here until a manager restores them. Nothing is removed automatically.
          After 30 days, an admin can permanently delete an item.
        </div>

        {rows.length === 0 ? (
          <div className="bg-white rounded-xl p-10 flex flex-col items-center text-center shadow-sm">
            <Archive size={32} className="text-gray-300 mb-3" />
            <p className="text-sm font-semibold text-gray-700">Nothing in Recently deleted</p>
            <p className="text-xs text-gray-400 mt-1">Deleted associates, call-ins, notes, and tasks will show up here.</p>
          </div>
        ) : rows.map(row => {
          const age = daysSinceDeleted(row.item);
          const showPermanent = isAdmin && user?.uid !== 'demo_user' && canPermanentlyDelete(row.item);
          const key = `${row.kind}_${row.id}`;
          return (
            <div key={key} className="bg-white rounded-xl shadow-sm p-4 flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">{KIND_LABELS[row.kind]}</p>
                <p className="text-sm font-semibold text-gray-800 truncate">{itemTitle(row.kind, row.item)}</p>
                <p className="text-xs text-gray-400 mt-0.5">
                  Deleted {row.item.deletedAt ? new Date(row.item.deletedAt).toLocaleString() : 'recently'}
                  {row.item.deletedBy?.name ? ` · ${row.item.deletedBy.name}` : ''}
                  {age > 0 ? ` · ${age} day${age !== 1 ? 's' : ''} ago` : ''}
                </p>
              </div>
              <div className="flex flex-col gap-1.5 flex-shrink-0">
                <button
                  onClick={() => handleRestore(row)}
                  disabled={busyId === key}
                  className="flex items-center gap-1 px-3 py-2 rounded-xl bg-green-600 text-white text-xs font-semibold"
                >
                  <RotateCcw size={13} /> Restore
                </button>
                {showPermanent && (
                  <button
                    onClick={() => handlePermanent(row)}
                    disabled={busyId === key}
                    className="flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-semibold"
                  >
                    <Trash2 size={13} /> Permanently delete
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
