/**
 * derivadas.ts · Variables derivadas del motor HPP como FUNCIONES PURAS.
 *
 * Cada derivada recibe un contexto de solo lectura y devuelve un valor (o null si falta un dato).
 * No hay efectos secundarios ni acceso a reloj: la hora llega en `ctx.ahora`.
 * Los umbrales NO están aquí: salen de `ctx.params` (JSON versionado, HU-24).
 *
 * El orden de `ORDEN_DERIVADAS` es el de cálculo: una derivada solo lee las anteriores.
 */
import type { Datos, Medicion, Valor, VarsSesion } from './tipos';

export interface CtxDerivadas {
  datos: Datos;
  sesion: VarsSesion;
  mediciones: Medicion[];
  marcas: Record<string, number>;
  params: Record<string, Valor>;
  ahora: number | null;
  /** Derivadas ya calculadas (en el orden de ORDEN_DERIVADAS). */
  d: Record<string, Valor>;
}

type FnDerivada = (c: CtxDerivadas) => Valor;

// ─────────────────────────────────────────────────────────────── utilidades puras
const num = (v: Valor): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const redondear2 = (x: number): number => Math.round((x + Number.EPSILON) * 100) / 100;
const ROMANO: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III' };
const p = (c: CtxDerivadas, k: string): number => {
  const v = c.params[k];
  if (typeof v !== 'number') throw new Error(`Parámetro numérico ausente: ${k}`);
  return v;
};
const lista = (v: Valor): Array<string | number> => (Array.isArray(v) ? v : []);
const ultima = (c: CtxDerivadas): Medicion | null => (c.mediciones.length ? c.mediciones[c.mediciones.length - 1] : null);

/** Edad en años cumplidos a la fecha `ahora` (UTC). Fechas en formato aaaa-mm-dd. */
export function edadEnAnios(fechaNacimiento: string, ahora: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaNacimiento);
  if (!m) return null;
  const hoy = new Date(ahora);
  let edad = hoy.getUTCFullYear() - Number(m[1]);
  const mes = hoy.getUTCMonth() + 1 - Number(m[2]);
  if (mes < 0 || (mes === 0 && hoy.getUTCDate() < Number(m[3]))) edad -= 1;
  return edad;
}
export function fechaHoyISO(ahora: number | null): string | null {
  return ahora == null ? null : new Date(ahora).toISOString().slice(0, 10);
}

// ─────────────────────────────────────────────────────────────── derivadas
export const DERIVADAS: Record<string, FnDerivada> = {
  /** Edad calculada (HU-02). Sin efecto clínico. */
  edad: (c) => {
    const f = c.datos.fecha_nacimiento;
    return typeof f === 'string' && c.ahora != null ? edadEnAnios(f, c.ahora) : null;
  },

  /** IC exacto = FC ÷ TAS ([V] §4). */
  ic_exacto: (c) => {
    const fc = num(c.datos.fc), tas = num(c.datos.tas);
    return fc != null && tas != null && tas > 0 ? fc / tas : null;
  },

  /** IC = FC ÷ TAS con dos decimales ([V] §4). */
  ic: (c) => {
    const x = c.d.ic_exacto;
    return typeof x === 'number' ? redondear2(x) : null;
  },

  /** IC que se compara con los umbrales: redondeado (el que ve el usuario) o exacto — SUPUESTO N-03. */
  ic_cmp: (c) => (c.params.ic_comparar_redondeado === false ? (c.d.ic_exacto as number | null) : (c.d.ic as number | null)),

  /** Signos del criterio B presentes: TAS <100, TAD <60, FC >100, IC ≥1, tono uterino anormal = Sí. */
  signos_criterio_b: (c) => {
    const s: string[] = [];
    const tas = num(c.datos.tas), tad = num(c.datos.tad), fc = num(c.datos.fc), ic = num(c.d.ic_cmp);
    if (tas != null && tas < p(c, 'tas_baja')) s.push('TAS <100');
    if (tad != null && tad < p(c, 'tad_baja')) s.push('TAD <60');
    if (fc != null && fc > p(c, 'fc_alta')) s.push('FC >100');
    if (ic != null && ic >= p(c, 'ic_criterio_b')) s.push('IC ≥1');
    if (c.datos.tono_uterino_anormal === true) s.push('Tono uterino anormal');
    return s;
  },

  /**
   * Criterio B: volumen ≥300 mL y al menos un signo ([V] §4; [F] FL-B01/M01).
   * Lógica de tres valores (SUPUESTO N-19): con volumen ≥300 y ningún signo confirmado, si falta TAS, TAD, FC o IC
   * (datos obligatorios) el criterio queda indeterminado (null); «Tono uterino anormal» vacío cuenta como no marcado.
   */
  criterio_b: (c) => {
    const v = num(c.datos.volumen_sangrado);
    if (v == null) return null;
    if (v < p(c, 'vol_criterio_b')) return false;
    if (lista(c.d.signos_criterio_b).length > 0) return true;
    const faltaAlgunSigno = [c.datos.tas, c.datos.tad, c.datos.fc, c.d.ic_cmp].some((x) => num(x) == null);
    return faltaAlgunSigno ? null : false;
  },

  /** Criterio A: volumen ≥500 mL; el tiempo solo interviene si el parámetro lo exige (SUPUESTO N-02/V-18). */
  criterio_a: (c) => {
    const v = num(c.datos.volumen_sangrado);
    if (v == null) return null;
    if (c.params.criterio_a_exige_menos_2h === true && c.datos.tiempo_sangrado !== 'menos_2h') return false;
    return v >= p(c, 'vol_criterio_a');
  },

  /** Hay hemorragia si se cumple A o B ([V] §4): basta uno verdadero; con ambos falsos no la hay; si no, null (N-19). */
  diagnostico_positivo: (c) => {
    if (c.d.criterio_a === true || c.d.criterio_b === true) return true;
    if (c.d.criterio_a === false && c.d.criterio_b === false) return false;
    return null;
  },

  /** El criterio B se evalúa primero en [F] (FL-B01 → FL-B02). */
  criterio_confirmador: (c) => (c.d.criterio_b === true ? 'B' : c.d.criterio_a === true ? 'A' : null),

  /** Estadio por IC: <1 → I · 1 a 1,4 → II · >1,4 → III ([V] §4; V-03 opción A). */
  estadio_ic: (c) => {
    const ic = num(c.d.ic_cmp);
    if (ic == null) return null;
    if (ic < p(c, 'ic_estadio_i_max_excl')) return 1;
    if (ic <= p(c, 'ic_estadio_ii_max')) return 2;
    return 3;
  },

  /** Estadio por volumen: 500–999 → I · 1.000–1.499 → II · >1.500 → III; 1.500 exactos por parámetro (V-42). */
  estadio_volumen: (c) => {
    const v = num(c.datos.volumen_sangrado);
    if (v == null || v < p(c, 'vol_estadio_i_min')) return null;
    if (v < p(c, 'vol_estadio_ii_min')) return 1;
    if (v < p(c, 'vol_estadio_iii_min_excl')) return 2;
    if (v === p(c, 'vol_estadio_iii_min_excl')) return p(c, 'vol_1500_exacto_estadio');
    return 3;
  },

  /** El mayor de los dos ([V] §4; V-43). */
  estadio_calculado: (c) => {
    const a = num(c.d.estadio_ic), b = num(c.d.estadio_volumen);
    if (a == null && b == null) return null;
    return Math.max(a ?? 0, b ?? 0);
  },

  /** Hemorragia masiva: volumen >2.000 mL o IC >1,7 ([V] §4; [F] FL-M31). Si falta un dato y el otro no la confirma → null (N-19). */
  hemorragia_masiva_calc: (c) => {
    const v = num(c.datos.volumen_sangrado), ic = num(c.d.ic_cmp);
    if ((v != null && v > p(c, 'vol_masiva')) || (ic != null && ic > p(c, 'ic_masiva'))) return true;
    return v == null || ic == null ? null : false;
  },

  /** «nivel:estadio», p. ej. «baja:II». Es la clave de la matriz de visibilidad. */
  nivel_estadio: (c) => {
    const e = c.sesion.estadio_actual;
    return c.sesion.nivel && e ? `${c.sesion.nivel}:${ROMANO[e]}` : null;
  },
  estadio_romano: (c) => (c.sesion.estadio_actual ? ROMANO[c.sesion.estadio_actual] : null),
  estadio_calc_romano: (c) => (num(c.d.estadio_calculado) ? ROMANO[c.d.estadio_calculado as number] : null),
  /** Estadio calculado cuando es MENOR que el actual (insumo de MSG-12). null si no lo es. */
  estadio_menor_romano: (c) => {
    const calc = num(c.d.estadio_calculado), act = c.sesion.estadio_actual;
    return calc != null && act != null && calc < act ? ROMANO[calc] : null;
  },

  /** Última medición confirmada: insumo de las decisiones de P-11 (SUPUESTO N-10). */
  ult_volumen: (c) => ultima(c)?.volumen_sangrado ?? null,
  ult_tiempo_sangrado: (c) => ultima(c)?.tiempo_sangrado ?? null,
  ult_tono_anormal: (c) => ultima(c)?.tono_uterino_anormal ?? null,

  /** Presencia de tono = «Tono uterino anormal» = No (SUPUESTO V-28). null si no se registró. */
  presencia_tono: (c) => (c.d.ult_tono_anormal === true ? false : c.d.ult_tono_anormal === false ? true : null),

  /** Conservación del útero ([F] FL-M25): <2 h, <2.000 mL y presencia de tono (todas). null si falta el tono (V-28). */
  conserva_utero: (c) => {
    const vol = num(c.d.ult_volumen);
    const tiempoOk = c.d.ult_tiempo_sangrado == null ? null : c.d.ult_tiempo_sangrado === c.params.tiempo_conserva;
    const volOk = vol == null ? null : vol < p(c, 'conserva_vol_max');
    const tono = c.d.presencia_tono as boolean | null;
    if (tiempoOk === false || volOk === false || tono === false) return false;
    if (tiempoOk === null || volOk === null || tono === null) return null;
    return true;
  },

  /** Prueba de taponamiento: negativa si >250 mL en 10 min; 250 exactos = positiva (N-11). */
  prueba_taponamiento_negativa: (c) => {
    const v = num(c.datos.volumen_prueba_taponamiento);
    return v == null ? null : v > p(c, 'tapon_umbral_ml');
  },

  /** Control de daños: cualquier criterio preoperatorio o intraoperatorio marcado ([F] FL-M27; V-29). */
  criterio_control_danos: (c) => lista(c.datos.criterios_preop).length + lista(c.datos.criterios_intraop).length > 0,

  /** Norepinefrina: 0,05 y 0,2 mcg/kg/min × peso ([F] FL-B27/M29). */
  dosis_norepi_ini_mcg_min: (c) => {
    const peso = num(c.datos.peso);
    return peso == null ? null : redondear2(p(c, 'norepi_dosis_inicial') * peso);
  },
  dosis_norepi_max_mcg_min: (c) => {
    const peso = num(c.datos.peso);
    return peso == null ? null : redondear2(p(c, 'norepi_dosis_max') * peso);
  },

  /** Minutos desde la confirmación (cronómetro único, N-06). */
  minutos_desde_confirmacion: (c) => {
    const t = c.sesion.t_confirmacion;
    return t != null && c.ahora != null ? (c.ahora - t) / 60000 : null;
  },
  /** hh:mm del tiempo transcurrido (MSG-26, N-16). */
  tiempo_transcurrido_hhmm: (c) => {
    const m = num(c.d.minutos_desde_confirmacion);
    if (m == null) return null;
    const total = Math.floor(m);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  },
  /** Hitos alcanzados y todavía no avisados. Cada hito se avisa una sola vez. */
  hitos_pendientes: (c) => {
    const m = num(c.d.minutos_desde_confirmacion);
    if (m == null || !c.sesion.hpp_confirmada) return [];
    const hechos = c.sesion.hitos_notificados ?? [];
    return lista(c.params.hitos_min).filter((h) => typeof h === 'number' && m >= h && !hechos.includes(h));
  },

  minutos_desde_tranexamico: (c) => {
    const t = c.marcas.acido_tranexamico;
    return t != null && c.ahora != null ? (c.ahora - t) / 60000 : null;
  },
  minutos_desde_balon: (c) => {
    const t = c.marcas.balon_hemostatico;
    return t != null && c.ahora != null ? (c.ahora - t) / 60000 : null;
  },

  /** Resaltado informativo de Hb: casilla «menor de 10» o valor exacto estrictamente menor que el corte (HUHPP_007: «menor a 10»; cierra V-44). */
  hb_resaltar: (c) => {
    const hb = num(c.datos.hb_valor);
    return c.datos.hb_menor_10 === 'menor_10' || (hb != null && hb < p(c, 'hb_resaltar_max'));
  },
  ic_pm_resaltar: (c) => {
    const ic = num(c.d.ic_cmp);
    return ic != null && ic > p(c, 'ic_resaltar_pm');
  },
};

/** Orden de cálculo (cada derivada solo lee las anteriores). Debe coincidir con `derivadas` del JSON. */
export const ORDEN_DERIVADAS: string[] = [
  'edad', 'ic_exacto', 'ic', 'ic_cmp', 'signos_criterio_b', 'criterio_b', 'criterio_a', 'diagnostico_positivo',
  'criterio_confirmador', 'estadio_ic', 'estadio_volumen', 'estadio_calculado', 'hemorragia_masiva_calc',
  'nivel_estadio', 'estadio_romano', 'estadio_calc_romano', 'estadio_menor_romano',
  'ult_volumen', 'ult_tiempo_sangrado', 'ult_tono_anormal', 'presencia_tono', 'conserva_utero',
  'prueba_taponamiento_negativa', 'criterio_control_danos', 'dosis_norepi_ini_mcg_min', 'dosis_norepi_max_mcg_min',
  'minutos_desde_confirmacion', 'tiempo_transcurrido_hhmm', 'hitos_pendientes',
  'minutos_desde_tranexamico', 'minutos_desde_balon', 'hb_resaltar', 'ic_pm_resaltar',
];

/** Calcula todas las derivadas en orden. Función pura. */
export function calcularDerivadas(base: Omit<CtxDerivadas, 'd'>): Record<string, Valor> {
  const ctx: CtxDerivadas = { ...base, d: {} };
  for (const clave of ORDEN_DERIVADAS) {
    ctx.d[clave] = DERIVADAS[clave](ctx);
  }
  return ctx.d;
}
