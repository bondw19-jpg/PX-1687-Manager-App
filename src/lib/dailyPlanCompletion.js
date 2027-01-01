/**
 * 5P7A history scoring. The 5 Points are daily reminders and cannot be checked,
 * so completion uses only the checkable 7 Actions (FOH + BOH), matching the
 * progress bar on today's checklist.
 */

import { getActionsForDate, fromDateString } from './dailyPlanData.js';
import { timestampToIso } from './checklistMerge.js';

export function computeDayCompletion(dateStr, firestoreData) {
  const d = fromDateString(dateStr);
  const actions = getActionsForDate(d);
  const actionsData = firestoreData?.actions || {};

  let total = 0;
  let done = 0;

  (actions?.foh || []).forEach(item => {
    total++;
    if (actionsData?.foh?.[item.id]?.checked) done++;
  });

  (actions?.boh || []).forEach(item => {
    total++;
    if (actionsData?.boh?.[item.id]?.checked) done++;
  });

  return { done, total };
}

export function mergeDailyPlanDay(localDay, cloudDay) {
  if (!cloudDay && !localDay) return { points: {}, actions: {} };
  if (!cloudDay) return {
    points: localDay.points || {},
    actions: localDay.actions || {},
    updatedAt: localDay.updatedAt || '',
  };
  if (!localDay) return {
    points: cloudDay.points || {},
    actions: cloudDay.actions || {},
    updatedAt: cloudDay.updatedAt || '',
  };

  const localTs = localDay.updatedAt || '';
  const cloudTs = cloudDay.updatedAt || timestampToIso(cloudDay._updatedAt) || '';
  if (localTs && cloudTs && localTs > cloudTs) {
    return {
      points: localDay.points || {},
      actions: localDay.actions || {},
      updatedAt: localTs,
    };
  }
  return {
    points: cloudDay.points || localDay.points || {},
    actions: cloudDay.actions || localDay.actions || {},
    updatedAt: cloudTs || localTs,
  };
}
