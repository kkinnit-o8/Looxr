/**
 * On-device storage (IndexedDB via Dexie). Nothing ever leaves the device.
 *
 * - `goals`: per-goal state (status, dates, reminder interval). Names, tips and crop regions
 *   come from config/goals.ts, so they can be improved in an update without migrations.
 * - `photos`: photo metadata only (small, so lists and counts stay fast).
 * - `photoFiles`: the images themselves as JPEG Blobs (full photo, crop, thumbnail), keyed by photo id.
 * - `meta`: misc key/value settings.
 */
import Dexie, { type Table } from 'dexie';
import type { GoalId } from '../config/goals';
import type { CropRegionId } from '../config/cropRegions';
import type { GoalState } from './goalLogic';
import type { Rect, Size } from './crop';

export interface GoalRecord extends GoalState {
  id: GoalId;
  /** Photo reminder interval in days (0 = off). */
  reminderDays: number;
}

export interface PhotoRecord {
  id: string;
  goalId: GoalId;
  takenAt: number;
  /** Full photo size (mirrored camera frame). */
  width: number;
  height: number;
  cropWidth: number;
  cropHeight: number;
  /** How the crop was made, kept so photos could be re-cropped later if regions change. */
  regionId: CropRegionId;
  cropRect: Rect;
  viewport: Size;
  template: Rect;
  mirrored: boolean;
}

/**
 * Images are stored as Blobs. A few engines (e.g. some private-browsing modes) refuse to
 * store Blobs in IndexedDB; for those we fall back to the raw bytes.
 */
export type StoredImage = Blob | { bytes: ArrayBuffer; type: string };

export interface PhotoFileRecord {
  id: string;
  full: StoredImage;
  crop: StoredImage;
  thumb: StoredImage;
}

export type PhotoKind = 'full' | 'crop' | 'thumb';

export interface MetaRecord {
  key: string;
  value: unknown;
}

class LooksmaxxDB extends Dexie {
  goals!: Table<GoalRecord, GoalId>;
  photos!: Table<PhotoRecord, string>;
  photoFiles!: Table<PhotoFileRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor() {
    super('looksmaxx');
    this.version(1).stores({
      goals: 'id',
      photos: 'id, goalId, takenAt, [goalId+takenAt]',
      photoFiles: 'id',
      meta: 'key',
    });
  }
}

export const db = new LooksmaxxDB();

export function toBlob(image: StoredImage): Blob {
  return image instanceof Blob ? image : new Blob([image.bytes], { type: image.type });
}

export async function toBytes(blob: Blob): Promise<StoredImage> {
  return { bytes: await blob.arrayBuffer(), type: blob.type || 'image/jpeg' };
}
