import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { isGoalId } from '../config/goals';
import { photoDay, useAppData } from '../hooks/useGoals';
import { formatDateTime } from '../lib/dates';
import { deletePhoto } from '../lib/repo';
import { ScreenHeader, useBack } from '../components/Layout';
import { PhotoImg } from '../components/Photo';
import { cropAspect } from '../components/BeforeAfter';
import { BackIcon, ChevronRightIcon, CompareIcon, TrashIcon } from '../components/Icons';
import { useDialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { Loading, NotFound } from './Loading';

export function PhotoScreen() {
  const { goalId, photoId } = useParams();
  const data = useAppData();
  const goBack = useBack(isGoalId(goalId) ? `/goal/${goalId}` : '/');
  const dialog = useDialog();
  const toast = useToast();
  const [showFull, setShowFull] = useState(false);

  if (!isGoalId(goalId)) return <NotFound />;
  if (!data) return <Loading />;
  const goal = data.byId[goalId];
  const index = goal.photos.findIndex((p) => p.id === photoId);
  if (index < 0) return <NotFound message="This photo was deleted." />;

  const photo = goal.photos[index];
  const day = photoDay(goal, photo);
  const older = goal.photos[index - 1];
  const newer = goal.photos[index + 1];

  const onDelete = async () => {
    const ok = await dialog.confirm({
      title: 'Delete this photo?',
      message: <p>It will be removed from this device. This can’t be undone.</p>,
      confirmLabel: 'Delete photo',
      tone: 'danger',
    });
    if (!ok) return;
    goBack(); // leave first, so this screen never renders a deleted photo
    await deletePhoto(photo.id);
    toast.show('Photo deleted');
  };

  return (
    <div className="screen photo-screen">
      <ScreenHeader back={`/goal/${goal.id}`} eyebrow={goal.name} title={day ? `Day ${day}` : 'Photo'} />
      <p className="muted photo-meta">
        {formatDateTime(photo.takenAt)} · photo {index + 1} of {goal.photos.length}
      </p>

      <div className="segmented" role="tablist" aria-label="Photo">
        <button type="button" role="tab" aria-selected={!showFull} className={!showFull ? 'active' : ''} onClick={() => setShowFull(false)}>
          {goal.crop.label}
        </button>
        <button type="button" role="tab" aria-selected={showFull} className={showFull ? 'active' : ''} onClick={() => setShowFull(true)}>
          Full photo
        </button>
      </div>

      <div className="photo-view" style={{ aspectRatio: showFull ? `${photo.width} / ${photo.height}` : String(cropAspect(goal)) }}>
        <PhotoImg photoId={photo.id} kind={showFull ? 'full' : 'crop'} alt={`${goal.name}, ${day ? `day ${day}` : 'photo'}`} />
      </div>

      <div className="photo-nav">
        {older ? (
          <Link to={`/goal/${goal.id}/photo/${older.id}`} replace className="btn btn-secondary">
            <BackIcon size={18} /> Older
          </Link>
        ) : (
          <span />
        )}
        {newer ? (
          <Link to={`/goal/${goal.id}/photo/${newer.id}`} replace className="btn btn-secondary">
            Newer <ChevronRightIcon size={18} />
          </Link>
        ) : (
          <span />
        )}
      </div>

      <div className="goal-actions">
        {goal.photos.length >= 2 && (
          <Link to={`/compare/${goal.id}`} className="btn btn-ghost btn-block">
            <CompareIcon size={20} /> Compare
          </Link>
        )}
        <button type="button" className="btn btn-ghost btn-danger-text btn-block" onClick={onDelete}>
          <TrashIcon size={20} /> Delete photo
        </button>
      </div>
    </div>
  );
}
