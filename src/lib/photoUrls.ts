/**
 * Object-URL cache for stored photos. Photos never change once saved, so one URL per
 * (photo, kind) is created on first use and reused everywhere, which avoids flicker
 * and re-decoding. URLs are revoked when a photo is deleted.
 */
import type { PhotoKind } from './db';

const urls = new Map<string, string>();
const pending = new Map<string, Promise<string | undefined>>();

const key = (id: string, kind: PhotoKind) => `${id}:${kind}`;

export function cachedPhotoUrl(id: string, kind: PhotoKind): string | undefined {
  return urls.get(key(id, kind));
}

export function loadPhotoUrl(
  id: string,
  kind: PhotoKind,
  load: (id: string, kind: PhotoKind) => Promise<Blob | undefined>,
): Promise<string | undefined> {
  const k = key(id, kind);
  const existing = urls.get(k);
  if (existing) return Promise.resolve(existing);
  let promise = pending.get(k);
  if (!promise) {
    promise = load(id, kind)
      .then((blob) => {
        if (!blob) return undefined;
        const url = URL.createObjectURL(blob);
        urls.set(k, url);
        return url;
      })
      .finally(() => pending.delete(k));
    pending.set(k, promise);
  }
  return promise;
}

export function forgetPhotoUrls(ids: readonly string[]): void {
  for (const id of ids) {
    for (const kind of ['full', 'crop', 'thumb'] as const) {
      const k = key(id, kind);
      const url = urls.get(k);
      if (url) URL.revokeObjectURL(url);
      urls.delete(k);
    }
  }
}

export function forgetAllPhotoUrls(): void {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
}
