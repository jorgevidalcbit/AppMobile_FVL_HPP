/**
 * grafo.ts · Grafo de navegación derivado de las reglas JSON (una sola fuente de verdad).
 *
 * De este grafo salen:
 *   - docs/03_diagrama_flujo.mmd  (scripts/generar_mermaid.ts)
 *   - el diagrama de ruta de la demo (SVG dibujado con `disposicion`)
 *   - pruebas de alcanzabilidad (toda pantalla se alcanza desde P-01).
 * Si se cambia una regla de navegación en reglas_hpp.json, el diagrama cambia solo.
 */
import type { ReglasHPP } from './tipos';
import { formatearCondicion } from './condiciones';

export const NODO_RETORNO = 'RET';

export interface NodoGrafo { id: string; etiqueta: string; tipo: 'pantalla' | 'fin' | 'cabecera' | 'virtual' }
export interface AristaGrafo {
  desde: string; hasta: string; accion: string; regla: string; condicion: string; prioridad: number;
  hu: string[]; flujograma: string[]; variante?: string; simultanea?: boolean; supuesto: boolean;
}
export interface Grafo { nodos: NodoGrafo[]; aristas: AristaGrafo[] }

export function construirGrafo(cfg: ReglasHPP): Grafo {
  const nodos: NodoGrafo[] = cfg.pantallas.map((p) => ({
    id: p.id, etiqueta: p.nombre, tipo: p.id.startsWith('FIN') ? 'fin' : p.id === 'P-00' ? 'cabecera' : 'pantalla',
  }));
  nodos.push({ id: NODO_RETORNO, etiqueta: 'Pantalla de origen (la que abrió Reevaluar / Historial / la reevaluación)', tipo: 'virtual' });
  const aristas: AristaGrafo[] = [];
  for (const r of cfg.reglas) {
    if (r.defecto) continue;
    const nav = r.acciones.find((a) => a.tipo === 'navegar');
    if (!nav || nav.tipo !== 'navegar') continue;
    const origenes = Array.isArray(r.pantallaOrigen) ? r.pantallaOrigen : [r.pantallaOrigen];
    const accion = r.cuando.filter((c) => c !== 'mostrar')[0] ?? '';
    const condicion = formatearCondicion(r.condicion);
    const destinos = [typeof nav.destino === 'string' ? nav.destino : NODO_RETORNO];
    for (const o of origenes) {
      for (const d of destinos) {
        aristas.push({ desde: o, hasta: d, accion, regla: r.id, condicion, prioridad: r.prioridad, hu: r.hu, flujograma: r.trazabilidad.flujograma, variante: nav.variante, supuesto: r.supuesto });
      }
      for (const s of nav.simultaneas ?? []) {
        aristas.push({ desde: o, hasta: s, accion, regla: r.id, condicion, prioridad: r.prioridad, hu: r.hu, flujograma: r.trazabilidad.flujograma, simultanea: true, supuesto: r.supuesto });
      }
    }
  }
  return { nodos, aristas };
}

/** Pantallas que se alcanzan desde `inicio` (la cabecera P-00 se alcanza desde cualquier pantalla donde se muestra). */
export function alcanzables(cfg: ReglasHPP, g: Grafo, inicio = 'P-01'): Set<string> {
  const vistos = new Set<string>([inicio]);
  const cola = [inicio];
  const visible = new Set(cfg.pantallas.find((p) => p.id === 'P-00')?.visibleEn ?? []);
  while (cola.length) {
    const x = cola.shift()!;
    if (visible.has(x) && !vistos.has('P-00')) { vistos.add('P-00'); cola.push('P-00'); }
    for (const a of g.aristas) {
      if (a.desde !== x || vistos.has(a.hasta)) continue;
      vistos.add(a.hasta); cola.push(a.hasta);
    }
  }
  return vistos;
}

// ───────────────────────────────────────────────────────────── disposición en capas (para el SVG de la demo)
export interface Posicion { id: string; capa: number; fila: number }
/**
 * Capas por camino más largo desde P-01, quitando las flechas «hacia atrás» (las que cierran un ciclo en un
 * recorrido en profundidad, p. ej. Reevaluar): así el flujo principal queda de izquierda a derecha y los saltos
 * (P-04 → P-07 en una reevaluación) no desordenan las columnas. P-00 (cabecera), P-13 (historial) y el nodo de
 * retorno no forman parte del flujo principal y se colocan aparte.
 */
export function disposicion(g: Grafo): Posicion[] {
  const apartes = new Set(['P-00', 'P-13', NODO_RETORNO]);
  const sig = new Map<string, string[]>();
  for (const a of g.aristas) {
    if (apartes.has(a.desde) || apartes.has(a.hasta) || a.desde === a.hasta) continue;
    const l = sig.get(a.desde) ?? [];
    if (!l.includes(a.hasta)) l.push(a.hasta);
    sig.set(a.desde, l);
  }
  const marca = new Map<string, 1 | 2>();
  const postorden: string[] = [];
  const validas: Array<[string, string]> = [];
  const visitar = (u: string): void => {
    marca.set(u, 1);
    for (const v of sig.get(u) ?? []) {
      if (marca.get(v) === 1) continue; // flecha de retroceso: no cuenta para las capas
      validas.push([u, v]);
      if (!marca.has(v)) visitar(v);
    }
    marca.set(u, 2);
    postorden.push(u);
  };
  visitar('P-01');
  const topologico = [...postorden].reverse();
  const capa = new Map<string, number>(topologico.map((n) => [n, 0]));
  for (const u of topologico) for (const [a, b] of validas) if (a === u) capa.set(b, Math.max(capa.get(b) ?? 0, (capa.get(u) ?? 0) + 1));
  const max = Math.max(0, ...capa.values());

  // filas: dentro de cada capa, por el promedio de la fila de sus predecesores (reduce cruces)
  const fila = new Map<string, number>();
  const porCapa = new Map<number, string[]>();
  for (const n of topologico) porCapa.set(capa.get(n)!, [...(porCapa.get(capa.get(n)!) ?? []), n]);
  const orden = new Map(topologico.map((n, i) => [n, i]));
  for (let c = 0; c <= max; c++) {
    const ids = porCapa.get(c) ?? [];
    const peso = (id: string): number => {
      const ps = validas.filter(([, b]) => b === id).map(([a]) => fila.get(a)).filter((x): x is number => x !== undefined);
      return ps.length ? ps.reduce((x, y) => x + y, 0) / ps.length : 0;
    };
    ids.sort((x, y) => peso(x) - peso(y) || (orden.get(x) ?? 0) - (orden.get(y) ?? 0));
    ids.forEach((id, i) => fila.set(id, i));
  }
  const out: Posicion[] = [];
  const ocupadas = new Map<number, number>();
  for (const [id, c] of capa) { out.push({ id, capa: c, fila: fila.get(id) ?? 0 }); ocupadas.set(c, Math.max(ocupadas.get(c) ?? 0, (fila.get(id) ?? 0) + 1)); }
  const poner = (id: string, c: number): void => { const f = ocupadas.get(c) ?? 0; out.push({ id, capa: c, fila: f }); ocupadas.set(c, f + 1); };
  if (g.nodos.some((n) => n.id === 'P-00')) poner('P-00', 0);
  for (const id of ['P-13', NODO_RETORNO]) if (g.nodos.some((n) => n.id === id)) poner(id, max);
  for (const n of g.nodos) if (!out.some((p) => p.id === n.id)) poner(n.id, max);
  return out;
}

// ───────────────────────────────────────────────────────────── Mermaid
const idM = (id: string): string => id.replace(/[^A-Za-z0-9]/g, '_');
const limpiar = (t: string): string => t.replace(/"/g, "'").replace(/\|/g, '/').replace(/</g, '#lt;').replace(/>/g, '#gt;');
const corto = (t: string, n = 78): string => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

export function aMermaid(cfg: ReglasHPP, g: Grafo): string {
  const L: string[] = [];
  L.push('%% GENERADO por scripts/generar_mermaid.ts a partir de reglas/reglas_hpp.json — NO editar a mano.');
  L.push('%% Cada flecha es una regla de navegación: «acción · id de regla» y, debajo, su condición.');
  L.push('flowchart TD');
  for (const n of g.nodos) {
    const p = cfg.pantallas.find((x) => x.id === n.id);
    const titulo = `${n.id}<br/>${limpiar(n.etiqueta)}`;
    if (n.tipo === 'fin') L.push(`  ${idM(n.id)}(["${titulo}"]):::fin`);
    else if (n.tipo === 'cabecera') L.push(`  ${idM(n.id)}[["${n.id}<br/>${limpiar(n.etiqueta)}<br/>(visible en ${p?.visibleEn?.join(', ')})"]]:::cabecera`);
    else if (n.tipo === 'virtual') L.push(`  ${idM(n.id)}{{"↩ ${limpiar(n.etiqueta)}"}}:::virtual`);
    else L.push(`  ${idM(n.id)}["${titulo}"]:::pantalla`);
  }
  // se fusionan las flechas con el mismo origen, destino, acción y variante
  const grupos = new Map<string, AristaGrafo[]>();
  for (const a of g.aristas) {
    const k = [a.desde, a.hasta, a.accion, a.variante ?? '', a.simultanea ? 's' : ''].join('|');
    grupos.set(k, [...(grupos.get(k) ?? []), a]);
  }
  for (const lista of grupos.values()) {
    const a = lista[0];
    const lineas = lista.map((x) => `${x.regla}${x.supuesto ? ' ⚑' : ''}: ${limpiar(corto(x.condicion))}`);
    const etiqueta = `<b>${a.accion}</b>${a.variante ? ` (var. ${a.variante})` : ''}${a.simultanea ? ' · simultánea' : ''}<br/>${lineas.join('<br/>')}`;
    L.push(`  ${idM(a.desde)} ${a.simultanea ? '-.->' : '-->'}|"${etiqueta}"| ${idM(a.hasta)}`);
  }
  L.push('  classDef pantalla fill:#eef4ff,stroke:#3b6fd4,color:#0b2a5b;');
  L.push('  classDef fin fill:#e9f7ef,stroke:#2e8b57,color:#0b3d22;');
  L.push('  classDef cabecera fill:#fff4e5,stroke:#d98a00,color:#5b3a00;');
  L.push('  classDef virtual fill:#f3f3f3,stroke:#888,color:#333,stroke-dasharray: 4 3;');
  L.push('%% ⚑ = regla que depende de un SUPUESTO marcado en reglas_hpp.json (ver docs/01).');
  return L.join('\n') + '\n';
}
