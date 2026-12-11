/**
 * Canonical body of an attention and its fingerprint. The app and the server
 * compute the same SHA-256 over the same text: keys in alphabetical order, lists
 * sorted (states by `orden`; events and audit by instant and then by `id`), dates in ISO
 * 8601 with offset and three decimals, no spaces. The server always recomputes
 * the fingerprint; `versionBase` is never part of it (BR-SYNC-12, F3, F7).
 *
 * Pure code: it receives the hash as a parameter and describes the local data
 * with structural types, so any feature can pass its own attention as it is.
 *
 * `eventos[]` holds start events (`inicio`) and, since contract v3 (HU-03), measurements
 * (`medicion`): what was typed and the rules version, never the IC or the result. Contract v4
 * (HU-11) adds the activation of the team (`activacion`): whether it is defined and its leader. Numbers are
 * written as `JSON.stringify` writes them (36.5 and 37, not 37.0), the same text the server
 * produces for the same values. Contract v5 (HU-13) adds the contact with the Hospital Padrino
 * (`CONTACTO`, detail `contacto`): only the reason the notice was shown, never the number or data of
 * the patient. Contract v6 (HU-14) adds the steps A-B-C and their medicines (`ACTUACION`, detail
 * `actuacion`): the item, the route of the misoprostol and the number of the dose; a mistake is a new
 * event with `realizada: false` that points at the wrong one, never a change of it. Contract v7 (HU-15
 * and HU-16) adds the steps D and E, the selection of the 4T causes (`causas`, always present, null
 * except in a selection; written in the order of the catalogue) and the second-line domain
 * `HPP_SEGUNDA_LINEA` (TANN, aortic compression and haemostatic balloon).
 *
 * @author Jorge Vidal Orozco
 * @version 1.6.0
 */

// ---- Cuerpo del contrato (nombres del servidor) ----

export const BODY_VISIT_STATES = ['ABIERTA', 'PAUSADA', 'REANUDADA', 'CERRADA'] as const;
export type BodyVisitState = (typeof BODY_VISIT_STATES)[number];

export const BODY_COMPLEXITIES = ['BAJA', 'MEDIANA_ALTA'] as const;
export type BodyComplexity = (typeof BODY_COMPLEXITIES)[number];

export type BodyState = {
  readonly id: string;
  readonly orden: number;
  readonly estado: BodyVisitState;
  readonly ocurridoEn: string;
  readonly motivo: string | null;
  readonly continuaAtencion: boolean | null;
};

export const BODY_AUDIT_FIELDS = ['NACIMIENTO_FECHA', 'PESO_KG', 'LIDER'] as const;
export type BodyAuditField = (typeof BODY_AUDIT_FIELDS)[number];

// Detalle del evento de inicio: la fecha de nacimiento (`YYYY-MM-DD`) y el peso en kg con un
// decimal van vacíos mientras no se registren (HU-02).
export type BodyStart = {
  readonly complejidad: BodyComplexity;
  readonly nacimientoFecha: string | null;
  readonly pesoKg: number | null;
};

export const BODY_BLEEDING_METHODS = [
  'BOLSA_GRADUADA',
  'PESO_COMPRESAS',
  'ESTIMACION_VISUAL',
] as const;
export type BodyBleedingMethod = (typeof BODY_BLEEDING_METHODS)[number];

export const BODY_BLEEDING_TIMES = ['MENOS_DE_2H', 'DOS_HORAS_O_MAS'] as const;
export type BodyBleedingTime = (typeof BODY_BLEEDING_TIMES)[number];

export const BODY_CONSCIOUSNESS = [
  'NORMAL',
  'AGITADA',
  'CONFUSA',
  'LETARGICA_SIN_RESPUESTA',
] as const;
export type BodyConsciousness = (typeof BODY_CONSCIOUSNESS)[number];

export const BODY_PERFUSION = ['NORMAL', 'PALIDA_SUDOROSA', 'CIANOTICA'] as const;
export type BodyPerfusion = (typeof BODY_PERFUSION)[number];

export const BODY_CAPILLARY_REFILL = ['HASTA_3_SEG', 'MAS_DE_3_SEG'] as const;
export type BodyCapillaryRefill = (typeof BODY_CAPILLARY_REFILL)[number];

export const BODY_HEMOGLOBIN_STATES = ['MENOR_DE_10', 'NO_DISPONIBLE'] as const;
export type BodyHemoglobinState = (typeof BODY_HEMOGLOBIN_STATES)[number];

// Detalle del evento de medición: todas las claves viajan; las opcionales sin dato van en `null`.
export type BodyMeasurement = {
  readonly sangradoMl: number;
  readonly metodo: BodyBleedingMethod | null;
  readonly tiempoSangrado: BodyBleedingTime;
  readonly tonoAnormal: boolean | null;
  readonly tas: number;
  readonly tad: number;
  readonly fc: number;
  readonly temperaturaC: number | null;
  readonly sensorio: BodyConsciousness | null;
  readonly perfusion: BodyPerfusion | null;
  readonly llenadoCapilar: BodyCapillaryRefill | null;
  readonly hemoglobinaEstado: BodyHemoglobinState | null;
  readonly hemoglobinaGdl: number | null;
  readonly colapsoCoagulopatia: boolean | null;
  readonly versionReglas: string;
};

type BodyEventBase = {
  readonly id: string;
  readonly sucedidoEn: string;
  readonly parametroVersionId: string | null;
  readonly contenidoVersionId: string | null;
  readonly corrigeEventoId: string | null;
  readonly motivoCorreccion: string | null;
};

export type BodyStartEvent = BodyEventBase & {
  readonly clase: 'HPP_INICIO';
  readonly inicio: BodyStart;
};

export type BodyMeasurementEvent = BodyEventBase & {
  readonly clase: 'HPP_MEDICION';
  readonly medicion: BodyMeasurement;
};

// Detalle del evento de activación del equipo (contrato v4, HU-11): si el equipo ya quedó definido en
// sus posiciones y el texto del líder (`null` si no hay).
export type BodyActivation = {
  readonly equipoDefinido: boolean;
  readonly lider: string | null;
};

export type BodyActivationEvent = BodyEventBase & {
  readonly clase: 'HPP_ACTIVACION';
  readonly activacion: BodyActivation;
};

// Detalle del contacto con el Hospital Padrino (contrato v5, HU-13): por qué se mostraba el aviso cuando
// se marcó «Hecho». No lleva dato de la paciente ni el número marcado (CA-13.10).
export const BODY_CONTACT_REASONS = ['CONFIRMACION_HPP', 'ESTADIO'] as const;
export type BodyContactReason = (typeof BODY_CONTACT_REASONS)[number];

export type BodyContact = {
  readonly motivo: BodyContactReason;
};

export type BodyContactEvent = BodyEventBase & {
  readonly clase: 'CONTACTO';
  readonly contacto: BodyContact;
};

// Detalle de un paso A-B-C o de un medicamento (contrato v6, HU-14). Los códigos son los del catálogo
// compartido `HPP_AB_CDE`. `realizada` es verdadero en un registro y falso en la anulación de uno
// equivocado (que lleva `corrigeEventoId`). No lleva dato de la paciente ni la dosis: la dosis es la del
// protocolo y no se escribe (D14-05).
export const BODY_TREATMENT_DOMAINS = ['HPP_AB_CDE', 'HPP_SEGUNDA_LINEA'] as const;
export type BodyTreatmentDomain = (typeof BODY_TREATMENT_DOMAINS)[number];

export const BODY_TREATMENT_CODES = [
  'VIA_AEREA_PERMEABLE',
  'OXIMETRIA_Y_VENTILACION',
  'ACCESOS_VENOSOS',
  'BOLO_DE_CRISTALOIDES',
  'OXITOCINA',
  'METILERGONOVINA',
  'MISOPROSTOL',
  'ACIDO_TRANEXAMICO',
  'SOLICITUD_DE_PARACLINICOS',
  'MASAJE_UTERINO',
  'DIAGNOSTICO_4T',
  'EVITAR_HIPOTERMIA',
  'TANN',
  'COMPRESION_EXTERNA_DE_LA_AORTA',
  'BALON_HEMOSTATICO',
] as const;
export type BodyTreatmentCode = (typeof BODY_TREATMENT_CODES)[number];

export const BODY_TREATMENT_ROUTES = ['SUBLINGUAL', 'INTRARRECTAL'] as const;
export type BodyTreatmentRoute = (typeof BODY_TREATMENT_ROUTES)[number];

// El motivo fijo de la anulación de un registro equivocado.
export const BODY_TREATMENT_VOID_REASON = 'ERROR_DE_REGISTRO';

// Las causas del diagnóstico diferencial 4T (contrato v7), en el orden del catálogo (también el de la huella).
export const BODY_CAUSES = ['TONO', 'TRAUMA', 'TEJIDO', 'TROMBINA'] as const;
export type BodyCause = (typeof BODY_CAUSES)[number];

export type BodyTreatment = {
  readonly dominio: BodyTreatmentDomain;
  readonly codigo: BodyTreatmentCode;
  readonly realizada: boolean;
  readonly via: BodyTreatmentRoute | null;
  readonly dosisOrdinal: number | null;
  // Solo la selección de causas del diagnóstico 4T (contrato v7): las causas marcadas, vacía si se
  // desmarcaron todas; nulo en el «Hecho» del paso D y en las demás actuaciones.
  readonly causas: readonly BodyCause[] | null;
};

export type BodyTreatmentEvent = BodyEventBase & {
  readonly clase: 'ACTUACION';
  readonly actuacion: BodyTreatment;
};

// Unión discriminada por `clase`: un evento lleva `inicio`, `medicion`, `activacion`, `contacto` o
// `actuacion`, uno solo.
export type BodyEvent =
  | BodyStartEvent
  | BodyMeasurementEvent
  | BodyActivationEvent
  | BodyContactEvent
  | BodyTreatmentEvent;

// Cambio de un dato crítico (E-07). El actor no viaja: el servidor lo toma del token.
export type BodyAudit = {
  readonly id: string;
  readonly eventoId: string;
  readonly campo: BodyAuditField;
  readonly valorAnterior: string | null;
  readonly valorNuevo: string | null;
  readonly ocurridoEn: string;
};

export type BodyAttention = {
  readonly episodioId: string;
  readonly visitaId: string;
  readonly abiertoEn: string;
  readonly cerradoEn: string | null;
  readonly pasoActual: string | null;
  readonly estados: readonly BodyState[];
  readonly eventos: readonly BodyEvent[];
  readonly auditoria: readonly BodyAudit[];
};

// Lo que se guarda en la cola y se hashea: `{ atencion }`. `versionBase` se agrega al enviar.
export type AttentionBody = { readonly atencion: BodyAttention };

// ---- Datos locales (estructurales: lo que la feature de atención ya tiene) ----

export type LocalVisitState = 'OPEN' | 'PAUSED' | 'RESUMED' | 'CLOSED';
export type LocalComplexity = 'LOW' | 'MEDIUM_HIGH';
export type LocalBleedingMethod = 'GRADUATED_BAG' | 'COMPRESS_WEIGHT' | 'VISUAL_ESTIMATE';
export type LocalBleedingTime = 'LESS_THAN_2H' | 'TWO_HOURS_OR_MORE';
export type LocalConsciousness = 'NORMAL' | 'AGITATED' | 'CONFUSED' | 'LETHARGIC';
export type LocalSkinColor = 'NORMAL' | 'PALE_SWEATY' | 'CYANOTIC';
export type LocalCapillaryRefill = 'UP_TO_3S' | 'OVER_3S';
export type LocalHemoglobinState = 'UNDER_10' | 'NOT_AVAILABLE';

export type SnapshotState = {
  readonly id: string;
  readonly ord: number;
  readonly state: LocalVisitState;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly reason: string | null;
  readonly continuesAttention: boolean | null;
};

export type SnapshotStartEvent = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly parameterVersionId: string | null;
  readonly contentVersionId: string | null;
  readonly correctsEventId: string | null;
  readonly correctionReason: string | null;
  readonly complexity: LocalComplexity;
  readonly birthDate: string | null;
  readonly weightTenthsKg: number | null;
};

export type SnapshotMeasurementEvent = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly parameterVersionId: string | null;
  readonly contentVersionId: string | null;
  readonly correctsEventId: string | null;
  readonly correctionReason: string | null;
  readonly bleedingMl: number;
  readonly method: LocalBleedingMethod | null;
  readonly bleedingTime: LocalBleedingTime;
  readonly abnormalUterineTone: boolean | null;
  readonly systolic: number;
  readonly diastolic: number;
  readonly heartRate: number;
  // Décimas de °C y de g/dL.
  readonly temperatureTenthsC: number | null;
  readonly consciousness: LocalConsciousness | null;
  readonly skinColor: LocalSkinColor | null;
  readonly capillaryRefill: LocalCapillaryRefill | null;
  readonly hemoglobinState: LocalHemoglobinState | null;
  readonly hemoglobinTenthsGdl: number | null;
  readonly collapseOrCoagulopathy: boolean | null;
  readonly rulesVersion: string;
};

export type LocalAuditField = 'BIRTH_DATE' | 'WEIGHT_KG' | 'LEADER';

export type LocalContactReason = 'HPP_CONFIRMATION' | 'STAGE';

// Un contacto con el Hospital Padrino (HU-13): nunca corrige a otro evento ni lleva versiones.
export type SnapshotContactEvent = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly reason: LocalContactReason;
};

export type LocalTreatmentItem =
  | 'AIRWAY'
  | 'VENTILATION'
  | 'IV_ACCESS'
  | 'FLUID_BOLUS'
  | 'OXYTOCIN'
  | 'METHYLERGONOVINE'
  | 'MISOPROSTOL'
  | 'TRANEXAMIC_ACID'
  | 'LAB_REQUEST'
  | 'UTERINE_MASSAGE'
  | 'DIAGNOSIS_4T'
  | 'CAUSES_4T'
  | 'AVOID_HYPOTHERMIA'
  | 'TANN'
  | 'AORTIC_COMPRESSION'
  | 'HEMOSTATIC_BALLOON';

export type LocalCause = 'TONE' | 'TRAUMA' | 'TISSUE' | 'THROMBIN';

// Un paso A-B-C o un medicamento (HU-14), o la anulación de uno (`correctsEventId` no nulo).
export type SnapshotTreatmentEvent = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly item: LocalTreatmentItem;
  readonly route: BodyTreatmentRoute | null;
  readonly ordinal: number | null;
  // Solo la selección de causas 4T, en el orden del catálogo; nulo en todo lo demás.
  readonly causes: readonly LocalCause[] | null;
  readonly correctsEventId: string | null;
};

export type SnapshotActivationEvent = {
  readonly eventId: string;
  readonly occurredAt: number;
  readonly offsetMin: number;
  readonly parameterVersionId: string | null;
  readonly contentVersionId: string | null;
  readonly correctsEventId: string | null;
  readonly correctionReason: string | null;
  readonly teamDefined: boolean;
  readonly leader: string | null;
};

export type SnapshotAuditEntry = {
  readonly auditId: string;
  readonly eventId: string;
  readonly field: LocalAuditField;
  readonly previousValue: string | null;
  readonly newValue: string | null;
  readonly occurredAt: number;
  readonly offsetMin: number;
};

export type AttentionSnapshot = {
  readonly attentionId: string;
  readonly visitId: string;
  readonly openedAt: number;
  readonly openedOffsetMin: number;
  readonly closedAt: number | null;
  readonly closedOffsetMin: number | null;
  readonly currentStep: string | null;
  readonly states: readonly SnapshotState[];
  readonly startEvents: readonly SnapshotStartEvent[];
  // Todas las mediciones de la atención: el cuerpo es siempre el completo (BR-SYNC-03, D3-22).
  readonly measurementEvents: readonly SnapshotMeasurementEvent[];
  // Todas las activaciones del equipo (HU-11): también viajan siempre completas.
  readonly activationEvents: readonly SnapshotActivationEvent[];
  // Todos los contactos con el Hospital Padrino (HU-13): también viajan siempre completos.
  readonly contactEvents: readonly SnapshotContactEvent[];
  // Todos los pasos A-B-C con sus anulaciones (HU-14): también viajan siempre completos.
  readonly treatmentEvents: readonly SnapshotTreatmentEvent[];
  readonly auditEntries: readonly SnapshotAuditEntry[];
};

const CONTACT_REASON_TO_BODY: Readonly<Record<LocalContactReason, BodyContactReason>> = {
  HPP_CONFIRMATION: 'CONFIRMACION_HPP',
  STAGE: 'ESTADIO',
};

const TREATMENT_ITEM_TO_BODY: Readonly<Record<LocalTreatmentItem, BodyTreatmentCode>> = {
  AIRWAY: 'VIA_AEREA_PERMEABLE',
  VENTILATION: 'OXIMETRIA_Y_VENTILACION',
  IV_ACCESS: 'ACCESOS_VENOSOS',
  FLUID_BOLUS: 'BOLO_DE_CRISTALOIDES',
  OXYTOCIN: 'OXITOCINA',
  METHYLERGONOVINE: 'METILERGONOVINA',
  MISOPROSTOL: 'MISOPROSTOL',
  TRANEXAMIC_ACID: 'ACIDO_TRANEXAMICO',
  LAB_REQUEST: 'SOLICITUD_DE_PARACLINICOS',
  UTERINE_MASSAGE: 'MASAJE_UTERINO',
  // El «Hecho» del paso D y la selección de causas son el mismo código: se distinguen por `causas`.
  DIAGNOSIS_4T: 'DIAGNOSTICO_4T',
  CAUSES_4T: 'DIAGNOSTICO_4T',
  AVOID_HYPOTHERMIA: 'EVITAR_HIPOTERMIA',
  TANN: 'TANN',
  AORTIC_COMPRESSION: 'COMPRESION_EXTERNA_DE_LA_AORTA',
  HEMOSTATIC_BALLOON: 'BALON_HEMOSTATICO',
};

const TREATMENT_ITEM_DOMAIN: Readonly<Record<LocalTreatmentItem, BodyTreatmentDomain>> = {
  AIRWAY: 'HPP_AB_CDE',
  VENTILATION: 'HPP_AB_CDE',
  IV_ACCESS: 'HPP_AB_CDE',
  FLUID_BOLUS: 'HPP_AB_CDE',
  OXYTOCIN: 'HPP_AB_CDE',
  METHYLERGONOVINE: 'HPP_AB_CDE',
  MISOPROSTOL: 'HPP_AB_CDE',
  TRANEXAMIC_ACID: 'HPP_AB_CDE',
  LAB_REQUEST: 'HPP_AB_CDE',
  UTERINE_MASSAGE: 'HPP_AB_CDE',
  DIAGNOSIS_4T: 'HPP_AB_CDE',
  CAUSES_4T: 'HPP_AB_CDE',
  AVOID_HYPOTHERMIA: 'HPP_AB_CDE',
  TANN: 'HPP_SEGUNDA_LINEA',
  AORTIC_COMPRESSION: 'HPP_SEGUNDA_LINEA',
  HEMOSTATIC_BALLOON: 'HPP_SEGUNDA_LINEA',
};

const CAUSE_TO_BODY: Readonly<Record<LocalCause, BodyCause>> = {
  TONE: 'TONO',
  TRAUMA: 'TRAUMA',
  TISSUE: 'TEJIDO',
  THROMBIN: 'TROMBINA',
};

// Las causas en el orden del catálogo y sin repetir: dos listas con las mismas causas dan la misma huella.
const canonicalCauses = (causes: readonly BodyCause[] | null): BodyCause[] | null =>
  causes === null ? null : BODY_CAUSES.filter((cause) => causes.includes(cause));

const STATE_TO_BODY: Readonly<Record<LocalVisitState, BodyVisitState>> = {
  OPEN: 'ABIERTA',
  PAUSED: 'PAUSADA',
  RESUMED: 'REANUDADA',
  CLOSED: 'CERRADA',
};

const AUDIT_FIELD_TO_BODY: Readonly<Record<LocalAuditField, BodyAuditField>> = {
  BIRTH_DATE: 'NACIMIENTO_FECHA',
  WEIGHT_KG: 'PESO_KG',
  LEADER: 'LIDER',
};

const COMPLEXITY_TO_BODY: Readonly<Record<LocalComplexity, BodyComplexity>> = {
  LOW: 'BAJA',
  MEDIUM_HIGH: 'MEDIANA_ALTA',
};

const METHOD_TO_BODY: Readonly<Record<LocalBleedingMethod, BodyBleedingMethod>> = {
  GRADUATED_BAG: 'BOLSA_GRADUADA',
  COMPRESS_WEIGHT: 'PESO_COMPRESAS',
  VISUAL_ESTIMATE: 'ESTIMACION_VISUAL',
};

const BLEEDING_TIME_TO_BODY: Readonly<Record<LocalBleedingTime, BodyBleedingTime>> = {
  LESS_THAN_2H: 'MENOS_DE_2H',
  TWO_HOURS_OR_MORE: 'DOS_HORAS_O_MAS',
};

const CONSCIOUSNESS_TO_BODY: Readonly<Record<LocalConsciousness, BodyConsciousness>> = {
  NORMAL: 'NORMAL',
  AGITATED: 'AGITADA',
  CONFUSED: 'CONFUSA',
  LETHARGIC: 'LETARGICA_SIN_RESPUESTA',
};

const SKIN_COLOR_TO_BODY: Readonly<Record<LocalSkinColor, BodyPerfusion>> = {
  NORMAL: 'NORMAL',
  PALE_SWEATY: 'PALIDA_SUDOROSA',
  CYANOTIC: 'CIANOTICA',
};

const CAPILLARY_REFILL_TO_BODY: Readonly<Record<LocalCapillaryRefill, BodyCapillaryRefill>> = {
  UP_TO_3S: 'HASTA_3_SEG',
  OVER_3S: 'MAS_DE_3_SEG',
};

const HEMOGLOBIN_STATE_TO_BODY: Readonly<Record<LocalHemoglobinState, BodyHemoglobinState>> = {
  UNDER_10: 'MENOR_DE_10',
  NOT_AVAILABLE: 'NO_DISPONIBLE',
};

const mappedOrNull = <K extends string, V>(
  table: Readonly<Record<K, V>>,
  key: K | null,
): V | null => (key === null ? null : table[key]);

// Décimas a unidad (365 → 36.5): la división da el decimal más cercano, y su texto JSON es el mismo
// que lee el servidor.
const fromTenths = (tenths: number | null): number | null => (tenths === null ? null : tenths / 10);

// ---- Fechas ----

const MS_PER_MINUTE = 60_000;
const ISO_WITH_OFFSET =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;

const twoDigits = (value: number): string => value.toString().padStart(2, '0');

const offsetText = (offsetMin: number): string => {
  const sign = offsetMin < 0 ? '-' : '+';
  const abs = Math.abs(offsetMin);
  return `${sign}${twoDigits(Math.floor(abs / 60))}:${twoDigits(abs % 60)}`;
};

// Hora local de la visita: el instante UTC con el desplazamiento que tenía el teléfono, tres decimales.
export const toIsoWithOffset = (epochMs: number, offsetMin: number): string => {
  const shifted = new Date(epochMs + offsetMin * MS_PER_MINUTE).toISOString();
  // `toISOString` ya trae milisegundos y termina en `Z`: se cambia por el desplazamiento.
  return `${shifted.slice(0, -1)}${offsetText(offsetMin)}`;
};

// Forma canónica de una fecha ISO 8601 con desplazamiento: tres decimales y `+00:00` en lugar de `Z`.
export const canonicalDate = (value: string): string => {
  const parts = ISO_WITH_OFFSET.exec(value);
  if (!parts) {
    throw new TypeError('Invalid ISO 8601 date with offset');
  }
  const [, day = '', time = '', decimals = '', zone = ''] = parts;
  return `${day}T${time}.${decimals.padEnd(3, '0')}${zone === 'Z' ? '+00:00' : zone}`;
};

const instantOf = (value: string): number => Date.parse(canonicalDate(value));

const compare = (first: string, second: string): number =>
  first < second ? -1 : first > second ? 1 : 0;

// ---- Normalización y serialización ----

const normalizeState = (state: BodyState): BodyState => ({
  id: state.id,
  orden: state.orden,
  estado: state.estado,
  ocurridoEn: canonicalDate(state.ocurridoEn),
  motivo: state.motivo,
  continuaAtencion: state.continuaAtencion,
});

const normalizeMeasurement = (medicion: BodyMeasurement): BodyMeasurement => ({
  sangradoMl: medicion.sangradoMl,
  metodo: medicion.metodo,
  tiempoSangrado: medicion.tiempoSangrado,
  tonoAnormal: medicion.tonoAnormal,
  tas: medicion.tas,
  tad: medicion.tad,
  fc: medicion.fc,
  temperaturaC: medicion.temperaturaC,
  sensorio: medicion.sensorio,
  perfusion: medicion.perfusion,
  llenadoCapilar: medicion.llenadoCapilar,
  hemoglobinaEstado: medicion.hemoglobinaEstado,
  hemoglobinaGdl: medicion.hemoglobinaGdl,
  colapsoCoagulopatia: medicion.colapsoCoagulopatia,
  versionReglas: medicion.versionReglas,
});

const normalizeEvent = (event: BodyEvent): BodyEvent => {
  const common = {
    id: event.id,
    sucedidoEn: canonicalDate(event.sucedidoEn),
    parametroVersionId: event.parametroVersionId,
    contenidoVersionId: event.contenidoVersionId,
    corrigeEventoId: event.corrigeEventoId,
    motivoCorreccion: event.motivoCorreccion,
  };
  if (event.clase === 'HPP_MEDICION') {
    return { ...common, clase: 'HPP_MEDICION', medicion: normalizeMeasurement(event.medicion) };
  }
  if (event.clase === 'HPP_ACTIVACION') {
    return {
      ...common,
      clase: 'HPP_ACTIVACION',
      activacion: {
        equipoDefinido: event.activacion.equipoDefinido,
        lider: event.activacion.lider,
      },
    };
  }
  if (event.clase === 'CONTACTO') {
    return { ...common, clase: 'CONTACTO', contacto: { motivo: event.contacto.motivo } };
  }
  if (event.clase === 'ACTUACION') {
    return {
      ...common,
      clase: 'ACTUACION',
      actuacion: {
        dominio: event.actuacion.dominio,
        codigo: event.actuacion.codigo,
        realizada: event.actuacion.realizada,
        via: event.actuacion.via,
        dosisOrdinal: event.actuacion.dosisOrdinal,
        causas: canonicalCauses(event.actuacion.causas),
      },
    };
  }
  return {
    ...common,
    clase: 'HPP_INICIO',
    inicio: {
      complejidad: event.inicio.complejidad,
      nacimientoFecha: event.inicio.nacimientoFecha,
      pesoKg: event.inicio.pesoKg,
    },
  };
};

const normalizeAudit = (audit: BodyAudit): BodyAudit => ({
  id: audit.id,
  eventoId: audit.eventoId,
  campo: audit.campo,
  valorAnterior: audit.valorAnterior,
  valorNuevo: audit.valorNuevo,
  ocurridoEn: canonicalDate(audit.ocurridoEn),
});

// Forma normalizada: fechas canónicas y listas ordenadas. Normalizar dos veces da lo mismo que una.
export const normalizeAttentionBody = (body: AttentionBody): AttentionBody => {
  const { atencion } = body;
  return {
    atencion: {
      episodioId: atencion.episodioId,
      visitaId: atencion.visitaId,
      abiertoEn: canonicalDate(atencion.abiertoEn),
      cerradoEn: atencion.cerradoEn === null ? null : canonicalDate(atencion.cerradoEn),
      pasoActual: atencion.pasoActual,
      estados: atencion.estados
        .map(normalizeState)
        .sort((a, b) => a.orden - b.orden || compare(a.id, b.id)),
      eventos: atencion.eventos
        .map(normalizeEvent)
        .sort((a, b) => instantOf(a.sucedidoEn) - instantOf(b.sucedidoEn) || compare(a.id, b.id)),
      auditoria: atencion.auditoria
        .map(normalizeAudit)
        .sort((a, b) => instantOf(a.ocurridoEn) - instantOf(b.ocurridoEn) || compare(a.id, b.id)),
    },
  };
};

// JSON con las claves de todos los objetos en orden alfabético y sin espacios.
export const sortedJson = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(sortedJson).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value)
      .filter(([, content]) => content !== undefined)
      .sort(([a], [b]) => compare(a, b))
      .map(([key, content]) => `${JSON.stringify(key)}:${sortedJson(content)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
};

// Texto canónico que se hashea: `{"atencion":{…}}` con la atención ya normalizada.
export const serializeCanonical = (body: AttentionBody): string =>
  sortedJson(normalizeAttentionBody(body));

// Hash de texto a hexadecimal en minúscula; lo cumple el puerto `Sha256` del núcleo.
export type TextHasher = { readonly hex: (text: string) => Promise<string> };

export const fingerprintOf = (body: AttentionBody, hasher: TextHasher): Promise<string> =>
  hasher.hex(serializeCanonical(body));

// ---- Armado desde los datos locales ----

export const buildAttentionBody = (snapshot: AttentionSnapshot): AttentionBody =>
  normalizeAttentionBody({
    atencion: {
      episodioId: snapshot.attentionId,
      visitaId: snapshot.visitId,
      abiertoEn: toIsoWithOffset(snapshot.openedAt, snapshot.openedOffsetMin),
      cerradoEn:
        snapshot.closedAt === null || snapshot.closedOffsetMin === null
          ? null
          : toIsoWithOffset(snapshot.closedAt, snapshot.closedOffsetMin),
      pasoActual: snapshot.currentStep,
      estados: snapshot.states.map((state) => ({
        id: state.id,
        orden: state.ord,
        estado: STATE_TO_BODY[state.state],
        ocurridoEn: toIsoWithOffset(state.occurredAt, state.offsetMin),
        motivo: state.reason,
        continuaAtencion: state.continuesAttention,
      })),
      eventos: [
        ...snapshot.startEvents.map((event): BodyEvent => ({
          id: event.eventId,
          clase: 'HPP_INICIO',
          sucedidoEn: toIsoWithOffset(event.occurredAt, event.offsetMin),
          parametroVersionId: event.parameterVersionId,
          contenidoVersionId: event.contentVersionId,
          corrigeEventoId: event.correctsEventId,
          motivoCorreccion: event.correctionReason,
          inicio: {
            complejidad: COMPLEXITY_TO_BODY[event.complexity],
            nacimientoFecha: event.birthDate,
            // Décimas de kg a kg: la división correctamente redondeada da el número más cercano, y
            // su texto JSON (`65.5`) es el mismo que lee el servidor.
            pesoKg: fromTenths(event.weightTenthsKg),
          },
        })),
        ...snapshot.measurementEvents.map((event): BodyEvent => ({
          id: event.eventId,
          clase: 'HPP_MEDICION',
          sucedidoEn: toIsoWithOffset(event.occurredAt, event.offsetMin),
          parametroVersionId: event.parameterVersionId,
          contenidoVersionId: event.contentVersionId,
          corrigeEventoId: event.correctsEventId,
          motivoCorreccion: event.correctionReason,
          medicion: {
            sangradoMl: event.bleedingMl,
            metodo: mappedOrNull(METHOD_TO_BODY, event.method),
            tiempoSangrado: BLEEDING_TIME_TO_BODY[event.bleedingTime],
            tonoAnormal: event.abnormalUterineTone,
            tas: event.systolic,
            tad: event.diastolic,
            fc: event.heartRate,
            temperaturaC: fromTenths(event.temperatureTenthsC),
            sensorio: mappedOrNull(CONSCIOUSNESS_TO_BODY, event.consciousness),
            perfusion: mappedOrNull(SKIN_COLOR_TO_BODY, event.skinColor),
            llenadoCapilar: mappedOrNull(CAPILLARY_REFILL_TO_BODY, event.capillaryRefill),
            hemoglobinaEstado: mappedOrNull(HEMOGLOBIN_STATE_TO_BODY, event.hemoglobinState),
            hemoglobinaGdl: fromTenths(event.hemoglobinTenthsGdl),
            colapsoCoagulopatia: event.collapseOrCoagulopathy,
            versionReglas: event.rulesVersion,
          },
        })),
        ...snapshot.activationEvents.map((event): BodyEvent => ({
          id: event.eventId,
          clase: 'HPP_ACTIVACION',
          sucedidoEn: toIsoWithOffset(event.occurredAt, event.offsetMin),
          parametroVersionId: event.parameterVersionId,
          contenidoVersionId: event.contentVersionId,
          corrigeEventoId: event.correctsEventId,
          motivoCorreccion: event.correctionReason,
          activacion: { equipoDefinido: event.teamDefined, lider: event.leader },
        })),
        ...snapshot.contactEvents.map((event): BodyEvent => ({
          id: event.eventId,
          clase: 'CONTACTO',
          sucedidoEn: toIsoWithOffset(event.occurredAt, event.offsetMin),
          parametroVersionId: null,
          contenidoVersionId: null,
          corrigeEventoId: null,
          motivoCorreccion: null,
          contacto: { motivo: CONTACT_REASON_TO_BODY[event.reason] },
        })),
        ...snapshot.treatmentEvents.map((event): BodyEvent => ({
          id: event.eventId,
          clase: 'ACTUACION',
          sucedidoEn: toIsoWithOffset(event.occurredAt, event.offsetMin),
          parametroVersionId: null,
          contenidoVersionId: null,
          corrigeEventoId: event.correctsEventId,
          motivoCorreccion: event.correctsEventId === null ? null : BODY_TREATMENT_VOID_REASON,
          actuacion: {
            dominio: TREATMENT_ITEM_DOMAIN[event.item],
            codigo: TREATMENT_ITEM_TO_BODY[event.item],
            realizada: event.correctsEventId === null,
            via: event.route,
            dosisOrdinal: event.ordinal,
            causas:
              event.causes === null
                ? null
                : canonicalCauses(event.causes.map((c) => CAUSE_TO_BODY[c])),
          },
        })),
      ],
      auditoria: snapshot.auditEntries.map((entry) => ({
        id: entry.auditId,
        eventoId: entry.eventId,
        campo: AUDIT_FIELD_TO_BODY[entry.field],
        valorAnterior: entry.previousValue,
        valorNuevo: entry.newValue,
        ocurridoEn: toIsoWithOffset(entry.occurredAt, entry.offsetMin),
      })),
    },
  });

// Un cuerpo que la versión anterior (HU-01) dejó en la cola no trae la fecha de nacimiento, el peso
// ni la auditoría: se completan vacíos para que el servidor, que los exige, lo acepte. Un cuerpo ya
// completo se devuelve igual.
export const upgradeLegacyBody = (body: AttentionBody): AttentionBody => {
  const { atencion } = body;
  const eventos = atencion.eventos.map((event): BodyEvent => {
    // Una actuación de la versión 6 (en la cola antes de actualizar la app) no trae `causas`: era nula.
    if (event.clase === 'ACTUACION') {
      return (event.actuacion as Partial<BodyTreatment>).causas === undefined
        ? { ...event, actuacion: { ...event.actuacion, causas: null } }
        : event;
    }
    if (event.clase !== 'HPP_INICIO') {
      return event;
    }
    const inicio = event.inicio as { complejidad: BodyComplexity } & Partial<BodyStart>;
    return inicio.nacimientoFecha !== undefined && inicio.pesoKg !== undefined
      ? event
      : {
          ...event,
          inicio: {
            complejidad: inicio.complejidad,
            nacimientoFecha: inicio.nacimientoFecha ?? null,
            pesoKg: inicio.pesoKg ?? null,
          },
        };
  });
  const auditoria = (atencion.auditoria as readonly BodyAudit[] | undefined) ?? [];
  return { atencion: { ...atencion, eventos, auditoria } };
};

// Lo que viaja en el PUT: el cuerpo canónico más la versión que la app conocía (fuera de la huella).
export type SyncRequestBody = {
  readonly versionBase: string | null;
  readonly atencion: BodyAttention;
};

export const syncRequestBody = (
  body: AttentionBody,
  versionBase: string | null,
): SyncRequestBody => ({
  versionBase,
  atencion: body.atencion,
});
