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
 * @author Jorge Vidal Orozco
 * @version 1.2.0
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
];
