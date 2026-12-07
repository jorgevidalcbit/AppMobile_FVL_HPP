/**
 * What P-06 says for a stage, as pure code so a test reads it without rendering anything (HU-07):
 * the title and the notice of the banner, the two rows that say where the stage comes from (by IC
 * and by volume) and the informative findings of the last evaluation. The stage and its parts come
 * from the service; here there is only text, in the Roman numerals of the interface.
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

import {
  formatIC,
  formatTenths,
  type Massive,
  type Severity,
  type SeverityFindings,
} from '../../../atencion';
import {
  CAPILLARY_REFILL_LABELS,
  CONSCIOUSNESS_LABELS,
  FIELD_NAMES,
  SKIN_COLOR_LABELS,
} from '../evaluation-texts';
import { SEVERITY_TEXTS, STAGE_LABELS } from './severity-texts';

export const stageTitleOf = (severity: Severity): string => STAGE_LABELS[severity.stage];

// MSG-11 tal como lo dio el motor; nulo si el motor no lo dio.
export const noticeTextOf = (severity: Severity): string | null =>
  severity.notices.find((notice) => notice.id === 'MSG-11')?.text ?? null;

// Lo que lee el lector de pantalla del banner de la hemorragia masiva: el título y el aviso MSG-13.
export const massiveLabelOf = (massive: Massive): string =>
  massive.notice === null
    ? SEVERITY_TEXTS.massiveTitle
    : `${SEVERITY_TEXTS.massiveTitle}. ${massive.notice.text}`;

// P06-S02: el estadio por IC con el IC de la medición que lo asignó.
export const byIcTextOf = (severity: Severity): string => {
  const stage = severity.stageByIc === null ? null : STAGE_LABELS[severity.stageByIc];
  const ic = severity.assignedBy.shockIndex;
  if (stage === null) {
    return SEVERITY_TEXTS.undetermined;
  }
  return ic === null
    ? SEVERITY_TEXTS.byIcWithoutValue(stage)
    : SEVERITY_TEXTS.byIc(stage, formatIC(ic));
};

// P06-S03: el estadio por volumen, o «sin estadio» con menos de 500 mL.
export const byVolumeTextOf = (severity: Severity): string => {
  const volumeMl = severity.assignedBy.bleedingMl;
  return severity.stageByVolume === null
    ? SEVERITY_TEXTS.byVolumeNone(volumeMl)
    : SEVERITY_TEXTS.byVolume(STAGE_LABELS[severity.stageByVolume], volumeMl);
};

export type FindingLine = {
  readonly field: 'consciousness' | 'skinColor' | 'capillaryRefill' | 'temperatureTenthsC';
  readonly label: string;
  readonly value: string;
};

// P06-S04: solo los hallazgos que se registraron; sin ninguno la lista queda vacía y no se muestra.
export const findingLinesOf = (findings: SeverityFindings): readonly FindingLine[] => {
  const lines: FindingLine[] = [];
  if (findings.consciousness !== null) {
    lines.push({
      field: 'consciousness',
      label: FIELD_NAMES.consciousness,
      value: CONSCIOUSNESS_LABELS[findings.consciousness],
    });
  }
  if (findings.skinColor !== null) {
    lines.push({
      field: 'skinColor',
      label: FIELD_NAMES.skinColor,
      value: SKIN_COLOR_LABELS[findings.skinColor],
    });
  }
  if (findings.capillaryRefill !== null) {
    lines.push({
      field: 'capillaryRefill',
      label: FIELD_NAMES.capillaryRefill,
      value: CAPILLARY_REFILL_LABELS[findings.capillaryRefill],
    });
  }
  if (findings.temperatureTenthsC !== null) {
    lines.push({
      field: 'temperatureTenthsC',
      label: FIELD_NAMES.temperatureTenthsC,
      value: `${formatTenths(findings.temperatureTenthsC)} °C`,
    });
  }
  return lines;
};

export type SeverityActions = {
  // «Iniciar manejo inmediato»: solo con estadio y con la atención abierta (D7-09).
  readonly startManagement: boolean;
};

export const actionsOf = (severity: Severity | null, open: boolean): SeverityActions => ({
  startManagement: open && severity !== null,
});
