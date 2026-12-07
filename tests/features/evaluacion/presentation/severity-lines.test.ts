/**
 * Tests for what P-06 says and offers for a stage (HU-07): the title in Roman numerals, the notice
 * of the engine, the rows by IC and by volume (with «sin estadio» under 500 mL), the findings of
 * the last evaluation and the one action (CA-07.1 to CA-07.13, D7-09).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import {
  actionsOf,
  byIcTextOf,
  byVolumeTextOf,
  findingLinesOf,
  massiveLabelOf,
  noticeTextOf,
  stageTitleOf,
} from '../../../../src/features/evaluacion/presentation/severity/severity-lines';
import {
  massiveMark,
  NO_MASSIVE,
  stageOneSeverity,
  stageThreeSeverity,
  stageTwoSeverity,
} from '../../../support/severity-views';

describe('stageTitleOf', () => {
  it('names each stage in Roman numerals', () => {
    expect(stageTitleOf(stageOneSeverity())).toBe('Estadio I');
    expect(stageTitleOf(stageTwoSeverity())).toBe('Estadio II');
    expect(stageTitleOf(stageThreeSeverity())).toBe('Estadio III');
  });
});

describe('noticeTextOf', () => {
  it('gives MSG-11 as the engine said it', () => {
    expect(noticeTextOf(stageTwoSeverity())).toBe('Estadio II. Inicie manejo inmediato.');
  });

  it('gives nothing when the engine gave no notice', () => {
    expect(noticeTextOf(stageTwoSeverity({ notices: [] }))).toBeNull();
  });
});

describe('byIcTextOf · P06-S02 (CA-07.3)', () => {
  it('says the stage by IC with the IC of the measurement, with a comma', () => {
    expect(byIcTextOf(stageTwoSeverity())).toBe('Por IC: Estadio II (IC 1,10)');
    expect(byIcTextOf(stageThreeSeverity())).toBe('Por IC: Estadio III (IC 1,50)');
    expect(byIcTextOf(stageOneSeverity())).toBe('Por IC: Estadio I (IC 0,85)');
  });

  it('says only the stage when the measurement has no IC', () => {
    const severity = stageTwoSeverity();
    const withoutIc = { ...severity, assignedBy: { ...severity.assignedBy, shockIndex: null } };
    expect(byIcTextOf(withoutIc)).toBe('Por IC: Estadio II');
  });
});

describe('byVolumeTextOf · P06-S03 (CA-07.4, CA-07.6)', () => {
  it('says the stage by volume with the volume of the measurement', () => {
    expect(byVolumeTextOf(stageTwoSeverity())).toBe('Por volumen: Estadio I (600 mL)');
  });

  it('says «sin estadio» under 500 mL', () => {
    expect(byVolumeTextOf(stageOneSeverity())).toBe('Por volumen: sin estadio (400 mL)');
  });
});

describe('findingLinesOf · P06-S04', () => {
  it('gives no lines without findings, so the block is not drawn', () => {
    expect(findingLinesOf(stageTwoSeverity().findings)).toEqual([]);
  });

  it('gives each registered finding with the label of the evaluation, in the order of P-03', () => {
    expect(
      findingLinesOf({
        consciousness: 'AGITATED',
        skinColor: 'PALE_SWEATY',
        capillaryRefill: 'OVER_3S',
        temperatureTenthsC: 372,
      }),
    ).toEqual([
      { field: 'consciousness', label: 'Estado de conciencia', value: 'Agitada' },
      { field: 'skinColor', label: 'Color de la piel', value: 'Pálida o sudorosa' },
      { field: 'capillaryRefill', label: 'Llenado capilar', value: 'Más de 3 segundos' },
      { field: 'temperatureTenthsC', label: 'Temperatura', value: '37,2 °C' },
    ]);
  });

  it('leaves out the findings that were not registered', () => {
    expect(
      findingLinesOf({
        consciousness: null,
        skinColor: 'CYANOTIC',
        capillaryRefill: null,
        temperatureTenthsC: 365,
      }).map((line) => line.field),
    ).toEqual(['skinColor', 'temperatureTenthsC']);
  });
});

describe('actionsOf (D7-09)', () => {
  it('offers «Iniciar manejo inmediato» with a stage on an open attention', () => {
    expect(actionsOf(stageTwoSeverity(), true)).toEqual({ startManagement: true });
  });

  it('offers nothing without a stage, or on a closed attention', () => {
    expect(actionsOf(null, true)).toEqual({ startManagement: false });
    expect(actionsOf(stageTwoSeverity(), false)).toEqual({ startManagement: false });
  });
});

describe('massiveLabelOf (HU-10, CA-10.11)', () => {
  it('reads the title and the notice MSG-13 of the engine', () => {
    expect(massiveLabelOf(massiveMark('mediana_alta'))).toBe(
      'Hemorragia masiva. Hemorragia masiva (sangrado >2.000 mL o IC >1,7). Utilice el protocolo de transfusión masiva de su institución.',
    );
  });

  it('reads only the title when the engine gave no notice', () => {
    expect(massiveLabelOf({ ...NO_MASSIVE, marked: true })).toBe('Hemorragia masiva');
  });
});
