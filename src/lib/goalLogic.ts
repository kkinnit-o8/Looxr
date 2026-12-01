/**
 * Goal status rules. Pure functions only: no IndexedDB, no React, no clock.
 * Every transition takes the current states and returns NEW states (inputs are never mutated).
 *
 * Rules:
 *  - Steps are done in `order`. A step is `locked` until the step before it is `completed`.
 *  - Steps: locked → available → in_progress (start) → completed (needs ≥ 1 photo).
 *    Completing a step unlocks the next one.
 *  - Progress tasks are never locked: available → in_progress → completed (optional).
 *  - Undoing a completion puts the goal back to in_progress. For a step, every later step
 *    is locked again (and its start date cleared, because it's no longer unlocked).
 *  - Resetting a goal puts it back to available with no dates. Later steps are re-locked.
 *  - Photos are never touched here. Deleting them is a separate, explicit choice.
 */

export type GoalType = 'step' | 'progress';
export type GoalStatus = 'locked' | 'available' | 'in_progress' | 'completed';

/** The parts of a goal definition the rules need. */
export interface GoalMeta {
  id: string;
  type: GoalType;
  order?: number;
}

export interface GoalState {
  id: string;
  status: GoalStatus;
  startedAt: number | null;
  completedAt: number | null;
}

/** States keyed by goal id. Values may carry extra fields (e.g. reminder settings); they're preserved. */
export type StateMap<S extends GoalState = GoalState> = Record<string, S>;

export class GoalTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoalTransitionError';
  }
}

/** Steps sorted by `order` (ties broken by id so the result is deterministic). */
export function orderedSteps<M extends GoalMeta>(defs: readonly M[]): M[] {
  return defs
    .filter((def) => def.type === 'step')
    .sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER) || a.id.localeCompare(b.id));
}

export function blankState(id: string): GoalState {
  return { id, status: 'locked', startedAt: null, completedAt: null };
}

/** Fresh states for a brand-new install: step 1 available, later steps locked, progress tasks available. */
export function createInitialStates(defs: readonly GoalMeta[]): StateMap {
  const states: StateMap = {};
  for (const def of defs) states[def.id] = blankState(def.id);
  return normalizeStates(defs, states);
}

/**
 * Enforce every invariant. Used after each transition and when loading from storage, so
 * stored data that's inconsistent (or a newly added goal) always ends up in a valid state.
 *  - Missing states are created.
 *  - in_progress needs a start date; completed needs a completion date.
 *  - Progress tasks are never locked.
 *  - A step is unlocked only if the previous step is completed; otherwise it's locked with no dates.
 */
export function normalizeStates<S extends GoalState>(defs: readonly GoalMeta[], states: StateMap<S>): StateMap<S> {
  const result: StateMap<S> = { ...states };

  const fix = (def: GoalMeta, unlocked: boolean): S => {
    const current = (states[def.id] ?? blankState(def.id)) as S;
    if (!unlocked) return { ...current, status: 'locked', startedAt: null, completedAt: null };

    switch (current.status) {
      case 'locked':
      case 'available':
        return { ...current, status: 'available', startedAt: null, completedAt: null };
      case 'in_progress':
        return current.startedAt === null
          ? { ...current, status: 'available', completedAt: null }
          : { ...current, completedAt: null };
      case 'completed':
        if (current.completedAt === null) {
          return current.startedAt === null
            ? { ...current, status: 'available' }
            : { ...current, status: 'in_progress' };
        }
        return current.startedAt === null ? { ...current, startedAt: current.completedAt } : current;
      default:
        return { ...current, status: 'available', startedAt: null, completedAt: null };
    }
  };

  for (const def of defs) {
    if (def.type === 'progress') result[def.id] = fix(def, true);
  }

  let previousCompleted = true;
  for (const step of orderedSteps(defs)) {
    const next = fix(step, previousCompleted);
    result[step.id] = next;
    previousCompleted = next.status === 'completed';
  }

  return result;
}

function findDef(defs: readonly GoalMeta[], id: string): GoalMeta {
  const def = defs.find((d) => d.id === id);
  if (!def) throw new GoalTransitionError(`Unknown goal "${id}".`);
  return def;
}

function stateOf<S extends GoalState>(states: StateMap<S>, id: string): S {
  const state = states[id];
  if (!state) throw new GoalTransitionError(`No state for goal "${id}".`);
  return state;
}

/** The step that has to be completed before `stepId` unlocks (undefined for the first step / progress tasks). */
export function previousStep<M extends GoalMeta>(defs: readonly M[], stepId: string): M | undefined {
  const steps = orderedSteps(defs);
  const index = steps.findIndex((s) => s.id === stepId);
  return index > 0 ? steps[index - 1] : undefined;
}

export function nextStep<M extends GoalMeta>(defs: readonly M[], stepId: string): M | undefined {
  const steps = orderedSteps(defs);
  const index = steps.findIndex((s) => s.id === stepId);
  return index >= 0 ? steps[index + 1] : undefined;
}

/** The step you're currently on: the first one that isn't completed (undefined when all are done). */
export function currentStepId(defs: readonly GoalMeta[], states: StateMap): string | undefined {
  return orderedSteps(defs).find((step) => states[step.id]?.status !== 'completed')?.id;
}

export interface Check {
  ok: boolean;
  reason?: string;
}

export function canStart(state: GoalState): Check {
  switch (state.status) {
    case 'available':
      return { ok: true };
    case 'locked':
      return { ok: false, reason: 'This step is locked until the previous step is completed.' };
    case 'in_progress':
      return { ok: false, reason: 'Already started.' };
    case 'completed':
      return { ok: false, reason: 'Already completed.' };
  }
}

/** Steps need at least one progress photo before they can be completed. */
export function requiresPhotoToComplete(def: GoalMeta): boolean {
  return def.type === 'step';
}

export function canComplete(def: GoalMeta, state: GoalState, photoCount: number): Check {
  if (state.status === 'completed') return { ok: false, reason: 'Already completed.' };
  if (state.status !== 'in_progress') return { ok: false, reason: 'Start this goal first.' };
  if (requiresPhotoToComplete(def) && photoCount < 1) {
    return { ok: false, reason: 'Take at least one progress photo first.' };
  }
  return { ok: true };
}

export function startGoal<S extends GoalState>(
  defs: readonly GoalMeta[],
  states: StateMap<S>,
  id: string,
  now: number,
): StateMap<S> {
  findDef(defs, id);
  const normalized = normalizeStates(defs, states);
  const state = stateOf(normalized, id);
  const check = canStart(state);
  if (!check.ok) throw new GoalTransitionError(check.reason ?? 'Cannot start.');
  return normalizeStates(defs, {
    ...normalized,
    [id]: { ...state, status: 'in_progress', startedAt: now, completedAt: null },
  });
}

export function completeGoal<S extends GoalState>(
  defs: readonly GoalMeta[],
  states: StateMap<S>,
  id: string,
  now: number,
  photoCount: number,
): StateMap<S> {
  const def = findDef(defs, id);
  const normalized = normalizeStates(defs, states);
  const state = stateOf(normalized, id);
  const check = canComplete(def, state, photoCount);
  if (!check.ok) throw new GoalTransitionError(check.reason ?? 'Cannot complete.');
  // normalizeStates unlocks the next step (locked → available).
  return normalizeStates(defs, { ...normalized, [id]: { ...state, status: 'completed', completedAt: now } });
}

export function undoCompletion<S extends GoalState>(
  defs: readonly GoalMeta[],
  states: StateMap<S>,
  id: string,
): StateMap<S> {
  findDef(defs, id);
  const normalized = normalizeStates(defs, states);
  const state = stateOf(normalized, id);
  if (state.status !== 'completed') throw new GoalTransitionError('This goal is not completed.');
  // normalizeStates re-locks every later step.
  return normalizeStates(defs, { ...normalized, [id]: { ...state, status: 'in_progress', completedAt: null } });
}

export function resetGoal<S extends GoalState>(defs: readonly GoalMeta[], states: StateMap<S>, id: string): StateMap<S> {
  findDef(defs, id);
  const normalized = normalizeStates(defs, states);
  const state = stateOf(normalized, id);
  if (state.status === 'locked') return normalized; // nothing to reset
  return normalizeStates(defs, {
    ...normalized,
    [id]: { ...state, status: 'available', startedAt: null, completedAt: null },
  });
}

/**
 * Later steps that would be locked again if `id` stopped being completed (by undo or reset).
 * Used to warn before the change. Only steps that are currently unlocked are listed.
 */
export function stepsRelockedBy<M extends GoalMeta>(defs: readonly M[], states: StateMap, id: string): M[] {
  const def = defs.find((d) => d.id === id);
  if (!def || def.type !== 'step' || states[id]?.status !== 'completed') return [];
  const steps = orderedSteps(defs);
  const index = steps.findIndex((s) => s.id === id);
  return steps.slice(index + 1).filter((step) => states[step.id] && states[step.id].status !== 'locked');
}

/** Ids whose state differs between two maps (for writing only what changed). */
export function changedIds(before: StateMap, after: StateMap): string[] {
  return Object.keys(after).filter((id) => {
    const a = before[id];
    const b = after[id];
    return !a || a.status !== b.status || a.startedAt !== b.startedAt || a.completedAt !== b.completedAt;
  });
}
