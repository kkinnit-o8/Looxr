/**
 * App actions: every write to storage goes through here. Status changes are computed by the
 * pure rules in goalLogic.ts and written in a single IndexedDB transaction.
 */
import { GOALS, GOALS_BY_ID, type GoalId } from '../config/goals';
import { db, toBlob, toBytes, type GoalRecord, type PhotoFileRecord, type PhotoKind, type PhotoRecord } from './db';
import {
  type StateMap,
  blankState,
  changedIds,
  completeGoal as completeRule,
  normalizeStates,
  resetGoal as resetRule,
  startGoal as startRule,
  undoCompletion as undoRule,
} from './goalLogic';
import { forgetPhotoUrls, forgetAllPhotoUrls } from './photoUrls';

function blankRecord(id: GoalId): GoalRecord {
  return { ...blankState(id), id, reminderDays: GOALS_BY_ID[id].defaultReminderDays };
}

async function readStates(): Promise<StateMap<GoalRecord>> {
  const records = await db.goals.toArray();
  const states: StateMap<GoalRecord> = {};
  for (const goal of GOALS) states[goal.id] = blankRecord(goal.id);
  for (const record of records) if (record.id in GOALS_BY_ID) states[record.id] = { ...states[record.id], ...record };
  return states;
}

async function writeChanged(before: StateMap<GoalRecord>, after: StateMap<GoalRecord>, force = false): Promise<void> {
  const ids = force ? Object.keys(after) : changedIds(before, after);
  if (ids.length) await db.goals.bulkPut(ids.map((id) => after[id]));
}

type Rule = (states: StateMap<GoalRecord>, now: number) => Promise<StateMap<GoalRecord>> | StateMap<GoalRecord>;

async function transition(rule: Rule): Promise<void> {
  await db.transaction('rw', db.goals, db.photos, async () => {
    const before = await readStates();
    const after = await rule(before, Date.now());
    await writeChanged(before, after);
  });
}

/** Create missing goal records and repair any inconsistent stored state. Safe to run on every launch. */
export async function initDatabase(): Promise<void> {
  await db.open();
  await db.transaction('rw', db.goals, async () => {
    const stored = await db.goals.toArray();
    const before = await readStates();
    const after = normalizeStates(GOALS, before);
    await writeChanged(before, after, stored.length !== GOALS.length);
  });
}

export async function photoCount(goalId: GoalId): Promise<number> {
  return db.photos.where('goalId').equals(goalId).count();
}

export function startGoal(id: GoalId): Promise<void> {
  return transition((states, now) => startRule(GOALS, states, id, now));
}

export function completeGoal(id: GoalId): Promise<void> {
  return transition(async (states, now) => completeRule(GOALS, states, id, now, await photoCount(id)));
}

export function undoCompletion(id: GoalId): Promise<void> {
  return transition((states) => undoRule(GOALS, states, id));
}

/** Reset a goal's status and dates. Photos are kept unless `deletePhotos` is set. */
export async function resetGoal(id: GoalId, options: { deletePhotos: boolean }): Promise<void> {
  let deletedIds: string[] = [];
  await db.transaction('rw', db.goals, db.photos, db.photoFiles, async () => {
    const before = await readStates();
    await writeChanged(before, resetRule(GOALS, before, id));
    if (options.deletePhotos) {
      deletedIds = (await db.photos.where('goalId').equals(id).primaryKeys()) as string[];
      await db.photos.bulkDelete(deletedIds);
      await db.photoFiles.bulkDelete(deletedIds);
    }
  });
  forgetPhotoUrls(deletedIds);
}

export async function setReminderDays(id: GoalId, days: number): Promise<void> {
  await db.goals.update(id, { reminderDays: Math.max(0, Math.round(days)) });
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface NewPhoto {
  full: Blob;
  crop: Blob;
  thumb: Blob;
  meta: Omit<PhotoRecord, 'id' | 'goalId' | 'takenAt'>;
}

export async function addPhoto(goalId: GoalId, photo: NewPhoto, takenAt = Date.now()): Promise<PhotoRecord> {
  const record: PhotoRecord = { ...photo.meta, id: newId(), goalId, takenAt };
  const save = async (files: PhotoFileRecord) =>
    db.transaction('rw', db.photos, db.photoFiles, async () => {
      await db.photoFiles.put(files);
      await db.photos.put(record);
    });

  try {
    await save({ id: record.id, full: photo.full, crop: photo.crop, thumb: photo.thumb });
  } catch (error) {
    // Blob storage refused (DataCloneError in some private modes): store the bytes instead.
    if (!(error instanceof Error) || !/clone|blob|serializ|DataError|UnknownError/i.test(`${error.name} ${error.message}`)) throw error;
    await save({
      id: record.id,
      full: await toBytes(photo.full),
      crop: await toBytes(photo.crop),
      thumb: await toBytes(photo.thumb),
    });
  }
  return record;
}

export async function deletePhoto(id: string): Promise<void> {
  await db.transaction('rw', db.photos, db.photoFiles, async () => {
    await db.photos.delete(id);
    await db.photoFiles.delete(id);
  });
  forgetPhotoUrls([id]);
}

export async function getPhotoBlob(id: string, kind: PhotoKind): Promise<Blob | undefined> {
  const files = await db.photoFiles.get(id);
  return files ? toBlob(files[kind]) : undefined;
}

/** Delete every goal state, photo and setting, then start fresh. */
export async function resetEverything(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
  });
  forgetAllPhotoUrls();
  await initDatabase();
}

/** Ask the browser not to evict our data under storage pressure. */
export async function requestPersistentStorage(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persist) return null;
    if (await navigator.storage.persisted?.()) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function isStoragePersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  } catch {
    return null;
  }
}
