/**
 * Tests of the positions of the team and the texts of P-07 (HU-11): four positions in low
 * complexity and five in medium and high, in the order of the stories, with the uterus named with
 * the source of bleeding only in low complexity (CA-11.2), the description read by the
 * screen reader (CA-11.8), and the texts of the leader field (V-36 supuesto, 40 characters).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { MAX_LEADER_LENGTH, readLeader } from '../../../../src/features/atencion';
import {
  doneAtText,
  LEADER_ERROR_TEXTS,
  MANAGEMENT_TEXTS,
  positionLabel,
  positionsHeading,
  type PositionId,
} from '../../../../src/features/manejo/presentation/management-texts';
import {
  positionsAltText,
  positionsForLevel,
} from '../../../../src/features/manejo/presentation/positions';

const ALL: readonly PositionId[] = ['LEADER', 'CIRCULATING', 'HEAD', 'ARMS', 'UTERUS'];

describe('positions · by level (CA-11.2)', () => {
  it('are four in low complexity, in the order of the story', () => {
    expect(positionsForLevel('LOW')).toEqual(['HEAD', 'ARMS', 'UTERUS', 'LEADER']);
  });

  it('are five in medium and high complexity and add the circulating nurse', () => {
    expect(positionsForLevel('MEDIUM_HIGH')).toEqual([
      'LEADER',
      'CIRCULATING',
      'HEAD',
      'ARMS',
      'UTERUS',
    ]);
  });

  it('never repeat a position and only low complexity lacks the circulating nurse', () => {
    for (const level of ['LOW', 'MEDIUM_HIGH'] as const) {
      const positions = positionsForLevel(level);
      expect(new Set(positions).size).toBe(positions.length);
    }
    expect(positionsForLevel('LOW')).not.toContain('CIRCULATING');
    expect(positionsForLevel('MEDIUM_HIGH')).toContain('CIRCULATING');
  });
});

describe('positions · names', () => {
  it('names the uterus with the source of bleeding only in low complexity', () => {
    expect(positionLabel('UTERUS', 'LOW')).toBe('Útero o fuente de sangrado');
    expect(positionLabel('UTERUS', 'MEDIUM_HIGH')).toBe('Útero');
  });

  it('gives the other positions the same name in both levels', () => {
    const expected: Readonly<Record<string, string>> = {
      LEADER: 'Líder',
      CIRCULATING: 'Circulante',
      HEAD: 'Cabeza',
      ARMS: 'Brazos',
    };
    for (const [id, label] of Object.entries(expected)) {
      expect(positionLabel(id as PositionId, 'LOW')).toBe(label);
      expect(positionLabel(id as PositionId, 'MEDIUM_HIGH')).toBe(label);
    }
  });

  it('names every position with a text that is not empty', () => {
    for (const level of ['LOW', 'MEDIUM_HIGH'] as const) {
      for (const id of ALL) {
        expect(positionLabel(id, level).trim()).not.toBe('');
      }
    }
  });

  it('titles the diagram by level', () => {
    expect(positionsHeading('LOW')).toBe('Posiciones en baja complejidad');
    expect(positionsHeading('MEDIUM_HIGH')).toBe('Posiciones en mediana y alta complejidad');
  });
});

describe('positions · description for the screen reader (CA-11.8)', () => {
  it('lists the positions of low complexity in order and numbered', () => {
    expect(positionsAltText('LOW')).toBe(
      'Diagrama de las posiciones del equipo alrededor de la paciente: 1. Cabeza; 2. Brazos; 3. Útero o fuente de sangrado; 4. Líder.',
    );
  });

  it('lists the positions of medium and high complexity in order and numbered', () => {
    expect(positionsAltText('MEDIUM_HIGH')).toBe(
      'Diagrama de las posiciones del equipo alrededor de la paciente: 1. Líder; 2. Circulante; 3. Cabeza; 4. Brazos; 5. Útero.',
    );
  });
});

describe('texts of P-07', () => {
  it('asks for the leader and the positions as the first action (CA-11.1)', () => {
    expect(MANAGEMENT_TEXTS.firstAction).toBe('Defina el Líder y establezca las posiciones');
  });

  it('marks the leader as optional and says not to write data of the patient', () => {
    expect(MANAGEMENT_TEXTS.leaderLabel).toBe('Líder de la atención (opcional)');
    expect(MANAGEMENT_TEXTS.leaderHelp).toBe(
      'Escriba solo el nombre o el cargo. No escriba datos de la paciente.',
    );
  });

  it('names the two actions as the stories do', () => {
    expect(MANAGEMENT_TEXTS.done).toBe('Hecho');
    expect(MANAGEMENT_TEXTS.startAbcde).toBe('Iniciar ABCDE');
  });

  it('says the time of «Hecho» in the 24-hour clock given', () => {
    expect(doneAtText('22:31')).toBe('Hecho a las 22:31');
  });

  it('says the same limit the rule has', () => {
    expect(MAX_LEADER_LENGTH).toBe(40);
    expect(LEADER_ERROR_TEXTS.LEADER_TOO_LONG).toBe('El líder admite hasta 40 caracteres.');
  });

  it('explains what a text that does not meet the rule may contain', () => {
    expect(LEADER_ERROR_TEXTS.LEADER_INVALID).toContain('letras, números, espacios');
    expect(readLeader('@@@')).toEqual({ ok: false, error: 'LEADER_INVALID' });
    expect(readLeader('x'.repeat(41))).toEqual({ ok: false, error: 'LEADER_TOO_LONG' });
  });
});
