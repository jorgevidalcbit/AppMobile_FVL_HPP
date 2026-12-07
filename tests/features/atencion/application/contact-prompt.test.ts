/**
 * Tests for the notices that ask to contact the Hospital Padrino (HU-13): what the rules engine says
 * on P-05 (MSG-34 with the HPP confirmed, any level) and on P-07 (MSG-15 and MSG-16 only in low
 * complexity, stage II or III) and nothing else. The texts and the stage belong to the engine: the
 * tests check what it decides, never the thresholds.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readContactNotices } from '../../../../src/features/atencion/application/contact-prompt';
import { reconstructState } from '../../../../src/features/atencion/application/reconstruct-state';
import type { CompleteDraft } from '../../../../src/features/atencion/domain';
import { PORT } from '../../../core/motor/support';
import { measurementsOf, PATIENT, stateOf } from '../../../support/diagnosis-fixtures';
import { completeDraft } from '../../../support/measurement-fixtures';

// 100 mL con signos normales: no cumple. 600 mL con los signos del borrador completo: confirmada,
// estadio II. 1800 mL: estadio III.
const NOT_MET: Partial<CompleteDraft> = {};
const STAGE_II: Partial<CompleteDraft> = completeDraft({ bleedingMl: 600 });
const STAGE_III: Partial<CompleteDraft> = completeDraft({ bleedingMl: 1800 });

const noticesOf = (
  screen: 'P-05' | 'P-07',
  drafts: readonly Partial<CompleteDraft>[],
  level: 'LOW' | 'MEDIUM_HIGH' = 'LOW',
) => {
  const measurements = measurementsOf(drafts);
  const state =
    level === 'LOW'
      ? stateOf(measurements)
      : reconstructState({ motor: PORT, level, patient: PATIENT, measurements });
  return readContactNotices({ motor: PORT, state, screen });
};

const idsOf = (...args: Parameters<typeof noticesOf>): readonly string[] =>
  noticesOf(...args).map((notice) => notice.id);

describe('readContactNotices · P-05 (CA-13.1)', () => {
  it.each(['LOW', 'MEDIUM_HIGH'] as const)(
    'asks for MSG-34 with the HPP confirmed, in %s complexity, in any stage',
    (level) => {
      expect(idsOf('P-05', [STAGE_II], level)).toEqual(['MSG-34']);
      expect(idsOf('P-05', [STAGE_III], level)).toEqual(['MSG-34']);
    },
  );

  it('asks for nothing while the HPP is not confirmed', () => {
    expect(idsOf('P-05', [NOT_MET])).toEqual([]);
  });

  it('brings the text of the engine and marks the notice as critical', () => {
    const [notice] = noticesOf('P-05', [STAGE_II]);
    expect(notice?.id).toBe('MSG-34');
    expect(notice?.text.length).toBeGreaterThan(0);
    expect(notice?.critical).toBe(true);
  });

  it('is not changed by a later calm measurement: the confirmation stays', () => {
    expect(idsOf('P-05', [STAGE_II, NOT_MET])).toEqual(['MSG-34']);
  });
});

describe('readContactNotices · P-07 (CA-13.6, CA-13.7, CA-13.8)', () => {
  it('asks for MSG-16 in low complexity and stage II', () => {
    expect(idsOf('P-07', [STAGE_II])).toEqual(['MSG-16']);
  });

  it('asks for the urgent referral first in low complexity and stage III', () => {
    const ids = idsOf('P-07', [STAGE_III]);
    expect(ids[0]).toBe('MSG-15');
    expect(ids).toContain('MSG-16');
  });

  it('asks for nothing in medium or high complexity: only the notice of the confirmation (CA-13.8)', () => {
    for (const draft of [STAGE_II, STAGE_III]) {
      expect(idsOf('P-07', [draft], 'MEDIUM_HIGH')).toEqual([]);
    }
  });

  it('asks for nothing while the HPP is not confirmed', () => {
    expect(idsOf('P-07', [NOT_MET])).toEqual([]);
  });

  it('follows the last stage: a worse measurement adds the referral', () => {
    expect(idsOf('P-07', [STAGE_II])).not.toContain('MSG-15');
    expect(idsOf('P-07', [STAGE_II, STAGE_III])).toContain('MSG-15');
  });

  it('never repeats a notice and takes its text from the engine', () => {
    const notices = noticesOf('P-07', [STAGE_III]);
    expect(new Set(notices.map((notice) => notice.id)).size).toBe(notices.length);
    for (const notice of notices) {
      expect(notice.text.length).toBeGreaterThan(0);
    }
  });
});
