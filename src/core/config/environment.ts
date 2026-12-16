/**
 * Public runtime configuration injected by Expo at build time.
 * EXPO_PUBLIC_* values end up inside the binary, so none of them can be a secret.
 * Outside dev the backend host must use https.
 *
 * @author Juan David Romero
 * @version 1.0.0
 */

export type AppEnvironment = 'dev' | 'qas' | 'prd';

export type Environment = {
  readonly appEnvironment: AppEnvironment;
  // Login, catálogos y registro de la instalación.
  readonly apiBaseUrl: string;
  // Servicio HPP (envío de atenciones). Misma máquina y ambiente; el prefijo puede ser otro.
  readonly hppBaseUrl: string;
};

// Lleva solo el nombre de la variable: la pantalla de error nunca debe mostrar valores.
export type ConfigurationError = Error & {
  readonly kind: 'configuration';
  readonly variable: string;
};

type RawEnvironment = Readonly<Record<string, string | undefined>>;

const API_VERSION = 'v1';

const configurationError = (variable: string, message: string): ConfigurationError =>
  Object.assign(new Error(message), { kind: 'configuration' as const, variable });

export const isConfigurationError = (value: unknown): value is ConfigurationError =>
  value instanceof Error &&
  'kind' in value &&
  value.kind === 'configuration' &&
  'variable' in value &&
  typeof value.variable === 'string';

const requireValue = (raw: RawEnvironment, name: string): string => {
  const value = raw[name];
  if (!value) {
    throw configurationError(name, `Missing environment variable ${name}`);
  }
  return value;
};

const parseAppEnvironment = (value: string): AppEnvironment => {
  if (value === 'dev' || value === 'qas' || value === 'prd') {
    return value;
  }
  throw configurationError('EXPO_PUBLIC_APP_ENV', `Invalid EXPO_PUBLIC_APP_ENV: ${value}`);
};

const DEFAULT_PATH_PREFIX = 'backend';
const PATH_PREFIX = /^[A-Za-z0-9_-]+$/;

// Segmento antes del ambiente: `backend` (login y servicios de otros equipos; también el local) o `hpp` (servicio HPP en AWS).
const parsePathPrefix = (
  value: string | undefined,
  variable: string,
  fallback: string = DEFAULT_PATH_PREFIX,
): string => {
  if (!value) {
    return fallback;
  }
  if (!PATH_PREFIX.test(value)) {
    throw configurationError(variable, `Invalid ${variable}`);
  }
  return value;
};

const toBaseUrl = (host: string, prefix: string, appEnvironment: AppEnvironment): string =>
  `${host.replace(/\/+$/, '')}/${prefix}/${appEnvironment}/${API_VERSION}`;

// Fuera de dev, un host sin https enviaría credenciales y tokens sin cifrar. El mensaje no lleva el valor.
const requireSecureHost = (host: string, appEnvironment: AppEnvironment): string => {
  if (appEnvironment !== 'dev' && !/^https:\/\//i.test(host)) {
    throw configurationError(
      'EXPO_PUBLIC_API_HOST',
      `EXPO_PUBLIC_API_HOST must use https:// in ${appEnvironment}`,
    );
  }
  return host;
};

export const loadEnvironment = (raw: RawEnvironment): Environment => {
  const appEnvironment = parseAppEnvironment(requireValue(raw, 'EXPO_PUBLIC_APP_ENV'));
  const host = requireSecureHost(requireValue(raw, 'EXPO_PUBLIC_API_HOST'), appEnvironment);
  const prefix = parsePathPrefix(raw.EXPO_PUBLIC_API_PATH_PREFIX, 'EXPO_PUBLIC_API_PATH_PREFIX');
  // Sin prefijo propio, HPP cuelga del mismo que el resto (caso local: un solo enrutador).
  const hppPrefix = parsePathPrefix(
    raw.EXPO_PUBLIC_HPP_PATH_PREFIX,
    'EXPO_PUBLIC_HPP_PATH_PREFIX',
    prefix,
  );
  return {
    appEnvironment,
    apiBaseUrl: toBaseUrl(host, prefix, appEnvironment),
    hppBaseUrl: toBaseUrl(host, hppPrefix, appEnvironment),
  };
};

// Expo solo sustituye process.env.EXPO_PUBLIC_* cuando se accede por nombre; pasar process.env completo no funciona.
export const getEnvironment = (): Environment =>
  loadEnvironment({
    EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
    EXPO_PUBLIC_API_HOST: process.env.EXPO_PUBLIC_API_HOST,
    EXPO_PUBLIC_API_PATH_PREFIX: process.env.EXPO_PUBLIC_API_PATH_PREFIX,
    EXPO_PUBLIC_HPP_PATH_PREFIX: process.env.EXPO_PUBLIC_HPP_PATH_PREFIX,
  });
