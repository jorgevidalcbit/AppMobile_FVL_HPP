/**
 * ESLint configuration: Expo rules plus the FVL V1.0.7 restrictions
 * (no any, no classes, no console) and Prettier formatting.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierRecommended = require('eslint-plugin-prettier/recommended');

const NO_CLASSES = 'El manual FVL exige estilo funcional: usa funciones y objetos, no clases.';

const FEATURE = './src/features/*';

// Límites entre capas: cada zona lista de dónde NO puede importar su `target`.
const LAYER_BOUNDARIES = [
  {
    target: `${FEATURE}/domain/**`,
    from: [
      `${FEATURE}/application/**`,
      `${FEATURE}/infrastructure/**`,
      `${FEATURE}/presentation/**`,
      './src/core/**',
      './src/shared/**',
      './src/types/**',
      './app/**',
    ],
    message: 'domain solo puede importar domain.',
  },
  {
    target: `${FEATURE}/application/**`,
    from: [
      `${FEATURE}/infrastructure/**`,
      `${FEATURE}/presentation/**`,
      './src/shared/**',
      './app/**',
    ],
    message: 'application no puede importar infrastructure, presentation, shared ni app.',
  },
  {
    target: `${FEATURE}/infrastructure/**`,
    from: [`${FEATURE}/presentation/**`, './src/shared/**', './app/**'],
    message: 'infrastructure no puede importar presentation, shared ni app.',
  },
  {
    target: './src/core/**',
    from: ['./src/features/**', './src/shared/**', './app/**'],
    message: 'core no puede importar features, shared ni app.',
  },
];

// Módulos clínicos (M2 a M10): dependen solo del núcleo `atencion`, nunca entre sí (P1).
const CLINICAL_MODULES = [
  'evaluacion',
  'activacion',
  'manejo',
  'avanzado',
  'parametros',
  'prediccion',
];

const CLINICAL_MESSAGE =
  'Un módulo clínico no puede importar a otro; lo compartido va en el núcleo atencion.';

const CLINICAL_BOUNDARIES = [
  ...CLINICAL_MODULES.map((module) => ({
    target: `${FEATURE.replace('*', module)}/**`,
    from: CLINICAL_MODULES.filter((other) => other !== module).map(
      (other) => `${FEATURE.replace('*', other)}/**`,
    ),
    message: CLINICAL_MESSAGE,
  })),
  {
    // El núcleo no conoce a los módulos que lo usan.
    target: `${FEATURE.replace('*', 'atencion')}/**`,
    from: CLINICAL_MODULES.map((module) => `${FEATURE.replace('*', module)}/**`),
    message: 'El núcleo atencion no puede importar módulos clínicos.',
  },
];

// Motor de reglas clínicas (E-08, NFR3-M6): solo el flujo clínico de `atencion` lo usa, en
// `application` (el servicio) e `infrastructure` (su composición). Cualquier otra capa o feature pide
// la evaluación al servicio de la atención; así ninguna pantalla decide nada clínico.
const MOTOR = './src/core/motor/**';
const MOTOR_MESSAGE =
  'Solo application e infrastructure de atencion pueden usar el motor de reglas; el resto usa el servicio de la atención.';
const FEATURES_WITHOUT_MOTOR = ['authentication', 'dashboard', 'offline', ...CLINICAL_MODULES];

const MOTOR_BOUNDARIES = [
  ...FEATURES_WITHOUT_MOTOR.map((feature) => ({
    target: `${FEATURE.replace('*', feature)}/**`,
    from: MOTOR,
    message: MOTOR_MESSAGE,
  })),
  {
    target: `${FEATURE.replace('*', 'atencion')}/presentation/**`,
    from: MOTOR,
    message: MOTOR_MESSAGE,
  },
  { target: './src/shared/**', from: MOTOR, message: MOTOR_MESSAGE },
  { target: './app/**', from: MOTOR, message: MOTOR_MESSAGE },
];

module.exports = defineConfig([
  expoConfig,
  prettierRecommended,
  {
    ignores: [
      'dist/*',
      'ios/*',
      'android/*',
      'coverage/*',
      '.expo/*',
      // Copia literal del motor (E-08): se mantiene idéntica al origen.
      'src/core/motor/engine/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    rules: {
      'no-console': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: 'ClassDeclaration', message: NO_CLASSES },
        { selector: 'ClassExpression', message: NO_CLASSES },
      ],
      'import/no-restricted-paths': [
        'error',
        { zones: [...LAYER_BOUNDARIES, ...CLINICAL_BOUNDARIES, ...MOTOR_BOUNDARIES] },
      ],
    },
  },
  {
    // Las reglas puras no dependen de librerías: solo imports relativos (que la zona anterior limita a domain).
    files: ['src/features/*/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^[^.]',
              message: 'domain no puede importar paquetes externos (React, Expo, axios…).',
            },
          ],
        },
      ],
    },
  },
  {
    // Los dos únicos puntos de salida a consola: solo en desarrollo (`__DEV__`) y con campos permitidos.
    files: ['src/core/network/http-log.ts', 'src/core/errors/console-sink.ts'],
    rules: {
      'no-console': 'off',
    },
  },
]);
