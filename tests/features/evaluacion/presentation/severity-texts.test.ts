/**
 * Tests that the texts of P-06 say what the rules engine says (HU-07): MSG-11 is not copied in the
 * app (it comes from the engine) but the screen and the button it names are compared with the JSON
 * of the rules, so a change in the rules cannot leave P-06 offering something else; the own texts
 * of the app are checked for what they must say.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import rules from '../../../../src/core/motor/engine/reglas/reglas_hpp.json';
import {
  SEVERITY_TEXTS,
  STAGE_LABELS,
} from '../../../../src/features/evaluacion/presentation/severity/severity-texts';

type Message = { texto: string; respuesta: string; pantalla: string };

const message = (id: string): Message =>
  (rules.mensajes as unknown as Record<string, Message>)[id]!;

describe('MSG-11 · the stage', () => {
  it('is the notice of P-06 in the rules', () => {
    expect(message('MSG-11').pantalla).toBe('P-06');
  });

  it('names «Iniciar manejo inmediato» as the answer', () => {
    expect(message('MSG-11').respuesta).toContain(`«${SEVERITY_TEXTS.startManagement}»`);
  });

  it('has the stage as a number that the interface says in Roman numerals', () => {
    expect(message('MSG-11').texto).toBe('Estadio {n}. Inicie manejo inmediato.');
    expect(Object.values(STAGE_LABELS)).toEqual(['Estadio I', 'Estadio II', 'Estadio III']);
  });

  it('is not copied in the app: no text of the interface says it', () => {
    const own = JSON.stringify(SEVERITY_TEXTS) + JSON.stringify(STAGE_LABELS);
    expect(own).not.toContain('Inicie manejo inmediato.');
  });
});

describe('the own texts of P-06', () => {
  it('says where each stage comes from, with the data that explains it', () => {
    expect(SEVERITY_TEXTS.byIc('Estadio II', '1,10')).toBe('Por IC: Estadio II (IC 1,10)');
    expect(SEVERITY_TEXTS.byVolume('Estadio I', 600)).toBe('Por volumen: Estadio I (600 mL)');
    expect(SEVERITY_TEXTS.byVolumeNone(400)).toBe('Por volumen: sin estadio (400 mL)');
  });

  it('says when there is no stage and when it could not be read', () => {
    expect(SEVERITY_TEXTS.undetermined).toBe('Todavía no se asignó un estadio.');
    expect(SEVERITY_TEXTS.readError).toBe('No se pudo leer el estadio. Intente de nuevo.');
  });

  it('names the way back to the result and holds the provisional management text (until HU-11)', () => {
    expect(SEVERITY_TEXTS.backToResult).toBe('Volver al resultado');
    expect(SEVERITY_TEXTS.managementPending).toBe(
      'El manejo del estadio llega con la historia HU-11.',
    );
    expect(SEVERITY_TEXTS.managementPendingBack).toBe('Volver');
  });

  it('names no patient and no data of one', () => {
    const everything = JSON.stringify(SEVERITY_TEXTS);
    expect(everything).not.toMatch(/paciente|nombre|documento|cédula/i);
  });
});
