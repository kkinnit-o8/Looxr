import { describe, expect, it } from 'vitest';
import { addCalendarDays, calendarDaysBetween, dayNumber, isoDate, relativeDays, startOfLocalDay } from './dates';
import { photoDue, reminderLabel } from './reminders';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('calendar days', () => {
  it('counts calendar days, not 24h blocks', () => {
    expect(calendarDaysBetween(at(2026, 3, 1, 23, 59), at(2026, 3, 2, 0, 1))).toBe(1);
    expect(calendarDaysBetween(at(2026, 3, 2, 0, 1), at(2026, 3, 2, 23, 59))).toBe(0);
    expect(calendarDaysBetween(at(2026, 3, 10), at(2026, 3, 1))).toBe(-9);
  });

  it('crosses month and year boundaries', () => {
    expect(calendarDaysBetween(at(2026, 12, 31), at(2027, 1, 1))).toBe(1);
    expect(calendarDaysBetween(at(2026, 2, 1), at(2026, 3, 1))).toBe(28);
  });

  it('day number: the start day is Day 1', () => {
    const start = at(2026, 5, 1, 21);
    expect(dayNumber(start, at(2026, 5, 1, 22))).toBe(1);
    expect(dayNumber(start, at(2026, 5, 2, 8))).toBe(2);
    expect(dayNumber(start, at(2026, 5, 31))).toBe(31);
    expect(dayNumber(null, at(2026, 5, 2))).toBeNull();
    expect(dayNumber(start, at(2026, 4, 30))).toBeNull();
  });

  it('helpers', () => {
    expect(startOfLocalDay(at(2026, 5, 1, 21, 30))).toBe(new Date(2026, 4, 1).getTime());
    expect(addCalendarDays(at(2026, 5, 30, 18), 3)).toBe(new Date(2026, 5, 2).getTime());
    expect(isoDate(at(2026, 1, 9))).toBe('2026-01-09');
    expect(relativeDays(0)).toBe('today');
    expect(relativeDays(3)).toBe('in 3 days');
    expect(relativeDays(-2)).toBe('2 days ago');
  });
});

describe('photo due reminders', () => {
  const started = at(2026, 6, 1, 9);
  const goal = { status: 'in_progress' as const, startedAt: started, reminderDays: 7 };

  it('is due straight away when there is no photo since starting', () => {
    expect(photoDue(goal, [], at(2026, 6, 1, 10)).due).toBe(true);
    // A photo from before the goal was (re)started doesn't count.
    expect(photoDue(goal, [at(2026, 5, 20)], at(2026, 6, 1, 10)).due).toBe(true);
  });

  it('is due N calendar days after the last photo', () => {
    const photos = [at(2026, 6, 1, 9, 30), at(2026, 6, 3, 22)];
    const before = photoDue(goal, photos, at(2026, 6, 9, 23, 59));
    expect(before).toMatchObject({ due: false, daysUntil: 1, dueAt: new Date(2026, 5, 10).getTime() });
    expect(photoDue(goal, photos, at(2026, 6, 10, 0, 1))).toMatchObject({ due: true, daysUntil: 0 });
    expect(photoDue(goal, photos, at(2026, 6, 12))).toMatchObject({ due: true, daysUntil: -2 });
  });

  it('every day', () => {
    const daily = { ...goal, reminderDays: 1 };
    expect(photoDue(daily, [at(2026, 6, 2, 8)], at(2026, 6, 2, 23)).due).toBe(false);
    expect(photoDue(daily, [at(2026, 6, 2, 8)], at(2026, 6, 3, 0, 5)).due).toBe(true);
  });

  it('does not apply when off, not started or completed', () => {
    expect(photoDue({ ...goal, reminderDays: 0 }, [], at(2026, 7, 1)).due).toBe(false);
    expect(photoDue({ status: 'available', startedAt: null, reminderDays: 7 }, [], at(2026, 7, 1)).due).toBe(false);
    expect(photoDue({ ...goal, status: 'completed' }, [], at(2026, 7, 1)).due).toBe(false);
    expect(photoDue({ status: 'locked', startedAt: null, reminderDays: 7 }, [], at(2026, 7, 1)).dueAt).toBeNull();
  });

  it('labels', () => {
    expect(reminderLabel(0)).toBe('Off');
    expect(reminderLabel(1)).toBe('Every day');
    expect(reminderLabel(7)).toBe('Every week');
    expect(reminderLabel(3)).toBe('Every 3 days');
  });
});
