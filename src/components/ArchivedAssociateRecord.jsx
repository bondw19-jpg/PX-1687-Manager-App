import React from 'react';
import { X, Printer, FileText, Shield, RotateCcw } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import {
  getAssociateStanding,
  getCallInPoints,
  getDisciplineLevel,
  isAttendancePointsSubject,
  pointsColor,
  pointsEmoji,
} from '../lib/attendancePoints';
import {
  associateDisplayStatus,
  associateLeaveDate,
  collectArchivedAssociateRecord,
} from '../lib/associateArchive';
import { liveWorkFileRows } from '../lib/softDelete';
import { printAssociateAttendanceReport } from '../lib/printReport';

function Section({ title, children, empty }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{title}</p>
      {empty ? <p className="text-xs text-gray-400">{empty}</p> : children}
    </div>
  );
}

export default function ArchivedAssociateRecord({
  associate,
  canReactivate,
  onClose,
  onOpenWorkFile,
  onReactivate,
}) {
  const store = useAppStore();
  const leaveDate = associateLeaveDate(associate);
  const standingAsOf = leaveDate || undefined;
  const pointsApply = isAttendancePointsSubject(associate);
  const standing = getAssociateStanding(store.callIns || [], associate.id, standingAsOf);
  const history = collectArchivedAssociateRecord(associate, {
    callIns: store.callIns || [],
    workFiles: store.workFiles || {},
    uniforms: store.uniforms || [],
    associateUniformItems: store.associateUniformItems || [],
    reviews: store.reviews || [],
    tasks: store.tasks || [],
    teamNotes: store.teamNotes || [],
    interviews: store.interviews || [],
    candidates: store.candidates || [],
  });
  const workFileRows = liveWorkFileRows(history.workFileRows);
  const statusLabel = associateDisplayStatus(associate);

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-t-2xl w-full animate-slide-up">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
          <div>
            <h2 className="font-bold text-lg text-gray-800">Archived associate</h2>
            <p className="text-xs text-gray-400">Records stay saved. Nothing is deleted.</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body p-4 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-bold text-xl text-gray-800">{associate.name}</h3>
              <p className="text-sm text-gray-500">{associate.position || 'Team Member'}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
                  {statusLabel}
                </span>
                {leaveDate && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800">
                    Last day {leaveDate}
                  </span>
                )}
              </div>
            </div>
            <button
              onClick={() => printAssociateAttendanceReport(associate, store.callIns || [])}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary border border-primary/30 bg-red-50 rounded-lg"
            >
              <Printer size={13} /> Print
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              ['Employee ID', associate.employeeId],
              ['Phone', associate.telephone],
              ['Hire Date', associate.hireDate],
              ['Birthday', associate.birthday],
            ].map(([label, value]) => (
              <div key={label} className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-500 mb-1">{label}</p>
                <p className="text-sm font-medium text-gray-800">{value || '—'}</p>
              </div>
            ))}
          </div>

          {!pointsApply ? (
            <div className="rounded-xl p-3 border border-gray-200 bg-gray-50">
              <p className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                <Shield size={13} /> Attendance standing
              </p>
              <p className="text-[11px] text-gray-500 mt-1">
                Attendance points apply to associates only.
              </p>
            </div>
          ) : (
            <div className={`rounded-xl p-3 border ${pointsColor(standing.points)}`}>
              <div className="flex items-center justify-between mb-1">
                <p className="text-xs font-bold flex items-center gap-1.5">
                  <Shield size={13} /> Standing at time of leaving
                </p>
                <span className="text-lg font-bold">{pointsEmoji(standing.points)} {standing.points} pt{standing.points !== 1 ? 's' : ''}</span>
              </div>
              <p className="text-[11px] opacity-80">
                {getDisciplineLevel(standing.points).label}
                {leaveDate ? ` as of ${leaveDate}` : ''}
                {` · ${standing.occurrenceCount} occurrence${standing.occurrenceCount !== 1 ? 's' : ''}`}
              </p>
            </div>
          )}

          <Section title="Call-ins / attendance history" empty={history.callIns.length === 0 ? 'No attendance records on file.' : null}>
            {history.callIns
              .slice()
              .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
              .map(c => (
                <div key={c.id} className="flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2">
                  <span className="text-xs text-gray-700 font-medium">{c.type || c.categoryId || 'Record'}</span>
                  <span className="text-xs text-gray-400 ml-auto">{c.date}</span>
                  <span className="text-[10px] font-bold text-gray-500">+{getCallInPoints(c)}pt</span>
                </div>
              ))}
          </Section>

          <Section title="Work file" empty={workFileRows.length === 0 ? 'No work file rows on file.' : null}>
            {workFileRows.slice(0, 8).map(row => (
              <div key={row.id} className="bg-gray-50 rounded-xl px-3 py-2">
                <p className="text-xs font-medium text-gray-700">{row.date || '—'} {row.key ? `· ${row.key}` : ''}</p>
                <p className="text-xs text-gray-500 mt-0.5">{row.details || '—'}</p>
              </div>
            ))}
            <button
              onClick={onOpenWorkFile}
              className="flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-700"
            >
              <FileText size={14} /> Open work file
            </button>
          </Section>

          <Section title="Uniforms issued / returned" empty={history.uniformItems.length === 0 && history.uniforms.length === 0 ? 'No uniform records on file.' : null}>
            {history.uniformItems.map(item => (
              <div key={item.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2">
                <span className="text-xs text-gray-700">{item.item || 'Uniform'} {item.size || ''}</span>
                <span className="text-[10px] font-semibold text-gray-500 uppercase">{item.status || 'issued'}</span>
              </div>
            ))}
            {history.uniforms.map(item => (
              <div key={item.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2">
                <span className="text-xs text-gray-700">{item.item || 'Check'} · {item.date || ''}</span>
                <span className="text-[10px] font-semibold text-gray-500 uppercase">{item.status || item.issueType || 'check'}</span>
              </div>
            ))}
          </Section>

          <Section title="Reviews" empty={history.reviews.length === 0 ? 'No reviews on file.' : null}>
            {history.reviews.map(review => (
              <div key={review.id} className="bg-gray-50 rounded-xl px-3 py-2">
                <p className="text-xs font-medium text-gray-700">{review.date || 'Review'} · {review.overallRating || 0}/5</p>
                {review.comments && <p className="text-xs text-gray-500 mt-0.5">{review.comments}</p>}
              </div>
            ))}
          </Section>

          <Section title="Notes and tasks" empty={history.notes.length === 0 && history.tasks.length === 0 ? 'No notes or tasks mention this associate.' : null}>
            {history.notes.map(note => (
              <div key={note.id} className="bg-gray-50 rounded-xl px-3 py-2">
                <p className="text-xs font-medium text-gray-700">{note.title || 'Note'}</p>
                <p className="text-xs text-gray-500 mt-0.5">{note.body || ''}</p>
              </div>
            ))}
            {history.tasks.map(task => (
              <div key={task.id} className="bg-gray-50 rounded-xl px-3 py-2">
                <p className="text-xs font-medium text-gray-700">{task.title}</p>
                <p className="text-xs text-gray-500 mt-0.5">{task.status}{task.assignee ? ` · ${task.assignee}` : ''}</p>
              </div>
            ))}
          </Section>

          <Section title="Interviews" empty={history.interviews.length === 0 ? 'No linked interviews on file.' : null}>
            {history.interviews.map(interview => (
              <div key={interview.id} className="bg-gray-50 rounded-xl px-3 py-2">
                <p className="text-xs font-medium text-gray-700">{interview.candidateName || associate.name}</p>
                <p className="text-xs text-gray-500 mt-0.5">{interview.date || ''} {interview.position ? `· ${interview.position}` : ''}</p>
              </div>
            ))}
          </Section>
        </div>

        <div className="modal-footer space-y-2">
          {canReactivate && (
            <button
              onClick={onReactivate}
              className="w-full flex items-center justify-center gap-2 bg-primary text-white py-3 rounded-xl font-semibold text-sm"
            >
              <RotateCcw size={16} /> Reactivate
            </button>
          )}
          <button
            onClick={onClose}
            className="w-full py-3 bg-gray-100 text-gray-700 rounded-xl font-semibold text-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
