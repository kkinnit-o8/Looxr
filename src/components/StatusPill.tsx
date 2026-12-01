import type { GoalStatus } from '../lib/goalLogic';
import { CheckIcon, LockIcon } from './Icons';

const LABELS: Record<GoalStatus, string> = {
  locked: 'Locked',
  available: 'Not started',
  in_progress: 'In progress',
  completed: 'Completed',
};

export function StatusPill({ status }: { status: GoalStatus }) {
  return (
    <span className={`pill pill-${status}`}>
      {status === 'locked' && <LockIcon size={13} strokeWidth={2.4} />}
      {status === 'completed' && <CheckIcon size={13} strokeWidth={3} />}
      {LABELS[status]}
    </span>
  );
}

export function DueBadge({ daysOverdue }: { daysOverdue?: number }) {
  return (
    <span className="pill pill-due">
      <span className="dot" aria-hidden="true" />
      Photo due{daysOverdue && daysOverdue > 0 ? ` · ${daysOverdue}d late` : ''}
    </span>
  );
}
