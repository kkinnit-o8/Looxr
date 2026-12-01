import { useEffect, useState } from 'react';
import type { PhotoKind } from '../lib/db';
import { getPhotoBlob } from '../lib/repo';
import { cachedPhotoUrl, loadPhotoUrl } from '../lib/photoUrls';

/** Object URL for a stored photo (cached; undefined while loading). */
export function usePhotoUrl(photoId: string | undefined, kind: PhotoKind): string | undefined {
  const [url, setUrl] = useState<string | undefined>(() => (photoId ? cachedPhotoUrl(photoId, kind) : undefined));

  useEffect(() => {
    if (!photoId) {
      setUrl(undefined);
      return;
    }
    const cached = cachedPhotoUrl(photoId, kind);
    if (cached) {
      setUrl(cached);
      return;
    }
    let cancelled = false;
    setUrl(undefined);
    loadPhotoUrl(photoId, kind, getPhotoBlob)
      .then((value) => !cancelled && setUrl(value))
      .catch(() => !cancelled && setUrl(undefined));
    return () => {
      cancelled = true;
    };
  }, [photoId, kind]);

  return url;
}
