/**
 * condiciones.ts · Evaluador de condiciones (all / any / not) y utilidades de mensajes.
 *
 * Lógica de tres valores (Kleene): una comparación con un dato faltante NO es «falso», es
 * «desconocido» (null). Una regla solo se dispara si su condición es EXACTAMENTE true.
 * Así un dato faltante nunca activa una rama por accidente (p. ej. con `not`).
 *
 * Operadores: ==, !=, <, <=, >, >=, in, not in, between, is null, not null.
 *  - `in` / `not in` con una variable de tipo lista (selección múltiple): `in` = «contiene alguno de».
 */
import type {
  Condicion, CondHoja, ItemMensaje, MensajeDef, Operador, Operando, ReglasHPP, Severidad, TrazaNodo, Valor,
} from './tipos';

export interface CtxCond {
  /** Resuelve una variable (derivada, de sesión, dato capturado o contexto). */
  variable: (nombre: string) => Valor;
  /** Parámetros versionados (HU-24). */
  params: Record<string, Valor>;
}

export interface ResultadoCond {
  ok: boolean | null;
  traza: TrazaNodo;
  /** Variables sin dato que impidieron decidir. */
  faltantes: string[];
  /** Variables leídas y su valor. */
  usados: Record<string, Valor>;
}

const vacio = (v: Valor): boolean => v === null || v === undefined || v === '';

export function resolverOperando(o: Operando, ctx: CtxCond): Valor {
  if (Array.isArray(o)) return o.map((x) => resolverOperando(x as Operando, ctx)) as Array<string | number>;
  if (o && typeof o === 'object') {
    if ('param' in o) return ctx.params[o.param] ?? null;
    if ('var' in o) return ctx.variable(o.var);
  }
  return o as Valor;
}

function comparar(op: Operador, izq: Valor, der: Valor): boolean | null {
  switch (op) {
    case 'is null': return vacio(izq);
    case 'not null': return !vacio(izq);
    default: break;
  }
  if (vacio(izq)) return null;
  switch (op) {
    case '==': return vacio(der) ? null : izq === der;
    case '!=': return vacio(der) ? null : izq !== der;
    case '<': case '<=': case '>': case '>=': {
      if (vacio(der)) return null;
      const ambosNum = typeof izq === 'number' && typeof der === 'number';
      const ambosTxt = typeof izq === 'string' && typeof der === 'string';
      if (!ambosNum && !ambosTxt) return null;
      const a = izq as number | string, b = der as number | string;
      return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
    }
    case 'in': case 'not in': {
      if (!Array.isArray(der)) return null;
      const dentro = Array.isArray(izq) ? izq.some((x) => der.includes(x)) : der.includes(izq as string | number);
      return op === 'in' ? dentro : !dentro;
    }
    case 'between': {
      if (!Array.isArray(der) || der.length !== 2 || typeof izq !== 'number') return null;
      return izq >= (der[0] as number) && izq <= (der[1] as number);
    }
    default: return null;
  }
}

const SIMBOLO: Record<Operador, string> = {
  '==': '=', '!=': '≠', '<': '<', '<=': '≤', '>': '>', '>=': '≥',
  in: 'en', 'not in': 'no en', between: 'entre', 'is null': 'sin dato', 'not null': 'con dato',
};

function textoOperando(o: Operando | undefined, ctx?: CtxCond): string {
  if (o === undefined) return '';
  if (Array.isArray(o)) return '[' + o.map((x) => textoOperando(x as Operando, ctx)).join(', ') + ']';
  if (o && typeof o === 'object') {
    if ('param' in o) {
      const v = ctx ? ctx.params[o.param] : undefined;
      return v === undefined ? `param:${o.param}` : `${o.param}(${String(v)})`;
    }
    if ('var' in o) return o.var;
  }
  return typeof o === 'string' ? `«${o}»` : String(o);
}

export function textoHoja(h: CondHoja, ctx?: CtxCond): string {
  const s = SIMBOLO[h.op];
  if (h.op === 'is null' || h.op === 'not null') return `${h.var} ${s}`;
  return `${h.var} ${s} ${textoOperando(h.valor, ctx)}`;
}

/** Texto legible de una condición (para explicabilidad y documentación). */
export function formatearCondicion(c: Condicion, ctx?: CtxCond, nivel = 0): string {
  if ('siempre' in c) return 'siempre';
  if ('all' in c) {
    const t = c.all.map((x) => formatearCondicion(x, ctx, nivel + 1)).join(' Y ');
    return nivel > 0 && c.all.length > 1 ? `(${t})` : t;
  }
  if ('any' in c) {
    const t = c.any.map((x) => formatearCondicion(x, ctx, nivel + 1)).join(' O ');
    return nivel > 0 && c.any.length > 1 ? `(${t})` : t;
  }
  if ('not' in c) return `NO ${formatearCondicion(c.not, ctx, nivel + 1)}`;
  return textoHoja(c, ctx);
}

const mostrar = (v: Valor): string => (v === null || v === undefined ? 'sin dato' : Array.isArray(v) ? `[${v.join(', ')}]` : String(v));

/** Evalúa una condición y deja la traza de qué se comparó con qué valores. */
export function evaluarCondicion(c: Condicion, ctx: CtxCond): ResultadoCond {
  const faltantes = new Set<string>();
  const usados: Record<string, Valor> = {};

  const ir = (n: Condicion): { ok: boolean | null; traza: TrazaNodo } => {
    if ('siempre' in n) return { ok: true, traza: { texto: 'siempre', ok: true } };
    if ('all' in n) {
      const hijos = n.all.map(ir);
      const ok = hijos.some((h) => h.ok === false) ? false : hijos.some((h) => h.ok === null) ? null : true;
      return { ok, traza: { texto: 'TODAS', ok, hijos: hijos.map((h) => h.traza) } };
    }
    if ('any' in n) {
      const hijos = n.any.map(ir);
      const ok = hijos.some((h) => h.ok === true) ? true : hijos.some((h) => h.ok === null) ? null : false;
      return { ok, traza: { texto: 'ALGUNA', ok, hijos: hijos.map((h) => h.traza) } };
    }
    if ('not' in n) {
      const h = ir(n.not);
      const ok = h.ok === null ? null : !h.ok;
      return { ok, traza: { texto: 'NO', ok, hijos: [h.traza] } };
    }
    const izq = ctx.variable(n.var);
    const der = n.valor === undefined ? undefined : resolverOperando(n.valor, ctx);
    usados[n.var] = izq;
    if (n.valor && typeof n.valor === 'object' && !Array.isArray(n.valor) && 'var' in n.valor) usados[n.valor.var] = der as Valor;
    const ok = comparar(n.op, izq, der as Valor);
    if (ok === null && n.op !== 'is null' && n.op !== 'not null') {
      if (vacio(izq)) faltantes.add(n.var);
      else if (n.valor && typeof n.valor === 'object' && !Array.isArray(n.valor) && 'var' in n.valor && vacio(der as Valor)) faltantes.add(n.valor.var);
    }
    const valores: Record<string, Valor> = { [n.var]: izq };
    if (n.valor && typeof n.valor === 'object' && !Array.isArray(n.valor) && 'var' in n.valor) valores[n.valor.var] = der as Valor;
    return { ok, traza: { texto: `${textoHoja(n, ctx)}  →  ${mostrar(izq)}`, ok, valores } };
  };

  const r = ir(c);
  return { ok: r.ok, traza: r.traza, faltantes: [...faltantes], usados };
}

// ─────────────────────────────────────────────────────────────── mensajes
function formatoValor(v: Valor): string {
  if (v === null || v === undefined) return '—';
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

/** Sustituye {clave} en la plantilla. */
export function plantilla(texto: string, params: Record<string, Valor> = {}): string {
  return texto.replace(/\{(\w+)\}/g, (_m, k: string) => (k in params ? formatoValor(params[k]) : `{${k}}`));
}

/** Construye un ítem de mensaje listo para la interfaz a partir del catálogo MSG. */
export function construirMensaje(
  cfg: ReglasHPP, msg: string, opts: {
    variante?: string; params?: Record<string, Valor>; categoria: ItemMensaje['categoria'];
    pantalla: string; regla: string; hu: string[]; severidad?: Severidad; supuesto?: boolean;
  },
): ItemMensaje {
  const def: MensajeDef | undefined = cfg.mensajes[msg];
  if (!def) throw new Error(`Mensaje inexistente en el catálogo: ${msg}`);
  const base = (opts.variante && def.textos?.[opts.variante]) || def.texto;
  const item: ItemMensaje = {
    msg, texto: plantilla(base, opts.params), severidad: opts.severidad ?? def.severidad,
    categoria: opts.categoria, pantalla: opts.pantalla, regla: opts.regla, hu: opts.hu,
  };
  if (opts.variante) item.variante = opts.variante;
  if (opts.params) item.params = opts.params;
  if (opts.supuesto || def.propuesto) item.supuesto = true;
  return item;
}
