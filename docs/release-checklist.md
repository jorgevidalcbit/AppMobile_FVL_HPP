# Lista de salida a producción · App HPP

**Versión del documento:** 1.0.0 · **Unidad que lo origina:** UoW-HU-01 (tramo F, paso 94)
**Cuándo se usa:** antes de compilar para **qas** o **prd** y antes de publicar en una tienda. Mientras no estén todos los puntos de la sección 1 marcados, **no se publica**.

> Esta lista no cambia el alcance de la app. Reúne lo que quedó pendiente a propósito durante el desarrollo y las confirmaciones que debe dar la Fundación Valle del Lili.

## 1. Bloqueantes (sin esto no se publica)

| # | Punto | Cómo se hace y cómo se comprueba |
|---|---|---|
| 1 | **Retirar el registro HTTP temporal (RNF-11)** | Es solo para depurar contra el backend local. Se borra el archivo `src/core/network/http-log.ts` y su prueba `tests/core/network/http-log.test.ts`, se quitan sus usos en `src/core/network/http-client.ts` y `src/core/network/authenticated-http-client.ts` (y la prueba que los verifica) y la variable `EXPO_PUBLIC_HTTP_LOG` del `README.md`. **Comprobación:** `grep -rn "http-log\|HTTP_LOG" src app tests README.md .env.example` no imprime nada, y `npm run typecheck` y `npm test` siguen en verde. En una compilación de release ya es inerte aunque la variable exista, pero el archivo no debe viajar. |
| 2 | **Rotar las claves publicadas** | `Back_FVL_Login/.env` estuvo versionado y publicado en GitHub. Seguir `aidlc-docs/construction/uow-hu-01/code/secret-rotation-list.md` (solo nombres de variables) y confirmar con quien tiene el `.env` real que se rotó todo lo secreto. El historial no se reescribió: rotar es la única medida que cierra el riesgo. |
| 3 | **Confirmar el identificador de la app** | `co.fvl.hpp` (`src/core/theme/brand.ts`, `bundleId`) es **provisional**. Cambiarlo después de publicar invalida instalaciones y llaves del almacén seguro. La Fundación confirma el identificador de iOS y de Android antes del primer build para tiendas. |
| 4 | **Variables del ambiente de destino** | `EXPO_PUBLIC_APP_ENV` en `qas` o `prd`, y `EXPO_PUBLIC_API_HOST` con **https://** (la app lo exige en qas y prd). Sin credenciales, tokens ni API Keys: todo `EXPO_PUBLIC_*` queda dentro del binario. |
| 5 | **Firma y distribución** | Seguir los lineamientos técnicos de la Fundación (sección «Git, releases y publicación»): firmar con llaves protegidas y de acceso restringido; distribuir por pruebas internas, pruebas cerradas y producción; registrar el APK/AAB y el IPA asociados a la versión; publicar con cuentas oficiales de App Store y Google Play (una cuenta de tercero solo con acuerdo formal) y registrar la cuenta elegida en el acta de cierre. |
| 6 | **Cifrado de la base en el build nativo** | La app se compila con SQLCipher (`expo-sqlite` con `useSQLCipher: true` en `app.config.ts`). Expo Go no sirve. Comprobar P1 de `aidlc-docs/construction/uow-hu-01/code/manual-verification-device.md` sobre el binario que se va a publicar. |
| 7 | **Verificación local y en dispositivo hechas** | `npm ci`, `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run test:coverage` (cobertura ≥ 80 % en core y en dominio, aplicación e infraestructura) en verde; pruebas P1 a P13 de la guía de dispositivo con resultado anotado; flujos Maestro de `e2e/maestro/` en verde. |

## 2. Identidad y textos (confirma la Fundación)

| # | Punto | Estado hoy |
|---|---|---|
| 8 | Nombre visible, ícono, ícono adaptativo de Android y pantalla inicial | Plantilla: `brand.appName = 'HPP'`, imágenes de `assets/` de la plantilla. Falta el arte oficial |
| 9 | Color de la pantalla inicial (`splashBackground`) y su tiempo mínimo visible | Marcados `PENDIENTE` en `brand.ts` |
| 10 | Textos legales: términos y autorización de datos | **Textos oficiales incorporados el 2026-12-17** (`terms-content.ts`, `data-authorization-content.ts`, `platform-terms-content.ts`; fuente y observaciones en `aidlc-docs/construction/textos-legales/`). Falta que jurídica confirme que la autorización (redactada para la Plataforma Educativa CLIC) cubre la app HPP, decida dónde se muestran los términos de la plataforma y defina cómo se registra la versión aceptada |
| 11 | Nombre del paquete de npm | `package.json` dice `fvl-app`; no afecta a la app instalada, pero conviene alinearlo |
| 12 | Etiqueta de la pantalla de PIN | Dice «Usar correo»; el diseño dice «Olvidé mi PIN» |
| 13 | EX-17 «Usuario no registrado.» frente a CA-E05.6 (mensaje genérico) | Se aplica el criterio de aceptación (mensaje genérico); la Fundación confirma |
| 14 | Visibilidad de las acciones del carril por nivel de complejidad (V-02) | Propuesta: baja complejidad solo ayudas de severidad; mediana/alta, las cinco acciones. Se valida con la Fundación antes de la HU que las activa |

## 3. Datos de pacientes y secretos (se vuelve a comprobar en cada release)

- La app **no** pide ni guarda nombre, documento ni contacto de la paciente: la atención se identifica solo por el código `HPP-XXXX-XXXX`.
- Tokens, API Key de la instalación y verificador del PIN viven **solo** en el almacén seguro (`expo-secure-store`); nunca en SQLite, en registros ni en `console`.
- `.env` no se versiona (`.gitignore`); `.env.example` solo trae nombres.
- Los commits del repositorio no llevan atribución de herramientas de IA (RNF-31).

## 4. Después de publicar

- Crear el tag `vX.Y.Z` en el merge a `main` y actualizar `CHANGELOG.md`.
- Anotar la versión, el AAB/IPA y la cuenta de tienda usada.
- Hacer una prueba de humo en un teléfono con el build de la tienda: inicio de sesión → PIN → «Iniciar atención» → nivel → atención creada.
