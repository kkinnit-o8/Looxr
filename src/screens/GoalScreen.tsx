import { Link, useParams } from 'react-router';
import { GOALS, isGoalId } from '../config/goals';
import { currentDay, goalPhotoDue, photoDay, useAppData } from '../hooks/useGoals';
import { useNow } from '../hooks/useNow';
import { canComplete, nextStep, previousStep, stepsRelockedBy, type StateMap } from '../lib/goalLogic';
import { completeGoal, resetGoal, startGoal, undoCompletion } from '../lib/repo';
import { formatShortDate, relativeDays } from '../lib/dates';
import { reminderLabel } from '../lib/reminders';
import { ScreenHeader } from '../components/Layout';
import { BeforeAfterThumbs, cropAspect } from '../components/BeforeAfter';
import { DueBadge, StatusPill } from '../components/StatusPill';
import { TemplatePreview } from '../components/FaceGuides';
import { PhotoImg } from '../components/Photo';
import { CameraIcon, CheckIcon, CompareIcon, LockIcon, ResetIcon, UndoIcon } from '../components/Icons';
import { useDialog } from '../components/Dialog';
import { useToast } from '../components/Toast';
import { Loading, NotFound } from './Loading';

export function GoalScreen() {
  const { goalId } = useParams();
  const data = useAppData();
  const now = useNow();
  const dialog = useDialog();
  const toast = useToast();

  if (!isGoalId(goalId)) return <NotFound message="That goal doesn’t exist." />;
  if (!data) return <Loading />;

  const goal = data.byId[goalId];
  const day = currentDay(goal, now);
  const due = goalPhotoDue(goal, now);
  const photos = goal.photos;
  const stepIndex = goal.type === 'step' ? data.steps.findIndex((s) => s.id === goal.id) : -1;
  const prev = goal.type === 'step' ? previousStep(data.steps, goal.id) : undefined;
  const next = goal.type === 'step' ? nextStep(data.steps, goal.id) : undefined;
  const completeCheck = canComplete(goal, goal, photos.length);
  const states: StateMap = Object.fromEntries(data.goals.map((g) => [g.id, g]));
  const relocked = stepsRelockedBy(GOALS, states, goal.id).map((s) => data.byId[s.id]);
  const canTakePhoto = goal.status === 'in_progress' || goal.status === 'completed';
  const wide = cropAspect(goal) >= 1.5;

  const run = async (action: () => Promise<void>, success: string) => {
    try {
      await action();
      toast.show(success, 'success');
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Something went wrong.', 'error');
    }
  };

  const relockWarning =
    relocked.length > 0 ? (
      <p>
        {relocked.map((s) => s.name).join(' and ')} will be locked again and {relocked.length === 1 ? 'its' : 'their'} start
        date{relocked.length === 1 ? '' : 's'} cleared. Photos are kept.
      </p>
    ) : null;

  const onStart = () => run(() => startGoal(goal.id), `${goal.name} started. Take your Day 1 photo!`);

  const onComplete = async () => {
    const ok = await dialog.confirm({
      title: `Mark “${goal.name}” complete?`,
      message: next ? (
        <p>
          Nice work! This unlocks step {stepIndex + 2}: <strong>{next.name}</strong>.
        </p>
      ) : (
        <p>You can keep taking photos and undo this at any time.</p>
      ),
      confirmLabel: 'Mark complete',
    });
    if (ok) await run(() => completeGoal(goal.id), next ? `Completed! ${data.byId[next.id].name} is unlocked.` : 'Completed!');
  };

  const onUndo = async () => {
    const ok = await dialog.confirm({
      title: 'Undo completion?',
      message: (
        <>
          <p>{goal.name} goes back to in progress.</p>
          {relockWarning}
        </>
      ),
      confirmLabel: 'Undo completion',
      tone: relocked.length ? 'danger' : 'primary',
    });
    if (ok) await run(() => undoCompletion(goal.id), 'Completion undone');
  };

  const onReset = async () => {
    const choice = await dialog.choose({
      title: `Reset “${goal.name}”?`,
      message: (
        <>
          <p>This clears its status and start date so you can start over.</p>
          {relockWarning}
        </>
      ),
      actions: [
        { id: 'keep', label: photos.length ? 'Reset, keep photos' : 'Reset goal', tone: 'danger' },
        ...(photos.length
          ? [{ id: 'delete' as const, label: `Reset and delete ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}`, tone: 'danger' as const }]
          : []),
      ],
    });
    if (choice) await run(() => resetGoal(goal.id, { deletePhotos: choice === 'delete' }), `${goal.name} was reset`);
  };

  return (
    <div className="screen goal-screen">
      <ScreenHeader back="/" eyebrow={goal.type === 'step' ? `Step ${stepIndex + 1} of ${data.steps.length}` : 'Progress task'} title={goal.name} />

      <div className="goal-status-row">
        <StatusPill status={goal.status} />
        {due.due && <DueBadge daysOverdue={due.daysUntil !== null ? -due.daysUntil : undefined} />}
      </div>
      <p className="muted goal-summary">{goal.summary}</p>

      {goal.status === 'locked' && prev ? (
        <div className="card locked-card">
          <LockIcon size={28} />
          <div>
            <strong>Locked</strong>
            <p className="muted">
              Complete step {stepIndex}: <Link to={`/goal/${prev.id}`}>{prev.name}</Link> to unlock this step.
            </p>
          </div>
        </div>
      ) : (
        (photos.length > 0 || goal.status !== 'available') && (
          <div className="goal-hero">
            {photos.length >= 2 ? (
              <Link to={`/compare/${goal.id}`} className="hero-link" aria-label="Compare first and latest photos">
                <BeforeAfterThumbs goal={goal} />
              </Link>
            ) : (
              <BeforeAfterThumbs goal={goal} />
            )}
          </div>
        )
      )}

      {goal.status !== 'locked' && (
        <div className="goal-stats">
          <div className="stat">
            <strong>{day ?? '–'}</strong>
            <span>{goal.status === 'completed' ? (day === 1 ? 'day total' : 'days total') : 'day'}</span>
          </div>
          <div className="stat">
            <strong>{photos.length}</strong>
            <span>{photos.length === 1 ? 'photo' : 'photos'}</span>
          </div>
          <div className={`stat ${due.due ? 'stat-due' : ''}`}>
            <strong className="stat-small">
              {goal.status !== 'in_progress' || due.daysUntil === null
                ? '–'
                : due.due
                  ? 'Now'
                  : relativeDays(due.daysUntil).replace(/^in /, '')}
            </strong>
            <span>{goal.reminderDays > 0 ? 'next photo' : 'reminders off'}</span>
          </div>
        </div>
      )}

      {goal.status !== 'locked' && (
        <div className="goal-actions">
          {goal.status === 'available' && (
            <button type="button" className="btn btn-primary btn-block" onClick={onStart}>
              Start
            </button>
          )}
          {canTakePhoto && (
            <Link
              to={`/goal/${goal.id}/camera`}
              className={`btn btn-block ${goal.status === 'in_progress' ? 'btn-primary' : 'btn-secondary'}`}
            >
              <CameraIcon size={20} /> Take progress photo
            </Link>
          )}
          {goal.status === 'in_progress' && (
            <>
              <button type="button" className="btn btn-secondary btn-block" onClick={onComplete} disabled={!completeCheck.ok}>
                <CheckIcon size={20} /> Mark complete
              </button>
              {!completeCheck.ok && <p className="hint">{completeCheck.reason}</p>}
            </>
          )}
          {goal.status === 'completed' && (
            <p className="completed-note">
              <CheckIcon size={16} strokeWidth={3} /> Completed {goal.completedAt ? formatShortDate(goal.completedAt, now) : ''}
              {day ? ` · took ${day} ${day === 1 ? 'day' : 'days'}` : ''}
            </p>
          )}
          {photos.length >= 2 && (
            <Link to={`/compare/${goal.id}`} className="btn btn-ghost btn-block">
              <CompareIcon size={20} /> Compare photos
            </Link>
          )}
        </div>
      )}

      <section className="card tips-card" aria-labelledby="tips-title">
        <h2 id="tips-title" className="card-title">
          Tips
        </h2>
        <ul className="tips">
          {goal.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </section>

      <section className="card crop-card" aria-labelledby="crop-title">
        <TemplatePreview region={goal.crop.rect} label={goal.crop.label} />
        <div>
          <h2 id="crop-title" className="card-title">
            Photo area
          </h2>
          <p>
            Auto-cropped to <strong>{goal.crop.label.toLowerCase()}</strong>.
          </p>
          <p className="muted small">{goal.photoHint}.</p>
          <p className="muted small">
            Reminder: {reminderLabel(goal.reminderDays).toLowerCase()} · <Link to="/settings">change</Link>
          </p>
        </div>
      </section>

      <section aria-labelledby="timeline-title">
        <h2 id="timeline-title" className="section-title">
          Timeline <span className="muted">{photos.length ? 'newest first' : ''}</span>
        </h2>
        {photos.length === 0 ? (
          <p className="muted empty-timeline">
            {canTakePhoto ? 'No photos yet. Take your first one to start your timeline.' : 'Photos you take will show up here.'}
          </p>
        ) : (
          <ol className={`timeline ${wide ? 'timeline-wide' : ''}`}>
            {[...photos].reverse().map((photo) => {
              const n = photoDay(goal, photo);
              return (
                <li key={photo.id}>
                  <Link to={`/goal/${goal.id}/photo/${photo.id}`} className="timeline-item">
                    <PhotoImg photoId={photo.id} style={{ aspectRatio: String(cropAspect(goal)) }} alt={`Photo from ${formatShortDate(photo.takenAt, now)}`} />
                    <span className="timeline-caption">
                      <strong>{n ? `Day ${n}` : 'Before start'}</strong>
                      <span>{formatShortDate(photo.takenAt, now)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {(goal.status === 'completed' || goal.status === 'in_progress' || photos.length > 0) && (
        <section className="danger-zone">
          {goal.status === 'completed' && (
            <button type="button" className="btn btn-ghost btn-block" onClick={onUndo}>
              <UndoIcon size={20} /> Undo completion
            </button>
          )}
          {goal.status !== 'locked' && (goal.status !== 'available' || photos.length > 0) && (
            <button type="button" className="btn btn-ghost btn-danger-text btn-block" onClick={onReset}>
              <ResetIcon size={20} /> Reset this goal
            </button>
          )}
        </section>
      )}
    </div>
  );
}

