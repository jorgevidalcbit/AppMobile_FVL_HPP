/**
 * validador.ts · Validación ANTES de evaluar las reglas (tipo, rango, obligatorios, cruzadas).
 *
 * Las validaciones son datos (`validaciones` del JSON) y el catálogo de campos (`pantallas[].campos`).
 * Resultado:
 *  - errores        → bloquean (MSG-01, 02, 03, 05, 21, 24, 28, 29, SYS-01).
 *  - advertencias   → fuera de rango (MSG-04): piden «Confirmar» y NO bloquean la atención
 *                     una vez confirmadas. La confirmación vive en `estado.confirmaciones[clave] = valor`.
 */
import type {
  CampoDef, Datos, ItemMensaje, PantallaDef, ReglasHPP, ResultadoValidacion, Valor, Validacion,
} from './tipos';
import { construirMensaje, evaluarCondicion } from './condiciones';

export interface EntradaValidacion {
  datos: Datos;
  confirmaciones: Record<string, Valor>;
  /** Variables de contexto (derivadas + sesión + hoy…) para las reglas cruzadas. */
  variable: (nombre: string) => Valor;
  params: Record<string, Valor>;
}

const coincide = (spec: string | string[], x: string): boolean => (Array.isArray(spec) ? spec.includes(x) : spec === x || spec === '*');

const nulo = (v: Valor): boolean => v === null || v === undefined || v === '';

/** ¿La fecha aaaa-mm-dd existe en el calendario? */
export function fechaValida(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** Devuelve null si el valor es del tipo del campo; si no, el nombre del tipo esperado. */
export function tipoInvalido(c: CampoDef, v: Valor): string | null {
  if (nulo(v)) return null;
  const opciones = c.valores?.map((o) => o.valor);
  switch (c.tipo) {
    case 'N': return typeof v === 'number' && Number.isInteger(v) ? null : 'número entero';
    case 'D': return typeof v === 'number' && Number.isFinite(v) ? null : 'número decimal';
    case 'B': case 'BH': return typeof v === 'boolean' ? null : 'Sí/No';
    case 'F': return typeof v === 'string' && fechaValida(v) ? null : 'fecha aaaa-mm-dd';
    case 'A': return typeof v === 'string' ? null : 'texto';
    case 'L': return typeof v === 'string' && (!opciones || opciones.includes(v)) ? null : 'opción de la lista';
    case 'LM': return Array.isArray(v) && v.every((x) => !opciones || opciones.includes(x)) ? null : 'lista de opciones';
    default: return null;
  }
}

export function validar(
  cfg: ReglasHPP, pantalla: PantallaDef | undefined, pantallaId: string, accion: string,
  navega: boolean, e: EntradaValidacion,
): ResultadoValidacion {
  const errores: ItemMensaje[] = [];
  const advertencias: ItemMensaje[] = [];
  const pendientes: { clave: string; valor: Valor }[] = [];
  const reglas: string[] = [];
  const campos = pantalla?.campos ?? [];
  const nombreDe = (k: string): string => campos.find((c) => c.clave === k)?.nombre ?? k;
  const ctx = { variable: e.variable, params: e.params };

  const aplicables: Validacion[] = cfg.validaciones.filter(
    (v) => coincide(v.pantalla, pantallaId) && (v.cuando.includes(accion) || (v.cuando.includes('*avanzar') && navega)),
  );

  for (const v of aplicables) {
    const base = { pantalla: pantallaId, regla: v.id, hu: v.hu, supuesto: v.supuesto };
    if (v.tipo === 'requerido') {
      const faltan = (v.campos ?? []).filter((k) => nulo(e.datos[k]));
      if (faltan.length) {
        reglas.push(v.id);
        errores.push(construirMensaje(cfg, v.msg, { ...base, categoria: 'validacion', params: { campos: faltan.map(nombreDe).join(', ') } }));
      }
    } else if (v.tipo === 'cruzada' && v.errorSi) {
      const r = evaluarCondicion(v.errorSi, ctx);
      if (r.ok === true) {
        reglas.push(v.id);
        errores.push(construirMensaje(cfg, v.msg, { ...base, categoria: 'validacion' }));
      }
    } else if (v.tipo === 'rango') {
      let disparo = false;
      for (const c of campos) {
        const valores: Array<{ clave: string; valor: Valor; min?: number; max?: number; unidad: string }> = [];
        if (c.min !== undefined || c.max !== undefined) valores.push({ clave: c.clave, valor: e.datos[c.clave], min: c.min, max: c.max, unidad: c.unidad ?? '' });
        if (c.rangoDerivada) valores.push({ clave: c.clave, valor: e.variable(c.rangoDerivada.var), min: c.rangoDerivada.min, max: c.rangoDerivada.max, unidad: c.rangoDerivada.unidad });
        for (const x of valores) {
          if (typeof x.valor !== 'number') continue;
          const fuera = (x.min !== undefined && x.valor < x.min) || (x.max !== undefined && x.valor > x.max);
          if (!fuera) continue;
          disparo = true;
          const clave = c.clave + (c.rangoDerivada && x.unidad === c.rangoDerivada.unidad ? ':derivada' : '');
          const item = construirMensaje(cfg, v.msg, {
            ...base, categoria: 'validacion',
            params: { campo: c.nombre, valor: x.valor, unidad: x.unidad, min: x.min ?? '—', max: x.max ?? '—' },
          });
          advertencias.push(item);
          if (e.confirmaciones[clave] !== x.valor) pendientes.push({ clave, valor: x.valor });
        }
      }
      if (disparo) reglas.push(v.id);
    } else if (v.tipo === 'tipo') {
      let disparo = false;
      for (const c of campos) {
        const esperado = tipoInvalido(c, e.datos[c.clave]);
        if (esperado) {
          disparo = true;
          errores.push(construirMensaje(cfg, v.msg, { ...base, categoria: 'validacion', params: { campo: c.nombre, tipo: esperado } }));
        }
      }
      if (disparo) reglas.push(v.id);
    }
  }
  return { ok: errores.length === 0 && pendientes.length === 0, errores, advertencias, pendientesConfirmacion: pendientes, reglas };
}
