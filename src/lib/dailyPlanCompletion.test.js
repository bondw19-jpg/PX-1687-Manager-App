import { describe, it, expect } from 'vitest';
import { computeDayCompletion } from './dailyPlanCompletion.js';
import { FIVE_POINTS, getActionsForDate, fromDateString } from './dailyPlanData.js';

describe('5P7A completion', () => {
  it('scores history only on checkable 7 Actions, not 5 Point reminders', () => {
    const dateStr = '2027-01-01'; // Friday
    const actions = getActionsForDate(fromDateString(dateStr));
    const reminderCount = FIVE_POINTS.reduce((n, pt) => n + pt.subItems.length, 0);
    expect(reminderCount).toBeGreaterThan(0);

    const data = {
      points: {
        outside: { subItems: { outside_0: { checked: true } } },
      },
      actions: {
        foh: { [actions.foh[0].id]: { checked: true } },
        boh: {},
      },
    };

    const { done, total } = computeDayCompletion(dateStr, data);
    expect(total).toBe(actions.foh.length + actions.boh.length);
    expect(total).toBeLessThan(reminderCount + actions.foh.length + actions.boh.length);
    expect(done).toBe(1);
  });

  it('counts every checked FOH and BOH action', () => {
    const dateStr = '2027-01-03'; // Sunday
    const actions = getActionsForDate(fromDateString(dateStr));
    const foh = {};
    const boh = {};
    actions.foh.forEach(item => { foh[item.id] = { checked: true }; });
    actions.boh.forEach(item => { boh[item.id] = { checked: true }; });
    const { done, total } = computeDayCompletion(dateStr, { actions: { foh, boh } });
    expect(done).toBe(total);
    expect(total).toBe(actions.foh.length + actions.boh.length);
  });
});
