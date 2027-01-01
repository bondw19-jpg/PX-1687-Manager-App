import React from 'react';
import { Edit3, Trash2, X } from 'lucide-react';
import { displayUniformMeta } from '../lib/uniformSku';

export function ModalHeader({ icon, title, subtitle, onClose }) {
  return (
    <div className="flex items-center justify-between p-4 border-b border-gray-200 flex-shrink-0">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-red-50 text-primary flex items-center justify-center">
          {icon}
        </div>
        <div>
          <h2 className="font-bold text-gray-900">{title}</h2>
          <p className="text-xs text-gray-500">{subtitle}</p>
        </div>
      </div>
      <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600">
        <X size={20} />
      </button>
    </div>
  );
}

export function ModalFooter({ onClose, submitLabel = 'Save' }) {
  return (
    <div className="modal-footer flex gap-2 p-4 border-t border-gray-200 bg-gray-50">
      <button
        type="button"
        onClick={onClose}
        className="flex-1 px-4 py-2.5 rounded-lg border border-gray-200 text-gray-700 font-semibold hover:bg-gray-100 transition-all"
      >
        Cancel
      </button>
      <button
        type="submit"
        className="flex-1 px-4 py-2.5 rounded-lg bg-primary text-white font-semibold hover:bg-primary-dark transition-all"
      >
        {submitLabel}
      </button>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-semibold text-gray-700">{label}</label>
      {children}
    </div>
  );
}

export function TabButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-4 py-2 rounded-lg font-semibold text-sm transition-all ${
        active
          ? 'bg-primary text-white shadow-sm'
          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      }`}
    >
      {children}
    </button>
  );
}

const CHECK_STATUS = {
  compliant: { label: 'Compliant', className: 'bg-green-100 text-green-700' },
  open: { label: 'Open Issue', className: 'bg-red-100 text-red-700' },
  needs_follow_up: { label: 'Follow Up', className: 'bg-yellow-100 text-yellow-800' },
  resolved: { label: 'Resolved', className: 'bg-blue-100 text-blue-700' },
};

const ISSUE_LABELS = {
  compliant: 'Compliant',
  incomplete: 'Incomplete Uniform',
  missing_item: 'Missing Item',
  wrong_item: 'Wrong Item / Color',
  damaged: 'Damaged / Worn Out',
  hygiene: 'Hygiene Standard',
  replacement_needed: 'Replacement Needed',
};

const ASSOCIATE_STATUS = {
  active: { label: 'With associate', className: 'bg-green-100 text-green-700' },
  returned: { label: 'Returned', className: 'bg-blue-100 text-blue-700' },
  needs_replacement: { label: 'Needs replacement', className: 'bg-yellow-100 text-yellow-800' },
  lost: { label: 'Lost', className: 'bg-red-100 text-red-700' },
};

export function UniformCard({ record, issueLabel, onEdit, onDelete }) {
  const meta = CHECK_STATUS[record.status] || CHECK_STATUS.compliant;
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="font-bold text-gray-900">{record.associateName}</p>
          <p className="text-xs text-gray-500">{record.date}</p>
        </div>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${meta.className}`}>
          {meta.label}
        </span>
      </div>
      <div className="space-y-1 text-sm">
        <p><span className="text-gray-500">Item:</span> {record.item}</p>
        <p><span className="text-gray-500">Issue:</span> {issueLabel || ISSUE_LABELS[record.issueType] || record.issueType}</p>
        {record.sizeRequest && <p><span className="text-gray-500">Request:</span> {record.sizeRequest}</p>}
        {record.actionTaken && <p><span className="text-gray-500">Action:</span> {record.actionTaken}</p>}
        {record.notes && <p><span className="text-gray-500">Notes:</span> {record.notes}</p>}
      </div>
      <div className="flex gap-2 pt-2 border-t border-gray-100">
        <button
          type="button"
          onClick={() => onEdit(record)}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-sm font-semibold"
        >
          <Edit3 size={16} /> Edit
        </button>
        <button
          type="button"
          onClick={() => onDelete(record)}
          className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-sm font-semibold"
        >
          <Trash2 size={16} /> Delete
        </button>
      </div>
    </div>
  );
}

export function StockCard({ line, locationName, onAdd, onSetCount, onTransfer, onDelete }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="font-bold text-gray-900">{line.item}</p>
          <p className="text-xs text-gray-500">{displayUniformMeta(line.item, line.size, line.color)}</p>
          {locationName && <p className="text-xs text-gray-400 mt-0.5">{locationName}</p>}
        </div>
        <span className="text-lg font-bold text-purple-700 bg-purple-50 px-3 py-1 rounded-lg">
          {line.qty}
        </span>
      </div>
      {line.reorderPoint > 0 && (
        <p className="text-xs text-gray-500">Reorder point for {line.item}: {line.reorderPoint}</p>
      )}
      {line.notes && <p className="text-xs text-gray-600"><span className="font-semibold">Notes:</span> {line.notes}</p>}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-100">
        <button type="button" onClick={() => onAdd(line)} className="px-3 py-2 rounded-lg bg-green-50 text-green-700 text-sm font-semibold">Add qty</button>
        <button type="button" onClick={() => onSetCount(line)} className="px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-sm font-semibold">Set count</button>
        <button type="button" onClick={() => onTransfer(line)} className="px-3 py-2 rounded-lg bg-purple-50 text-purple-700 text-sm font-semibold">Transfer</button>
        <button type="button" onClick={() => onDelete(line)} className="px-3 py-2 rounded-lg bg-red-50 text-red-700 text-sm font-semibold">Delete</button>
      </div>
    </div>
  );
}

export function AssociateItemCard({ record, onReturn, onLost, onNeedsReplacement, onDelete }) {
  const meta = ASSOCIATE_STATUS[record.status] || ASSOCIATE_STATUS.active;
  const stillOut = ['active', 'needs_replacement'].includes(record.status || 'active');
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="font-bold text-gray-900">{record.associateName}</p>
          <p className="text-xs text-gray-500">{record.item} · {displayUniformMeta(record.item, record.size, record.color)}</p>
        </div>
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${meta.className}`}>
          {meta.label}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <p className="text-gray-500 font-semibold">Issued</p>
          <p className="text-gray-900">{record.issuedDate || '—'}</p>
        </div>
        <div>
          <p className="text-gray-500 font-semibold">Qty</p>
          <p className="text-gray-900">{record.qty}</p>
        </div>
        {record.returnedDate && (
          <div>
            <p className="text-gray-500 font-semibold">Returned</p>
            <p className="text-gray-900">{record.returnedDate}</p>
          </div>
        )}
      </div>
      {(record.sourceLocationName || record.sourceManagerName) && (
        <p className="text-xs text-gray-600"><span className="font-semibold">From:</span> {record.sourceLocationName || record.sourceManagerName}</p>
      )}
      {record.notes && <p className="text-xs text-gray-600"><span className="font-semibold">Notes:</span> {record.notes}</p>}
      <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
        {stillOut && <button type="button" onClick={() => onReturn(record)} className="flex-1 min-w-[7rem] px-3 py-2 rounded-lg bg-blue-50 text-blue-700 text-sm font-semibold">Return</button>}
        {stillOut && <button type="button" onClick={() => onNeedsReplacement(record)} className="flex-1 min-w-[7rem] px-3 py-2 rounded-lg bg-yellow-50 text-yellow-800 text-sm font-semibold">Needs replacement</button>}
        {record.status !== 'lost' && record.status !== 'returned' && <button type="button" onClick={() => onLost(record)} className="flex-1 min-w-[7rem] px-3 py-2 rounded-lg bg-red-50 text-red-700 text-sm font-semibold">Lost</button>}
        <button type="button" onClick={() => onDelete(record)} className="flex-1 min-w-[7rem] px-3 py-2 rounded-lg bg-gray-50 text-gray-700 text-sm font-semibold">Delete</button>
      </div>
    </div>
  );
}
