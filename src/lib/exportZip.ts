/**
 * Export every photo (cropped + full) and the goal data as a .zip, built on the device with JSZip.
 */
import { GOALS } from '../config/goals';
import { CROP_REGIONS } from '../config/cropRegions';
import { db, toBlob } from './db';
import { dayNumber, isoDate, isoTimeCompact } from './dates';

export interface ExportResult {
  zip: Blob;
  fileName: string;
  photoCount: number;
  /** Cropped photos as individual files, for sharing where .zip files can't be shared. */
  images: File[];
}

const slug = (index: number, id: string) => `${String(index + 1).padStart(2, '0')}-${id}`;

export async function buildExport(onProgress?: (done: number, total: number) => void): Promise<ExportResult> {
  // Loaded on demand: only needed when exporting (it's still precached for offline use).
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const [goals, photos] = await Promise.all([db.goals.toArray(), db.photos.orderBy('takenAt').toArray()]);
  const images: File[] = [];
  const total = photos.length;
  let done = 0;

  const orderedGoals = [...GOALS].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'step' ? -1 : 1;
    return (a.order ?? 0) - (b.order ?? 0);
  });

  for (const [index, def] of orderedGoals.entries()) {
    const state = goals.find((g) => g.id === def.id);
    const folder = zip.folder(slug(index, def.id))!;
    for (const photo of photos.filter((p) => p.goalId === def.id)) {
      const files = await db.photoFiles.get(photo.id);
      done += 1;
      onProgress?.(done, total);
      if (!files) continue;
      const day = dayNumber(state?.startedAt ?? null, photo.takenAt);
      const base = `${isoDate(photo.takenAt)}_${isoTimeCompact(photo.takenAt)}${day ? `_day-${String(day).padStart(3, '0')}` : ''}`;
      const crop = toBlob(files.crop);
      // JPEGs are already compressed: store them as-is.
      folder.file(`${base}.jpg`, crop, { compression: 'STORE' });
      folder.file(`full/${base}_full.jpg`, toBlob(files.full), { compression: 'STORE' });
      images.push(new File([crop], `${def.id}_${base}.jpg`, { type: 'image/jpeg', lastModified: photo.takenAt }));
    }
  }

  const data = {
    app: 'Looksmaxx',
    exportedAt: new Date().toISOString(),
    goals: orderedGoals.map((def) => {
      const state = goals.find((g) => g.id === def.id);
      return {
        id: def.id,
        name: def.name,
        type: def.type,
        order: def.order ?? null,
        status: state?.status ?? null,
        startedAt: state?.startedAt ? new Date(state.startedAt).toISOString() : null,
        completedAt: state?.completedAt ? new Date(state.completedAt).toISOString() : null,
        reminderDays: state?.reminderDays ?? null,
        cropRegion: CROP_REGIONS[def.cropRegion],
      };
    }),
    photos: photos.map((p) => ({ ...p, takenAt: new Date(p.takenAt).toISOString() })),
  };
  zip.file('looksmaxx-data.json', JSON.stringify(data, null, 2));

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' });
  return { zip: blob, fileName: `looksmaxx-export-${isoDate(Date.now())}.zip`, photoCount: total, images };
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function canShareFiles(files: File[]): boolean {
  try {
    return typeof navigator.canShare === 'function' && navigator.canShare({ files });
  } catch {
    return false;
  }
}
