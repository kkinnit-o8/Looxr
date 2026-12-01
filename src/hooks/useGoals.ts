import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { GOALS, type GoalDefinition, type GoalId } from '../config/goals';
import { CROP_REGIONS, type CropRegion } from '../config/cropRegions';
import { db, type GoalRecord, type PhotoRecord } from '../lib/db';
import { blankState } from '../lib/goalLogic';
import { photoDue, type PhotoDue } from '../lib/reminders';
import { dayNumber } from '../lib/dates';

/** A goal as the UI sees it: definition + stored state + photos (oldest first). */
export interface Goal extends Omit<GoalDefinition, 'cropRegion'> {
  status: GoalRecord['status'];
  startedAt: number | null;
  completedAt: number | null;
  reminderDays: number;
  crop: CropRegion;
  photos: PhotoRecord[];
}

export interface AppData {
  goals: Goal[];
  byId: Record<GoalId, Goal>;
  steps: Goal[];
  progress: Goal[];
}

export function useAppData(): AppData | undefined {
  const records = useLiveQuery(() => db.goals.toArray(), []);
  const photos = useLiveQuery(() => db.photos.orderBy('takenAt').toArray(), []);

  return useMemo(() => {
    if (!records || !photos) return undefined;
    const goals: Goal[] = GOALS.map((def) => {
      const record = records.find((r) => r.id === def.id) ?? { ...blankState(def.id), reminderDays: def.defaultReminderDays };
      const { cropRegion, ...rest } = def;
      return {
        ...rest,
        status: record.status,
        startedAt: record.startedAt,
        completedAt: record.completedAt,
        reminderDays: record.reminderDays,
        crop: CROP_REGIONS[cropRegion],
        photos: photos.filter((p) => p.goalId === def.id),
      };
    });
    const byId = Object.fromEntries(goals.map((g) => [g.id, g])) as Record<GoalId, Goal>;
    return {
      goals,
      byId,
      steps: goals.filter((g) => g.type === 'step').sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
      progress: goals.filter((g) => g.type === 'progress'),
    };
  }, [records, photos]);
}

export function goalPhotoDue(goal: Goal, now: number): PhotoDue {
  return photoDue(goal, goal.photos.map((p) => p.takenAt), now);
}

export function currentDay(goal: Goal, now: number): number | null {
  if (goal.status === 'completed') return dayNumber(goal.startedAt, goal.completedAt ?? now);
  if (goal.status !== 'in_progress') return null;
  return dayNumber(goal.startedAt, now);
}

export function photoDay(goal: Goal, photo: PhotoRecord): number | null {
  return dayNumber(goal.startedAt, photo.takenAt);
}
