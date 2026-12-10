# Pruebas de extremo a extremo (Maestro) · HU-01 a HU-04, HU-06 y HU-07

Flujos que manejan la app **instalada en un simulador, emulador o teléfono** para comprobar lo que las pruebas de Jest no pueden: la pantalla real, el teclado de PIN, el modo sin red y la cabecera fija.
Los flujos solo tocan elementos por su `testID`; no leen ni escriben datos de pacientes.

> Estos flujos **no se han ejecutado todavía**: se escribieron sin acceso a un simulador ni a un teléfono. Si uno falla, lo más probable es un `testID` o un texto que cambió; los que usan están en la sección 7.

## 1. Qué hace cada flujo

| Archivo | Qué comprueba | Criterios |
|---|---|---|
| `01-iniciar-atencion-baja.yaml` | Pantalla de nivel sin nada preseleccionado, fecha y hora visibles; se crea la atención de baja complejidad y el carril muestra solo las ayudas de severidad | CA-01.1, CA-01.3, CA-01.5, CA-01.6 |
| `02-sin-nivel-msg01.yaml` | Sin nivel aparece MSG-01 y no se crea nada; al elegir nivel el mensaje desaparece; «Volver» no crea nada | CA-01.2 |
| `03-sin-red-crea-atencion.yaml` | Sin conexión la atención se crea y queda guardada o pendiente de enviar; aparece en el inicio con «Continuar» | CA-01.7 |
| `04-pin-sin-red.yaml` | Sin conexión un PIN incorrecto se avisa y uno correcto entra | E-05 |
| `05-cabecera-persistente.yaml` | Al desplazar el contenido, el nivel y el código siguen visibles | E-06, CA-01.5 |
| `06-iniciar-atencion-media-alta.yaml` | Atención de mediana/alta complejidad: las cinco acciones, con «Gases arteriales» | CA-01.4 |
| `07-datos-paciente.yaml` | P-02: fecha obligatoria (MSG-02), fecha futura (MSG-03), edad al escribir, peso fuera de rango con «Corregir», guardado y edición desde el resumen | CA-02.1, CA-02.2, CA-02.5, CA-02.6, CA-02.7 |
| `08-evaluacion-clinica.yaml` | P-03 y P-04: campos obligatorios (MSG-02), TAD menor que TAS (MSG-05), valor fuera de rango con «Corregir» (MSG-04), IC en tiempo real, hemoglobina con casillas excluyentes, resumen, «Corregir datos» que conserva lo escrito, «Confirmar» y el resumen de la atención con la evaluación | CA-03.1 a CA-03.13 |
| `09-resultado-diagnostico.yaml` | P-05: atención sin criterio («No cumple con la definición»), «Reevaluar» con el borrador vacío, resumen con el resultado, «Cerrar atención» con MSG-31 («Cancelar» la deja abierta, «Cerrar» la cierra y la saca de la lista); atención con criterio B (hemorragia confirmada, aviso del Hospital Padrino, hora, «Ver severidad», resumen con el criterio) | CA-04.2, CA-04.7 a CA-04.9, CA-04.12 |
| `10-estadio-hemorragia.yaml` | P-06: atención con 600 mL e IC 1,10 (estadio II por IC y I por volumen, gana el mayor), aviso de las reglas «Estadio II. Inicie manejo inmediato.», estadio en la cabecera fija, «Iniciar manejo inmediato» que abre la pantalla provisional del manejo («El manejo del estadio llega con la historia HU-11.») y «Volver» que regresa; atención con 400 mL por criterio B e IC 0,85 (estadio I y «sin estadio» por volumen) | CA-07.1 a CA-07.4, CA-07.7, CA-07.9, D7-13 |
| `11-reevaluacion-historial.yaml` | Reevaluación desde P-06 con la cabecera fija: «Reevaluar» y «Historial», IC 0,80 que calcula estadio I y deja la atención en II con MSG-12 bajo la cabecera (se cierra con «Cerrar»), historial P-13 con la medición más reciente primero, su resultado y su estadio, y una reevaluación con IC 1,50 que sube a estadio III, abre la pantalla provisional del manejo y dice MSG-11 | CA-06.2, CA-06.3, CA-06.10, CA-E09.1, CA-E09.3, CA-E09.4 |
| `subflows/entrar-con-pin.yaml` | Lo usan los demás: abre la app sin borrar su estado y escribe el PIN | (apoyo) |
| `subflows/capturar-datos-paciente.yaml` | Llena P-02 con 15/03/1995 y 65,5 kg y pulsa «Continuar»; lo usan los flujos 01, 03, 05, 06, 07 y 08, porque tras elegir el nivel la primera pantalla ahora es P-02 | (apoyo) |
| `subflows/omitir-evaluacion.yaml` | Tras guardar los datos de la paciente la app abre la evaluación clínica (HU-03): este subflujo pulsa «Volver» para llegar al resumen de la atención; lo usan los flujos 01, 03, 05, 06 y 07 | (apoyo) |

## 2. Antes de empezar (una sola vez)

La app tiene que estar **instalada, con una sesión iniciada y un PIN creado** en el equipo donde corran los flujos. Maestro no hace el registro ni el ingreso con código del correo: eso usa un código que llega por correo.

1. Abra la aplicación **Terminal** (en Mac: Cmd + Espacio, escriba «Terminal» y Enter).
2. Entre a la carpeta de la app: `cd "/Users/test/Documents/ReactProjects/Valle Lili/AppMobile_FVL_HPP"` y Enter. Compruebe con `pwd` que termina en `AppMobile_FVL_HPP`.
3. Instale las dependencias, si no lo hizo: `npm ci` y Enter.
4. Compile e instale la app de desarrollo:
   - iOS (simulador): `npm run ios` y Enter. Xcode debe estar instalado y abierto al menos una vez.
   - Android (emulador o teléfono): `npm run android` y Enter. Android Studio debe estar instalado con un emulador creado, o el teléfono conectado por USB con «Depuración USB» activada.
5. Cuando la app abra, inicie sesión **a mano**: correo, código de 6 caracteres que llega al correo y cree un PIN de 4 dígitos. Anote el PIN.
6. Cierre la app y déjela instalada. **No** la desinstale ni borre sus datos: los flujos entran con ese PIN y dependen de esa sesión.

## 3. Instalar Maestro (una sola vez)

1. En la Terminal (cualquier carpeta), compruebe Java: `java -version` y Enter. Maestro necesita Java 17 o superior. Si dice «command not found», instale Java 17 (por ejemplo, con Homebrew: `brew install openjdk@17`) y abra una Terminal nueva.
2. Instale Maestro: `curl -fsSL "https://get.maestro.mobile.dev" | bash` y Enter.
3. Cierre la Terminal y abra una nueva (para que encuentre el comando `maestro`).
4. Compruebe: `maestro --version` y Enter. Debe imprimir un número de versión.

Maestro maneja **simuladores de iOS** y **emuladores o teléfonos Android**. No maneja un iPhone físico.

## 4. Correr los flujos

1. Deje corriendo **un solo** dispositivo: el simulador de iOS abierto, o el emulador Android abierto, o el teléfono Android conectado. Con dos a la vez Maestro pide elegir.
2. En la Terminal, entre a la carpeta de la app (paso 2 de la sección 2).
3. Corra un flujo, cambiando `1 2 3 4` por **su PIN**, un dígito en cada variable:

   ```bash
   maestro test e2e/maestro/01-iniciar-atencion-baja.yaml \
     -e PIN_1=1 -e PIN_2=2 -e PIN_3=3 -e PIN_4=4
   ```

4. Para el flujo 04 agregue además cuatro dígitos que **no** sean su PIN (si su PIN es 1234, sirve 9999):

   ```bash
   maestro test e2e/maestro/04-pin-sin-red.yaml \
     -e PIN_1=1 -e PIN_2=2 -e PIN_3=3 -e PIN_4=4 \
     -e BAD_1=9 -e BAD_2=9 -e BAD_3=9 -e BAD_4=9
   ```

5. Para correr todos en orden (cada uno crea atenciones de prueba en el equipo):

   ```bash
   maestro test e2e/maestro \
     -e PIN_1=1 -e PIN_2=2 -e PIN_3=3 -e PIN_4=4 \
     -e BAD_1=9 -e BAD_2=9 -e BAD_3=9 -e BAD_4=9
   ```

6. Resultado: cada paso sale con una marca verde (✅) y al final «Flow Passed». Si falla, Maestro imprime el paso y guarda una captura en `~/.maestro/tests/`.

**Cuidado con el PIN:** cinco PIN incorrectos seguidos bloquean el acceso un rato (30 s, luego más). El flujo 04 escribe un solo PIN incorrecto. Si lo corre varias veces seguidas sin acertar entre medias, se acumulan fallos.

## 5. Sin conexión (flujos 03 y 04)

- **Android:** los flujos activan y desactivan el modo avión solos (`setAirplaneMode`). Si un flujo falla a la mitad, el modo avión puede quedar encendido: apáguelo desde los ajustes rápidos del dispositivo.
- **Simulador de iOS:** Maestro no controla la red. Antes de correr el flujo, **apague el Wi-Fi del Mac** (icono de Wi-Fi arriba a la derecha → apagar) y, al terminar, vuélvalo a encender. El simulador usa la red del Mac.
- **iPhone físico:** no se puede con Maestro; use `code/manual-verification-device.md` (pruebas P2 a P4).

## 6. Si un flujo falla

| Síntoma | Qué mirar |
|---|---|
| «Element not found: id: pin-pad-digit-…» | La app no abrió en la pantalla de PIN: no hay sesión o PIN creado (sección 2, paso 5), o la app quedó en otra pantalla. Ciérrela y repita |
| «Element not found: start-attention-button» tras el PIN | El PIN de las variables no es el correcto, o hay un aviso de bloqueo por intentos fallidos |
| Falla solo el flujo 03 en el estado de envío | El estado puede ser «Guardado en este equipo» o «Pendiente de enviar»; el flujo acepta los dos. Si aparece «Error», hay un fallo real del envío |
| Falla el texto «Hospital de baja complejidad» | El texto cambió: se define en `src/features/atencion/presentation/header-texts.ts` (`LEVEL_LABELS`) |

## 7. `testID` que usan los flujos

`pin-pad-digit-0`…`9`, `pin-wrong-notice`, `start-attention-button`, `new-attention-screen`, `new-attention-submit`, `new-attention-cancel`, `level-selector`, `level-low`, `level-medium-high`, `level-error`, `visit-date-time`, `attention-summary-screen`, `attention-summary-back`, `header-level`, `header-code`, `sync-state-badge-{estado}`, `lane-action-{accion}` (`severity-aids`, `arterial-gases`, `tamponade-test`, `surgical-control`, `massive-transfusion-package`), `home-open-attentions`; de HU-02: `patient-data-screen`, `birth-date-field`, `birth-day`, `birth-month`, `birth-year`, `patient-weight`, `birth-date-error`, `weight-error`, `age-label`, `range-confirmation`, `range-confirm`, `range-correct`, `patient-data-submit`, `patient-data-cancel`, `attention-summary-edit-patient`, `summary-birth-date`, `summary-age`, `summary-weight`; de HU-03: `evaluation-screen`, `evaluation-bleeding-ml`, `evaluation-bleeding-time-LESS_THAN_2H`, `evaluation-systolic`, `evaluation-diastolic`, `evaluation-heart-rate`, `evaluation-temperature`, `evaluation-hemoglobin`, `hemoglobin-under-10`, `hemoglobin-not-available`, `shock-index-value`, `range-warnings`, `range-confirm`, `range-correct`, `evaluation-review`, `evaluation-cancel`, `evaluation-summary-screen`, `evaluation-summary-confirm`, `evaluation-summary-correct`, `attention-summary-start-evaluation`, `summary-evaluation-bleeding`; de HU-04: `diagnosis-screen`, `diagnosis-loading`, `diagnosis-banner`, `diagnosis-title`, `diagnosis-message`, `diagnosis-criterion`, `diagnosis-contact-notice`, `diagnosis-confirmed-at`, `diagnosis-view-severity`, `diagnosis-reevaluate`, `diagnosis-close`, `diagnosis-close-dialog`, `diagnosis-close-confirm`, `diagnosis-close-cancel`, `diagnosis-back`, `diagnosis-undetermined`, `diagnosis-evaluate`, `diagnosis-rules-unavailable`, `diagnosis-error`, `diagnosis-retry`, `summary-diagnosis`, `attention-summary-view-diagnosis`, `summary-closed`; de HU-07: `severity-screen`, `severity-loading`, `severity-banner`, `severity-stage`, `severity-message`, `severity-by-ic`, `severity-by-volume`, `severity-findings`, `severity-start-management`, `severity-back`, `severity-undetermined`, `severity-rules-unavailable`, `severity-error`, `severity-retry`, `header-stage`; de HU-06 y E-09: `header-action-reevaluate`, `header-action-history`, `attention-notice`, `attention-notice-text`, `attention-notice-close`, `history-screen`, `history-loading`, `history-table`, `history-header`, `history-row-{n}`, `history-cell-{n}-{columna}` (`dateTime`, `volume`, `systolic`, `diastolic`, `heartRate`, `shockIndex`, `result`, `stage`), `history-stage-note`, `history-empty`, `history-steps-empty`, `history-back`, `history-retry`, `history-error`, `history-rules-unavailable`. De la pantalla provisional del manejo (HU-07): `management-pending-screen`, `management-pending-text`, `management-pending-back`.
Siguen el patrón `{componente}-{rol}`; no los cambie sin actualizar estos flujos.

## 8. Capturas de pantalla (no es una prueba)

`e2e/capturas/capturas-pantallas.yaml` recorre la app como el flujo 10 (atención de 600 mL, estadio II) y guarda una imagen PNG en cada pantalla: PIN, inicio, P-01, P-02, P-03, resumen de la evaluación, P-05, P-06, la pantalla provisional del manejo y resumen de la atención (14 imágenes). Está en otra carpeta para que `maestro test e2e/maestro` no la corra con las pruebas. Con la app instalada, con sesión y PIN y un solo dispositivo encendido:

```bash
bash probar-hpp.sh capturas 1234
```

(desde la carpeta «Valle Lili»; cambie `1234` por su PIN). Las imágenes quedan en `capturas-hpp/`, junto a `probar-hpp.sh`, y la carpeta se abre sola en el Finder. Cada corrida crea una atención de prueba. Si `hideKeyboard` falla en su dispositivo, borre esas líneas del flujo. Nunca se ha ejecutado: si falla un paso, lo más probable es un `testID` o el desplazamiento de la pantalla, igual que en los demás flujos.
