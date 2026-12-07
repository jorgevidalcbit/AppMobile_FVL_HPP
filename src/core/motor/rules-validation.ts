/**
 * Checks a rules JSON before it is used (CA-E08.7). The JSON is data from outside the code, so it
 * is not trusted: types and presence, references between its parts (messages, screens, rules) and a
 * smoke evaluation of the engine. A set that fails any check is not used at all: the engine never
 * runs with half the values (the provider keeps the last valid set or decides nothing).
 *
 * @author Jorge Vidal Orozco
 * @version 1.0.0
 */

import { crearMotor } from './engine/motor';
import type { ReglasHPP } from './engine/tipos';

export type RulesValidation =
  | { readonly ok: true; readonly rules: ReglasHPP }
  | { readonly ok: false; readonly problems: readonly string[] };

// Pantallas que esta versión de la app necesita para evaluar (P-03 y P-04: HU-03).
const REQUIRED_SCREENS = ['P-03', 'P-04'] as const;
const VALIDATION_TYPES = ['requerido', 'cruzada', 'rango', 'tipo'] as const;
const OPERATORS = [
  '==',
  '!=',
  '<',
  '<=',
  '>',
  '>=',
  'in',
  'not in',
  'between',
  'is null',
  'not null',
] as const;
const MAX_PROBLEMS = 20;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

const isTextIn = (value: unknown, allowed: readonly string[]): boolean =>
  typeof value === 'string' && allowed.includes(value);

const collectProblems = (json: unknown): string[] => {
  const problems: string[] = [];
  const fail = (text: string): void => {
    if (problems.length < MAX_PROBLEMS) {
      problems.push(text);
    }
  };
  if (!isRecord(json)) {
    return ['El conjunto de reglas no es un objeto.'];
  }
  const parameters = json.parametros;
  if (!isRecord(parameters) || !isText(parameters.version) || !isRecord(parameters.valores)) {
    fail('Falta `parametros` con su versión y sus valores.');
  } else if (
    !Object.values(parameters.valores).every((item) => isRecord(item) && 'valor' in item)
  ) {
    fail('Un parámetro no trae su valor.');
  }
  for (const key of ['pantallas', 'validaciones', 'reglas', 'derivadas', 'elementosVisibilidad']) {
    if (!Array.isArray(json[key])) {
      fail(`Falta la lista \`${key}\`.`);
    }
  }
  const messages = json.mensajes;
  if (!isRecord(messages)) {
    fail('Falta `mensajes`.');
  } else if (!Object.values(messages).every((item) => isRecord(item) && isText(item.texto))) {
    fail('Un mensaje no trae su texto.');
  }
  if (problems.length > 0 || !isRecord(messages)) {
    return problems;
  }

  const screens = (json.pantallas as unknown[]).filter(isRecord);
  const screenIds = new Set(screens.map((screen) => screen.id).filter(isText));
  for (const required of REQUIRED_SCREENS) {
    const screen = screens.find((item) => item.id === required);
    if (screen === undefined || !Array.isArray(screen.campos) || !Array.isArray(screen.acciones)) {
      fail(`Falta la pantalla ${required} con sus campos y acciones.`);
    }
  }

  const validations = json.validaciones as unknown[];
  for (const item of validations) {
    if (
      !isRecord(item) ||
      !isText(item.id) ||
      !isTextIn(item.tipo, VALIDATION_TYPES) ||
      !isText(item.msg) ||
      !(item.msg in messages)
    ) {
      fail('Una validación no tiene id, tipo o mensaje válidos.');
    }
  }

  const ruleIds = new Set<string>();
  const checkCondition = (condition: unknown, owner: string, depth = 0): void => {
    if (!isRecord(condition) || depth > 12) {
      fail(`La condición de ${owner} no es válida.`);
      return;
    }
    if ('siempre' in condition) {
      return;
    }
    for (const key of ['all', 'any'] as const) {
      const children = condition[key];
      if (Array.isArray(children)) {
        children.forEach((child) => checkCondition(child, owner, depth + 1));
        return;
      }
    }
    if ('not' in condition) {
      checkCondition(condition.not, owner, depth + 1);
      return;
    }
    if (!isText(condition.var) || !isTextIn(condition.op, OPERATORS)) {
      fail(`Una condición de ${owner} no tiene variable u operador válidos.`);
    }
  };
  for (const item of json.reglas as unknown[]) {
    if (!isRecord(item) || !isText(item.id) || ruleIds.has(item.id)) {
      fail('Una regla no tiene id o su id está repetido.');
      continue;
    }
    ruleIds.add(item.id);
    const owner = `la regla ${item.id}`;
    if (
      !Array.isArray(item.cuando) ||
      !item.cuando.every(isText) ||
      typeof item.prioridad !== 'number' ||
      !Array.isArray(item.acciones)
    ) {
      fail(`${owner} no tiene \`cuando\`, prioridad o acciones válidos.`);
      continue;
    }
    const origins = Array.isArray(item.pantallaOrigen)
      ? item.pantallaOrigen
      : [item.pantallaOrigen];
    const knownOrigin = (origin: unknown): boolean =>
      isText(origin) && (origin === '*' || origin === 'P-00' || screenIds.has(origin));
    if (!origins.every(knownOrigin)) {
      fail(`${owner} apunta a una pantalla que no existe.`);
    }
    checkCondition(item.condicion, owner);
    for (const action of item.acciones) {
      if (!isRecord(action) || !isText(action.tipo)) {
        fail(`${owner} tiene una acción sin tipo.`);
      } else if (
        ['alerta', 'conducta', 'remision'].includes(action.tipo) &&
        !(isText(action.msg) && action.msg in messages)
      ) {
        fail(`${owner} usa un mensaje que no existe.`);
      }
    }
  }
  return problems;
};

// Evaluación de humo: el motor se crea y evalúa P-03 sin lanzar; con la evaluación vacía debe
// bloquear con los obligatorios (VAL-06) y no avanzar.
const smokeTest = (rules: ReglasHPP): string | null => {
  try {
    const engine = crearMotor(rules);
    const state = engine.nuevaSesion({ pantalla: 'P-03', ahora: 0 });
    engine.evaluar(state, 'P-03', 'mostrar');
    const empty = engine.evaluar(state, 'P-03', 'revisar_confirmar');
    return empty.bloqueado && empty.siguientePantalla === 'P-03'
      ? null
      : 'La evaluación de prueba no bloqueó los datos obligatorios faltantes.';
  } catch {
    return 'El motor falló al evaluar el conjunto de reglas.';
  }
};

export const validateRules = (json: unknown): RulesValidation => {
  const problems = collectProblems(json);
  if (problems.length > 0) {
    return { ok: false, problems };
  }
  const rules = json as ReglasHPP;
  const smoke = smokeTest(rules);
  return smoke === null ? { ok: true, rules } : { ok: false, problems: [smoke] };
};
