# Plantilla de login FVL

App móvil en Expo (React Native + TypeScript) que sirve de base de ingreso para las apps de FVL (HPP, AP, CPN): registro en una pantalla aparte (correo, rol, departamento, municipio, términos y autorización de datos, con confirmación del correo), inicio de sesión con correo y código de 6 caracteres enviado al correo (sin contraseña), PIN local de 4 dígitos por dispositivo para el acceso diario sin conexión, sesión de 60 días y base local cifrada con cola de sincronización.

## Requisitos

- Node.js 22 y npm 10.
- Xcode (simulador iOS) o Android Studio (emulador), para los builds de desarrollo.
- Un backend accesible (local o remoto) para la renovación de sesión, el cierre de sesión y la API Key de la instalación. El envío y la verificación del código usan `POST /auth/login` y `POST /auth/login/code`.

## Instalar y correr

```bash
npm install            # aplica patches/ automáticamente (postinstall)
cp .env.example .env   # completar EXPO_PUBLIC_APP_ENV y EXPO_PUBLIC_API_HOST
npx expo start
```

Metro lee `.env` solo al arrancar: después de cambiarlo, reiniciar con `npx expo start -c`.

## Variables de entorno

Ambas son obligatorias; si falta una o es inválida, la app no arranca y muestra "Configuración inválida". Quedan dentro del binario: nunca deben llevar credenciales, tokens ni API Keys.

```bash
# Ambiente del backend al que apunta la app: dev, qas o prd
EXPO_PUBLIC_APP_ENV=dev

# Host del backend sin barra final (https:// obligatorio en qas y prd)
EXPO_PUBLIC_API_HOST=http://localhost:3000
```

`EXPO_PUBLIC_HTTP_LOG` es **temporal y opcional**, solo para depurar contra el backend local: con `true` y `EXPO_PUBLIC_APP_ENV=dev` imprime en la consola de Metro una línea por petición HTTP (método, ruta, estado, duración y `error.codigo`), nunca cuerpos, cabeceras, tokens ni correos. Se retira antes de compilar para qas o prd (punto 1 de `docs/release-checklist.md`).

`EXPO_PUBLIC_PADRINO_PHONE` es **opcional**: el teléfono del Hospital Padrino que marca el botón «Contactar Hospital Padrino» (HU-13). Lo entrega la Fundación; solo dígitos, espacios, guiones, paréntesis y un `+` inicial. No es un secreto (queda dentro del binario) y se cambia sin tocar código. Sin él, el botón indica consultar el directorio de la institución. Tras cambiarlo, reinicie Metro con `npx expo start -c`.

## Verificar

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
```

## Atención HPP (HU-01)

Desde el inicio, **«Iniciar atención»** abre la pantalla de nivel de complejidad (`/atencion/nueva`): dos botones sin nada preseleccionado, fecha y hora de la visita de solo lectura y, sin nivel, el mensaje «Seleccione el nivel de complejidad del hospital para continuar.» sin crear nada. Con un nivel, la atención se guarda **en el dispositivo** (con o sin red), se pide una pasada de sincronización y se abre `/atencion/{id}` bajo la cabecera fija con el nivel y el código `HPP-XXXX-XXXX`. El nivel no se puede cambiar después. Las atenciones abiertas aparecen en el inicio con «Continuar».

La app no pide ni guarda nombre, documento ni contacto de la paciente.

## Versiones visibles en la aplicación

En la pestaña **Información** (`/dashboard/informacion`), la tarjeta **«Versiones del sistema»** muestra de forma visible y de solo lectura:

- **Aplicación (`App HPP`):** versión del *build* leída desde `app.config.ts` (`Constants.expoConfig?.version`, actualmente `1.0.0`).
- **Motor de reglas:** versión del motor embebido (`motorVersion` de `src/core/motor/engine/VERSION.json`, expuesta a través de `getRulesEngineVersions()` en `features/atencion`).
- **Reglas clínicas:** identificador del conjunto de parámetros/reglas activo (`rulesVersion`, p. ej. `HPP-PARAM-2026-12-03-borrador`).

## Teclado y desplazamiento en formularios

Todas las pantallas con campos de texto (`P-02` datos de la paciente, `P-03` evaluación clínica, `P-07` manejo inmediato, inicio de sesión por correo, registro y código de verificación) usan el hook compartido `useKeyboardInset` (`src/shared/hooks/use-keyboard-inset.ts`), que escucha `keyboardWillShow`/`keyboardWillHide` en iOS y `keyboardDidShow`/`keyboardDidHide` en Android (incluyendo Android 15+ *edge-to-edge*) y aplica `paddingBottom: keyboardInset` en el contenedor raíz para empujar el contenido desplazable y los botones inferiores por encima del teclado.

## Pruebas de extremo a extremo

Los flujos de Maestro están en `e2e/maestro/` y su instalación y uso, paso a paso desde cero, en `e2e/maestro/README.md`. La verificación manual en teléfono está en `aidlc-docs/construction/uow-hu-01/code/manual-verification-device.md` (carpeta hermana de esta app).

## Salida a producción

Antes de compilar para qas o prd o de publicar en una tienda, siga `docs/release-checklist.md`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm start` | Metro (`expo start`) |
| `npm run ios` / `npm run android` | Build de desarrollo e instalación en simulador o emulador |
| `npm run prebuild` | Genera `ios/` y `android/` (no se versionan) |
| `npm run typecheck` | TypeScript sin emitir |
| `npm run lint` | ESLint, incluidos los límites entre capas |
| `npm run format` / `npm run format:check` | Prettier |
| `npm test` / `npm run test:coverage` | Jest, con umbral de cobertura del 80 % |

## Convenciones

- Cada feature tiene `domain/`, `application/`, `infrastructure/` y `presentation/`; los puertos de un feature van juntos en `application/ports.ts`.
- El `StyleSheet.create` va al final del archivo de la pantalla o componente; un `*.styles.ts` aparte solo si lo importan dos o más archivos.
