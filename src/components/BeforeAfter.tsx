import type { Goal } from '../hooks/useGoals';
import { photoDay } from '../hooks/useGoals';
import { formatShortDate } from '../lib/dates';
import { TEMPLATE_ASPECT } from '../config/template';
import { EmptyPhoto, PhotoImg } from './Photo';

/** Aspect ratio (width / height) of a goal's cropped photos. */
export function cropAspect(goal: Goal): number {
  return (goal.crop.rect.width / goal.crop.rect.height) * TEMPLATE_ASPECT;
}

function caption(goal: Goal, index: number): string {
  const photo = goal.photos[index];
  const day = photoDay(goal, photo);
  return day ? `Day ${day}` : formatShortDate(photo.takenAt);
}

/**
 * First vs latest photo. Tall crops (face, mouth, hair) sit side by side; wide crops
 * (brows, eyes) are stacked so they stay big. Falls back to one photo or a placeholder.
 */
export function BeforeAfterThumbs({ goal }: { goal: Goal }) {
  const count = goal.photos.length;
  const aspect = cropAspect(goal);
  const wide = aspect >= 1.5;
  const figureStyle = { aspectRatio: String(aspect) };

  if (count === 0) {
    return (
      <div className="ba-thumbs ba-empty" style={{ aspectRatio: String(Math.min(Math.max(aspect, 1.6), 3)) }}>
        <EmptyPhoto label={goal.status === 'in_progress' ? 'Take your first photo' : 'No photos yet'} />
      </div>
    );
  }

  const first = goal.photos[0];
  const latest = goal.photos[count - 1];

  return (
    <div className={`ba-thumbs ${count === 1 ? 'ba-single' : wide ? 'ba-stack' : 'ba-pair'} ${wide ? 'wide' : 'tall'}`}>
      <figure style={figureStyle}>
        <PhotoImg photoId={first.id} alt={`${goal.name}: first photo`} />
        <figcaption>{count === 1 ? caption(goal, 0) : `First · ${caption(goal, 0)}`}</figcaption>
      </figure>
      {count > 1 && (
        <figure style={figureStyle}>
          <PhotoImg photoId={latest.id} alt={`${goal.name}: latest photo`} />
          <figcaption className="latest">Latest · {caption(goal, count - 1)}</figcaption>
        </figure>
      )}
    </div>
  );
}
