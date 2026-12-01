import { describe, expect, it } from 'vitest';
import { GOALS } from '../config/goals';
import {
  type GoalMeta,
  type GoalState,
  type StateMap,
  GoalTransitionError,
  canComplete,
  canStart,
  changedIds,
  completeGoal,
  createInitialStates,
  currentStepId,
  nextStep,
  normalizeStates,
  orderedSteps,
  previousStep,
  resetGoal,
  startGoal,
  stepsRelockedBy,
  undoCompletion,
} from './goalLogic';

const T0 = Date.UTC(2026, 0, 1, 9);
const T1 = T0 + 1000;
const T2 = T0 + 2000;
const T3 = T0 + 3000;

// The real app config: 3 steps + 3 progress tasks.
const defs: GoalMeta[] = GOALS;
const STEP1 = 'clear-skin';
const STEP2 = 'tan-contour';
const STEP3 = 'white-teeth';
const PROGRESS = ['grow-brows', 'grow-lashes', 'grow-hair'];

const statusOf = (states: StateMap, ids: string[]) => ids.map((id) => states[id].status);

/** Start and complete steps in order up to and including `upTo`. */
function completeStepsThrough(upTo: string, states = createInitialStates(defs)): StateMap {
  let s = states;
  for (const step of orderedSteps(defs)) {
    s = startGoal(defs, s, step.id, T1);
    s = completeGoal(defs, s, step.id, T2, 1);
    if (step.id === upTo) break;
  }
  return s;
}

describe('ordering', () => {
  it('sorts steps by order, regardless of definition order', () => {
    const shuffled: GoalMeta[] = [
      { id: 'c', type: 'step', order: 3 },
      { id: 'p', type: 'progress' },
      { id: 'a', type: 'step', order: 1 },
      { id: 'b', type: 'step', order: 2 },
    ];
    expect(orderedSteps(shuffled).map((s) => s.id)).toEqual(['a', 'b', 'c']);
    const states = createInitialStates(shuffled);
    expect(statusOf(states, ['a', 'b', 'c', 'p'])).toEqual(['available', 'locked', 'locked', 'available']);
  });

  it('uses the configured step order: clear skin → tan with contour → white teeth', () => {
    expect(orderedSteps(defs).map((s) => s.id)).toEqual([STEP1, STEP2, STEP3]);
    expect(previousStep(defs, STEP2)?.id).toBe(STEP1);
    expect(previousStep(defs, STEP1)).toBeUndefined();
    expect(nextStep(defs, STEP2)?.id).toBe(STEP3);
    expect(nextStep(defs, STEP3)).toBeUndefined();
  });

  it('only allows the first step at the start', () => {
    const states = createInitialStates(defs);
    expect(statusOf(states, [STEP1, STEP2, STEP3])).toEqual(['available', 'locked', 'locked']);
    expect(currentStepId(defs, states)).toBe(STEP1);
  });

  it('cannot start a locked step', () => {
    const states = createInitialStates(defs);
    expect(canStart(states[STEP2]).ok).toBe(false);
    expect(() => startGoal(defs, states, STEP2, T1)).toThrow(GoalTransitionError);
    expect(() => startGoal(defs, states, STEP3, T1)).toThrow(/locked/);
  });

  it('starting step 1 does not unlock step 2', () => {
    const states = startGoal(defs, createInitialStates(defs), STEP1, T1);
    expect(states[STEP1]).toMatchObject({ status: 'in_progress', startedAt: T1, completedAt: null });
    expect(states[STEP2].status).toBe('locked');
  });
});

describe('completing and unlocking', () => {
  it('requires the step to be started', () => {
    const states = createInitialStates(defs);
    expect(canComplete(defs[0], states[STEP1], 3).ok).toBe(false);
    expect(() => completeGoal(defs, states, STEP1, T2, 3)).toThrow(/Start/);
  });

  it('requires at least one photo to complete a step', () => {
    const states = startGoal(defs, createInitialStates(defs), STEP1, T1);
    expect(canComplete(defs[0], states[STEP1], 0)).toEqual({ ok: false, reason: expect.stringMatching(/photo/) });
    expect(() => completeGoal(defs, states, STEP1, T2, 0)).toThrow(/photo/);
    expect(completeGoal(defs, states, STEP1, T2, 1)[STEP1].status).toBe('completed');
  });

  it('completing a step unlocks only the next step', () => {
    let states = startGoal(defs, createInitialStates(defs), STEP1, T1);
    states = completeGoal(defs, states, STEP1, T2, 1);
    expect(states[STEP1]).toMatchObject({ status: 'completed', startedAt: T1, completedAt: T2 });
    expect(statusOf(states, [STEP2, STEP3])).toEqual(['available', 'locked']);
    expect(currentStepId(defs, states)).toBe(STEP2);
  });

  it('walks through all steps in order', () => {
    const states = completeStepsThrough(STEP3);
    expect(statusOf(states, [STEP1, STEP2, STEP3])).toEqual(['completed', 'completed', 'completed']);
    expect(currentStepId(defs, states)).toBeUndefined();
  });

  it('cannot complete twice or start a completed goal', () => {
    const states = completeStepsThrough(STEP1);
    expect(() => completeGoal(defs, states, STEP1, T3, 1)).toThrow(/Already completed/);
    expect(() => startGoal(defs, states, STEP1, T3)).toThrow(/Already completed/);
  });

  it('does not mutate its input', () => {
    const initial = createInitialStates(defs);
    const snapshot = structuredClone(initial);
    startGoal(defs, initial, STEP1, T1);
    expect(initial).toEqual(snapshot);
  });

  it('rejects unknown goals', () => {
    expect(() => startGoal(defs, createInitialStates(defs), 'nope', T1)).toThrow(/Unknown goal/);
  });
});

describe('undo completion', () => {
  it('puts the step back in progress and keeps its start date', () => {
    const states = undoCompletion(defs, completeStepsThrough(STEP1), STEP1);
    expect(states[STEP1]).toMatchObject({ status: 'in_progress', startedAt: T1, completedAt: null });
  });

  it('re-locks every later step and clears their dates', () => {
    let states = completeStepsThrough(STEP2);
    states = startGoal(defs, states, STEP3, T3);
    expect(stepsRelockedBy(defs, states, STEP1).map((s) => s.id)).toEqual([STEP2, STEP3]);

    states = undoCompletion(defs, states, STEP1);
    expect(statusOf(states, [STEP1, STEP2, STEP3])).toEqual(['in_progress', 'locked', 'locked']);
    expect(states[STEP2]).toMatchObject({ startedAt: null, completedAt: null });
    expect(states[STEP3]).toMatchObject({ startedAt: null, completedAt: null });
  });

  it('undoing a middle step only affects later steps', () => {
    let states = completeStepsThrough(STEP2);
    states = undoCompletion(defs, states, STEP2);
    expect(statusOf(states, [STEP1, STEP2, STEP3])).toEqual(['completed', 'in_progress', 'locked']);
  });

  it('re-completing after an undo unlocks the next step again', () => {
    let states = undoCompletion(defs, completeStepsThrough(STEP1), STEP1);
    states = completeGoal(defs, states, STEP1, T3, 1);
    expect(states[STEP1].completedAt).toBe(T3);
    expect(states[STEP2].status).toBe('available');
  });

  it('only works on completed goals', () => {
    const states = startGoal(defs, createInitialStates(defs), STEP1, T1);
    expect(() => undoCompletion(defs, states, STEP1)).toThrow(/not completed/);
  });

  it('warns about nothing when no later step is unlocked', () => {
    const states = startGoal(defs, createInitialStates(defs), STEP1, T1);
    expect(stepsRelockedBy(defs, states, STEP1)).toEqual([]);
  });
});

describe('reset a single goal', () => {
  it('resets an in-progress step to available with no dates', () => {
    const states = resetGoal(defs, startGoal(defs, createInitialStates(defs), STEP1, T1), STEP1);
    expect(states[STEP1]).toEqual({ id: STEP1, status: 'available', startedAt: null, completedAt: null });
  });

  it('resetting a completed step re-locks the later steps', () => {
    const states = resetGoal(defs, completeStepsThrough(STEP2), STEP1);
    expect(statusOf(states, [STEP1, STEP2, STEP3])).toEqual(['available', 'locked', 'locked']);
  });

  it('resetting the last step leaves earlier steps alone', () => {
    const states = resetGoal(defs, completeStepsThrough(STEP3), STEP3);
    expect(statusOf(states, [STEP1, STEP2, STEP3])).toEqual(['completed', 'completed', 'available']);
  });

  it('resetting a locked step is a no-op', () => {
    const initial = createInitialStates(defs);
    expect(resetGoal(defs, initial, STEP3)).toEqual(initial);
  });

  it('resetting one goal leaves progress tasks alone', () => {
    let states = startGoal(defs, completeStepsThrough(STEP1), 'grow-hair', T1);
    states = resetGoal(defs, states, STEP1);
    expect(states['grow-hair']).toMatchObject({ status: 'in_progress', startedAt: T1 });
  });
});

describe('progress tasks', () => {
  it('are available from the start, with no steps done', () => {
    const states = createInitialStates(defs);
    expect(statusOf(states, PROGRESS)).toEqual(['available', 'available', 'available']);
    for (const id of PROGRESS) expect(canStart(states[id]).ok).toBe(true);
  });

  it('can be started at any point in the step path', () => {
    for (const upTo of [undefined, STEP1, STEP2, STEP3]) {
      const states = upTo ? completeStepsThrough(upTo) : createInitialStates(defs);
      const started = startGoal(defs, states, 'grow-brows', T3);
      expect(started['grow-brows']).toMatchObject({ status: 'in_progress', startedAt: T3 });
    }
  });

  it('never become locked, not even from bad stored data', () => {
    const corrupted: StateMap = {};
    for (const def of defs) corrupted[def.id] = { id: def.id, status: 'locked', startedAt: null, completedAt: null };
    const states = normalizeStates(defs, corrupted);
    expect(statusOf(states, PROGRESS)).toEqual(['available', 'available', 'available']);
  });

  it('never become locked through any step transition', () => {
    let states = startGoal(defs, createInitialStates(defs), 'grow-lashes', T1);
    const check = () => PROGRESS.forEach((id) => expect(states[id].status).not.toBe('locked'));
    states = startGoal(defs, states, STEP1, T1);
    check();
    states = completeGoal(defs, states, STEP1, T2, 1);
    check();
    states = undoCompletion(defs, states, STEP1);
    check();
    states = resetGoal(defs, states, STEP1);
    check();
    expect(states['grow-lashes'].status).toBe('in_progress');
  });

  it('can be completed without a photo, undone and reset', () => {
    let states = startGoal(defs, createInitialStates(defs), 'grow-hair', T1);
    expect(canComplete(defs.find((d) => d.id === 'grow-hair')!, states['grow-hair'], 0).ok).toBe(true);
    states = completeGoal(defs, states, 'grow-hair', T2, 0);
    expect(states['grow-hair']).toMatchObject({ status: 'completed', completedAt: T2 });
    // Completing a progress task doesn't unlock any step.
    expect(states[STEP2].status).toBe('locked');
    states = undoCompletion(defs, states, 'grow-hair');
    expect(states['grow-hair']).toMatchObject({ status: 'in_progress', startedAt: T1, completedAt: null });
    states = resetGoal(defs, states, 'grow-hair');
    expect(states['grow-hair']).toMatchObject({ status: 'available', startedAt: null });
  });

  it('can be kept in progress indefinitely while steps move on', () => {
    let states = startGoal(defs, createInitialStates(defs), 'grow-brows', T0);
    states = completeStepsThrough(STEP3, states);
    expect(states['grow-brows']).toMatchObject({ status: 'in_progress', startedAt: T0 });
  });
});

describe('normalizeStates', () => {
  it('creates missing goals', () => {
    const states = normalizeStates(defs, {});
    expect(Object.keys(states).sort()).toEqual(defs.map((d) => d.id).sort());
    expect(states[STEP1].status).toBe('available');
  });

  it('locks a step whose previous step is not completed, even if stored as completed', () => {
    const stored: StateMap = {
      ...createInitialStates(defs),
      [STEP2]: { id: STEP2, status: 'completed', startedAt: T1, completedAt: T2 },
    };
    const states = normalizeStates(defs, stored);
    expect(states[STEP2]).toEqual({ id: STEP2, status: 'locked', startedAt: null, completedAt: null });
  });

  it('repairs impossible combinations', () => {
    const stored: StateMap = {
      [STEP1]: { id: STEP1, status: 'in_progress', startedAt: null, completedAt: null },
      'grow-hair': { id: 'grow-hair', status: 'completed', startedAt: T1, completedAt: null },
      'grow-brows': { id: 'grow-brows', status: 'available', startedAt: T1, completedAt: T2 },
    };
    const states = normalizeStates(defs, stored);
    expect(states[STEP1].status).toBe('available');
    expect(states['grow-hair']).toMatchObject({ status: 'in_progress', completedAt: null });
    expect(states['grow-brows']).toMatchObject({ status: 'available', startedAt: null, completedAt: null });
  });

  it('is idempotent and keeps extra fields', () => {
    type WithReminder = GoalState & { reminderDays: number };
    const stored: StateMap<WithReminder> = {};
    for (const def of defs) stored[def.id] = { id: def.id, status: 'locked', startedAt: null, completedAt: null, reminderDays: 5 };
    const once = normalizeStates(defs, stored);
    expect(normalizeStates(defs, once)).toEqual(once);
    expect(once[STEP1].reminderDays).toBe(5);
    const started = startGoal(defs, once, STEP1, T1);
    expect(started[STEP1].reminderDays).toBe(5);
  });

  it('reports only changed ids', () => {
    const before = createInitialStates(defs);
    const after = completeGoal(defs, startGoal(defs, before, STEP1, T1), STEP1, T2, 1);
    expect(changedIds(before, after).sort()).toEqual([STEP1, STEP2].sort());
  });
});
