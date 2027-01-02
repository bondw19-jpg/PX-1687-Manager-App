import React, { useState, useMemo } from 'react';
import {
  PhoneMissed, Plus, X, Search, BarChart2, User,
  Shield, Clock, AlertTriangle, CheckCircle2, ChevronDown,
  FileText, Info, Award, TrendingDown, ChevronRight, Printer, Download
} from 'lucide-react';
import Header from '../components/Header';
import DesktopPageHeader from '../components/DesktopPageHeader';
import { useAppStore } from '../store/appStore';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { openPrintWindow, statsRowHtml, badgeHtml, disciplineColor, printAssociateAttendanceReport } from '../lib/printReport';
import { toast, confirmDialog } from '../lib/uiDialog';
import {
  getCallInPoints,
  getEffectivePoints,
  getCleanStreak,
  getDisciplineLevel,
  pointsColor,
  pointsEmoji,
  getWindowCallIns,
  getRawWindowPoints,
  getAssociateStanding,
  getCallInDisplayLabel,
  isEmergencyDocumentationMissing,
  DISCIPLINE_LEVELS,
  TARDY_GRACE_NOTE,
  EMERGENCY_DOC_HINT,
  PROTECTED_ZERO_POINT_LINE,
  POINTS_EXPIRE_LINE,
  WORKDAY_REMINDER,
  EXCUSED_NO_LOG_NOTE,
  ASSOCIATES_ONLY_NOTE,
  JOB_ABANDONMENT_FLAG,
  isAttendancePointsSubject,
  classifyCallIn,
} from '../lib/attendancePoints';
import {
  parseLocalDate,
  todayLocalDate,
  currentLocalMonth,
  isFutureLocalDate,
  dateMatchesMonthYear,
} from '../lib/localDate';
import { liveItems, liveCallIns } from '../lib/softDelete';
import { filterRecordsByArchive, pickerAssociates } from '../lib/associateArchive';

export {
  getCallInPoints,
  getEffectivePoints,
  getCleanStreak,
  getDisciplineLevel,
  pointsColor,
  pointsEmoji,
  DISCIPLINE_LEVELS,
};
export { getWindowCallIns as get90DayCallIns, getRawWindowPoints as get90DayPoints };
const get90DayCallIns = getWindowCallIns;
const get90DayPoints = getRawWindowPoints;

// ─────────────────────────────────────────────────────────────────────────────
// PANDA EXPRESS ATTENDANCE POINT SYSTEM
// 1 point = 1 occurrence. Standing resets 6 calendar months after the latest occurrence.
// ─────────────────────────────────────────────────────────────────────────────

export const PX_ATTENDANCE_POLICY = {
  categories: [
    {
      id: 'tardiness',
      label: 'Tardiness / Late Arrival',
      icon: '⏰',
      color: 'bg-orange-500 text-white',
      badge: 'bg-orange-100 text-orange-700',
      subtypes: [
        { id: 'tardy', label: 'Tardy (6 min–2 hours late)', points: 1, occurrenceType: 'tardy' },
        { id: 'tardy_over_two_hours', label: 'More than 2 hours late (counts as absence)', points: 1, occurrenceType: 'absence' },
      ],
    },
    {
      id: 'early_departure',
      label: 'Early Departure',
      icon: '🚪',
      color: 'bg-yellow-500 text-white',
      badge: 'bg-yellow-100 text-yellow-700',
      subtypes: [
        { id: 'early_partial',  label: 'Left early - manager approved (0)', points: 0, occurrenceType: 'excused' },
        { id: 'early_walkout',  label: 'Left without approval / walked out', points: 1, occurrenceType: 'walkoff' },
      ],
    },
    {
      id: 'absence',
      label: 'Absence / No-Show',
      icon: '🚫',
      color: 'bg-red-600 text-white',
      badge: 'bg-red-100 text-red-700',
      subtypes: [
        { id: 'absence_called_in', label: 'Called-in unexcused absence', points: 1, occurrenceType: 'absence' },
        { id: 'absence_unexcused', label: 'Unexcused absence (not pre-approved or missed 2+ hours)', points: 1, occurrenceType: 'absence' },
        { id: 'absence_noshow',    label: 'No call, no show', points: 1, occurrenceType: 'ncns' },
      ],
    },
    {
      id: 'protected',
      label: 'Excused / Protected (0 points)',
      icon: '🛡️',
      color: 'bg-green-600 text-white',
      badge: 'bg-green-100 text-green-700',
      subtypes: [
        { id: 'protected_pto',       label: 'Approved PTO / vacation',   points: 0, occurrenceType: 'excused' },
        { id: 'protected_shift_swap', label: 'Approved shift swap', points: 0, occurrenceType: 'excused' },
        { id: 'protected_psl',       label: 'Paid sick and safe time',     points: 0, occurrenceType: 'excused' },
        { id: 'protected_fmla',      label: 'FMLA / Medical Leave',      points: 0, occurrenceType: 'excused' },
        { id: 'protected_jury',      label: 'Jury Duty / Civic Duty',    points: 0, occurrenceType: 'excused' },
        { id: 'protected_military',  label: 'Military Service',           points: 0, occurrenceType: 'excused' },
        { id: 'protected_ada',       label: 'ADA / accommodation leave', points: 0, occurrenceType: 'excused' },
        { id: 'protected_workers_comp', label: 'Workers’ comp injury',   points: 0, occurrenceType: 'excused' },
        { id: 'protected_illness_policy', label: 'Illness Policy send-home', points: 0, occurrenceType: 'excused' },
        { id: 'protected_bereavement', label: 'Bereavement Leave',        points: 0, occurrenceType: 'excused' },
        { id: 'protected_healthcode', label: 'Health Code Related',       points: 0, occurrenceType: 'excused' },
        { id: 'protected_other',     label: 'Other manager-approved time', points: 0, occurrenceType: 'excused' },
      ],
    },
    {
      id: 'emergency',
      label: 'Emergency (With Documentation)',
      icon: '🏥',
      color: 'bg-blue-600 text-white',
      badge: 'bg-blue-100 text-blue-700',
      subtypes: [
        { id: 'emergency_medical',   label: 'Medical Emergency (w/ records)',   points: 0, occurrenceType: 'excused' },
        { id: 'emergency_accident',  label: 'Accident / Police Report',         points: 0, occurrenceType: 'excused' },
        { id: 'emergency_family',    label: 'Family Emergency (documented)',     points: 0, occurrenceType: 'excused' },
        { id: 'emergency_discretion', label: 'Manager Discretion Waiver',       points: 0, occurrenceType: 'excused' },
      ],
    },
  ],
};

const LEGACY_SUBTYPES = {
  tardy_minor: { id: 'tardy_minor', label: 'Tardy (legacy minor, 6–30 min)', points: 1, occurrenceType: 'tardy', categoryId: 'tardiness' },
  tardy_moderate: { id: 'tardy_moderate', label: 'Tardy (legacy moderate, 31–60 min)', points: 1, occurrenceType: 'tardy', categoryId: 'tardiness' },
  tardy_severe: { id: 'tardy_severe', label: 'Tardy (legacy severe, 60+ min)', points: 1, occurrenceType: 'tardy', categoryId: 'tardiness' },
  absence_excused: { id: 'absence_excused', label: 'Called-in absence', points: 1, occurrenceType: 'absence', categoryId: 'absence' },
  early_approved: { id: 'early_approved', label: 'Left early - manager approved (0)', points: 0, occurrenceType: 'excused', categoryId: 'early_departure' },
  early_departure_notice: { id: 'early_departure_notice', label: 'Left early - manager approved (0)', points: 0, occurrenceType: 'excused', categoryId: 'early_departure' },
};

// Flat map: subtypeId → { points, label, categoryId, category }
export const SUBTYPE_MAP = {};
PX_ATTENDANCE_POLICY.categories.forEach(cat => {
  cat.subtypes.forEach(sub => {
    SUBTYPE_MAP[sub.id] = { ...sub, categoryId: cat.id, categoryLabel: cat.label, category: cat };
  });
});
Object.values(LEGACY_SUBTYPES).forEach(sub => {
  const cat = PX_ATTENDANCE_POLICY.categories.find(c => c.id === sub.categoryId);
  SUBTYPE_MAP[sub.id] = { ...sub, categoryLabel: cat?.label, category: cat };
});

// Legacy CALL_IN_TYPES kept for backward compat with existing records
export const CALL_IN_TYPES = [
  { label: 'No-Show',    points: 1, color: 'bg-red-600 text-white',     badge: 'bg-red-100 text-red-700'    },
  { label: 'Unexcused',  points: 1, color: 'bg-primary text-white',     badge: 'bg-yellow-100 text-yellow-700' },
  { label: 'Late/Tardy', points: 1, color: 'bg-orange-500 text-white',  badge: 'bg-orange-100 text-orange-700' },
  { label: 'Excused',    points: 0, color: 'bg-green-500 text-white',   badge: 'bg-green-100 text-green-700'  },
];
export const POINTS_BY_TYPE = Object.fromEntries(CALL_IN_TYPES.map(t => [t.label, t.points]));

const MONTHS = ['All Months','January','February','March','April','May','June',
  'July','August','September','October','November','December'];

// ─────────────────────────────────────────────────────────────────────────────
// HELPER FUNCTIONS
// ─────────────────────────────────────────────────────────────────────────────

// Get category info for a call-in record
export function getCallInCategory(callIn) {
  if (callIn.categoryId) {
    return PX_ATTENDANCE_POLICY.categories.find(c => c.id === callIn.categoryId);
  }
  // Legacy mapping
  const legacyMap = {
    'No-Show': 'absence', 'Unexcused': 'absence',
    'Late/Tardy': 'tardiness', 'Excused': 'protected',
  };
  return PX_ATTENDANCE_POLICY.categories.find(c => c.id === legacyMap[callIn.type]) || CALL_IN_TYPES[1];
}

// ─────────────────────────────────────────────────────────────────────────────
// LOG CALL-IN MODAL — Full PX Policy
// ─────────────────────────────────────────────────────────────────────────────
function LogCallInModal({ onClose, onSave, associates, callIns }) {
  const today = todayLocalDate();
  const nowDate = new Date();
  const now   = `${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}`;
  const eligibleAssociates = (associates || []).filter(isAttendancePointsSubject);

  const firstCat = PX_ATTENDANCE_POLICY.categories[0];
  const firstSub = firstCat.subtypes[0];

  const [form, setForm] = useState({
    associateId:   eligibleAssociates[0]?.id   || '',
    associateName: eligibleAssociates[0]?.name || '',
    date:    today,
    time:    now,
    categoryId: firstCat.id,
    subtypeId:  firstSub.id,
    reason:  '',
    documentation: '',
    covered:    '',
    coveredBy:  '',
    managerNote: '',
    calledLessThan2Hours: false,
  });

  const category   = PX_ATTENDANCE_POLICY.categories.find(c => c.id === form.categoryId) || firstCat;
  const subtype    = category.subtypes.find(s => s.id === form.subtypeId) || category.subtypes[0];
  const standing   = form.associateId ? getAssociateStanding(callIns, form.associateId) : null;
  const isProtected = category.id === 'protected' || category.id === 'emergency' || subtype.occurrenceType === 'excused';
  const selectedAssociate = associates.find(a => a.id === form.associateId);
  const selectedIsManager = selectedAssociate && !isAttendancePointsSubject(selectedAssociate);

  const handleCatChange = (catId) => {
    const cat = PX_ATTENDANCE_POLICY.categories.find(c => c.id === catId);
    setForm(f => ({ ...f, categoryId: catId, subtypeId: cat?.subtypes[0]?.id || '' }));
  };

  const handleAssocChange = (id) => {
    const a = eligibleAssociates.find(x => x.id === id) || associates.find(x => x.id === id);
    setForm(f => ({ ...f, associateId: id, associateName: a?.name || '' }));
  };

  const handleSave = async () => {
    if (!form.associateName) return toast('Select an associate', { type: 'error' });
    if (selectedIsManager) {
      return toast('Attendance points apply to associates only. Managers, shift leads, and PIC-level staff are not logged here.', { type: 'error' });
    }
    if (!form.categoryId)    return toast('Select an attendance category', { type: 'error' });
    if (!form.subtypeId)     return toast('Select a specific type', { type: 'error' });
    if (!form.date)          return toast('Select a date', { type: 'error' });
    if (isFutureLocalDate(form.date)) {
      return toast('Attendance cannot be logged for a future date.', { type: 'error' });
    }
    if (isEmergencyDocumentationMissing(form)) {
      return toast('Describe the documentation for this emergency (doctor note, police report, etc.).', { type: 'error' });
    }
    const duplicate = (callIns || []).some(c =>
      c.associateId === form.associateId && c.date === form.date
    );
    if (duplicate) {
      const ok = await confirmDialog({
        title: 'Possible duplicate',
        message: `${form.associateName} already has an attendance record on ${form.date}. Save this second record anyway?`,
        confirmText: 'Save anyway',
        cancelText: 'Go back',
      });
      if (!ok) return;
    }
    const occurrenceType = subtype.occurrenceType || classifyCallIn({ ...form, subtypeId: subtype.id, categoryId: category.id }).kind;
    onSave({
      ...form,
      points: occurrenceType === 'excused' ? 0 : 1,
      occurrenceType,
      calledLessThan2Hours: form.calledLessThan2Hours === true,
      type: occurrenceType === 'tardy' ? 'Late/Tardy'
          : occurrenceType === 'excused' ? 'Excused'
          : occurrenceType === 'ncns' ? 'No-Show'
          : 'Unexcused',
    });
    if (occurrenceType !== 'excused') {
      toast(WORKDAY_REMINDER, { type: 'warning', duration: 6000 });
    }
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-t-2xl w-full animate-slide-up">

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h2 className="font-bold text-lg text-gray-800">Log Attendance Event</h2>
            <p className="text-xs text-gray-400">1 point = 1 occurrence · associates only</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 rounded-lg"><X size={20} /></button>
        </div>

        <div className="modal-body p-4 space-y-4">

          {/* Associate */}
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Associate *</label>
            {eligibleAssociates.length > 0 ? (
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
                value={form.associateId}
                onChange={e => handleAssocChange(e.target.value)}
              >
                {[...eligibleAssociates].sort((a,b) => (a.name||'').localeCompare(b.name||'')).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            ) : associates.length > 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {ASSOCIATES_ONLY_NOTE} No associates are available to log.
              </p>
            ) : (
              <input
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                placeholder="Associate name"
                value={form.associateName}
                onChange={e => setForm(f => ({ ...f, associateName: e.target.value }))}
              />
            )}
          </div>

          {/* Date / Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Date</label>
              <input type="date" max={today} className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Time</label>
              <input type="time" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                value={form.time} onChange={e => setForm(f => ({ ...f, time: e.target.value }))} />
            </div>
          </div>

          {/* ── STEP 1: Category ── */}
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
              Step 1 — Attendance Category *
            </label>
            <div className="grid grid-cols-1 gap-2">
              {PX_ATTENDANCE_POLICY.categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => handleCatChange(cat.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all text-sm font-medium ${
                    form.categoryId === cat.id
                      ? cat.color + ' border-transparent shadow-sm'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span className="text-base">{cat.icon}</span>
                  <span className="flex-1">{cat.label}</span>
                  {form.categoryId === cat.id && <ChevronRight size={14} className="opacity-70" />}
                </button>
              ))}
            </div>
          </div>

          {/* ── STEP 2: Subtype ── */}
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">
              Step 2 — Specific Type *
            </label>
            {category.id === 'tardiness' && (
              <p className="text-xs text-orange-700 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2 mb-2">
                {TARDY_GRACE_NOTE}
              </p>
            )}
            {isProtected && (
              <p className="text-xs text-green-700 bg-green-50 border border-green-200 rounded-xl px-3 py-2 mb-2">
                {EXCUSED_NO_LOG_NOTE}
              </p>
            )}
            <div className="space-y-1.5">
              {category.subtypes.map(sub => (
                <button
                  key={sub.id}
                  onClick={() => setForm(f => ({ ...f, subtypeId: sub.id }))}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all ${
                    form.subtypeId === sub.id
                      ? 'bg-gray-800 text-white border-transparent'
                      : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <span className="text-sm">{sub.label}</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full ml-3 flex-shrink-0 ${
                    form.subtypeId === sub.id ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {sub.occurrenceType === 'ncns' ? 'NCNS floor'
                      : sub.occurrenceType === 'walkoff' ? 'At least 4'
                      : sub.points === 0 ? '0 pts'
                      : '+1 occurrence'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Current 6-month standing for the selected associate */}
          {standing && (
            <div className={`rounded-xl px-3 py-2.5 text-xs font-medium flex items-start gap-2 border ${standing.discipline.color} ${standing.discipline.bg} ${standing.discipline.border}`}>
              <Shield size={14} className="mt-0.5 flex-shrink-0" />
              <div>
                <p><strong>Current standing:</strong> {standing.points} pt{standing.points !== 1 ? 's' : ''}</p>
                <p className="mt-0.5 opacity-80">{standing.discipline.emoji} {standing.discipline.label} — {standing.discipline.action}</p>
                {standing.possibleJobAbandonment && (
                  <p className="mt-0.5 font-semibold">{JOB_ABANDONMENT_FLAG}</p>
                )}
                {standing.streak?.label && (
                  <p className="mt-0.5 opacity-80">{standing.streak.label}</p>
                )}
              </div>
            </div>
          )}

          {/* Point impact callout */}
          <div className={`rounded-xl px-3 py-2.5 text-xs font-medium flex items-start gap-2 border ${
            isProtected ? 'text-green-700 bg-green-50 border-green-200' : 'text-gray-700 bg-gray-50 border-gray-200'
          }`}>
            <Shield size={14} className="mt-0.5 flex-shrink-0" />
            <div>
              {isProtected ? (
                <p><strong>0 points</strong> — Excused time is not an occurrence and does not need to be logged.</p>
              ) : subtype.occurrenceType === 'ncns' ? (
                <p><strong>+1 occurrence</strong> — No call, no show sets standing to at least 3 / 4 / 5 on the 1st / 2nd / 3rd.</p>
              ) : subtype.occurrenceType === 'walkoff' ? (
                <p><strong>+1 occurrence</strong> — Leaving without approval sets standing to at least 4 (Final Warning).</p>
              ) : (
                <p><strong>+1 occurrence</strong> added to the shared attendance count</p>
              )}
            </div>
          </div>

          {/* Protected/Emergency: documentation */}
          {isProtected && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
              <p className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
                <FileText size={13} /> {category.id === 'emergency' ? 'Documentation Required *' : 'Documentation Required'}
              </p>
              <p className="text-xs text-blue-600">
                {category.id === 'emergency'
                  ? EMERGENCY_DOC_HINT
                  : 'Protected absences require supporting documentation (medical records, court papers, military orders, police report, etc.).'}
              </p>
              <textarea
                className="w-full border border-blue-200 rounded-xl px-3 py-2 text-sm resize-none bg-white"
                rows={2}
                placeholder={category.id === 'emergency'
                  ? EMERGENCY_DOC_HINT
                  : "Document type & reference (e.g. 'ER discharge note, dated 2026-03-15')..."}
                value={form.documentation}
                onChange={e => setForm(f => ({ ...f, documentation: e.target.value }))}
              />
            </div>
          )}

          {(form.subtypeId === 'absence_called_in' || form.subtypeId === 'absence_unexcused') && (
            <label className="flex items-start gap-2 text-xs text-gray-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={form.calledLessThan2Hours === true}
                onChange={e => setForm(f => ({ ...f, calledLessThan2Hours: e.target.checked }))}
              />
              <span>Called less than 2 hours before the shift (work-file key B)</span>
            </label>
          )}

          {/* Reason */}
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Reason / Notes</label>
            <textarea
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm resize-none"
              rows={2}
              placeholder="Reason for absence or tardiness..."
              value={form.reason}
              onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
            />
          </div>

          {/* Manager Note (optional — appears in work file) */}
          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Manager Note (optional)</label>
            <textarea
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm resize-none"
              rows={2}
              placeholder="Internal manager notes — context for the record..."
              value={form.managerNote}
              onChange={e => setForm(f => ({ ...f, managerNote: e.target.value }))}
            />
          </div>

          {/* Coverage */}
          <div className="bg-blue-50 rounded-xl p-3 space-y-3 border border-blue-100">
            <p className="text-xs font-bold text-blue-700 flex items-center gap-1.5">
              <CheckCircle2 size={13} /> Shift Coverage
            </p>
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Was shift covered?</label>
              <div className="flex gap-2">
                {['Yes','No','Partial'].map(v => (
                  <button key={v} onClick={() => setForm(f => ({ ...f, covered: v }))}
                    className={`flex-1 py-2 rounded-xl text-xs font-semibold border ${
                      form.covered === v ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-600 border-gray-200'
                    }`}>{v}</button>
                ))}
              </div>
            </div>
            {(form.covered === 'Yes' || form.covered === 'Partial') && (
              <div>
                <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Covered by</label>
                {associates.length > 0 ? (
                  <select
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
                    value={form.coveredBy}
                    onChange={e => setForm(f => ({ ...f, coveredBy: e.target.value }))}
                  >
                    <option value="">— Select associate —</option>
                    {associates
                      .filter(a => a.id !== form.associateId)
                      .map(a => <option key={a.id} value={a.name}>{a.name}</option>)}
                  </select>
                ) : (
                  <input
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm"
                    placeholder="Who covered the shift?"
                    value={form.coveredBy}
                    onChange={e => setForm(f => ({ ...f, coveredBy: e.target.value }))}
                  />
                )}
              </div>
            )}
          </div>

          {/* PX Policy Info box */}
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-3">
            <p className="text-xs font-bold text-gray-600 mb-1.5 flex items-center gap-1.5">
              <Info size={12} /> How attendance works
            </p>
            <ul className="text-xs text-gray-500 space-y-0.5">
              <li>• 1 point = 1 occurrence. Ladder: 1 Coaching, 2 Verbal Warning, 3 Written Warning, 4 Final Warning, 5 Discharge.</li>
              <li>• {POINTS_EXPIRE_LINE}</li>
              <li className="break-words">• {PROTECTED_ZERO_POINT_LINE}</li>
              <li>• {WORKDAY_REMINDER}</li>
            </ul>
          </div>

        </div>
        <div className="modal-footer">
          <button onClick={handleSave}
            className="w-full bg-primary text-white py-3 rounded-xl font-semibold text-sm">
            Log Attendance Event
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CALL-IN DETAIL MODAL
// ─────────────────────────────────────────────────────────────────────────────
function CallInDetailModal({ callIn, onClose, onDelete, associates, allCallIns }) {
  const category = getCallInCategory(callIn);
  const subtype  = callIn.subtypeId ? SUBTYPE_MAP[callIn.subtypeId] : null;
  const pts      = getCallInPoints(callIn);
  const standing = callIn.associateId ? getAssociateStanding(allCallIns, callIn.associateId) : null;
  const assoc = (associates || []).find(a => a.id === callIn.associateId);
  const pointsApply = !assoc || isAttendancePointsSubject(assoc);
  const isProtected = category?.id === 'protected' || category?.id === 'emergency' || pts === 0;

  // Badge props — fall back to legacy type display
  const badgeBg   = category?.badge || 'bg-gray-100 text-gray-700';
  const typeLabel = subtype?.label || getCallInDisplayLabel(callIn) || 'Unknown';

  const handleDelete = async () => {
    const ok = await confirmDialog({
      title: `Remove this attendance record for ${callIn.associateName}?`,
      message: 'This will also remove the matching auto work-file row for this call-in. This cannot be undone.',
      confirmText: 'Remove both',
      danger: true,
    });
    if (ok) {
      onDelete(callIn.id);
      onClose();
    }
  };

  const handlePrintAssociate = () => {
    const assoc = associates?.find(a => a.id === callIn.associateId)
      || { id: callIn.associateId, name: callIn.associateName, position: '', employeeId: '', hireDate: '', status: 'active' };
    printAssociateAttendanceReport(assoc, allCallIns || []);
  };

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-t-2xl w-full animate-slide-up">

        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
          <h2 className="font-bold text-base text-gray-800">Attendance Record</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintAssociate}
              title="Print associate attendance summary"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary border border-primary/30 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
            >
              <Printer size={13} /> Associate Report
            </button>
            <button onClick={onClose} className="p-2 text-gray-400 rounded-lg"><X size={20} /></button>
          </div>
        </div>

        <div className="modal-body p-4 space-y-4">

          {/* Associate + category badges */}
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-primary rounded-2xl flex items-center justify-center text-white font-bold text-2xl flex-shrink-0">
              {callIn.associateName?.[0]?.toUpperCase() || '?'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-bold text-lg text-gray-800">{callIn.associateName}</p>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                {category && (
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${badgeBg}`}>
                    {category.icon} {category.label}
                  </span>
                )}
                {!pointsApply ? (
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-gray-100 text-gray-600 border border-gray-200">
                    Associates only
                  </span>
                ) : pts > 0 ? (
                  <span className={`text-xs px-2.5 py-0.5 rounded-full font-bold border ${pointsColor(pts)}`}>
                    +{pts} pt{pts !== 1 ? 's' : ''}
                  </span>
                ) : (
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-green-100 text-green-700 border border-green-200">
                    0 pts — Excused
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Details grid */}
          <div className="bg-gray-50 rounded-xl p-3 space-y-2.5">

            <div className="flex items-start gap-2">
              <Clock size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-[11px] text-gray-400 font-medium">Date &amp; Time</p>
                <p className="text-sm text-gray-800 font-semibold">
                  {callIn.date}{callIn.time ? ` · ${callIn.time}` : ''}
                </p>
              </div>
            </div>

            {typeLabel && (
              <div className="flex items-start gap-2">
                <Info size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[11px] text-gray-400 font-medium">Specific Type</p>
                  <p className="text-sm text-gray-800">{typeLabel}</p>
                </div>
              </div>
            )}

            {callIn.reason && (
              <div className="flex items-start gap-2">
                <AlertTriangle size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[11px] text-gray-400 font-medium">Reason</p>
                  <p className="text-sm text-gray-800">{callIn.reason}</p>
                </div>
              </div>
            )}

            {callIn.documentation && (
              <div className="flex items-start gap-2">
                <FileText size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[11px] text-gray-400 font-medium">Documentation</p>
                  <p className="text-sm text-gray-800">{callIn.documentation}</p>
                </div>
              </div>
            )}

            {callIn.managerNote && (
              <div className="flex items-start gap-2">
                <Award size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[11px] text-gray-400 font-medium">Manager Note</p>
                  <p className="text-sm text-gray-800 italic">{callIn.managerNote}</p>
                </div>
              </div>
            )}

            {callIn.covered && (
              <div className="flex items-start gap-2">
                <CheckCircle2 size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[11px] text-gray-400 font-medium">Shift Covered?</p>
                  <p className="text-sm text-gray-800 font-semibold">
                    {callIn.covered}
                    {callIn.coveredBy && <span className="font-normal text-gray-600"> · by {callIn.coveredBy}</span>}
                  </p>
                </div>
              </div>
            )}

            {callIn.createdBy?.name && (
              <div className="flex items-start gap-2">
                <User size={14} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-[11px] text-gray-400 font-medium">Logged by</p>
                  <p className="text-sm text-blue-600 font-medium">{callIn.createdBy.name}</p>
                </div>
              </div>
            )}
          </div>

          {/* Current 6-month standing — not just this incident's points */}
          {standing && (
            <div className={`rounded-xl px-3 py-2.5 text-xs font-medium flex items-start gap-2 border ${standing.discipline.color} ${standing.discipline.bg} ${standing.discipline.border}`}>
              <Shield size={14} className="mt-0.5 flex-shrink-0" />
              <div>
                <p><strong>Current standing:</strong> {standing.points} pt{standing.points !== 1 ? 's' : ''}</p>
                <p className="mt-0.5 opacity-80">
                  {standing.discipline.emoji} <strong>{standing.discipline.label}</strong> — {standing.discipline.action}
                </p>
                {standing.possibleJobAbandonment && (
                  <p className="mt-0.5 font-semibold">{JOB_ABANDONMENT_FLAG}</p>
                )}
                {standing.streak?.label && (
                  <p className="mt-0.5 opacity-80">{standing.streak.label}</p>
                )}
              </div>
            </div>
          )}

          {/* This incident's points */}
          <div className={`rounded-xl px-3 py-2.5 text-xs font-medium flex items-start gap-2 border ${
            isProtected ? 'text-green-700 bg-green-50 border-green-200' : 'text-gray-700 bg-gray-50 border-gray-200'
          }`}>
            <Shield size={14} className="mt-0.5 flex-shrink-0" />
            <div>
              {isProtected || pts === 0 ? (
                <p>Excused / protected — <strong>0 points</strong>. Not counted as an occurrence.</p>
              ) : (
                <p>+1 occurrence counted toward the current 6-month standing</p>
              )}
            </div>
          </div>

          {/* Policy callout: point recovery */}
          <div className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5">
            <p className="text-xs font-bold text-gray-500 mb-1 flex items-center gap-1.5">
              <TrendingDown size={12} /> Reset rule
            </p>
            <ul className="text-xs text-gray-400 space-y-0.5">
              <li>• {POINTS_EXPIRE_LINE}</li>
              <li>• {WORKDAY_REMINDER}</li>
            </ul>
          </div>

          {/* Delete */}
          <button
            onClick={handleDelete}
            className="w-full flex items-center justify-center gap-2 py-3 border-2 border-red-200 text-red-600 rounded-xl text-sm font-semibold hover:bg-red-50 transition-colors"
          >
            <X size={16} /> Remove This Record
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CALL-IN CARD (tappable)
// ─────────────────────────────────────────────────────────────────────────────
function CallInCard({ callIn, onDelete, associates, allCallIns }) {
  const [showDetail, setShowDetail] = useState(false);
  const category  = getCallInCategory(callIn);
  const subtype   = callIn.subtypeId ? SUBTYPE_MAP[callIn.subtypeId] : null;
  const pts       = getCallInPoints(callIn);
  const assoc     = (associates || []).find(a => a.id === callIn.associateId);
  const pointsApply = !assoc || isAttendancePointsSubject(assoc);
  const isProtected = category?.id === 'protected' || category?.id === 'emergency' || pts === 0;

  const badgeBg  = category?.badge || 'bg-gray-100 text-gray-700';
  const typeShort = subtype?.label
    ? (subtype.label.length > 28 ? subtype.label.slice(0, 26) + '…' : subtype.label)
    : (getCallInDisplayLabel(callIn) || callIn.type);

  return (
    <>
      <button
        onClick={() => setShowDetail(true)}
        className="w-full bg-white rounded-xl shadow-sm overflow-hidden text-left active:scale-[0.99] transition-transform hover:shadow-md"
      >
        <div className="flex items-center gap-3 p-3">
          {/* Avatar */}
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-white font-bold flex-shrink-0">
            {callIn.associateName?.[0]?.toUpperCase() || '?'}
          </div>

          {/* Main info */}
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-gray-800">{callIn.associateName}</p>
            <p className="text-xs text-gray-500">
              {callIn.date}{callIn.time ? ` · ${callIn.time}` : ''}
            </p>
            <p className="text-xs text-gray-400 truncate mt-0.5">{typeShort}</p>
            {callIn.createdBy?.name && (
              <p className="flex items-center gap-1 text-[11px] text-blue-600 mt-0.5 font-medium">
                <User size={10} /> {callIn.createdBy.name}
              </p>
            )}
          </div>

          {/* Right badges */}
          <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${badgeBg}`}>
              {category?.icon} {category?.label?.split('/')[0]?.trim() || callIn.type}
            </span>
            {!pointsApply ? (
              <span className="text-[11px] px-2 py-0.5 rounded-full font-bold border bg-gray-50 text-gray-600 border-gray-200">
                Associates only
              </span>
            ) : isProtected ? (
              <span className="text-[11px] px-2 py-0.5 rounded-full font-bold border bg-green-50 text-green-700 border-green-200">
                0 pts
              </span>
            ) : (
              <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold border ${pointsColor(pts)}`}>
                +{pts}pt{pts !== 1 ? 's' : ''}
              </span>
            )}
          </div>

          <ChevronDown size={16} className="text-gray-300 ml-1 flex-shrink-0" />
        </div>
      </button>

      {showDetail && (
        <CallInDetailModal
          callIn={callIn}
          onClose={() => setShowDetail(false)}
          onDelete={onDelete}
          associates={associates}
          allCallIns={allCallIns}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// DISCIPLINE LEGEND PANEL
// ─────────────────────────────────────────────────────────────────────────────
function DisciplineLegend() {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <button
        className="w-full flex items-center justify-between p-4 text-left"
        onClick={() => setExpanded(e => !e)}
      >
        <div className="flex items-center gap-2 font-semibold text-gray-800">
          <Award size={18} className="text-primary" />
          Attendance ladder
        </div>
        <ChevronDown size={16} className={`text-gray-400 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>
      {expanded && (
        <div className="px-4 pb-4 space-y-2 border-t border-gray-100">
          {DISCIPLINE_LEVELS.map(d => (
            <div key={d.label} className={`flex items-start gap-3 rounded-xl p-2.5 border ${d.bg} ${d.border}`}>
              <span className="text-lg flex-shrink-0">{d.emoji}</span>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-bold ${d.color}`}>{d.label}</p>
                <p className="text-xs text-gray-500">{d.min === d.max ? `${d.min} pt` : `${d.min}+ pts`} — {d.action}</p>
              </div>
            </div>
          ))}
          <div className="mt-3 pt-3 border-t border-gray-200">
            <p className="text-xs font-bold text-gray-600 mb-1.5 flex items-center gap-1">
              <TrendingDown size={12} /> Reset rule
            </p>
            <ul className="text-xs text-gray-500 space-y-1">
              <li className="flex items-start gap-2">
                <span className="w-2 h-2 rounded-full bg-gray-400 flex-shrink-0 mt-1" />
                {POINTS_EXPIRE_LINE}
              </li>
            </ul>
          </div>
          <div className="mt-2">
            <p className="text-xs font-bold text-gray-600 mb-1.5 flex items-center gap-1">
              <Shield size={12} /> Excused time
            </p>
            <p className="text-xs text-gray-500 break-words">
              {PROTECTED_ZERO_POINT_LINE} {EXCUSED_NO_LOG_NOTE}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// POINT VALUES BOX — same wording as the associate printout
// ─────────────────────────────────────────────────────────────────────────────
function PointValuesBox() {
  const rows = [
    { text: '1 point = 1 occurrence (unexcused absence or tardy).', wrap: true },
    { text: TARDY_GRACE_NOTE, note: true, wrap: true },
    { text: 'Absence: not pre-approved, more than 2 hours late, or missed 2+ hours of the shift.', wrap: true },
    { text: 'Ladder: 1 Coaching · 2 Verbal Warning · 3 Written Warning · 4 Final Warning · 5 Discharge.', wrap: true },
    { text: 'No call, no show: at least 3 / 4 / 5 on the 1st / 2nd / 3rd in the active period.', wrap: true },
    { text: 'Left early - manager approved: 0 points. Leaving without approval or walking out: at least 4 (Final Warning).', wrap: true },
    { text: 'Absences, tardies, and NCNS share one count. After a floor, each later occurrence moves standing to the next level, capped at 5.', wrap: true },
    { text: PROTECTED_ZERO_POINT_LINE, wrap: true },
    { text: EXCUSED_NO_LOG_NOTE, wrap: true },
    { text: POINTS_EXPIRE_LINE, wrap: true },
    { text: 'Three consecutive scheduled days of no call, no show: Possible job abandonment.', wrap: true },
    { text: ASSOCIATES_ONLY_NOTE, wrap: true },
    { text: WORKDAY_REMINDER, wrap: true },
  ];

  return (
    <div className="bg-white rounded-xl shadow-sm p-4">
      <p className="text-sm font-bold text-gray-800 mb-3">How attendance works</p>
      <ul className="space-y-1.5">
        {rows.map((row) => (
          <li
            key={row.text}
            className={`text-xs ${row.note ? 'text-orange-700' : 'text-gray-600'} break-words leading-relaxed`}
          >
            {row.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ASSOCIATE ATTENDANCE REPORT PICKER
// Quick-print widget: select an associate → print their personal report
// ─────────────────────────────────────────────────────────────────────────────
function AssociateReportPicker({ associates, callIns, onPrint }) {
  const [selectedId, setSelectedId] = useState('');

  const assoc = associates.find(a => a.id === selectedId);
  const pts   = assoc ? getEffectivePoints(callIns, assoc.id) : null;
  const streak = assoc ? getCleanStreak(callIns, assoc.id) : null;
  const d     = pts !== null ? getDisciplineLevel(pts) : null;

  return (
    <div className="bg-white rounded-xl shadow-sm p-4 border border-red-100">
      <p className="text-sm font-bold text-gray-800 mb-3 flex items-center gap-2">
        <Download size={16} className="text-primary" />
        Print Associate Attendance Report
      </p>
      <p className="text-xs text-gray-400 mb-3">
        Select an associate to generate a personalized attendance summary they can review and sign.
        Includes their current standing, occurrences in the active 6-month period, and the attendance ladder.
      </p>

      <div className="flex gap-2 items-start">
        <select
          value={selectedId}
          onChange={e => setSelectedId(e.target.value)}
          className="flex-1 border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-white"
        >
          <option value="">— Select associate —</option>
          {[...associates].filter(isAttendancePointsSubject).sort((a,b) => (a.name||'').localeCompare(b.name||'')).map(a => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
        <button
          onClick={() => assoc && onPrint(assoc)}
          disabled={!assoc}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-primary-dark transition-colors flex-shrink-0"
        >
          <Printer size={15} /> Print
        </button>
      </div>

      {/* Preview strip when associate is selected */}
      {assoc && d && (
        <div className={`mt-3 rounded-xl p-3 border flex items-center justify-between gap-3 ${d.bg} ${d.border}`}>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-white font-bold text-base flex-shrink-0">
              {assoc.name[0]?.toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-bold text-gray-800">{assoc.name}</p>
              <p className="text-xs text-gray-500">{assoc.position || 'Team Member'}</p>
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <span className={`text-sm font-bold ${d.color}`}>{d.emoji} {pts} pts</span>
            <p className={`text-xs font-medium ${d.color}`}>{d.label}</p>
            {streak && (
              <p className="text-[10px] text-gray-400 mt-0.5">{streak.label}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// POINTS LEADERBOARD
// ─────────────────────────────────────────────────────────────────────────────
function PointsLeaderboard({ callIns, associates, onPrintAssociate }) {
  const rows = useMemo(() => {
    return associates
      .filter(isAttendancePointsSubject)
      .map(a => {
        const standing = getAssociateStanding(callIns, a.id);
        return { name: a.name, pts: standing.points, count: standing.occurrenceCount, rawPts: standing.rawPoints, streak: standing.streak, abandonment: standing.possibleJobAbandonment };
      })
      .filter(r => r.count > 0)
      .sort((a, b) => b.pts - a.pts)
      .slice(0, 10);
  }, [callIns, associates]);

  if (rows.length === 0) return null;

  return (
    <div className="bg-white rounded-xl shadow-sm p-4">
      <div className="flex items-center gap-2 font-semibold text-gray-800 mb-3">
        <Shield size={18} className="text-primary" />
        Attendance standing
        <span className="ml-auto text-xs text-gray-400 font-normal">6 months from last occurrence</span>
      </div>
      <div className="space-y-2.5">
        {rows.map(r => {
          const d = getDisciplineLevel(r.pts);
          const assoc = associates.find(a => a.name === r.name);
          return (
            <div key={r.name} className="flex items-center gap-3">
              <div className="w-7 h-7 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                {r.name[0]?.toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-sm font-medium text-gray-800 truncate">{r.name}</span>
                  <div className="flex items-center gap-1.5 ml-2 flex-shrink-0">
                    {onPrintAssociate && assoc && (
                      <button
                        onClick={() => onPrintAssociate(assoc)}
                        title={`Print ${r.name}'s attendance report`}
                        className="p-1 text-gray-400 hover:text-primary hover:bg-red-50 rounded transition-colors"
                      >
                        <Printer size={12} />
                      </button>
                    )}
                    <span className={`text-xs font-bold px-2 py-0.5 rounded-full border ${d.color} ${d.bg} ${d.border}`}>
                      {pointsEmoji(r.pts)} {r.pts} pt{r.pts !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      r.pts <= 0 ? 'bg-green-500'
                      : r.pts <= 2 ? 'bg-blue-500'
                      : r.pts === 3 ? 'bg-yellow-400'
                      : r.pts === 4 ? 'bg-orange-500'
                      : 'bg-red-600'
                    }`}
                    style={{ width: `${Math.min(100, (r.pts / 5) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  <p className={`text-[10px] ${d.color} font-medium`}>{d.emoji} {d.label}</p>
                  {r.streak.days >= 0 && r.count > 0 ? (
                    <span className="text-[10px] text-gray-400">
                      {r.streak.days}d since last occurrence
                    </span>
                  ) : null}
                </div>
                {r.abandonment && (
                  <p className="text-[10px] text-red-600 font-semibold mt-0.5">{JOB_ABANDONMENT_FLAG}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {/* Recovery rule reminder */}
      <div className="mt-3 pt-3 border-t border-gray-100 flex items-start gap-1.5 text-[10px] text-gray-400">
        <TrendingDown size={11} className="mt-0.5 text-green-500 shrink-0" />
        <span>{POINTS_EXPIRE_LINE}</span>
      </div>
      {/* Legend */}
      <div className="flex gap-2 flex-wrap mt-2 pt-2 border-t border-gray-100">
        {DISCIPLINE_LEVELS.map(d => (
          <span key={d.label} className="text-[10px] text-gray-500 flex items-center gap-1">
            {d.emoji} {d.min}{d.max === Infinity || d.min !== d.max ? '+' : ''} pt: {d.label}
          </span>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────
export default function CallIns() {
  const { callIns: allCallIns, addCallIn, deleteCallIn, associates: allAssociates } = useAppStore();
  const associates = liveItems(allAssociates);
  const callIns = liveCallIns(allCallIns, allAssociates);
  const [includeArchived, setIncludeArchived] = useState(false);
  const visibleCallIns = filterRecordsByArchive(callIns, associates, includeArchived);
  const dayToDayAssociates = includeArchived ? associates : pickerAssociates(associates);
  const [showModal, setShowModal] = useState(false);
  const [search,    setSearch]    = useState('');
  const [monthFilter, setMonthFilter] = useState('All Months');
  const [yearFilter,  setYearFilter]  = useState(String(new Date().getFullYear()));
  const [typeFilter,  setTypeFilter]  = useState('All Types');
  const [policyOpen, setPolicyOpen] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );

  const filtered = visibleCallIns.filter(c => {
    const matchSearch = c.associateName?.toLowerCase().includes(search.toLowerCase()) || c.date?.includes(search);
    const matchMonth  = monthFilter === 'All Months' ||
      dateMatchesMonthYear(c.date, MONTHS.indexOf(monthFilter), yearFilter);
    const matchType   = typeFilter === 'All Types'
      || c.categoryId === typeFilter
      || c.type === typeFilter;
    return matchSearch && matchMonth && matchType;
  }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const handlePrint = () => {
    const list = filtered.slice();
    const totalPts = list.reduce((s, c) => s + getCallInPoints(c), 0);
    const noShows  = list.filter(c => c.categoryId === 'absence' || c.type === 'No-Show').length;
    const tardies  = list.filter(c => c.categoryId === 'tardiness' || c.type === 'Late/Tardy').length;
    const protected_ = list.filter(c => c.categoryId === 'protected' || c.categoryId === 'emergency').length;
    const html = `
      ${statsRowHtml([
        { value: list.length,  label: 'Total Records' },
        { value: noShows,      label: 'Absences' },
        { value: tardies,      label: 'Tardiness' },
        { value: protected_,   label: 'Protected (0 pts)' },
        { value: totalPts,     label: 'Total Points' },
      ])}
      <h2 class="section-title">Attendance Log</h2>
      <table>
        <thead><tr>
          <th style="width:90px">Date</th>
          <th>Associate</th>
          <th>Category</th>
          <th>Type / Subtype</th>
          <th style="width:55px">Points</th>
          <th>Reason</th>
          <th style="width:80px">Logged By</th>
        </tr></thead>
        <tbody>
          ${list.map(c => {
            const pts = getCallInPoints(c);
            const cat = getCallInCategory(c);
            const sub = c.subtypeId ? SUBTYPE_MAP[c.subtypeId] : null;
            const dc  = disciplineColor(pts);
            return '<tr>' +
              '<td>' + (c.date || '') + (c.time ? '<br/><span style="font-size:10px;color:#888">' + c.time + '</span>' : '') + '</td>' +
              '<td><strong>' + (c.associateName || '') + '</strong></td>' +
              '<td>' + (cat ? cat.icon + ' ' + cat.label : c.type || '') + '</td>' +
              '<td>' + (sub ? sub.label : getCallInDisplayLabel(c) || c.type || '') + '</td>' +
              '<td>' + badgeHtml((pts === 0 ? '0' : '+' + pts) + ' pts', dc) + '</td>' +
              '<td>' + (c.reason || '') + '</td>' +
              '<td class="sub-label">' + (c.createdBy?.name || '') + '</td>' +
            '</tr>';
          }).join('')}
        </tbody>
      </table>

      <h2 class="section-title">6-Month Points by Associate</h2>
      <table>
        <thead><tr><th>Associate</th><th>6-Month Points</th><th>Incidents</th><th>Discipline Level</th></tr></thead>
        <tbody>
          ${[...dayToDayAssociates].filter(isAttendancePointsSubject).sort((a,b) => (a.name||'').localeCompare(b.name||'')).map(a => {
            const pts = getEffectivePoints(callIns, a.id);
            const cnt = getAssociateStanding(callIns, a.id).occurrenceCount;
            if (cnt === 0) return '';
            const d   = getDisciplineLevel(pts);
            return '<tr>' +
              '<td><strong>' + a.name + '</strong></td>' +
              '<td>' + badgeHtml(pts + ' pts', disciplineColor(pts)) + '</td>' +
              '<td>' + cnt + '</td>' +
              '<td>' + d.emoji + ' ' + d.label + '</td>' +
            '</tr>';
          }).join('')}
        </tbody>
      </table>

      <div class="legend">
        <div class="legend-title">Progressive Discipline Scale</div>
        <div class="legend-grid">
          <div class="legend-item">✅ 0 pts: Good Standing</div>
          <div class="legend-item">💬 1 pt: Coaching</div>
          <div class="legend-item">🗣️ 2 pts: Verbal Warning</div>
          <div class="legend-item">📋 3 pts: Written Warning</div>
          <div class="legend-item">⚠️ 4 pts: Final Warning</div>
          <div class="legend-item">🔴 5 pts: Discharge</div>
          <div class="legend-item">🛡️ Excused time = 0 points</div>
        </div>
      </div>`;
    const filterBits = [];
    if (monthFilter !== 'All Months') filterBits.push(`${monthFilter} ${yearFilter}`);
    if (search.trim()) filterBits.push(`Search: ${search.trim()}`);
    if (typeFilter !== 'All Types') {
      const cat = PX_ATTENDANCE_POLICY.categories.find(c => c.id === typeFilter);
      filterBits.push(cat ? cat.label : typeFilter);
    }
    const printSubtitle = filterBits.length > 0
      ? filterBits.join(' · ')
      : new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    openPrintWindow({ title: 'Call-In & Attendance Report', subtitle: printSubtitle, html });
  };

  // Per-associate attendance report
  const handlePrintAssociate = (assoc) => {
    printAssociateAttendanceReport(assoc, callIns);
  };

  const currentMonth = currentLocalMonth();
  const totalCallIns = visibleCallIns.length;
  const thisMonth    = visibleCallIns.filter(c => c.date?.startsWith(currentMonth)).length;

  // Points totals (current month)
  const totalPtsThisMonth = visibleCallIns
    .filter(c => c.date?.startsWith(currentMonth))
    .reduce((s, c) => s + getCallInPoints(c), 0);

  // Count by broad categories
  const noShows  = visibleCallIns.filter(c => c.categoryId === 'absence' || c.type === 'No-Show').length;
  const tardies  = visibleCallIns.filter(c => c.categoryId === 'tardiness' || c.type === 'Late/Tardy').length;

  // Day-of-week analysis
  const dayMap = { Sun:0, Mon:0, Tue:0, Wed:0, Thu:0, Fri:0, Sat:0 };
  visibleCallIns.forEach(c => {
    if (c.date) {
      const d = parseLocalDate(c.date);
      if (!d) return;
      const key = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
      dayMap[key]++;
    }
  });
  const worstDay = Object.entries(dayMap).sort((a,b) => b[1]-a[1])[0];

  // All category ids for filter dropdown
  const allCategoryOptions = ['All Types', ...PX_ATTENDANCE_POLICY.categories.map(c => c.id)];

  // Frequency chart
  const frequencyMap = {};
  visibleCallIns.forEach(c => { if (c.associateName) frequencyMap[c.associateName] = (frequencyMap[c.associateName] || 0) + 1; });
  const chartData = Object.entries(frequencyMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count).slice(0, 8);

  return (
    <div className="min-h-screen bg-background">
      <Header title="Call-Ins" onAdd={() => setShowModal(true)} />
      <DesktopPageHeader title="Call-In & Attendance" onAdd={() => setShowModal(true)} addLabel="+ Log Attendance" onPrint={handlePrint} />

      <div className="desktop-page-content p-4 lg:p-0 space-y-4">

        {/* Log attendance, search, and the list stay at the top for phone use */}
        <button
          onClick={() => setShowModal(true)}
          className="w-full bg-primary text-white py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 shadow-sm"
        >
          <Plus size={18} /> Log attendance
        </button>

        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-white shadow-sm"
              placeholder="Search by name or date..."
              value={search} onChange={e => setSearch(e.target.value)}
            />
          </div>
          <button
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 flex-shrink-0"
          >
            <Printer size={14} /> Print
          </button>
        </div>
        <div className="flex items-center justify-between gap-3 bg-white rounded-xl px-3 py-2.5 shadow-sm border border-gray-100">
          <div>
            <p className="text-xs font-semibold text-gray-700">Active associates</p>
            <p className="text-[11px] text-gray-400">Archived records stay saved and can be included here.</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 flex-shrink-0">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={e => setIncludeArchived(e.target.checked)}
            />
            Include archived
          </label>
        </div>
        <div className="grid grid-cols-[1fr_84px] gap-2">
          <select className="min-w-0 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white shadow-sm"
            value={monthFilter} onChange={e => setMonthFilter(e.target.value)}>
            {MONTHS.map(m => <option key={m}>{m}</option>)}
          </select>
          <select className="min-w-0 border border-gray-200 rounded-xl px-2 py-2 text-sm bg-white shadow-sm"
            value={yearFilter} onChange={e => setYearFilter(e.target.value)}
            disabled={monthFilter === 'All Months'}>
            {Array.from(new Set([
              new Date().getFullYear(),
              ...visibleCallIns.map(c => parseLocalDate(c.date)?.getFullYear()).filter(Boolean),
            ])).sort((a, b) => b - a).map(y => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
          <select className="col-span-2 min-w-0 border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white shadow-sm"
            value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            <option value="All Types">All Types</option>
            {PX_ATTENDANCE_POLICY.categories.map(c => (
              <option key={c.id} value={c.id}>{c.icon} {c.label}</option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl shadow-sm p-8 flex flex-col items-center text-gray-400">
            <PhoneMissed size={40} className="mb-3 text-gray-200" />
            <p className="font-medium text-gray-500">No Records Found</p>
            <p className="text-xs mt-1 mb-4">Tap "Log attendance" to record an attendance event</p>
            <button onClick={() => setShowModal(true)}
              className="bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2">
              <PhoneMissed size={16} /> Log Attendance
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map(c => (
              <CallInCard key={c.id} callIn={c} onDelete={deleteCallIn} associates={associates} allCallIns={visibleCallIns} />
            ))}
          </div>
        )}

        {/* Stats, print picker, point values, and discipline scale live below the list */}
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <button
            className="w-full flex items-center justify-between p-4 text-left"
            onClick={() => setPolicyOpen(open => !open)}
          >
            <div className="flex items-center gap-2 font-semibold text-gray-800">
              <Award size={18} className="text-primary" />
              How attendance works
            </div>
            <ChevronDown size={16} className={`text-gray-400 transition-transform ${policyOpen ? 'rotate-180' : ''}`} />
          </button>
          {policyOpen && (
            <div className="px-4 pb-4 space-y-4 border-t border-gray-100 pt-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Total Logged',  count: totalCallIns,     icon: '📵', bg: 'bg-red-50'     },
                  { label: 'This Month',    count: thisMonth,         icon: '📅', bg: 'bg-orange-50'  },
                  { label: 'Absences',      count: noShows,           icon: '🚫', bg: 'bg-red-50'     },
                  { label: 'Tardiness',     count: tardies,           icon: '⏰', bg: 'bg-yellow-50'  },
                ].map(({ label, count, icon, bg }) => (
                  <div key={label} className={`${bg} rounded-xl p-3 flex items-center gap-3`}>
                    <div className="text-2xl">{icon}</div>
                    <div>
                      <div className="text-xl font-bold text-gray-800">{count}</div>
                      <div className="text-xs text-gray-500">{label}</div>
                    </div>
                  </div>
                ))}
              </div>

              {visibleCallIns.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  <div className={`rounded-xl p-3 shadow-sm border text-center ${getDisciplineLevel(totalPtsThisMonth).bg} ${getDisciplineLevel(totalPtsThisMonth).border}`}>
                    <p className="text-xs text-gray-400 mb-0.5">Pts this month</p>
                    <p className={`text-xl font-bold ${getDisciplineLevel(totalPtsThisMonth).color}`}>
                      {totalPtsThisMonth}
                    </p>
                  </div>
                  <div className="bg-gray-50 rounded-xl p-3 shadow-sm border border-gray-100 text-center">
                    <p className="text-xs text-gray-400 mb-0.5">Peak absence day</p>
                    <p className="text-xl font-bold text-gray-700">
                      {worstDay?.[1] > 0 ? worstDay[0] : '—'}
                    </p>
                  </div>
                </div>
              )}

              <AssociateReportPicker associates={dayToDayAssociates} callIns={callIns} onPrint={handlePrintAssociate} />
              <PointsLeaderboard callIns={callIns} associates={dayToDayAssociates} onPrintAssociate={handlePrintAssociate} />
              <PointValuesBox />
              <DisciplineLegend />

              <div className="bg-white rounded-xl shadow-sm p-4 border border-gray-100">
                <div className="flex items-center gap-2 font-semibold text-gray-800 mb-4">
                  <BarChart2 size={18} className="text-primary" /> Call-In Frequency
                </div>
                {chartData.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No call-in data yet</p>
                ) : (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={chartData} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" radius={[4,4,0,0]}>
                        {chartData.map((_, i) => <Cell key={i} fill="#C8102E" />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>

              {visibleCallIns.length > 0 && (
                <div className="bg-white rounded-xl shadow-sm p-4 border border-gray-100">
                  <p className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                    <Shield size={16} className="text-primary" /> Category Breakdown
                  </p>
                  <div className="space-y-2">
                    {PX_ATTENDANCE_POLICY.categories.map(cat => {
                      const cnt = visibleCallIns.filter(c => c.categoryId === cat.id || (
                        !c.categoryId && (
                          (cat.id === 'absence' && (c.type === 'No-Show' || c.type === 'Unexcused')) ||
                          (cat.id === 'tardiness' && c.type === 'Late/Tardy') ||
                          (cat.id === 'protected' && c.type === 'Excused')
                        )
                      )).length;
                      if (cnt === 0) return null;
                      return (
                        <div key={cat.id} className="flex items-center gap-2">
                          <span className="text-sm w-5">{cat.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between mb-0.5">
                              <span className="text-xs text-gray-600 truncate">{cat.label}</span>
                              <span className="text-xs font-bold text-gray-800 ml-2">{cnt}</span>
                            </div>
                            <div className="w-full bg-gray-100 rounded-full h-1.5">
                              <div
                                className="h-1.5 rounded-full bg-primary"
                                style={{ width: `${Math.min(100, (cnt / visibleCallIns.length) * 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="h-4" />
      </div>

      {showModal && (
        <LogCallInModal
          onClose={() => setShowModal(false)}
          onSave={addCallIn}
          associates={pickerAssociates(associates)}
          callIns={callIns}
        />
      )}
    </div>
  );
}
