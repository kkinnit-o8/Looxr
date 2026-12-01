import type { ImgHTMLAttributes } from 'react';
import type { PhotoKind } from '../lib/db';
import { usePhotoUrl } from '../hooks/usePhotoUrl';
import { ImageIcon } from './Icons';

interface PhotoImgProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  photoId: string | undefined;
  kind?: PhotoKind;
}

/** A stored photo, loaded from IndexedDB. Shows a placeholder while loading. */
export function PhotoImg({ photoId, kind = 'thumb', className = '', alt = '', style, ...props }: PhotoImgProps) {
  const url = usePhotoUrl(photoId, kind);
  if (!url) return <div className={`photo-placeholder ${className}`} style={style} aria-hidden="true" />;
  return <img src={url} alt={alt} className={className} style={style} decoding="async" draggable={false} {...props} />;
}

export function EmptyPhoto({ label }: { label?: string }) {
  return (
    <div className="photo-empty">
      <ImageIcon size={28} />
      {label && <span>{label}</span>}
    </div>
  );
}
