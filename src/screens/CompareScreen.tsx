import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { isGoalId } from '../config/goals';
import { type Goal, photoDay, useAppData } from '../hooks/useGoals';
import { calendarDaysBetween, formatShortDate } from '../lib/dates';
import type { PhotoRecord } from '../lib/db';
import { ScreenHeader } from '../components/Layout';
import { CompareSlider } from '../components/CompareSlider';
import { cropAspect } from '../components/BeforeAfter';
import { PhotoImg } from '../components/Photo';
import { CompareIcon } from '../components/Icons';
import { Loading } from './Loading';

export function CompareScreen() {
  const { goalId } = useParams();
  const navigate = useNavigate();
  const data = useAppData();
  if (!data) return <Loading />;

  const withPhotos = data.goals.filter((g) => g.photos.length > 0);
  const selected: Goal | undefined = isGoalId(goalId)
    ? data.byId[goalId]
    : (data.goals.find((g) => g.photos.length >= 2) ?? withPhotos[0]);

  return (
    <div className="screen compare-screen">
      <ScreenHeader title="Compare" eyebrow="Before & after" />

      {withPhotos.length === 0 ? (
        <div className="empty-state card">
          <CompareIcon size={36} />
          <h2>No photos yet</h2>
          <p className="muted">Start a goal and take progress photos. You can compare any two of them here.</p>
          <Link to="/" className="btn btn-primary">
            Go to goals
          </Link>
        </div>
      ) : (
        <>
          <div className="chips" role="tablist" aria-label="Goal">
            {data.goals.map((g) => (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={g.id === selected?.id}
                className={`chip ${g.id === selected?.id ? 'active' : ''} ${g.photos.length < 2 ? 'dim' : ''}`}
                onClick={() => navigate(`/compare/${g.id}`, { replace: true })}
              >
                {g.name}
                <span className="chip-count">{g.photos.length}</span>
              </button>
            ))}
          </div>
          {selected && <GoalCompare key={selected.id} goal={selected} />}
        </>
      )}
    </div>
  );
}

function label(goal: Goal, photo: PhotoRecord): string {
  const day = photoDay(goal, photo);
  return day ? `Day ${day}` : formatShortDate(photo.takenAt);
}

function GoalCompare({ goal }: { goal: Goal }) {
  const photos = goal.photos;
  const [beforeId, setBeforeId] = useState(photos[0]?.id);
  const [afterId, setAfterId] = useState(photos.at(-1)?.id);
  const [mode, setMode] = useState<'slider' | 'side'>('slider');

  if (photos.length < 2) {
    return (
      <div className="empty-state card">
        <h2>Need two photos</h2>
        <p className="muted">
          {photos.length === 1 ? 'You have one photo of this goal. Take another to compare.' : 'No photos of this goal yet.'}
        </p>
        <Link to={`/goal/${goal.id}`} className="btn btn-secondary">
          Open {goal.name}
        </Link>
      </div>
    );
  }

  const before = photos.find((p) => p.id === beforeId) ?? photos[0];
  const after = photos.find((p) => p.id === afterId) ?? photos[photos.length - 1];
  const gap = calendarDaysBetween(before.takenAt, after.takenAt);
  const aspect = cropAspect(goal);

  return (
    <div className="goal-compare">
      <div className="segmented" role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={mode === 'slider'} className={mode === 'slider' ? 'active' : ''} onClick={() => setMode('slider')}>
          Slider
        </button>
        <button type="button" role="tab" aria-selected={mode === 'side'} className={mode === 'side' ? 'active' : ''} onClick={() => setMode('side')}>
          Side by side
        </button>
      </div>

      {mode === 'slider' ? (
        <CompareSlider beforeId={before.id} afterId={after.id} beforeLabel={label(goal, before)} afterLabel={label(goal, after)} aspect={aspect} />
      ) : (
        <div className={`side-by-side ${aspect >= 1.5 ? 'stacked' : ''}`}>
          {[before, after].map((p, i) => (
            <figure key={`${p.id}-${i}`} style={{ aspectRatio: String(aspect) }}>
              <PhotoImg photoId={p.id} kind="crop" alt={label(goal, p)} />
              <figcaption className={i === 1 ? 'latest' : ''}>
                {i === 0 ? 'Before' : 'After'} · {label(goal, p)}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <p className="compare-summary">
        <strong>{label(goal, before)}</strong> → <strong>{label(goal, after)}</strong>
        <span className="muted">
          {' '}
          · {Math.abs(gap)} {Math.abs(gap) === 1 ? 'day' : 'days'} apart
        </span>
      </p>

      <PhotoPicker title="Before" goal={goal} selectedId={before.id} onSelect={setBeforeId} />
      <PhotoPicker title="After" goal={goal} selectedId={after.id} onSelect={setAfterId} />
    </div>
  );
}

function PhotoPicker({ title, goal, selectedId, onSelect }: { title: string; goal: Goal; selectedId: string; onSelect: (id: string) => void }) {
  const aspect = cropAspect(goal);
  return (
    <section className="picker" aria-label={`${title} photo`}>
      <h2 className="picker-title">{title}</h2>
      <div className="picker-strip">
        {goal.photos.map((photo) => (
          <button
            key={photo.id}
            type="button"
            className={`picker-item ${photo.id === selectedId ? 'active' : ''}`}
            aria-pressed={photo.id === selectedId}
            onClick={() => onSelect(photo.id)}
            style={{ width: aspect >= 1.5 ? 150 : 84 }}
          >
            <PhotoImg photoId={photo.id} style={{ aspectRatio: String(aspect) }} alt="" />
            <span>{label(goal, photo)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
