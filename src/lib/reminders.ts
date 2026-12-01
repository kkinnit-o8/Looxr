/**
 * "Photo due" reminders, computed on the device (no push server). Pure functions.
 *
 * A goal that's in progress with a reminder interval of N days is due for a photo when
 * N calendar days have passed since the last photo taken after it was started. If no
 * photo has been taken since it started, it's due straight away (you need a "Day 1" photo).
 */
import type { GoalStatus } from './goalLogic';
import { addCalendarDays, calendarDaysBetween } from './dates';

export const REMINDER_OPTIONS = [0, 1, 2, 3, 5, 7, 10, 14, 21, 30] as const;

export interface ReminderInput {
  status: GoalStatus;
  startedAt: number | null;
  /** Interval in days; 0 or less turns reminders off. */
  reminderDays: number;
}

export interface PhotoDue {
  due: boolean;
  /** Local midnight when the next photo is due (null when reminders don't apply). */
  dueAt: number | null;
  /** Calendar days until due (0 = today, negative = overdue by that many days). */
  daysUntil: number | null;
}

const NOT_APPLICABLE: PhotoDue = { due: false, dueAt: null, daysUntil: null };

/**
 * @param photoTimes timestamps of the goal's photos (any order)
 */
export function photoDue(goal: ReminderInput, photoTimes: readonly number[], now: number): PhotoDue {
  if (goal.status !== 'in_progress' || goal.startedAt === null || !(goal.reminderDays > 0)) return NOT_APPLICABLE;
  const startedAt = goal.startedAt;
  const sinceStart = photoTimes.filter((t) => t >= startedAt);
  if (sinceStart.length === 0) {
    return { due: true, dueAt: addCalendarDays(startedAt, 0), daysUntil: calendarDaysBetween(now, startedAt) };
  }
  const last = Math.max(...sinceStart);
  const dueAt = addCalendarDays(last, goal.reminderDays);
  return { due: now >= dueAt, dueAt, daysUntil: calendarDaysBetween(now, dueAt) };
}

export function reminderLabel(days: number): string {
  if (days <= 0) return 'Off';
  if (days === 1) return 'Every day';
  if (days === 7) return 'Every week';
  if (days === 14) return 'Every 2 weeks';
  return `Every ${days} days`;
}
