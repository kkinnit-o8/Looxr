import { Link } from 'react-router';
import { type Goal, currentDay, goalPhotoDue, useAppData } from '../hooks/useGoals';
import { useNow } from '../hooks/useNow';
import { startGoal } from '../lib/repo';
import { BeforeAfterThumbs } from '../components/BeforeAfter';
import { DueBadge, StatusPill } from '../components/StatusPill';
import { CameraIcon, CheckIcon, ChevronRightIcon, LockIcon } from '../components/Icons';
import { useToast } from '../components/Toast';
import { Loading } from './Loading';

export function HomeScreen() {
  const data = useAppData();
  const now = useNow();
  if (!data) return <Loading />;

  const currentStep = data.steps.find((s) => s.status !== 'completed');
  const stepsDone = data.steps.filter((s) => s.status === 'completed').length;
  const totalPhotos = data.goals.reduce((n, g) => n + g.photos.length, 0);
  const due = data.goals.filter((g) => goalPhotoDue(g, now).due).length;

  return (
    <div className="screen home">
      <header className="home-header">
        <h1 className="brand">
          Looks<span>maxx</span>
        </h1>
        <p className="muted">One consistent photo at a time.</p>
      </header>

      <div className="stats-strip">
        <div className="stat">
          <strong>
            {stepsDone}/{data.steps.length}
          </strong>
          <span>steps done</span>
        </div>
        <div className="stat">
          <strong>{totalPhotos}</strong>
          <span>{totalPhotos === 1 ? 'photo' : 'photos'}</span>
        </div>
        <div className={`stat ${due > 0 ? 'stat-due' : ''}`}>
          <strong>{due}</strong>
          <span>{due === 1 ? 'photo due' : 'photos due'}</span>
        </div>
      </div>

      <section aria-labelledby="steps-title">
        <h2 id="steps-title" className="section-title">
          Steps <span className="muted">in order</span>
        </h2>
        <ol className="step-path">
          {data.steps.map((step, index) => (
            <StepNode
              key={step.id}
              goal={step}
              index={index}
              isCurrent={step.id === currentStep?.id}
              isLast={index === data.steps.length - 1}
              now={now}
            />
          ))}
        </ol>
      </section>

      <section aria-labelledby="progress-title">
        <h2 id="progress-title" className="section-title">
          Progress <span className="muted">start any time</span>
        </h2>
        <div className="progress-list">
          {data.progress.map((goal) => (
            <ProgressCard key={goal.id} goal={goal} now={now} />
          ))}
        </div>
      </section>
    </div>
  );
}

function StepNode({ goal, index, isCurrent, isLast, now }: { goal: Goal; index: number; isCurrent: boolean; isLast: boolean; now: number }) {
  const day = currentDay(goal, now);
  const due = goalPhotoDue(goal, now);
  const locked = goal.status === 'locked';
  return (
    <li className={`step ${goal.status} ${isCurrent ? 'current' : ''} ${isLast ? 'last' : ''}`}>
      <div className="step-rail" aria-hidden="true">
        <span className="step-node">
          {locked ? <LockIcon size={18} /> : goal.status === 'completed' ? <CheckIcon size={20} strokeWidth={3} /> : index + 1}
        </span>
      </div>
      <Link to={`/goal/${goal.id}`} className="card step-card" aria-label={`Step ${index + 1}: ${goal.name}`}>
        <div className="card-row">
          <div className="card-text">
            <p className="eyebrow">
              Step {index + 1}
              {isCurrent && goal.status !== 'locked' && <span className="current-tag">Current</span>}
            </p>
            <h3>{goal.name}</h3>
            <div className="card-meta">
              <StatusPill status={goal.status} />
              {due.due && <DueBadge />}
            </div>
          </div>
          <ChevronRightIcon className="chev" />
        </div>
        {locked ? (
          <p className="locked-hint">Complete step {index} to unlock</p>
        ) : (
          <>
            {(goal.photos.length > 0 || goal.status === 'in_progress') && <BeforeAfterThumbs goal={goal} />}
            <div className="card-foot">
              {day !== null && (
                <span className="day-counter">
                  {goal.status === 'completed' ? `Done in ${day} ${day === 1 ? 'day' : 'days'}` : `Day ${day}`}
                </span>
              )}
              {goal.status === 'available' && <span className="muted">Tap to start</span>}
              {(goal.status !== 'available' || goal.photos.length > 0) && (
                <span className="muted">
                  {goal.photos.length} {goal.photos.length === 1 ? 'photo' : 'photos'}
                </span>
              )}
            </div>
          </>
        )}
      </Link>
    </li>
  );
}

function ProgressCard({ goal, now }: { goal: Goal; now: number }) {
  const toast = useToast();
  const day = currentDay(goal, now);
  const due = goalPhotoDue(goal, now);

  const start = async () => {
    try {
      await startGoal(goal.id);
      toast.show(`${goal.name} started. Take your Day 1 photo!`, 'success');
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Could not start.', 'error');
    }
  };

  return (
    <article className={`card progress-card ${goal.status}`}>
      <Link to={`/goal/${goal.id}`} className="progress-card-link" aria-label={goal.name}>
        <div className="card-row">
          <div className="card-text">
            <h3>{goal.name}</h3>
            <p className="muted small">{goal.summary}</p>
          </div>
          {day !== null ? (
            <div className="big-day" aria-label={goal.status === 'completed' ? `Done in ${day} days` : `Day ${day}`}>
              <span>{goal.status === 'completed' ? 'Done' : 'Day'}</span>
              <strong>{day}</strong>
            </div>
          ) : (
            <ChevronRightIcon className="chev" />
          )}
        </div>
        {goal.status !== 'available' || goal.photos.length > 0 ? <BeforeAfterThumbs goal={goal} /> : null}
      </Link>
      <div className="card-foot">
        {goal.status === 'available' ? (
          <button type="button" className="btn btn-primary btn-block" onClick={start}>
            Start
          </button>
        ) : (
          <>
            <StatusPill status={goal.status} />
            {due.due && <DueBadge />}
            <span className="muted push">
              {goal.photos.length} {goal.photos.length === 1 ? 'photo' : 'photos'}
            </span>
            {goal.status === 'in_progress' && (
              <Link to={`/goal/${goal.id}/camera`} className="icon-btn icon-btn-accent" aria-label={`Take a ${goal.name} photo`}>
                <CameraIcon size={20} />
              </Link>
            )}
          </>
        )}
      </div>
    </article>
  );
}
