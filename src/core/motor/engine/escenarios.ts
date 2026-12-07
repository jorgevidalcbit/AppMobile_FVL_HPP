/**
 * escenarios.ts · Ejecutor de escenarios (los mismos de las pruebas y de la demo).
 *
 * Un escenario es una secuencia de pasos: «en la pantalla X, con estos datos, la persona pulsa Y».
 * Los datos de los escenarios son FICTICIOS. El ejecutor no tiene lógica clínica: solo llama a
 * `motor.evaluar` y compara con lo esperado.
 */
import type { Datos, EstadoSesion, ResultadoEvaluacion, Valor } from './tipos';
import type { Motor } from './motor';

export interface Esperado {
  siguiente?: string;
  bloqueado?: boolean;
  /** Ids que deben aparecer: «MSG-13», o «MSG-13/baja» si se quiere exigir la variante. */
  alertas?: string[];
  conductas?: string[];
  remisiones?: string[];
  /** Ids que NO deben aparecer (alertas, conductas o remisiones). */
  sin?: string[];
  reglas?: string[];
  variante?: string;
  estadio?: number | null;
  masiva?: boolean;
  simultaneas?: string[];
  /** Variables derivadas esperadas (comparación exacta). */
  derivadas?: Record<string, Valor>;
  /** Conjunto EXACTO de mensajes de alerta (solo ids «MSG-nn»/«SYS-nn», sin variante, sin repetidos). */
  alertasExactas?: string[];
  /** Elementos de la pantalla de destino que deben verse / no verse. */
  visibles?: string[];
  ocultos?: string[];
  /** Eventos hacia la integración que debe emitir el paso (nombres). */
  eventos?: string[];
  /** Campos preseleccionados por el motor. */
  preselecciones?: string[];
  /** Número de manejos archivados y de mediciones guardadas al terminar el paso. */
  archivoManejo?: number;
  mediciones?: number;
  /** Variables de sesión esperadas (comparación parcial), p. ej. { resultado_cierre: 'no_cumple' }. */
  sesion?: Record<string, Valor>;
}

export interface PasoEscenario {
  pantalla: string;
  accion: string;
  /** Datos que la persona registra en esta pantalla antes de pulsar (se acumulan). */
  datos?: Datos;
  /** Minutos desde `inicio` en los que ocurre el paso. */
  t?: number;
  /** Confirmar las advertencias de rango pendientes (MSG-04) antes de evaluar. */
  confirmar?: boolean;
  /** Sobrescribe parámetros solo en este paso (HU-24). */
  parametros?: Record<string, Valor>;
  esperado?: Esperado;
  nota?: string;
}

export interface Escenario {
  id: string;
  nombre: string;
  descripcion: string;
  tipo: 'camino_normal' | 'alerta' | 'remision' | 'invalido' | 'datos_faltantes' | 'reevaluacion' | 'regla_defecto' | 'otro';
  inicio: string;
  hu: string[];
  reglas: string[];
  pasos: PasoEscenario[];
}

export interface PuntoEntradaHU { hu: string; escenario: string; paso: number; regla?: string; nota?: string }
export interface ArchivoEscenarios { aviso: string; escenarios: Escenario[]; /** Entradas fijadas a mano (opcional); el resto se calcula con `calcularEntradasHU`. */ entradasHU?: PuntoEntradaHU[] }

export interface ResultadoPaso { indice: number; paso: PasoEscenario; resultado: ResultadoEvaluacion; fallos: string[] }
export interface ResultadoEscenario { escenario: Escenario; pasos: ResultadoPaso[]; estado: EstadoSesion; ok: boolean; fallos: string[] }

const ids = (l: { msg: string; variante?: string }[]): string[] => l.flatMap((x) => (x.variante ? [x.msg, `${x.msg}/${x.variante}`] : [x.msg]));

export function ahoraDe(esc: Escenario, t = 0): number {
  return Date.parse(esc.inicio) + t * 60000;
}

/** Aplica los datos del paso (null borra el campo). */
export function aplicarDatos(estado: EstadoSesion, datos?: Datos): void {
  if (!datos) return;
  for (const [k, v] of Object.entries(datos)) {
    if (v === null) delete estado.datos[k];
    else estado.datos[k] = v;
  }
}

/** Marca como confirmadas las advertencias de rango que la validación deja pendientes. */
export function confirmarPendientes(motor: Motor, estado: EstadoSesion, pantalla: string, accion: string): void {
  const r = motor.evaluar(estado, pantalla, accion, { registrarHistorial: false });
  for (const p of r.validacion.pendientesConfirmacion) estado.confirmaciones[p.clave] = p.valor;
}

export function comparar(r: ResultadoEvaluacion, e: Esperado | undefined): string[] {
  const f: string[] = [];
  if (!e) return f;
  const cmp = (que: string, esperado: unknown, real: unknown) => {
    if (JSON.stringify(esperado) !== JSON.stringify(real)) f.push(`${que}: esperaba ${JSON.stringify(esperado)} y fue ${JSON.stringify(real)}`);
  };
  if (e.siguiente !== undefined) cmp('siguiente pantalla', e.siguiente, r.siguientePantalla);
  if (e.bloqueado !== undefined) cmp('bloqueado', e.bloqueado, r.bloqueado);
  if (e.variante !== undefined) cmp('variante', e.variante, r.variante);
  if (e.estadio !== undefined) cmp('estadio', e.estadio, r.estado.sesion.estadio_actual);
  if (e.masiva !== undefined) cmp('hemorragia masiva', e.masiva, r.estado.sesion.hemorragia_masiva);
  if (e.simultaneas !== undefined) cmp('pantallas simultáneas', e.simultaneas, r.pantallasSimultaneas);
  const tiene = (que: string, lista: string[] | undefined, real: string[]) => {
    for (const x of lista ?? []) if (!real.includes(x)) f.push(`${que}: falta ${x} (hay ${real.join(', ') || 'ninguna'})`);
  };
  tiene('alertas', e.alertas, ids(r.alertas));
  tiene('conductas', e.conductas, ids(r.conductas));
  tiene('remisiones', e.remisiones, ids(r.remisiones));
  tiene('reglas', e.reglas, r.reglasDisparadas);
  const todos = [...ids(r.alertas), ...ids(r.conductas), ...ids(r.remisiones), ...r.reglasDisparadas];
  for (const x of e.sin ?? []) if (todos.includes(x)) f.push(`no debía aparecer ${x}`);
  for (const [k, v] of Object.entries(e.derivadas ?? {})) cmp(`derivada ${k}`, v, r.derivadas[k] ?? null);
  if (e.alertasExactas) cmp('alertas exactas', [...e.alertasExactas].sort(), [...new Set(r.alertas.map((a) => a.msg))].sort());
  for (const x of e.visibles ?? []) if (r.visibilidad[x]?.visible !== true) f.push(`elemento «${x}» debía verse`);
  for (const x of e.ocultos ?? []) if (r.visibilidad[x]?.visible === true) f.push(`elemento «${x}» debía estar oculto`);
  tiene('eventos', e.eventos, r.eventos.map((x) => x.nombre));
  tiene('preselecciones', e.preselecciones, r.preselecciones.map((x) => x.campo));
  if (e.archivoManejo !== undefined) cmp('manejos archivados', e.archivoManejo, r.estado.archivoManejo.length);
  if (e.mediciones !== undefined) cmp('mediciones guardadas', e.mediciones, r.estado.mediciones.length);
  for (const [k, v] of Object.entries(e.sesion ?? {})) cmp(`sesión.${k}`, v, r.estado.sesion[k] ?? null);
  return f;
}

/**
 * Ejecuta un escenario completo desde una sesión nueva.
 * Si `hasta` se indica, ejecuta solo los pasos anteriores a ese índice (para «iniciar la demo en la HU»).
 */
export function ejecutarEscenario(motor: Motor, esc: Escenario, hasta?: number): ResultadoEscenario {
  let estado = motor.nuevaSesion({ ahora: ahoraDe(esc, 0) });
  const pasos: ResultadoPaso[] = [];
  const fallos: string[] = [];
  const limite = hasta ?? esc.pasos.length;
  for (let i = 0; i < limite; i++) {
    const p = esc.pasos[i];
    estado = { ...estado, ahora: ahoraDe(esc, p.t ?? 0) };
    aplicarDatos(estado, p.datos);
    if (p.confirmar) confirmarPendientes(motor, estado, p.pantalla, p.accion);
    const resultado = motor.evaluar(estado, p.pantalla, p.accion, { parametros: p.parametros });
    const f = comparar(resultado, p.esperado).map((x) => `[${esc.id} paso ${i + 1} ${p.pantalla}/${p.accion}] ${x}`);
    fallos.push(...f);
    pasos.push({ indice: i, paso: p, resultado, fallos: f });
    estado = resultado.estado;
  }
  return { escenario: esc, pasos, estado, ok: fallos.length === 0, fallos };
}

/**
 * Para cada HU, el primer paso de algún escenario donde se dispara una de sus reglas
 * (sirve para «iniciar la demo en la HU»). Se calcula ejecutando los escenarios: no hay una segunda copia que mantener.
 */
export function calcularEntradasHU(motor: Motor, archivo: ArchivoEscenarios): Record<string, PuntoEntradaHU> {
  const fijas = Object.fromEntries((archivo.entradasHU ?? []).map((e) => [e.hu, e]));
  const out: Record<string, PuntoEntradaHU> = { ...fijas };
  const reglasDe: Record<string, Set<string>> = {};
  for (const h of motor.cfg.hu) reglasDe[h.id] = new Set(h.reglas);
  for (const esc of archivo.escenarios) {
    const r = ejecutarEscenario(motor, esc);
    for (const p of r.pasos) {
      for (const h of Object.keys(reglasDe)) {
        if (out[h]) continue;
        const regla = p.resultado.reglasDisparadas.find((x) => reglasDe[h].has(x));
        if (regla) out[h] = { hu: h, escenario: esc.id, paso: p.indice, regla };
      }
    }
  }
  return out;
}
