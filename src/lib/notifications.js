/**
 * notifications.js
 * Live notification generator for Panda Manager Hub — PX Store #1687
 *
 * Derives alerts purely from SHARED store data — no extra Firestore writes needed.
 * Called by useNotifications() hook; result is memoized so it's cheap to call on
 * every render from the bell icon.
 *
 * ─── PRIVACY RULES ────────────────────────────────────────────────────────────
 * ✅ SHARED  (all managers on the store see these):
 *    associates, callIns, tasks, teamEvents, announcements, workFiles, reviews
 *
 * 🔒 PRIVATE (never appears in shared notifications):
 *    myEvents   — personal calendar, stored at users/{uid}/myEvents
 *    myNotes    — personal notes,   stored at users/{uid}/myNotes
 *    Any other data under users/{uid}/…
 *
 * Alert schema:
 *   { id, type, level, title, body, link, ts, icon }
 *
 *   level: 'critical' | 'warning' | 'info' | 'success'
 *   type:  'attendance' | 'task' | 'event' | 'announcement' | 'workfile' | 'review' | 'inventory' | 'delivery'
 *   link:  route path the user should navigate to (e.g. '/callins')
 */

import { differenceInDays, differenceInCalendarDays, parseISO, isValid } from 'date-fns';
import {
  getEffectivePoints,
  getWindowCallIns,
  getDisciplineLevel,
  isAttendanceAlertEligible,
  getAssociateStanding,
  JOB_ABANDONMENT_FLAG,
} from './attendancePoints.js';
import { parseLocalDate } from './localDate.js';
import { liveItems, liveCallIns, liveWorkFileRows } from './softDelete.js';
import { associateDisplayStatus, filterRecordsByArchive, rosterAssociates } from './associateArchive.js';

function associateStatusIsActiveForReviews(associate) {
  return associateDisplayStatus(associate) === 'Active';
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function safeDate(str) {
  if (!str) return null;
  try {
    if (typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return parseLocalDate(str);
    }
    const d = typeof str === 'string' ? parseISO(str) : new Date(str);
    return isValid(d) ? d : null;
  } catch { return null; }
}

function get90DayCount(callIns, associateId) {
  return getWindowCallIns(callIns, associateId).length;
}

// ─── main generator ───────────────────────────────────────────────────────────

/**
 * generateNotifications(state) → Alert[]
 *
 * Pure function — takes a snapshot of SHARED store state only.
 * myEvents and myNotes are intentionally NOT accepted as parameters
 * so personal data can never accidentally leak into shared notifications.
 *
 * Callers should useMemo() over the relevant shared slices.
 */
export function generateNotifications({
  associates    = [],
  callIns       = [],
  tasks         = [],
  teamEvents    = [],   // ✅ SHARED — team calendar
  // myEvents intentionally excluded — personal, never shared
  announcements = [],
  workFiles     = {},
  reviews       = [],
  lendBorrow    = [],   // ✅ SHARED — store-to-store lend/borrow records
  changeOrders  = [],   // ✅ SHARED — Loomis change orders
  // myNotes intentionally excluded — personal, never shared
  // teamNotes not used for notifications (content is internal)
} = {}) {
  const alerts = [];
  const today  = new Date();
  const liveAssociates = rosterAssociates(liveItems(associates));
  const visibleCallIns = filterRecordsByArchive(liveCallIns(callIns, associates), associates, false);
  tasks = liveItems(tasks);
  announcements = liveItems(announcements);
  reviews = liveItems(reviews);
  lendBorrow = liveItems(lendBorrow);
  changeOrders = liveItems(changeOrders);

  // ── 1. ATTENDANCE: per-associate 6-month point thresholds ──────────────────
  liveAssociates.filter(isAttendanceAlertEligible).forEach(a => {
    const pts   = getEffectivePoints(visibleCallIns, a.id);
    const count = get90DayCount(visibleCallIns, a.id);
    const standingInfo = getAssociateStanding(visibleCallIns, a.id);
    if (standingInfo.possibleJobAbandonment) {
      alerts.push({
        id: `att-abandon-${a.id}`,
        type: 'attendance', level: 'critical',
        icon: '🚩',
        title: `${a.name} — ${JOB_ABANDONMENT_FLAG}`,
        body:  'Three consecutive scheduled days of no call, no show. Review with HR before any job-abandonment decision.',
        link: '/callins',
        ts: Date.now(),
      });
    }
    if (pts <= 0) return;
    const standing = getDisciplineLevel(pts);

    if (pts >= 5) {
      alerts.push({
        id: `att-crit-${a.id}`,
        type: 'attendance', level: 'critical',
        icon: '🔴',
        title: `${a.name} — ${standing.label}`,
        body:  `${pts} pt${pts !== 1 ? 's' : ''} / ${count} occurrence${count !== 1 ? 's' : ''} in the current 6-month period. Discharge review per attendance policy.`,
        link: '/callins',
        ts: Date.now(),
      });
    } else if (pts >= 4) {
      alerts.push({
        id: `att-final-${a.id}`,
        type: 'attendance', level: 'critical',
        icon: '⚠️',
        title: `${a.name} — ${standing.label}`,
        body:  `${pts} pts in the current 6-month period. Issue Final Warning per attendance policy.`,
        link: '/callins',
        ts: Date.now(),
      });
    } else if (pts >= 3) {
      alerts.push({
        id: `att-written-${a.id}`,
        type: 'attendance', level: 'warning',
        icon: '📋',
        title: `${a.name} — ${standing.label}`,
        body:  `${pts} pts in the current 6-month period. Issue Written Warning.`,
        link: '/callins',
        ts: Date.now(),
      });
    } else if (pts >= 2) {
      alerts.push({
        id: `att-verbal-${a.id}`,
        type: 'attendance', level: 'info',
        icon: '🗣️',
        title: `${a.name} — ${standing.label}`,
        body:  `${pts} pts in the current 6-month period. Issue Verbal Warning.`,
        link: '/callins',
        ts: Date.now(),
      });
    } else if (pts >= 1) {
      alerts.push({
        id: `att-coach-${a.id}`,
        type: 'attendance', level: 'info',
        icon: '💬',
        title: `${a.name} — ${standing.label}`,
        body:  `${pts} pt in the current 6-month period. Schedule a coaching conversation.`,
        link: '/callins',
        ts: Date.now(),
      });
    }
  });

  // ── 2. TASKS: overdue + due today + due soon + urgent ─────────────────────
  tasks.forEach(t => {
    if (t.status === 'Done') return;
    const due = safeDate(t.dueDate);

    if (!due) {
      if (t.priority === 'Urgent') {
        alerts.push({
          id: `task-urgent-${t.id}`,
          type: 'task', level: 'warning',
          icon: '🔴',
          title: `Urgent Task: ${t.title}`,
          body:  `${t.assignee ? 'Assigned to ' + t.assignee + '. ' : ''}No due date set.`,
          link: '/tasks',
          ts: safeDate(t.createdAt)?.getTime() || Date.now(),
        });
      }
      return;
    }

    const daysUntil = differenceInDays(due, today);

    if (daysUntil < 0) {
      alerts.push({
        id: `task-overdue-${t.id}`,
        type: 'task', level: 'critical',
        icon: '⏰',
        title: `Overdue Task: ${t.title}`,
        body:  `Was due ${t.dueDate}${t.assignee ? ' · ' + t.assignee : ''}. Status: ${t.status}.`,
        link: '/tasks',
        ts: due.getTime(),
      });
    } else if (daysUntil === 0) {
      alerts.push({
        id: `task-today-${t.id}`,
        type: 'task', level: 'warning',
        icon: '📌',
        title: `Due Today: ${t.title}`,
        body:  `${t.assignee ? 'Assigned to ' + t.assignee + '. ' : ''}Priority: ${t.priority}.`,
        link: '/tasks',
        ts: due.getTime(),
      });
    } else if (daysUntil <= 2 || t.priority === 'Urgent') {
      alerts.push({
        id: `task-soon-${t.id}`,
        type: 'task', level: 'info',
        icon: '📅',
        title: `Due Soon: ${t.title}`,
        body:  `Due in ${daysUntil} day${daysUntil !== 1 ? 's' : ''} (${t.dueDate})${t.assignee ? ' · ' + t.assignee : ''}.`,
        link: '/tasks',
        ts: due.getTime(),
      });
    }
  });

  // ── 3. TEAM CALENDAR EVENTS: upcoming within 48 hours ────────────────────
  // NOTE: Only teamEvents (shared) are included here.
  //       myEvents (personal) are intentionally excluded — they are private
  //       to the individual account and must never appear in shared notifications.
  teamEvents.forEach(e => {
    const eventDate = safeDate(e.date);
    if (!eventDate) return;
    const daysUntil = differenceInDays(eventDate, today);
    if (daysUntil < 0 || daysUntil > 2) return;

    const label = daysUntil === 0 ? 'Today' : daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`;
    alerts.push({
      id: `event-${e.id}`,
      type: 'event', level: daysUntil === 0 ? 'warning' : 'info',
      icon: e.type === 'Inspection' ? '🔍' : e.type === 'Meeting' ? '📅' : e.type === 'Training' ? '📚' : '📆',
      title: `${label}: ${e.title}`,
      body:  `Team Calendar · ${e.type}${e.time ? ' at ' + e.time : ''}.`,
      link: '/calendar',
      ts: eventDate.getTime(),
    });
  });

  // ── 4. ANNOUNCEMENTS: urgent (3 days) / important (1 day) / normal (today)
  announcements.forEach(ann => {
    const created = safeDate(ann.createdAt);
    if (!created) return;
    const age = differenceInDays(today, created);
    if (age > 3) return;

    if (ann.priority === 'Urgent') {
      alerts.push({
        id: `ann-${ann.id}`,
        type: 'announcement', level: 'critical',
        icon: '📢',
        title: `Urgent: ${ann.title}`,
        body:  ann.body ? ann.body.slice(0, 100) + (ann.body.length > 100 ? '…' : '') : '',
        link: '/announcements',
        ts: created.getTime(),
      });
    } else if (ann.priority === 'Important' && age <= 1) {
      alerts.push({
        id: `ann-${ann.id}`,
        type: 'announcement', level: 'warning',
        icon: '📣',
        title: `Important: ${ann.title}`,
        body:  ann.body ? ann.body.slice(0, 100) + (ann.body.length > 100 ? '…' : '') : '',
        link: '/announcements',
        ts: created.getTime(),
      });
    } else if (age === 0) {
      alerts.push({
        id: `ann-${ann.id}`,
        type: 'announcement', level: 'info',
        icon: '💬',
        title: `New Announcement: ${ann.title}`,
        body:  ann.body ? ann.body.slice(0, 80) + (ann.body.length > 80 ? '…' : '') : '',
        link: '/announcements',
        ts: created.getTime(),
      });
    }
  });

  // ── 5. WORK FILES: auto-entries added in last 7 days ─────────────────────
  Object.entries(workFiles).forEach(([assocId, wf]) => {
    if (!wf?.rows?.length) return;
    const assoc = liveAssociates.find(a => a.id === assocId);
    if (!assoc) return;

    const recentAutoRows = liveWorkFileRows(wf.rows).filter(r => {
      if (!r.details?.startsWith('Auto')) return false;
      const d = safeDate(r.date);
      if (!d) return false;
      return differenceInDays(today, d) <= 7;
    });

    if (recentAutoRows.length > 0) {
      const latest = recentAutoRows[recentAutoRows.length - 1];
      alerts.push({
        id: `wf-${assocId}-${latest.id || latest.date}`,
        type: 'workfile', level: 'warning',
        icon: '📁',
        title: `Work File Updated: ${assoc.name}`,
        body:  latest.details?.replace(/^Auto \[PX Policy\]: /, '') || 'New auto entry added.',
        link: '/team',
        ts: safeDate(latest.date)?.getTime() || Date.now(),
      });
    }
  });

  // ── 6. PERFORMANCE REVIEWS: no review or review due (90+ days) ───────────
  liveAssociates
    .filter(a => associateStatusIsActiveForReviews(a))
    .forEach(a => {
      const latestReview = reviews
        .filter(r => r.associateId === a.id)
        .sort((x, y) => new Date(y.createdAt) - new Date(x.createdAt))[0];

      if (!latestReview) {
        const hired = safeDate(a.hireDate);
        const daysSinceHire = hired ? differenceInDays(today, hired) : 999;
        if (daysSinceHire >= 90) {
          alerts.push({
            id: `review-missing-${a.id}`,
            type: 'review', level: 'info',
            icon: '⭐',
            title: `No Review on File: ${a.name}`,
            body:  'No performance review recorded. Consider scheduling one.',
            link: '/reviews',
            ts: Date.now() - 1000,
          });
        }
      } else {
        const daysSince = differenceInDays(today, safeDate(latestReview.createdAt) || today);
        if (daysSince >= 90) {
          alerts.push({
            id: `review-due-${a.id}`,
            type: 'review', level: 'info',
            icon: '⭐',
            title: `Review Due: ${a.name}`,
            body:  `Last reviewed ${daysSince} days ago. Consider a new performance review.`,
            link: '/reviews',
            ts: safeDate(latestReview.createdAt)?.getTime() || Date.now(),
          });
        }
      }
    });

  // ── 7. LEND/BORROW: Saturday inventory reminder (8:30 PM count) ──────────
  // Fires every Saturday. The id is date-stamped so the alert returns each
  // week even after being marked read on a previous Saturday.
  if (today.getDay() === 6) {
    // Local (not UTC) YYYY-MM-DD so the id never flips mid-Saturday.
    const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const openRecords = lendBorrow.filter(r => r.status !== 'settled');
    if (openRecords.length > 0) {
      const lentOut  = openRecords.filter(r => r.direction === 'lent').length;
      const borrowed = openRecords.length - lentOut;
      const parts = [];
      if (lentOut)  parts.push(`${lentOut} lent out`);
      if (borrowed) parts.push(`${borrowed} borrowed`);
      alerts.push({
        id: `lb-inv-${dateKey}`,
        type: 'inventory', level: 'warning',
        icon: '📦',
        title: 'Inventory Tonight 8:30 PM — Check Lend/Borrow',
        body: `${openRecords.length} open record${openRecords.length !== 1 ? 's' : ''} (${parts.join(', ')}) to account for in tonight's count.`,
        link: '/lend-borrow',
        ts: Date.now(),
      });
    } else {
      alerts.push({
        id: `lb-inv-${dateKey}`,
        type: 'inventory', level: 'info',
        icon: '📦',
        title: 'Weekly Inventory Tonight at 8:30 PM',
        body: 'No open lend/borrow records — nothing extra to account for.',
        link: '/lend-borrow',
        ts: Date.now(),
      });
    }
  }

  // ── 8. LOOMIS CHANGE ORDERS: prepare the payment fund ────────────────────
  // Reminds the day BEFORE and the day OF delivery until the order is
  // confirmed received. Calendar-day math (not 24-hour windows) so
  // "tomorrow" means tomorrow regardless of the current time of day.
  {
    const fmtCents = (c) => '$' + ((c || 0) / 100).toLocaleString('en-US', {
      minimumFractionDigits: (c || 0) % 100 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
    changeOrders.forEach(o => {
      if (o.status === 'received') return;
      const delivery = safeDate(o.deliveryDate);
      if (!delivery) return;
      const daysUntil = differenceInCalendarDays(delivery, today);
      const amt = fmtCents(o.amountCents);
      if (daysUntil === 1) {
        alerts.push({
          id: `co-prep1-${o.id}`,
          type: 'delivery', level: 'warning',
          icon: '🚚',
          title: `Loomis Tomorrow — Have ${amt} Ready`,
          body: `Change order arrives ${o.deliveryDate}. Prepare the payment fund before the drop-off.`,
          link: '/change-orders',
          ts: delivery.getTime(),
        });
      } else if (daysUntil === 0) {
        alerts.push({
          id: `co-prep0-${o.id}`,
          type: 'delivery', level: 'warning',
          icon: '🚚',
          title: `Loomis Today — Have ${amt} Ready`,
          body: 'Change order delivery is today. Have the payment fund counted and ready.',
          link: '/change-orders',
          ts: delivery.getTime(),
        });
      } else if (daysUntil < 0) {
        alerts.push({
          id: `co-late-${o.id}`,
          type: 'delivery', level: 'info',
          icon: '🚚',
          title: `Change Order Not Confirmed — ${amt}`,
          body: `Delivery was expected ${o.deliveryDate}. Confirm it was received or update the order.`,
          link: '/change-orders',
          ts: delivery.getTime(),
        });
      }
    });
  }

  // ── Sort: critical → warning → info → success, then by ts desc ───────────
  const ORDER = { critical: 0, warning: 1, info: 2, success: 3 };
  alerts.sort((a, b) => {
    const lvlDiff = (ORDER[a.level] ?? 9) - (ORDER[b.level] ?? 9);
    if (lvlDiff !== 0) return lvlDiff;
    return b.ts - a.ts;
  });

  return alerts;
}
