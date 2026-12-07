/**
 * Jest configuration (jest-expo preset). Coverage is measured only on the
 * layers without UI: core (except the visual theme) and the domain,
 * application and infrastructure layers of every feature.
 *
 * @author Juan David Romero
 * @version 1.3.0
 */

module.exports = {
  preset: 'jest-expo',
  testMatch: ['<rootDir>/tests/**/*.test.ts?(x)'],
  // Configuración global de fast-check (corridas locales/CI y semilla reproducible).
  // También sustituye expo-crypto (módulo nativo) por el `crypto` de Node.
  setupFilesAfterEnv: [
    '<rootDir>/tests/setup/fast-check.setup.ts',
    '<rootDir>/tests/setup/expo-crypto.setup.ts',
  ],
  collectCoverageFrom: [
    'src/core/**/*.{ts,tsx}',
    'src/features/*/domain/**/*.{ts,tsx}',
    'src/features/*/application/**/*.{ts,tsx}',
    'src/features/*/infrastructure/**/*.{ts,tsx}',
    // El tema es configuración visual por app, sin lógica que probar.
    '!src/core/theme/**',
    // La copia literal del motor se prueba con su paridad (tests/core/motor), no por cobertura de líneas.
    '!src/core/motor/engine/**',
  ],
  coverageThreshold: {
    global: { statements: 80, branches: 80, functions: 80, lines: 80 },
  },
};
