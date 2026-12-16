/**
 * Composition root of the authentication feature: wires storage, HTTP clients, offline
 * services and use cases into a single lazily built instance.
 *
 * @author Juan David Romero
 * @version 1.2.0
 */

import type { AxiosAdapter, AxiosInstance } from 'axios';

import { getEnvironment, type Environment } from '../../../core/config/environment';
import { createAuthenticatedHttpClient } from '../../../core/network/authenticated-http-client';
import { createHttpClient } from '../../../core/network/http-client';
import { singleFlight } from '../../../core/network/single-flight';
import { createDeviceSyncTriggerSource } from '../../../core/sync/device-sync-trigger';
import {
  createSyncRunner,
  type SyncReason,
  type SyncRequestResult,
  type SyncRunner,
} from '../../../core/sync/sync-runner';
import type { SyncTriggerSource } from '../../../core/sync/sync-trigger';
import { createInstallationKeyStore } from '../../../core/security/installation-key-store';
import { createInstallationKeys } from '../../../core/security/installation-registration';
import { secureStorage, type SecureStorage } from '../../../core/storage/secure-storage';
import {
  createHttpOutboxTransport,
  getOfflineServices,
  type OfflineServices,
  type OutboxCycleResult,
  type OutboxTransport,
} from '../../offline';
import { bootstrapSession } from '../application/bootstrap-session';
import type {
  CatalogRepository,
  EmailCodeRepository,
  InstallationMarker,
  LocalDataStore,
  PendingSyncCounter,
  PinHasher,
} from '../application/ports';
import { signOut } from '../application/logout';
import { enrollPin, readPinLock, unlockWithPin } from '../application/pin-access';
import { attemptRefresh, type RefreshOutcome } from '../application/refresh-session';
import { confirmEmail, registerAccount, resendConfirmation } from '../application/register-account';
import { restoreSession } from '../application/restore-session';
import { signInWithEmailCode, startEmailSignIn } from '../application/sign-in-with-email-code';
import { syncSessionIfNeeded, type SessionSyncOutcome } from '../application/sync-session';
import { createSyncStatusChannel } from '../application/sync-status-channel';
import type { SyncStatus } from '../domain/auth-types';
import { EMAIL_CODE_POLICY } from '../domain/email-code-policy';
import { securityPolicy, type SecurityPolicy } from '../domain/security-policy';
import { createCredentialsAuthRepository } from './credentials-auth-repository';
import { cryptoPinHasher } from './crypto-pin-hasher';
import { createDocumentInstallationMarker } from './document-installation-marker';
import { createHttpCatalogRepository } from './http-catalog-repository';
import { createHttpEmailCodeRepository } from './http-email-code-repository';
import { createHttpRegistrationRepository } from './http-registration-repository';
import { createLegacyCredentialCleaner } from './legacy-credential-cleaner';
import { createSecureEnrolledUserStore } from './secure-enrolled-user-store';
import { createSecurePinStore } from './secure-pin-store';
import { createSecureTokenStore } from './secure-token-store';

const INSTALLATION_NAME = 'Aplicacion movil';

export type AuthServices = {
  readonly bootstrap: ReturnType<typeof bootstrapSession>;
  readonly checkSync: ReturnType<typeof restoreSession>;
  readonly enrollPin: ReturnType<typeof enrollPin>;
  readonly unlockWithPin: ReturnType<typeof unlockWithPin>;
  // Cuánto falta para poder intentar el PIN de nuevo (0 sin bloqueo); el bloqueo sobrevive a un reinicio.
  readonly pinLockRemaining: ReturnType<typeof readPinLock>;
  readonly signOut: ReturnType<typeof signOut>;
  readonly subscribeSyncStatus: ReturnType<typeof createSyncStatusChannel>['subscribe'];
  // Cliente con Bearer, X-API-Key y renovación ante 401, para las features que llamen al backend.
  readonly httpClient: AxiosInstance;
  // Renueva la sesión si hace falta y publica el resultado en el canal de sincronización.
  readonly syncSession: (current: SyncStatus) => Promise<SessionSyncOutcome>;
  // Ejecuta la tarea al volver la red o la app a primer plano (con espera mínima); devuelve cómo desuscribirse.
  // La tarea registrada también atiende lo que se pida con `requestSync`.
  readonly onSyncTrigger: (task: (reason: SyncReason) => Promise<unknown>) => () => void;
  // Pide una pasada de sincronización: al abrir la app, a mano o al terminar de guardar. Las automáticas
  // respetan la espera mínima; la manual y la de tras guardar no. `unavailable`: aún no hay tarea registrada.
  readonly requestSync: (reason: SyncReason) => SyncRequestResult | 'unavailable';
  // Envía la cola de salida con esta sesión; sin tokens no hay a nombre de quién enviar y devuelve null.
  readonly syncOutbox: () => Promise<OutboxCycleResult | null>;
  // Registra la instalación si aún no tiene API Key; sin red falla y el login lo reintenta.
  readonly ensureInstallation: () => Promise<void>;
  readonly requestEmailCode: EmailCodeRepository['requestCode'];
  readonly signInWithEmailCode: ReturnType<typeof signInWithEmailCode>;
  readonly startEmailSignIn: ReturnType<typeof startEmailSignIn>;
  readonly catalog: CatalogRepository;
  readonly registerAccount: ReturnType<typeof registerAccount>;
  readonly confirmEmail: ReturnType<typeof confirmEmail>;
  // Código de confirmación nuevo para una cuenta que no lo recibió o cuyo código venció.
  readonly resendConfirmation: ReturnType<typeof resendConfirmation>;
};

export type AuthServicesDeps = {
  readonly environment: Environment;
  readonly storage: SecureStorage;
  readonly now: () => number;
  readonly hasher?: PinHasher;
  readonly policy?: SecurityPolicy;
  readonly offline?: OfflineServices;
  readonly marker?: InstallationMarker;
  readonly syncTriggerSource?: SyncTriggerSource;
  // Solo para pruebas: transporte de red de todos los clientes HTTP del feature.
  readonly httpAdapter?: AxiosAdapter;
  // Solo para pruebas: fija el código aleatorio del sondeo del correo registrado.
  readonly probeCode?: () => Promise<string>;
};

export const createAuthServices = (deps: AuthServicesDeps): AuthServices => {
  const {
    now,
    hasher = cryptoPinHasher,
    policy = securityPolicy,
    marker = createDocumentInstallationMarker(),
  } = deps;
  // En diferido: la base local solo se abre cuando algo la necesita, nunca al construir los servicios.
  const offline = (): OfflineServices => deps.offline ?? getOfflineServices();
  const pendingSync: PendingSyncCounter = { count: () => offline().countPending() };
  const tokenStore = createSecureTokenStore(deps.storage);
  const userStore = createSecureEnrolledUserStore(deps.storage);
  const pinStore = createSecurePinStore(deps.storage);
  const legacyCredential = createLegacyCredentialCleaner(deps.storage);
  const installationKey = createInstallationKeyStore(deps.storage);
  const localData: LocalDataStore = { clearAll: () => offline().clearAll() };
  const baseUrl = deps.environment.apiBaseUrl;
  // El registro va sin X-API-Key: es justamente para obtenerla.
  const installationKeys = createInstallationKeys({
    http: createHttpClient({
      baseUrl,
      getApiKey: async () => null,
      getAccessToken: async () => null,
      adapter: deps.httpAdapter,
    }),
    store: installationKey,
    appName: INSTALLATION_NAME,
  });
  // Refresh, registro y catálogos no envían el Bearer; el logout lo agrega él mismo. La API Key se
  // registra antes de cualquier llamada si falta.
  const apiKeyHttp = createHttpClient({
    baseUrl,
    getApiKey: installationKeys.ensure,
    getAccessToken: async () => null,
    renewApiKey: installationKeys.renew,
    adapter: deps.httpAdapter,
  });
  const repository = createCredentialsAuthRepository({ http: apiKeyHttp, now });
  const registration = createHttpRegistrationRepository({ http: apiKeyHttp });
  const emailCodes: EmailCodeRepository = createHttpEmailCodeRepository({
    http: apiKeyHttp,
    now,
    probeCode: deps.probeCode,
  });
  const syncChannel = createSyncStatusChannel();
  const attemptRenewal = attemptRefresh({
    repository,
    tokenStore,
    userStore,
    now,
  });
  // Una sola renovación a la vez: con rotación de refresh tokens, dos en paralelo invalidarían la sesión.
  const refresh = singleFlight(async (): Promise<RefreshOutcome> => {
    const { outcome, sessionInvalid } = await attemptRenewal();
    if (sessionInvalid) {
      await Promise.allSettled([tokenStore.clear(), pinStore.clear()]);
      syncChannel.publish('session-closed');
    }
    return outcome;
  });
  const httpClient = createAuthenticatedHttpClient({
    baseUrl,
    getApiKey: installationKey.load,
    renewApiKey: installationKeys.renew,
    adapter: deps.httpAdapter,
    getAccessToken: async () => (await tokenStore.load())?.accessToken ?? null,
    refreshSession: refresh,
    onSessionRejected: () => syncChannel.publish('reauth-required'),
    onSessionRefreshed: () => syncChannel.publish('sync-ok'),
  });
  const endDeps = {
    repository,
    tokenStore,
    userStore,
    pinStore,
    pendingSync,
    localData,
    now,
  };
  // El envío de atenciones va al servicio HPP, que cuelga de otro prefijo; comparte API Key y sesión.
  const hppHttpClient = createAuthenticatedHttpClient({
    baseUrl: deps.environment.hppBaseUrl,
    getApiKey: installationKey.load,
    renewApiKey: installationKeys.renew,
    adapter: deps.httpAdapter,
    getAccessToken: async () => (await tokenStore.load())?.accessToken ?? null,
    refreshSession: refresh,
    onSessionRejected: () => syncChannel.publish('reauth-required'),
    onSessionRefreshed: () => syncChannel.publish('sync-ok'),
  });
  const outboxTransport: OutboxTransport = createHttpOutboxTransport(() => hppHttpClient);
  const syncOutbox = async (): Promise<OutboxCycleResult | null> =>
    (await tokenStore.load())
      ? offline().sync({
          transport: outboxTransport,
          onUnauthorized: () => syncChannel.publish('reauth-required'),
        })
      : null;
  // La pasada que atiende los disparos; la registra quien monta la sincronización (el layout raíz).
  let activeRunner: SyncRunner | null = null;
  const unlockPin = unlockWithPin({ pinStore, hasher, userStore, now, policy });
  const syncSessionNow = syncSessionIfNeeded({ tokenStore, refresh, now });
  const syncSession = async (current: SyncStatus): Promise<SessionSyncOutcome> => {
    const outcome = await syncSessionNow(current);
    if (outcome === 'refreshed') {
      syncChannel.publish('sync-ok');
    } else if (outcome === 'rejected') {
      syncChannel.publish('reauth-required');
    }
    return outcome;
  };

  return {
    bootstrap: bootstrapSession({
      marker,
      tokenStore,
      userStore,
      pinStore,
      legacyCredential,
      installationKey,
      localData,
    }),
    checkSync: restoreSession({ tokenStore, refresh, now }),
    enrollPin: enrollPin({ pinStore, hasher, userStore, now, policy }),
    unlockWithPin: async (pin) => {
      const outcome = await unlockPin(pin);
      // PIN o ventana sin red vencidos: se entra igual, y se avisa que hay que ingresar de nuevo.
      if (outcome.kind === 'unlocked' && outcome.requiresReauth) {
        syncChannel.publish('reauth-required');
      }
      return outcome;
    },
    pinLockRemaining: readPinLock({ pinStore, now, policy }),
    signOut: signOut(endDeps),
    subscribeSyncStatus: syncChannel.subscribe,
    httpClient,
    syncSession,
    onSyncTrigger: (task) => {
      const runner = createSyncRunner({ run: task, now });
      activeRunner = runner;
      const stop = (deps.syncTriggerSource ?? createDeviceSyncTriggerSource()).subscribe(
        (reason) => {
          runner.request(reason);
        },
      );
      return () => {
        stop();
        if (activeRunner === runner) {
          activeRunner = null;
        }
      };
    },
    requestSync: (reason) => activeRunner?.request(reason) ?? 'unavailable',
    syncOutbox,
    // La llave no sale de infraestructura: quien llama solo sabe si quedó registrada.
    ensureInstallation: async () => {
      await installationKeys.ensure();
    },
    requestEmailCode: emailCodes.requestCode,
    startEmailSignIn: startEmailSignIn({ emailCodes, tokenStore, userStore, pinStore, now }),
    signInWithEmailCode: signInWithEmailCode({
      emailCodes,
      tokenStore,
      userStore,
      pinStore,
      policy: EMAIL_CODE_POLICY,
      now,
    }),
    catalog: createHttpCatalogRepository(apiKeyHttp),
    registerAccount: registerAccount({ registration }),
    confirmEmail: confirmEmail({ registration, policy: EMAIL_CODE_POLICY }),
    resendConfirmation: resendConfirmation({ registration }),
  };
};

const memoize = <T>(build: () => T): (() => T) => {
  let cached: { readonly value: T } | null = null;
  return () => {
    cached ??= { value: build() };
    return cached.value;
  };
};

export const getAuthServices = memoize(() =>
  createAuthServices({ environment: getEnvironment(), storage: secureStorage, now: Date.now }),
);
