/**
 * The engine inside the app (E-08, CA-E08.1, CA-E08.4, CA-E08.5): it answers from the interface layer
 * without React or the network, the saved result carries the version of the rules, and the IC of the
 * port is the one of the rules.
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { confirm, ENGINE, evaluation, freshState, PORT } from './support';

const ENGINE_DIR = path.resolve(__dirname, '../../../src/core/motor/engine');

describe('the engine does not depend on React or the network (CA-E08.1)', () => {
  const sources = readdirSync(ENGINE_DIR)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => ({ name, text: readFileSync(path.join(ENGINE_DIR, name), 'utf8') }));

  it('has the seven source files of the engine', () => {
    expect(sources.map((file) => file.name).sort()).toEqual([
      'condiciones.ts',
      'derivadas.ts',
      'escenarios.ts',
      'grafo.ts',
      'motor.ts',
      'tipos.ts',
      'validador.ts',
    ]);
  });

  it.each(sources.map((file) => [file.name]))('%s imports only sibling files', (name) => {
    const text = sources.find((file) => file.name === name)?.text ?? '';
    const imports = [...text.matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]);
    expect(imports.every((specifier) => specifier.startsWith('./'))).toBe(true);
    expect(text).not.toMatch(/\b(fetch|XMLHttpRequest|require)\s*\(/);
    expect(text).not.toMatch(/Date\.now\(|new Date\(\)/);
  });

  it('evaluates with the network failing (CA-E08.5)', () => {
    const original = globalThis.fetch;
    const failing = jest.fn(() => {
      throw new Error('sin red');
    });
    globalThis.fetch = failing as unknown as typeof fetch;
    try {
      const offline = confirm(evaluation({ volumen_sangrado: 600 }));
      expect(offline.estado.sesion.resultado_diagnostico).toBe('hpp');
      expect(failing).not.toHaveBeenCalled();
    } finally {
      globalThis.fetch = original;
    }
  });

  it('gives the same result every time it is asked, with or without network (CA-E08.5)', () => {
    const first = confirm(evaluation({ volumen_sangrado: 1100, fc: 120 }));
    const second = confirm(evaluation({ volumen_sangrado: 1100, fc: 120 }));
    expect(second).toEqual(first);
  });
});

describe('the result carries the version of the rules (CA-E08.4)', () => {
  it('records it in the saved measurement and in the version of parameters used', () => {
    const result = confirm();
    expect(result.estado.mediciones).toHaveLength(1);
    expect(result.estado.mediciones[0].versionParametros).toBe(PORT.rulesVersion);
    expect(result.estado.sesion.version_parametros_usada).toBe(PORT.rulesVersion);
  });
});

describe('screenFields', () => {
  it('lists the fields of P-03 in screen order with the names the messages use', () => {
    const fields = PORT.screenFields('P-03');
    expect(fields.map((field) => field.key)).toEqual([
      'volumen_sangrado',
      'metodo_medicion',
      'tiempo_sangrado',
      'tono_uterino_anormal',
      'tas',
      'tad',
      'fc',
      'temperatura',
      'estado_conciencia',
      'color_piel',
      'llenado_capilar',
      'hb_menor_10',
      'hb_valor',
      'colapso_cv_coagulopatia',
    ]);
    expect(fields.find((field) => field.key === 'tas')?.name).toBe('TAS');
  });

  it('gives the name that the engine puts in its range message', () => {
    const state = PORT.newSession({
      pantalla: 'P-03',
      datos: { ...evaluation({ volumen_sangrado: 3500 }) },
    });
    const result = PORT.evaluate(state, 'P-03', 'revisar_confirmar', { registrarHistorial: false });
    const warning = result.validacion.advertencias[0];
    const key = result.validacion.pendientesConfirmacion[0]?.clave;
    expect(PORT.screenFields('P-03').find((field) => field.key === key)?.name).toBe(
      warning?.params?.campo,
    );
  });

  it('is empty for a screen that does not exist', () => {
    expect(PORT.screenFields('P-99')).toEqual([]);
  });
});

describe('shockIndex', () => {
  it.each([
    [110, 100, 1.1],
    [99, 100, 0.99],
    [100, 100, 1],
    [90, 110, 0.82],
    [200, 199, 1.01],
  ])('FC %i / TAS %i = %s', (heartRate, systolic, expected) => {
    expect(PORT.shockIndex(heartRate, systolic)).toBe(expected);
  });

  it('is null when the systolic pressure is not positive', () => {
    expect(PORT.shockIndex(100, 0)).toBeNull();
    expect(PORT.shockIndex(100, -5)).toBeNull();
  });

  it('is the same IC that an evaluation of the rules computes', () => {
    const state = freshState({ fc: 110, tas: 100 });
    const result = PORT.evaluate(state, 'P-04', 'mostrar', { registrarHistorial: false });
    expect(result.derivadas.ic).toBe(PORT.shockIndex(110, 100));
  });
});

describe('the port does not change what it receives', () => {
  it('evaluates without changing the state it was given', () => {
    const state = freshState();
    const before = JSON.stringify(state);
    PORT.evaluate(state, 'P-04', 'confirmar');
    expect(JSON.stringify(state)).toBe(before);
    expect(ENGINE.cfg.parametros.version).toBe(PORT.rulesVersion);
  });
});
