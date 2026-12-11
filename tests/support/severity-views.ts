/**
 * Stages as the clinical flow service gives them, for the render tests of P-06 and the persistent
 * header (HU-07). They are plain data: no rules engine is needed to show them, and the text of the
 * notice is the one the engine gives for each stage.
 *
 * @author Jorge Vidal Orozco
 * @version 1.3.0
 */

import type { LoadSeverityResult } from '../../src/features/atencion/application/clinical-flow-service';
import type { ComplexityLevel } from '../../src/features/atencion/domain';
import type { Massive } from '../../src/features/atencion/application/massive';
import type { Severity } from '../../src/features/atencion/application/severity';

// 04/12/2026 03:31 UTC es 22:31 del 3 de diciembre en Colombia (UTC-5).
export const ASSIGNED_AT = Date.UTC(2026, 11, 4, 3, 31);

const NO_FINDINGS = {
  consciousness: null,
  skinColor: null,
  capillaryRefill: null,
  temperatureTenthsC: null,
} as const;

// La marca de hemorragia masiva en «Sí» con el MSG-13 del motor de cada nivel (HU-10).
export const MASSIVE_MEDIUM_HIGH_TEXT =
  'Hemorragia masiva (sangrado >2.000 mL o IC >1,7). Utilice el protocolo de transfusión masiva de su institución.';
// Baja complejidad (HUHPP_006, escenario 5): la alerta roja es la remisión urgente.
export const MASSIVE_LOW_TEXT =
  'Remisión urgente e inmediata como urgencia vital al Hospital Padrino.';

export const NO_MASSIVE: Massive = {
  marked: false,
  undetermined: false,
  notice: null,
  transfusionPackage: false,
};

export const massiveMark = (variant: 'mediana_alta' | 'baja' = 'mediana_alta'): Massive => ({
  marked: true,
  undetermined: false,
  notice: {
    text: variant === 'baja' ? MASSIVE_LOW_TEXT : MASSIVE_MEDIUM_HIGH_TEXT,
    variant,
    critical: true,
  },
  transfusionPackage: variant === 'mediana_alta',
});

// Estadio II por IC (1,10) con 600 mL, que por volumen es I: el caso CA-07.3.
export const stageTwoSeverity = (overrides: Partial<Severity> = {}): Severity => ({
  stage: 2,
  stageByIc: 2,
  stageByVolume: 1,
  assignedBy: {
    number: 1,
    at: ASSIGNED_AT,
    offsetMin: -300,
    shockIndex: 1.1,
    bleedingMl: 600,
    rulesVersion: 'HPP-PARAM-2026-12-03-borrador',
  },
  findings: NO_FINDINGS,
  notices: [{ id: 'MSG-11', text: 'Estadio II. Inicie manejo inmediato.', critical: true }],
  massive: NO_MASSIVE,
  ...overrides,
});

// Estadio I por criterio B con 400 mL: por volumen no da estadio (CA-07.4).
export const stageOneSeverity = (): Severity =>
  stageTwoSeverity({
    stage: 1,
    stageByIc: 1,
    stageByVolume: null,
    assignedBy: {
      number: 1,
      at: ASSIGNED_AT,
      offsetMin: -300,
      shockIndex: 0.85,
      bleedingMl: 400,
      rulesVersion: 'HPP-PARAM-2026-12-03-borrador',
    },
    notices: [{ id: 'MSG-11', text: 'Estadio I. Inicie manejo inmediato.', critical: true }],
  });

// Estadio III por IC (1,50) con 600 mL (CA-07.2).
export const stageThreeSeverity = (overrides: Partial<Severity> = {}): Severity =>
  stageTwoSeverity({
    stage: 3,
    stageByIc: 3,
    stageByVolume: 1,
    assignedBy: {
      number: 2,
      at: ASSIGNED_AT,
      offsetMin: -300,
      shockIndex: 1.5,
      bleedingMl: 600,
      rulesVersion: 'HPP-PARAM-2026-12-03-borrador',
    },
    notices: [{ id: 'MSG-11', text: 'Estadio III. Inicie manejo inmediato.', critical: true }],
    ...overrides,
  });

export const severityViewOf = (
  severity: Severity | null,
  open = true,
  level: ComplexityLevel = 'LOW',
  weightMissing = false,
): LoadSeverityResult => ({
  ok: true,
  view: { severity, open, level, weightMissing },
});
