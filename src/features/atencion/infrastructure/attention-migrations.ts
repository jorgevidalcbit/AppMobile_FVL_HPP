/**
 * Schema of the clinical core of an attention (version 2 of the local
 * database): attention, visit state changes, immutable clinical events and
 * the detail of the start event. There is no column for the patient's name,
 * document or phone (BR-DB-05). The outbox rebuild (version 3) comes after
 * this one because its foreign key points at `attention`.
 *
 * Version 4 (HU-02) adds the date of birth and the weight to the detail of the start event, one
 * correction per start event, and the audit of changes of critical data (E-07). The two columns
 * are null in every row that existed before (the original start event has no patient data).
 *
 * Version 5 (HU-03) adds the detail of the clinical evaluation, `event_measurement`: what was typed
 * in P-03 and the version of the rules it was confirmed with. The IC, the result and the stage are
 * not stored (they are recomputed with the engine, D3-07). Like every event, a measurement is
 * immutable and is never corrected. The ceilings are the same ones the server enforces (D3-12).
 *
 * Version 6 (HU-11) adds the detail of the team activation, `event_activation` (team defined and
 * leader), with its linear chain of corrections, and lets the audit of critical data record the leader.
 *
 * Version 7 (HU-12) adds the device state of the stopwatch: the milestones already delivered, the last
 * instant an attention was seen, the manual changes of the device clock and the device settings
 * (the preferences of the alert). None of it is clinical data and none of it is synchronized (D12-03).
 *
 * Version 10 (HU-15 and HU-16) widens `treatment_event` (created by version 9 for the steps A-B-C): it
 * admits the steps D and E, the selection of the 4T causes (the new `causes` column, never voided) and the
 * second-line measures. SQLite cannot change a CHECK, so the table is rebuilt keeping every row.
 *
 * @author Jorge Vidal Orozco
 * @version 1.7.0
 */

import type { Migration } from '../../offline/infrastructure/migrations';

const VISIT_STATES = "'OPEN', 'PAUSED', 'RESUMED', 'CLOSED'";
// Los techos de `domain/evaluation-limits.ts` y las listas de `domain/measurement-fields.ts`; una
// prueba de la migración compara ambos conjuntos para que no se desalineen.
const list = (values: readonly string[]): string => values.map((value) => `'${value}'`).join(', ');
const BLEEDING_METHODS = list(['GRADUATED_BAG', 'COMPRESS_WEIGHT', 'VISUAL_ESTIMATE']);
const BLEEDING_TIMES = list(['LESS_THAN_2H', 'TWO_HOURS_OR_MORE']);
const CONSCIOUSNESS_LEVELS = list(['NORMAL', 'AGITATED', 'CONFUSED', 'LETHARGIC']);
const SKIN_COLORS = list(['NORMAL', 'PALE_SWEATY', 'CYANOTIC']);
const CAPILLARY_REFILLS = list(['UP_TO_3S', 'OVER_3S']);
const HEMOGLOBIN_STATES = list(['UNDER_10', 'NOT_AVAILABLE']);
// Cuántas mediciones admite una atención (`MAX_MEASUREMENTS`).
const MEASUREMENT_LIMIT = 200;
// Cuántos eventos de activación admite una atención (`MAX_ACTIVATION_EVENTS`) y el largo del líder (`MAX_LEADER_LENGTH`).
const ACTIVATION_LIMIT = 100;
const LEADER_LIMIT = 40;
// Cuántos contactos con el Hospital Padrino admite una atención (`MAX_CONTACT_EVENTS`).
const CONTACT_LIMIT = 50;
// Cuántos eventos de los pasos A-B-C admite una atención (`MAX_TREATMENT_EVENTS`).
const TREATMENT_LIMIT = 200;
// La lista de elementos de la migración 9 (los pasos A-B-C): una migración ya publicada no cambia aunque el
// dominio crezca; la 10 la amplía.
const TREATMENT_ITEM_LIST = [
  'AIRWAY',
  'VENTILATION',
  'IV_ACCESS',
  'FLUID_BOLUS',
  'OXYTOCIN',
  'METHYLERGONOVINE',
  'MISOPROSTOL',
  'TRANEXAMIC_ACID',
  'LAB_REQUEST',
  'UTERINE_MASSAGE',
]
  .map((name) => `'${name}'`)
  .join(', ');
// La lista de la migración 10 (los pasos A a E y las medidas de segunda línea).
const TREATMENT_ITEM_LIST_V10 = [
  'AIRWAY',
  'VENTILATION',
  'IV_ACCESS',
  'FLUID_BOLUS',
  'OXYTOCIN',
  'METHYLERGONOVINE',
  'MISOPROSTOL',
  'TRANEXAMIC_ACID',
  'LAB_REQUEST',
  'UTERINE_MASSAGE',
  'DIAGNOSIS_4T',
  'CAUSES_4T',
  'AVOID_HYPOTHERMIA',
  'TANN',
  'AORTIC_COMPRESSION',
  'HEMOSTATIC_BALLOON',
]
  .map((name) => `'${name}'`)
  .join(', ');
const TREATMENT_MEDICINE_LIST = ['OXYTOCIN', 'METHYLERGONOVINE', 'MISOPROSTOL', 'TRANEXAMIC_ACID']
  .map((name) => `'${name}'`)
  .join(', ');

const EVENT_CLASSES = [
  'HPP_INICIO',
  'HPP_MEDICION',
  'HPP_DECISION',
  'HPP_ACTIVACION',
  'HPP_TAPONAMIENTO',
  'HPP_CONTROL',
  'HPP_AVANZADO',
  'HPP_ESTIMACION',
]
  .map((name) => `'${name}'`)
  .join(', ');

export const ATTENTION_MIGRATIONS: readonly Migration[] = [
  {
    version: 2,
    name: 'clinical-core',
    statements: [
      `CREATE TABLE attention (
        attention_id TEXT PRIMARY KEY,
        visit_id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        opened_at INTEGER NOT NULL,
        opened_offset_min INTEGER NOT NULL,
        closed_at INTEGER,
        closed_offset_min INTEGER,
        visit_state TEXT NOT NULL CHECK (visit_state IN (${VISIT_STATES})),
        current_step TEXT CHECK (current_step IS NULL OR length(current_step) <= 40),
        local_revision INTEGER NOT NULL DEFAULT 1 CHECK (local_revision >= 1),
        synced_revision INTEGER NOT NULL DEFAULT 0
          CHECK (synced_revision >= 0 AND synced_revision <= local_revision),
        server_version TEXT,
        conflict_server_version TEXT,
        conflict_summary TEXT,
        CHECK ((visit_state = 'CLOSED') = (closed_at IS NOT NULL)),
        CHECK ((closed_at IS NULL) = (closed_offset_min IS NULL))
      )`,
      // Las atenciones abiertas de un usuario se listan por estado y fecha.
      'CREATE INDEX attention_user_state ON attention (user_id, visit_state, opened_at)',
      `CREATE TABLE visit_state_change (
        id TEXT PRIMARY KEY,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        ord INTEGER NOT NULL CHECK (ord >= 1),
        state TEXT NOT NULL CHECK (state IN (${VISIT_STATES})),
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        reason TEXT CHECK (reason IS NULL OR length(reason) <= 350),
        continues_attention INTEGER CHECK (continues_attention IS NULL OR continues_attention IN (0, 1)),
        UNIQUE (attention_id, ord)
      )`,
      // `recorded_seq` crece con cada inserción: desempata eventos con la misma hora.
      `CREATE TABLE clinical_event (
        recorded_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        class TEXT NOT NULL CHECK (class IN (${EVENT_CLASSES})),
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        parameter_version_id TEXT,
        content_version_id TEXT,
        corrects_event_id TEXT REFERENCES clinical_event (event_id),
        correction_reason TEXT CHECK (correction_reason IS NULL OR length(correction_reason) <= 250),
        CHECK ((corrects_event_id IS NULL) = (correction_reason IS NULL))
      )`,
      'CREATE INDEX clinical_event_attention ON clinical_event (attention_id, occurred_at, event_id)',
      // I-A2: cada atención tiene exactamente un evento de inicio sin corrección.
      `CREATE UNIQUE INDEX clinical_event_one_start ON clinical_event (attention_id)
        WHERE class = 'HPP_INICIO' AND corrects_event_id IS NULL`,
      `CREATE TABLE event_start (
        event_id TEXT PRIMARY KEY REFERENCES clinical_event (event_id) ON DELETE CASCADE,
        complexity TEXT NOT NULL CHECK (complexity IN ('LOW', 'MEDIUM_HIGH'))
      )`,
      // Inmutabilidad (BR-DB-10): un evento no se edita; una corrección es un evento nuevo.
      `CREATE TRIGGER clinical_event_immutable BEFORE UPDATE ON clinical_event
        BEGIN SELECT RAISE(ABORT, 'clinical_event is immutable'); END`,
      `CREATE TRIGGER event_start_immutable BEFORE UPDATE ON event_start
        BEGIN SELECT RAISE(ABORT, 'event_start is immutable'); END`,
    ],
  },
  {
    version: 4,
    name: 'patient-data-and-audit',
    statements: [
      // Fecha de nacimiento `YYYY-MM-DD` y peso en décimas de kg (30,0 kg = 300); nulos si no hay dato.
      `ALTER TABLE event_start ADD COLUMN birth_date TEXT
        CHECK (birth_date IS NULL OR birth_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]')`,
      `ALTER TABLE event_start ADD COLUMN weight_tenths_kg INTEGER
        CHECK (weight_tenths_kg IS NULL OR (weight_tenths_kg >= 1 AND weight_tenths_kg <= 5000))`,
      // La cadena de inicio es lineal: un evento lo corrige a lo más una corrección (nunca una bifurcación).
      `CREATE UNIQUE INDEX clinical_event_one_correction ON clinical_event (corrects_event_id)
        WHERE class = 'HPP_INICIO' AND corrects_event_id IS NOT NULL`,
      // E-07: quién cambió qué dato, de qué valor a cuál y cuándo. Solo se agrega: no se edita.
      `CREATE TABLE audit_entry (
        recorded_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        audit_id TEXT NOT NULL UNIQUE,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        event_id TEXT NOT NULL REFERENCES clinical_event (event_id) ON DELETE CASCADE,
        field TEXT NOT NULL CHECK (field IN ('BIRTH_DATE', 'WEIGHT_KG')),
        previous_value TEXT CHECK (previous_value IS NULL OR length(previous_value) <= 40),
        new_value TEXT CHECK (new_value IS NULL OR length(new_value) <= 40),
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        CHECK (previous_value IS NOT new_value)
      )`,
      'CREATE INDEX audit_entry_attention ON audit_entry (attention_id, recorded_seq)',
      `CREATE TRIGGER audit_entry_immutable BEFORE UPDATE ON audit_entry
        BEGIN SELECT RAISE(ABORT, 'audit_entry is immutable'); END`,
    ],
  },
  {
    version: 5,
    name: 'clinical-evaluation',
    statements: [
      // Décimas para temperatura (36,7 °C = 367) y hemoglobina (9,5 g/dL = 95). No hay columna de
      // frecuencia respiratoria (CA-03.8) ni de IC, resultado o estadio (se recalculan).
      `CREATE TABLE event_measurement (
        event_id TEXT PRIMARY KEY REFERENCES clinical_event (event_id) ON DELETE CASCADE,
        bleeding_ml INTEGER NOT NULL CHECK (bleeding_ml >= 0 AND bleeding_ml <= 10000),
        method TEXT CHECK (method IS NULL OR method IN (${BLEEDING_METHODS})),
        bleeding_time TEXT NOT NULL CHECK (bleeding_time IN (${BLEEDING_TIMES})),
        abnormal_uterine_tone INTEGER
          CHECK (abnormal_uterine_tone IS NULL OR abnormal_uterine_tone IN (0, 1)),
        systolic INTEGER NOT NULL CHECK (systolic >= 1 AND systolic <= 300),
        diastolic INTEGER NOT NULL CHECK (diastolic >= 1 AND diastolic <= 300),
        heart_rate INTEGER NOT NULL CHECK (heart_rate >= 1 AND heart_rate <= 300),
        temperature_tenths_c INTEGER
          CHECK (temperature_tenths_c IS NULL OR (temperature_tenths_c >= 250 AND temperature_tenths_c <= 450)),
        consciousness TEXT CHECK (consciousness IS NULL OR consciousness IN (${CONSCIOUSNESS_LEVELS})),
        skin_color TEXT CHECK (skin_color IS NULL OR skin_color IN (${SKIN_COLORS})),
        capillary_refill TEXT CHECK (capillary_refill IS NULL OR capillary_refill IN (${CAPILLARY_REFILLS})),
        hemoglobin_state TEXT CHECK (hemoglobin_state IS NULL OR hemoglobin_state IN (${HEMOGLOBIN_STATES})),
        hemoglobin_tenths_gdl INTEGER
          CHECK (hemoglobin_tenths_gdl IS NULL OR (hemoglobin_tenths_gdl >= 10 AND hemoglobin_tenths_gdl <= 300)),
        collapse_or_coagulopathy INTEGER
          CHECK (collapse_or_coagulopathy IS NULL OR collapse_or_coagulopathy IN (0, 1)),
        rules_version TEXT NOT NULL CHECK (length(rules_version) >= 1 AND length(rules_version) <= 60),
        CHECK (systolic > diastolic)
      )`,
      // SQLite no deja agregar un CHECK a `clinical_event`: la clase y la ausencia de corrección y de
      // versiones se exigen al insertar el detalle. Es la misma regla que aplica el servidor.
      `CREATE TRIGGER event_measurement_parent BEFORE INSERT ON event_measurement
        BEGIN
          SELECT RAISE(ABORT, 'event_measurement needs an uncorrected HPP_MEDICION event without versions')
          WHERE NOT EXISTS (
            SELECT 1 FROM clinical_event
             WHERE event_id = NEW.event_id AND class = 'HPP_MEDICION'
               AND corrects_event_id IS NULL AND parameter_version_id IS NULL
               AND content_version_id IS NULL
          );
        END`,
      // Una atención admite a lo más 200 mediciones (el evento ya está insertado al llegar aquí).
      `CREATE TRIGGER event_measurement_limit BEFORE INSERT ON event_measurement
        BEGIN
          SELECT RAISE(ABORT, 'an attention admits at most ${MEASUREMENT_LIMIT} measurements')
          WHERE (
            SELECT COUNT(*) FROM clinical_event
             WHERE class = 'HPP_MEDICION'
               AND attention_id = (SELECT attention_id FROM clinical_event WHERE event_id = NEW.event_id)
          ) > ${MEASUREMENT_LIMIT};
        END`,
      `CREATE TRIGGER event_measurement_immutable BEFORE UPDATE ON event_measurement
        BEGIN SELECT RAISE(ABORT, 'event_measurement is immutable'); END`,
    ],
  },
  {
    version: 6,
    name: 'team-activation',
    statements: [
      // HU-11: si el equipo ya quedó definido (0/1) y quién lo lidera (texto libre de 1 a 40 caracteres, nulo
      // si no hay). Las reglas de texto del líder (letras, dígitos, espacios y `. , ' ( ) / -`) las aplica el
      // dominio y las repite el servidor; la base solo fija el largo.
      `CREATE TABLE event_activation (
        event_id TEXT PRIMARY KEY REFERENCES clinical_event (event_id) ON DELETE CASCADE,
        team_defined INTEGER NOT NULL CHECK (team_defined IN (0, 1)),
        leader TEXT CHECK (leader IS NULL OR (length(leader) >= 1 AND length(leader) <= ${LEADER_LIMIT}))
      )`,
      // La clase y la ausencia de versiones se exigen al insertar el detalle (SQLite no deja agregar un
      // CHECK a `clinical_event`); una corrección debe serlo de otra activación de la misma atención.
      `CREATE TRIGGER event_activation_parent BEFORE INSERT ON event_activation
        BEGIN
          SELECT RAISE(ABORT, 'event_activation needs an HPP_ACTIVACION event without versions that corrects another one of its attention')
          WHERE NOT EXISTS (
            SELECT 1 FROM clinical_event e
             WHERE e.event_id = NEW.event_id AND e.class = 'HPP_ACTIVACION'
               AND e.parameter_version_id IS NULL AND e.content_version_id IS NULL
               AND (
                 e.corrects_event_id IS NULL
                 OR EXISTS (
                   SELECT 1 FROM clinical_event p
                    WHERE p.event_id = e.corrects_event_id AND p.class = 'HPP_ACTIVACION'
                      AND p.attention_id = e.attention_id
                 )
               )
          );
        END`,
      // Una atención admite a lo más 100 eventos de activación (el evento ya está insertado al llegar aquí).
      `CREATE TRIGGER event_activation_limit BEFORE INSERT ON event_activation
        BEGIN
          SELECT RAISE(ABORT, 'an attention admits at most ${ACTIVATION_LIMIT} activation events')
          WHERE (
            SELECT COUNT(*) FROM clinical_event
             WHERE class = 'HPP_ACTIVACION'
               AND attention_id = (SELECT attention_id FROM clinical_event WHERE event_id = NEW.event_id)
          ) > ${ACTIVATION_LIMIT};
        END`,
      `CREATE TRIGGER event_activation_immutable BEFORE UPDATE ON event_activation
        BEGIN SELECT RAISE(ABORT, 'event_activation is immutable'); END`,
      // La cadena de activación es lineal: un solo evento original por atención y a lo más una
      // corrección por evento (nunca una bifurcación).
      `CREATE UNIQUE INDEX clinical_event_one_activation ON clinical_event (attention_id)
        WHERE class = 'HPP_ACTIVACION' AND corrects_event_id IS NULL`,
      `CREATE UNIQUE INDEX clinical_event_one_activation_correction ON clinical_event (corrects_event_id)
        WHERE class = 'HPP_ACTIVACION' AND corrects_event_id IS NOT NULL`,
      // E-07: la auditoría admite el campo del líder. SQLite no cambia un CHECK: se reconstruye la tabla
      // copiando las filas en su orden (`recorded_seq` se conserva, así que el orden de la repetición no cambia).
      `CREATE TABLE audit_rebuild_v6 (
        recorded_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        audit_id TEXT NOT NULL UNIQUE,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        event_id TEXT NOT NULL REFERENCES clinical_event (event_id) ON DELETE CASCADE,
        field TEXT NOT NULL CHECK (field IN ('BIRTH_DATE', 'WEIGHT_KG', 'LEADER')),
        previous_value TEXT CHECK (previous_value IS NULL OR length(previous_value) <= 40),
        new_value TEXT CHECK (new_value IS NULL OR length(new_value) <= 40),
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        CHECK (previous_value IS NOT new_value)
      )`,
      `INSERT INTO audit_rebuild_v6 (
        recorded_seq, audit_id, attention_id, event_id, field, previous_value, new_value,
        occurred_at, offset_min, user_id
      ) SELECT recorded_seq, audit_id, attention_id, event_id, field, previous_value, new_value,
        occurred_at, offset_min, user_id FROM audit_entry ORDER BY recorded_seq`,
      'DROP TABLE audit_entry',
      'ALTER TABLE audit_rebuild_v6 RENAME TO audit_entry',
      'CREATE INDEX audit_entry_attention ON audit_entry (attention_id, recorded_seq)',
      `CREATE TRIGGER audit_entry_immutable BEFORE UPDATE ON audit_entry
        BEGIN SELECT RAISE(ABORT, 'audit_entry is immutable'); END`,
    ],
  },
  {
    version: 7,
    name: 'stopwatch-device-state',
    statements: [
      // Último instante en que se vio la atención con el cronómetro en marcha, y cuándo se avisó que las
      // notificaciones del sistema no estaban disponibles (se avisa una vez por atención).
      `CREATE TABLE attention_timer (
        attention_id TEXT PRIMARY KEY REFERENCES attention (attention_id) ON DELETE CASCADE,
        last_seen_at INTEGER,
        permission_notice_at INTEGER
      )`,
      // Un hito del cronómetro se entrega a lo más una vez por atención: la clave primaria lo impone.
      `CREATE TABLE attention_milestone (
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        minute INTEGER NOT NULL CHECK (minute > 0 AND minute <= 1440),
        delivered_at INTEGER NOT NULL,
        PRIMARY KEY (attention_id, minute)
      )`,
      // Cambio manual de la hora del dispositivo detectado durante la atención (CA-12.11). El corrimiento
      // lleva signo (positivo: hora adelantada) y nunca es cero.
      `CREATE TABLE attention_clock_change (
        change_id TEXT PRIMARY KEY,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        detected_at INTEGER NOT NULL,
        shift_ms INTEGER NOT NULL CHECK (shift_ms <> 0),
        source TEXT NOT NULL CHECK (source IN ('RUNTIME', 'REOPEN'))
      )`,
      'CREATE INDEX attention_clock_change_attention ON attention_clock_change (attention_id, detected_at)',
      // Preferencias del dispositivo (hoy, las formas del aviso de hitos). Texto corto por clave.
      `CREATE TABLE device_setting (
        key TEXT PRIMARY KEY CHECK (length(key) >= 1 AND length(key) <= 64),
        value TEXT NOT NULL CHECK (length(value) <= 512)
      )`,
    ],
  },
  {
    version: 8,
    name: 'padrino-contact',
    statements: [
      // HU-13: cada «Hecho» del aviso de contacto con el Hospital Padrino es un hecho independiente: ni se
      // corrige ni se borra, y puede haber varios (CA-13.5). No lleva dato de la paciente ni el número
      // marcado (CA-13.10). Tabla propia: `clinical_event` solo admite las clases HPP de cadenas.
      `CREATE TABLE contact_event (
        recorded_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        reason TEXT NOT NULL CHECK (reason IN ('HPP_CONFIRMATION', 'STAGE'))
      )`,
      'CREATE INDEX contact_event_attention ON contact_event (attention_id, occurred_at, event_id)',
      // Una atención admite a lo más 50 contactos (la fila ya está insertada al llegar aquí).
      `CREATE TRIGGER contact_event_limit AFTER INSERT ON contact_event
        BEGIN
          SELECT RAISE(ABORT, 'an attention admits at most ${CONTACT_LIMIT} contact events')
          WHERE (SELECT COUNT(*) FROM contact_event WHERE attention_id = NEW.attention_id) > ${CONTACT_LIMIT};
        END`,
      `CREATE TRIGGER contact_event_immutable BEFORE UPDATE ON contact_event
        BEGIN SELECT RAISE(ABORT, 'contact_event is immutable'); END`,
    ],
  },
  {
    version: 9,
    name: 'abc-treatment',
    statements: [
      // HU-14: cada «Hecho» de un paso A-B-C o de un medicamento es un hecho con su hora. Un error no se borra:
      // una anulación es otro evento que señala al equivocado (CA-14.13). Sin dato de la paciente. Tabla
      // propia, como `contact_event`: `clinical_event` solo admite las clases HPP de cadenas.
      `CREATE TABLE treatment_event (
        recorded_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        item TEXT NOT NULL CHECK (item IN (${TREATMENT_ITEM_LIST})),
        route TEXT CHECK (route IS NULL OR route IN ('SUBLINGUAL', 'INTRARRECTAL')),
        ordinal INTEGER CHECK (ordinal IS NULL OR (ordinal >= 1 AND ordinal <= ${TREATMENT_LIMIT})),
        corrects_event_id TEXT REFERENCES treatment_event (event_id),
        CHECK ((item = 'MISOPROSTOL') = (route IS NOT NULL)),
        CHECK ((item IN (${TREATMENT_MEDICINE_LIST})) = (ordinal IS NOT NULL)),
        CHECK (corrects_event_id IS NULL OR corrects_event_id <> event_id)
      )`,
      'CREATE INDEX treatment_event_attention ON treatment_event (attention_id, occurred_at, event_id)',
      // Una atención admite a lo más 200 eventos (la fila ya está insertada al llegar aquí).
      `CREATE TRIGGER treatment_event_limit AFTER INSERT ON treatment_event
        BEGIN
          SELECT RAISE(ABORT, 'an attention admits at most ${TREATMENT_LIMIT} treatment events')
          WHERE (SELECT COUNT(*) FROM treatment_event WHERE attention_id = NEW.attention_id) > ${TREATMENT_LIMIT};
        END`,
      `CREATE TRIGGER treatment_event_immutable BEFORE UPDATE ON treatment_event
        BEGIN SELECT RAISE(ABORT, 'treatment_event is immutable'); END`,
      // Una anulación señala un registro de la misma atención, del mismo elemento, vía y número, que sea un
      // registro (no otra anulación) y que nadie haya anulado antes.
      `CREATE TRIGGER treatment_event_void_target BEFORE INSERT ON treatment_event
        WHEN NEW.corrects_event_id IS NOT NULL
        BEGIN
          SELECT RAISE(ABORT, 'a void must point at an active record of the same attention, item, route and number')
          WHERE NOT EXISTS (
            SELECT 1 FROM treatment_event target
             WHERE target.event_id = NEW.corrects_event_id
               AND target.attention_id = NEW.attention_id
               AND target.corrects_event_id IS NULL
               AND target.item = NEW.item
               AND target.route IS NEW.route
               AND target.ordinal IS NEW.ordinal
          )
          OR EXISTS (SELECT 1 FROM treatment_event done WHERE done.corrects_event_id = NEW.corrects_event_id);
        END`,
    ],
  },
  {
    version: 10,
    name: 'treatment-causes-second-line',
    statements: [
      // HU-15 y HU-16: la tabla de eventos de tratamiento admite los pasos D y E, la selección de causas 4T
      // y las medidas de segunda línea. SQLite no cambia un CHECK: la tabla se rehace (se renombra la vieja,
      // se crea la nueva, se copian las filas y se borra la vieja con su índice y sus disparadores) y se
      // vuelven a crear el índice y los disparadores. Ninguna fila cambia.
      'ALTER TABLE treatment_event RENAME TO treatment_event_v9',
      `CREATE TABLE treatment_event (
        recorded_seq INTEGER PRIMARY KEY AUTOINCREMENT,
        event_id TEXT NOT NULL UNIQUE,
        attention_id TEXT NOT NULL REFERENCES attention (attention_id) ON DELETE CASCADE,
        occurred_at INTEGER NOT NULL,
        offset_min INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        item TEXT NOT NULL CHECK (item IN (${TREATMENT_ITEM_LIST_V10})),
        route TEXT CHECK (route IS NULL OR route IN ('SUBLINGUAL', 'INTRARRECTAL')),
        ordinal INTEGER CHECK (ordinal IS NULL OR (ordinal >= 1 AND ordinal <= ${TREATMENT_LIMIT})),
        causes TEXT CHECK (causes IS NULL OR length(causes) <= 40),
        corrects_event_id TEXT REFERENCES treatment_event (event_id),
        CHECK ((item = 'MISOPROSTOL') = (route IS NOT NULL)),
        CHECK ((item IN (${TREATMENT_MEDICINE_LIST})) = (ordinal IS NOT NULL)),
        CHECK ((item = 'CAUSES_4T') = (causes IS NOT NULL)),
        CHECK (item <> 'CAUSES_4T' OR corrects_event_id IS NULL),
        CHECK (corrects_event_id IS NULL OR corrects_event_id <> event_id)
      )`,
      `INSERT INTO treatment_event
         (recorded_seq, event_id, attention_id, occurred_at, offset_min, user_id, item, route, ordinal,
          causes, corrects_event_id)
       SELECT recorded_seq, event_id, attention_id, occurred_at, offset_min, user_id, item, route, ordinal,
              NULL, corrects_event_id
         FROM treatment_event_v9 ORDER BY recorded_seq`,
      'DROP TABLE treatment_event_v9',
      'CREATE INDEX treatment_event_attention ON treatment_event (attention_id, occurred_at, event_id)',
      `CREATE TRIGGER treatment_event_limit AFTER INSERT ON treatment_event
        BEGIN
          SELECT RAISE(ABORT, 'an attention admits at most ${TREATMENT_LIMIT} treatment events')
          WHERE (SELECT COUNT(*) FROM treatment_event WHERE attention_id = NEW.attention_id) > ${TREATMENT_LIMIT};
        END`,
      `CREATE TRIGGER treatment_event_immutable BEFORE UPDATE ON treatment_event
        BEGIN SELECT RAISE(ABORT, 'treatment_event is immutable'); END`,
      // Una anulación señala un registro de la misma atención, del mismo elemento, vía y número, que sea un
      // registro (no otra anulación) y que nadie haya anulado antes. Una selección de causas no se anula
      // (el CHECK impide una anulación de `CAUSES_4T`).
      `CREATE TRIGGER treatment_event_void_target BEFORE INSERT ON treatment_event
        WHEN NEW.corrects_event_id IS NOT NULL
        BEGIN
          SELECT RAISE(ABORT, 'a void must point at an active record of the same attention, item, route and number')
          WHERE NOT EXISTS (
            SELECT 1 FROM treatment_event target
             WHERE target.event_id = NEW.corrects_event_id
               AND target.attention_id = NEW.attention_id
               AND target.corrects_event_id IS NULL
               AND target.item = NEW.item
               AND target.route IS NEW.route
               AND target.ordinal IS NEW.ordinal
          )
          OR EXISTS (SELECT 1 FROM treatment_event done WHERE done.corrects_event_id = NEW.corrects_event_id);
        END`,
    ],
  },
];
