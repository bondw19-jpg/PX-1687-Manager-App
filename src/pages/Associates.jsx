import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, FileText, Pencil, Trash2, Search, Star, X, Plus, Phone, Calendar, User, Users, UserPlus, Shield, AlertTriangle, Printer, Archive, RotateCcw } from 'lucide-react';
import Header from '../components/Header';
import DesktopPageHeader from '../components/DesktopPageHeader';
import { useAppStore } from '../store/appStore';
import WorkFileModal from '../components/WorkFileModal';
import ArchivedAssociateRecord from '../components/ArchivedAssociateRecord';
import {
  getEffectivePoints,
  getWindowCallIns,
  getCallInPoints,
  getDisciplineLevel,
  pointsColor,
  pointsEmoji,
  isAtRiskStanding,
  isCoachingStanding,
  isAttendanceAlertEligible,
  isAttendancePointsSubject,
  getAssociateStanding,
  JOB_ABANDONMENT_FLAG,
} from '../lib/attendancePoints';
import { openPrintWindow, statsRowHtml, badgeHtml, disciplineColor, disciplineLabel } from '../lib/printReport';
import { toast, confirmDialog } from '../lib/uiDialog';
import { liveItems, liveCallIns } from '../lib/softDelete';
import { isManagerUser } from '../lib/roles';
import {
  archivedAssociates,
  associateDisplayStatus,
  associateLeaveDate,
  didMoveToArchive,
  isArchivedAssociate,
  isOnLeaveAssociate,
  reactivateAssociatePatch,
  rosterAssociates,
} from '../lib/associateArchive';

const POSITIONS = ['All Positions', 'FOH', 'BOH', 'Cook', 'Shift Lead', 'Manager'];
const POSITION_COLORS = {
  'FOH':        'bg-blue-50 text-blue-700 border-blue-200',
  'BOH':        'bg-orange-50 text-orange-700 border-orange-200',
  'Cook':       'bg-amber-50 text-amber-700 border-amber-200',
  'Shift Lead': 'bg-purple-50 text-purple-700 border-purple-200',
  'Manager':    'bg-red-50 text-primary border-red-200',
};
const STATUSES = ['All Status', 'Active', 'On Leave'];
const ARCHIVE_STATUSES = ['All Archived', 'Inactive', 'Terminated'];
const COLORS = ['bg-red-500', 'bg-blue-500', 'bg-green-500', 'bg-purple-500', 'bg-orange-500', 'bg-pink-500'];

function getColor(name) {
  const idx = (name?.charCodeAt(0) || 0) % COLORS.length;
  return COLORS[idx];
}

function StarRating({ rating, onRate }) {
  return (
    <div className="flex gap-0.5">
      {[1,2,3,4,5].map(i => (
        <button key={i} onClick={() => onRate && onRate(i)} className="focus:outline-none">
          <Star
            size={14}
            className={i <= rating ? 'text-accent fill-accent' : 'text-gray-300'}
          />
        </button>
      ))}
    </div>
  );
}

function AssociateModal({ associate, onClose, onSave }) {
  const [form, setForm] = useState(associate || {
    name: '', employeeId: '', position: 'FOH',
    telephone: '', birthday: '', hireDate: '',
    status: 'active', cleanStatus: 'clean', starRating: 0
  });

  const handleSave = () => {
    if (!form.name.trim()) return toast('Name is required', { type: 'error' });
    onSave(form);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-t-2xl w-full animate-slide-up">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-bold text-lg text-gray-800">
            {associate ? 'Edit Associate' : 'Add Associate'}
          </h2>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body p-4 space-y-3">
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1 block">Name *</label>
            <input
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
              placeholder="Full name"
              value={form.name}
              onChange={e => setForm({...form, name: e.target.value})}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Employee ID</label>
              <input
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                placeholder="ID#"
                value={form.employeeId}
                onChange={e => setForm({...form, employeeId: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Position</label>
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
                value={form.position}
                onChange={e => setForm({...form, position: e.target.value})}
              >
                {POSITIONS.slice(1).map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Telephone</label>
              <input
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                placeholder="Phone"
                value={form.telephone}
                onChange={e => setForm({...form, telephone: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Birthday</label>
              <input
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                placeholder="MM/DD"
                value={form.birthday}
                onChange={e => setForm({...form, birthday: e.target.value})}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Hire Date</label>
              <input
                type="date"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                value={form.hireDate}
                onChange={e => setForm({...form, hireDate: e.target.value})}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1 block">Status</label>
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
                value={form.status}
                onChange={e => setForm({...form, status: e.target.value})}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="on_leave">On Leave</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1 block">Clean Status</label>
            <div className="flex gap-2">
              {['clean','warning','terminated'].map(s => (
                <button
                  key={s}
                  onClick={() => setForm({...form, cleanStatus: s})}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    form.cleanStatus === s
                      ? s === 'clean' ? 'bg-green-500 text-white border-green-500'
                        : s === 'warning' ? 'bg-yellow-500 text-white border-yellow-500'
                        : 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-gray-600 border-gray-200'
                  }`}
                >
                  {s === 'clean' ? '✅ Clean' : s === 'warning' ? '⚠️ Warning' : '🚫 Term.'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button
            onClick={handleSave}
            className="w-full bg-primary text-white py-3 rounded-xl font-semibold text-sm active:bg-primary-dark"
          >
            {associate ? 'Save Changes' : 'Add Associate'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ViewAssociateModal({ associate, onClose }) {
  const { callIns } = useAppStore();
  const pointsApply = isAttendancePointsSubject(associate);
  const standingInfo = getAssociateStanding(callIns, associate.id);
  const pts  = pointsApply ? standingInfo.points : 0;
  const incidents = pointsApply ? getWindowCallIns(callIns, associate.id) : [];
  const standing = getDisciplineLevel(pts);

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-t-2xl w-full animate-slide-up">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-bold text-lg text-gray-800">Associate Details</h2>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg">
            <X size={20} />
          </button>
        </div>
        <div className="modal-body p-4 space-y-4">
          <div className="flex items-center gap-4">
            <div className={`w-16 h-16 ${getColor(associate.name)} rounded-2xl flex items-center justify-center text-white text-2xl font-bold`}>
              {associate.name?.[0]?.toUpperCase()}
            </div>
            <div>
              <h3 className="font-bold text-xl text-gray-800">{associate.name}</h3>
              <p className="text-sm text-gray-500">{associate.position}</p>
              <div className="mt-1">
                <StarRating rating={associate.starRating || 0} />
              </div>
              {associate.createdBy?.name && (
                <p className="flex items-center gap-1 text-xs text-blue-500 mt-1">
                  <User size={11} /> Added by {associate.createdBy.name}
                </p>
              )}
            </div>
          </div>

          {/* Attendance Points Panel */}
          {!pointsApply ? (
            <div className="rounded-xl p-3 border border-gray-200 bg-gray-50">
              <p className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <Shield size={13} /> Attendance points
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                Attendance points apply to associates only. Managers, shift leads, and PIC-level staff are excluded.
              </p>
            </div>
          ) : (
          <div className={`rounded-xl p-3 border ${pointsColor(pts)}`}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold flex items-center gap-1.5">
                <Shield size={13} /> Attendance standing
              </p>
              <span className="text-lg font-bold">{pointsEmoji(pts)} {pts} pt{pts !== 1 ? 's' : ''}</span>
            </div>
            <div className="w-full bg-white/60 rounded-full h-2 mb-2">
              <div className={`h-2 rounded-full ${pts <= 0 ? 'bg-green-500' : pts <= 2 ? 'bg-blue-500' : pts <= 3 ? 'bg-yellow-400' : 'bg-red-500'}`}
                style={{ width: `${Math.min(100, (pts / 5) * 100)}%` }} />
            </div>
            <p className="text-[11px] opacity-80">
              {pts === 0 ? 'No occurrences in the current 6-month period — great attendance!' :
               `${standingInfo.occurrenceCount} occurrence${standingInfo.occurrenceCount !== 1 ? 's' : ''} — ${standing.label}: ${standing.action}`}
            </p>
            {standingInfo.streak?.label && (
              <p className="text-[11px] opacity-80 mt-1">{standingInfo.streak.label}</p>
            )}
            {standingInfo.possibleJobAbandonment && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold">
                <AlertTriangle size={12} /> {JOB_ABANDONMENT_FLAG}
              </div>
            )}
            {isAtRiskStanding(pts) && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold">
                <AlertTriangle size={12} /> At risk — {standing.label}. Review Work File
              </div>
            )}
            {isCoachingStanding(pts) && (
              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold">
                {standing.label} — schedule a conversation
              </div>
            )}
          </div>
          )}

          {/* Recent incidents list */}
          {incidents.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">Records in the current 6-month period</p>
              {incidents.slice(0, 5).map(c => {
                const incidentPts = getCallInPoints(c);
                return (
                <div key={c.id} className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${pointsColor(incidentPts)}`}>
                    +{incidentPts}pt
                  </span>
                  <span className="text-xs text-gray-700 font-medium">{c.type}</span>
                  <span className="text-xs text-gray-400 ml-auto">{c.date}</span>
                </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Employee ID', value: associate.employeeId, icon: User },
              { label: 'Phone', value: associate.telephone, icon: Phone },
              { label: 'Birthday', value: associate.birthday, icon: Calendar },
              { label: 'Hire Date', value: associate.hireDate, icon: Calendar },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">{label}</p>
                <p className="text-sm font-medium text-gray-800">{value || '—'}</p>
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
              isOnLeaveAssociate(associate) ? 'bg-amber-100 text-amber-800' :
              associateDisplayStatus(associate) === 'Active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
            }`}>
              {associateDisplayStatus(associate)}
            </span>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
              associate.cleanStatus === 'clean' ? 'bg-green-100 text-green-700' :
              associate.cleanStatus === 'warning' ? 'bg-yellow-100 text-yellow-700' :
              'bg-red-100 text-red-700'
            }`}>
              {associate.cleanStatus === 'clean' ? '✅ Clean' :
               associate.cleanStatus === 'warning' ? '⚠️ Warning' : '🚫 Terminated'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Associates() {
  const { associates: allAssociates, addAssociate, updateAssociate, deleteAssociate, callIns: allCallIns, user } = useAppStore();
  const associates = liveItems(allAssociates);
  const roster = rosterAssociates(associates);
  const archived = archivedAssociates(associates);
  const callIns = liveCallIns(allCallIns, allAssociates);
  const canReactivate = isManagerUser(user);
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState('team');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [archiveStatusFilter, setArchiveStatusFilter] = useState('All Archived');
  const [positionFilter, setPositionFilter] = useState('All Positions');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editAssociate, setEditAssociate] = useState(null);
  const [viewAssociate, setViewAssociate] = useState(null);
  const [archiveAssociate, setArchiveAssociate] = useState(null);
  const [workFileAssociate, setWorkFileAssociate] = useState(null);

  // Deep-link from Activity Feed: /team?workfile=<id>
  useEffect(() => {
    const wfId = searchParams.get('workfile');
    if (!wfId || associates.length === 0) return;
    const assoc = associates.find(a => a.id === wfId);
    if (assoc) {
      if (isArchivedAssociate(assoc)) {
        setTab('archive');
        setArchiveAssociate(assoc);
      }
      setWorkFileAssociate(assoc);
      // Remove the query param so back/refresh doesn't re-open
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, associates, setSearchParams]);

  const rosterStatusMatch = (a) =>
    statusFilter === 'All Status' ||
    (statusFilter === 'Active' && associateDisplayStatus(a) === 'Active') ||
    (statusFilter === 'On Leave' && isOnLeaveAssociate(a));

  const archiveStatusMatch = (a) =>
    archiveStatusFilter === 'All Archived' || associateDisplayStatus(a) === archiveStatusFilter;

  const handlePrintRoster = () => {
    const source = tab === 'archive' ? archived : roster;
    const list = source.filter(a => {
      const ms = a.name?.toLowerCase().includes(search.toLowerCase());
      const mst = tab === 'archive' ? archiveStatusMatch(a) : rosterStatusMatch(a);
      const mp = positionFilter === 'All Positions' || a.position === positionFilter;
      return ms && mst && mp;
    });
    const active   = list.filter(a => associateDisplayStatus(a) === 'Active').length;
    const atRisk   = list.filter(a => isAttendanceAlertEligible(a) && isAtRiskStanding(getEffectivePoints(callIns, a.id))).length;
    const html = `
      ${statsRowHtml([
        { value: list.length, label: 'Total Listed' },
        { value: active,      label: tab === 'archive' ? 'Active' : 'Active' },
        { value: list.length - active, label: tab === 'archive' ? 'Archived' : 'On Leave' },
        { value: atRisk,      label: 'At-Risk (Written Warning+)' },
      ])}
      <h2 class="section-title">Associate Roster</h2>
      <table>
        <thead><tr>
          <th>Name</th><th>Position</th><th>Employee ID</th>
          <th>Status</th><th>Hire Date</th><th>6-Month Pts</th><th>Discipline Level</th>
        </tr></thead>
        <tbody>
          ${list.map(a => {
            const pointsApply = isAttendancePointsSubject(a);
            const pts = pointsApply ? (getEffectivePoints(callIns, a.id) || 0) : 0;
            const dc  = disciplineColor(pts);
            return '<tr>' +
              '<td><strong>' + a.name + '</strong></td>' +
              '<td>' + (a.position || '\u2014') + '</td>' +
              '<td>' + (a.employeeId || '\u2014') + '</td>' +
              '<td>' + badgeHtml(associateDisplayStatus(a), associateDisplayStatus(a) === 'Active' ? 'green' : 'gray') + '</td>' +
              '<td>' + (a.hireDate || '\u2014') + '</td>' +
              '<td>' + (pointsApply ? badgeHtml(pts + ' pts', dc) : 'N/A') + '</td>' +
              '<td>' + (pointsApply ? disciplineLabel(pts) : 'Excluded') + '</td>' +
            '</tr>';
          }).join('')}
        </tbody>
      </table>`;
    openPrintWindow({ title: tab === 'archive' ? 'Archived Associates' : 'Associate Roster', subtitle: list.length + ' associates listed', html });
  };

  const filtered = (tab === 'archive' ? archived : roster)
    .filter(a => {
      const matchSearch = a.name?.toLowerCase().includes(search.toLowerCase());
      const matchStatus = tab === 'archive' ? archiveStatusMatch(a) : rosterStatusMatch(a);
      const matchPos = positionFilter === 'All Positions' || a.position === positionFilter;
      return matchSearch && matchStatus && matchPos;
    })
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const handleDelete = async (id) => {
    const ok = await confirmDialog({ title: 'Delete this associate?', message: 'They will move to Recently deleted. Their call-ins and work file stay saved and come back if you restore them.', confirmText: 'Delete', danger: true });
    if (ok) deleteAssociate(id);
  };

  const handleSaveAssociate = (existing, data) => {
    if (existing) {
      updateAssociate(existing.id, data);
      if (didMoveToArchive(existing, { ...existing, ...data })) {
        toast('Moved to Archive');
        setTab('archive');
      }
    } else {
      addAssociate(data);
      if (isArchivedAssociate(data)) toast('Moved to Archive');
    }
  };

  const handleReactivate = async (associate) => {
    const ok = await confirmDialog({
      title: `Reactivate ${associate.name}?`,
      message: 'They will return to the active Team list. Their records stay saved.',
      confirmText: 'Reactivate',
    });
    if (!ok) return;
    updateAssociate(associate.id, reactivateAssociatePatch(associate));
    toast(`${associate.name} is active again`, { type: 'success' });
    setArchiveAssociate(null);
    setTab('team');
  };

  return (
    <div className="min-h-screen bg-background">
      <Header title="Associates" onAdd={() => setShowAddModal(true)} />
      <DesktopPageHeader title="Associates" onAdd={() => setShowAddModal(true)} addLabel="+ Add Associate" onPrint={handlePrintRoster} />

      <div className="desktop-page-content p-4 lg:p-0 space-y-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab('team')}
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border ${
              tab === 'team' ? 'bg-primary text-white border-primary' : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            Team ({roster.length})
          </button>
          <button
            onClick={() => setTab('archive')}
            className={`flex-1 py-2.5 rounded-xl text-sm font-semibold border flex items-center justify-center gap-1.5 ${
              tab === 'archive' ? 'bg-gray-800 text-white border-gray-800' : 'bg-white text-gray-700 border-gray-200'
            }`}
          >
            <Archive size={14} /> Archived ({archived.length})
          </button>
        </div>

        {/* Search + Print Row */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white shadow-sm"
              placeholder={tab === 'archive' ? 'Search archived associates...' : 'Search associates...'}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button
            onClick={handlePrintRoster}
            className="flex items-center gap-1.5 px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 flex-shrink-0"
          >
            <Printer size={14} /> Print
          </button>
        </div>

        {/* Filters */}
        <div className="flex gap-2">
          <select
            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white shadow-sm"
            value={tab === 'archive' ? archiveStatusFilter : statusFilter}
            onChange={e => tab === 'archive' ? setArchiveStatusFilter(e.target.value) : setStatusFilter(e.target.value)}
          >
            {(tab === 'archive' ? ARCHIVE_STATUSES : STATUSES).map(s => <option key={s}>{s}</option>)}
          </select>
          <select
            className="flex-1 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white shadow-sm"
            value={positionFilter}
            onChange={e => setPositionFilter(e.target.value)}
          >
            {POSITIONS.map(p => <option key={p}>{p}</option>)}
          </select>
        </div>

        {/* Associate Cards */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
            <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
              <Users size={36} className="text-gray-300" />
            </div>
            {tab === 'archive' ? (
              <>
                <h3 className="text-base font-semibold text-gray-700 mb-1">
                  {archived.length === 0 ? 'Archive is empty' : 'No Results Found'}
                </h3>
                <p className="text-sm text-gray-400 mb-5">
                  {archived.length === 0
                    ? 'Inactive and terminated associates will show up here. Their records stay saved.'
                    : 'Try adjusting your search or filter to find archived associates.'}
                </p>
                {archived.length > 0 && (
                  <button
                    onClick={() => { setSearch(''); setArchiveStatusFilter('All Archived'); setPositionFilter('All Positions'); }}
                    className="flex items-center gap-2 bg-gray-100 text-gray-700 px-5 py-2.5 rounded-xl text-sm font-semibold"
                  >
                    Clear Filters
                  </button>
                )}
              </>
            ) : associates.length === 0 ? (
              <>
                <h3 className="text-base font-semibold text-gray-700 mb-1">No Associates Yet</h3>
                <p className="text-sm text-gray-400 mb-5">Add your first associate to start building your team roster.</p>
                <button
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl text-sm font-semibold shadow-sm active:bg-primary-dark"
                >
                  <UserPlus size={16} />
                  Add First Associate
                </button>
              </>
            ) : (
              <>
                <h3 className="text-base font-semibold text-gray-700 mb-1">No Results Found</h3>
                <p className="text-sm text-gray-400 mb-5">Try adjusting your search or filter to find associates.</p>
                <button
                  onClick={() => { setSearch(''); setStatusFilter('All Status'); setPositionFilter('All Positions'); }}
                  className="flex items-center gap-2 bg-gray-100 text-gray-700 px-5 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Clear Filters
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map(assoc => (
            <div key={assoc.id} className="bg-white rounded-xl p-4 shadow-sm">
              <div className="flex items-start gap-3 mb-3">
                <div className={`w-10 h-10 ${getColor(assoc.name)} rounded-xl flex items-center justify-center text-white font-bold text-lg flex-shrink-0`}>
                  {assoc.name?.[0]?.toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-gray-800">{assoc.name}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${
                      associateDisplayStatus(assoc) === 'Active' ? 'bg-green-50 text-green-700 border border-green-200' :
                      associateDisplayStatus(assoc) === 'On Leave' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                      'bg-gray-100 text-gray-500'
                    }`}>
                      {associateDisplayStatus(assoc)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${POSITION_COLORS[assoc.position] || 'bg-gray-50 text-gray-600 border-gray-200'}`}>
                      {assoc.position}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${
                      assoc.cleanStatus === 'clean' ? 'bg-green-50 text-green-700 border-green-200' :
                      assoc.cleanStatus === 'warning' ? 'bg-yellow-50 text-yellow-700 border-yellow-200' :
                      'bg-red-50 text-red-700 border-red-200'
                    }`}>
                      {assoc.cleanStatus === 'clean' ? '✅ Clean' :
                       assoc.cleanStatus === 'warning' ? '⚠️ Warning' : '🚫 Term.'}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <StarRating rating={assoc.starRating || 0} onRate={(r) => updateAssociate(assoc.id, { starRating: r })} />
                  </div>
                  {tab === 'archive' && associateLeaveDate(assoc) && (
                    <p className="text-[10px] text-gray-500 mt-1">Last day {associateLeaveDate(assoc)}</p>
                  )}
                  {assoc.createdBy?.name && (
                    <p className="flex items-center gap-1 text-[10px] text-blue-500 mt-1">
                      <User size={9} /> Added by {assoc.createdBy.name}
                    </p>
                  )}
                  {/* 6-month attendance points badge */}
                  {(() => {
                    if (!isAttendancePointsSubject(assoc)) {
                      return (
                        <p className="text-[10px] text-gray-400 mt-1">Attendance points: associates only</p>
                      );
                    }
                    const standingInfo = getAssociateStanding(callIns, assoc.id);
                    const pts = standingInfo.points;
                    const cnt = standingInfo.occurrenceCount;
                    if (cnt === 0 && !standingInfo.possibleJobAbandonment) return null;
                    const standing = getDisciplineLevel(pts);
                    const atRisk = isAttendanceAlertEligible(assoc) && isAtRiskStanding(pts);
                    return (
                      <p className={`flex items-center gap-1 text-[10px] font-bold mt-1 px-1.5 py-0.5 rounded-full border w-fit ${pointsColor(pts)}`}>
                        <Shield size={9} /> {pointsEmoji(pts)} {pts} pt{pts !== 1 ? 's' : ''} · {standing.label} · {cnt} occurrence{cnt !== 1 ? 's' : ''}
                        {atRisk ? ' · At risk' : ''}
                        {standingInfo.possibleJobAbandonment ? ` · ${JOB_ABANDONMENT_FLAG}` : ''}
                      </p>
                    );
                  })()}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => tab === 'archive' ? setArchiveAssociate(assoc) : setViewAssociate(assoc)}
                  className="flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 flex-1 justify-center"
                >
                  <Eye size={14} /> View
                </button>
                <button
                  onClick={() => setWorkFileAssociate(assoc)}
                  className="flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 flex-1 justify-center"
                >
                  <FileText size={14} /> Work File
                </button>
                {tab === 'archive' ? (
                  canReactivate && (
                    <button
                      onClick={() => handleReactivate(assoc)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-medium flex-1 justify-center"
                    >
                      <RotateCcw size={14} /> Reactivate
                    </button>
                  )
                ) : (
                  <>
                    <button
                      onClick={() => setEditAssociate(assoc)}
                      className="flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 flex-1 justify-center"
                    >
                      <Pencil size={14} /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete(assoc.id)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-medium justify-center"
                    >
                      <Trash2 size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
          </div>
        )}

        <div className="h-4" />
      </div>

      {/* Modals */}
      {showAddModal && (
        <AssociateModal
          onClose={() => setShowAddModal(false)}
          onSave={(data) => handleSaveAssociate(null, data)}
        />
      )}
      {editAssociate && (
        <AssociateModal
          associate={editAssociate}
          onClose={() => setEditAssociate(null)}
          onSave={(data) => handleSaveAssociate(editAssociate, data)}
        />
      )}
      {viewAssociate && (
        <ViewAssociateModal
          associate={viewAssociate}
          onClose={() => setViewAssociate(null)}
        />
      )}
      {archiveAssociate && (
        <ArchivedAssociateRecord
          associate={archiveAssociate}
          canReactivate={canReactivate}
          onClose={() => setArchiveAssociate(null)}
          onOpenWorkFile={() => setWorkFileAssociate(archiveAssociate)}
          onReactivate={() => handleReactivate(archiveAssociate)}
        />
      )}
      {workFileAssociate && (
        <WorkFileModal
          associate={workFileAssociate}
          onClose={() => setWorkFileAssociate(null)}
        />
      )}
    </div>
  );
}
