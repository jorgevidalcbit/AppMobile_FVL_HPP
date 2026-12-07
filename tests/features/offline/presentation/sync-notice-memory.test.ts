/**
 * Tests of the sync notice memory (PBT-01): the notice shows only for the
 * states that need attention, can be dismissed, is not shown again for the
 * same state and comes back when the state changes to one that needs attention.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import fc from 'fast-check';

import {
  SYNC_VISIBLE_STATES,
  type SyncVisibleState,
} from '../../../../src/features/offline/domain/sync-state';
import {
  dismissNotice,
  INITIAL_NOTICE_MEMORY,
  isNotifiable,
  NOTIFIABLE_STATES,
  observeState,
  shouldShowNotice,
  type SyncNoticeMemory,
} from '../../../../src/features/offline/presentation/sync-notice-memory';

type Step =
  | { readonly kind: 'observe'; readonly state: SyncVisibleState | null }
  | { readonly kind: 'dismiss' };

const stateArb = fc.constantFrom<SyncVisibleState>(...SYNC_VISIBLE_STATES);
const maybeStateArb = fc.option(stateArb, { nil: null });

const stepArb: fc.Arbitrary<Step> = fc.oneof(
  fc.record({ kind: fc.constant('observe' as const), state: maybeStateArb }),
  fc.record({ kind: fc.constant('dismiss' as const) }),
);

// Reproduce lo que hace el componente: observa el estado actual y, solo si el aviso se ve, se puede cerrar.
const play = (
  steps: readonly Step[],
): { memory: SyncNoticeMemory; current: SyncVisibleState | null } => {
  let memory = INITIAL_NOTICE_MEMORY;
  let current: SyncVisibleState | null = null;
  for (const step of steps) {
    if (step.kind === 'observe') {
      current = step.state;
      memory = observeState(memory, current);
    } else if (shouldShowNotice(memory, current)) {
      memory = dismissNotice(memory);
    }
  }
  return { memory, current };
};

describe('sync notice memory', () => {
  it('only error and conflict need attention', () => {
    expect([...NOTIFIABLE_STATES].sort()).toEqual(['conflict', 'error']);
    expect(isNotifiable(null)).toBe(false);
    for (const state of SYNC_VISIBLE_STATES) {
      expect(isNotifiable(state)).toBe(state === 'error' || state === 'conflict');
    }
  });

  it('shows the notice the first time it sees an error or a conflict', () => {
    for (const state of NOTIFIABLE_STATES) {
      const memory = observeState(INITIAL_NOTICE_MEMORY, state);
      expect(shouldShowNotice(memory, state)).toBe(true);
    }
  });

  it('does not show it for saved, pending, synced or no state', () => {
    for (const state of [null, 'saved', 'pending', 'synced'] as const) {
      const memory = observeState(INITIAL_NOTICE_MEMORY, state);
      expect(shouldShowNotice(memory, state)).toBe(false);
    }
  });

  it('keeps it closed for the same state and shows it again for another one', () => {
    let memory = observeState(INITIAL_NOTICE_MEMORY, 'error');
    memory = dismissNotice(memory);
    expect(shouldShowNotice(memory, 'error')).toBe(false);
    memory = observeState(memory, 'error');
    expect(shouldShowNotice(memory, 'error')).toBe(false);
    memory = observeState(memory, 'conflict');
    expect(shouldShowNotice(memory, 'conflict')).toBe(true);
  });

  it('shows it again when the state recovers and fails again', () => {
    let memory = dismissNotice(observeState(INITIAL_NOTICE_MEMORY, 'error'));
    memory = observeState(memory, 'pending');
    memory = observeState(memory, 'error');
    expect(shouldShowNotice(memory, 'error')).toBe(true);
  });

  it('observing the same state returns the same memory object', () => {
    const memory = observeState(INITIAL_NOTICE_MEMORY, 'conflict');
    expect(observeState(memory, 'conflict')).toBe(memory);
  });
});

describe('sync notice memory (property)', () => {
  it('never shows a state that does not need attention', async () => {
    await fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 30 }), (steps) => {
        const { memory, current } = play(steps);
        if (!isNotifiable(current)) {
          expect(shouldShowNotice(memory, current)).toBe(false);
        }
      }),
    );
  });

  it('observing is idempotent', async () => {
    await fc.assert(
      fc.property(fc.array(stepArb, { maxLength: 30 }), maybeStateArb, (steps, state) => {
        const { memory } = play(steps);
        const once = observeState(memory, state);
        expect(observeState(once, state)).toEqual(once);
      }),
    );
  });

  it('a dismissed notice stays closed while the state does not change', async () => {
    await fc.assert(
      fc.property(
        fc.array(stepArb, { maxLength: 20 }),
        fc.constantFrom(...NOTIFIABLE_STATES),
        fc.integer({ min: 1, max: 10 }),
        (steps, state, repeats) => {
          let { memory } = play(steps);
          memory = dismissNotice(observeState(memory, state));
          for (let index = 0; index < repeats; index += 1) {
            memory = observeState(memory, state);
            expect(shouldShowNotice(memory, state)).toBe(false);
          }
        },
      ),
    );
  });

  it('any change to a state that needs attention shows the notice, closed before or not', async () => {
    await fc.assert(
      fc.property(
        fc.array(stepArb, { maxLength: 20 }),
        fc.constantFrom(...NOTIFIABLE_STATES),
        (steps, next) => {
          const { memory, current } = play(steps);
          // Con el mismo estado de antes no hay cambio; el aviso cerrado sigue cerrado (otra propiedad).
          if (current !== next) {
            expect(shouldShowNotice(observeState(memory, next), next)).toBe(true);
          }
        },
      ),
    );
  });
});
