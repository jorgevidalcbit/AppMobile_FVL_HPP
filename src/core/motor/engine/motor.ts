/**
 * motor.ts · Motor de reglas HPP.
 *
 *   const motor = crearMotor(reglasJson);                 // reglas/reglas_hpp.json
 *   let s = motor.nuevaSesion();
 *   s.datos.nivel_complejidad = 'baja';
 *   const r = motor.evaluar(s, 'P-01', 'iniciar_atencion');
 *   r.siguientePantalla; r.alertas; r.conductas; r.reglasDisparadas; r.husCubiertas; r.explicacion;
 *
 * Principios
 *  - `evaluar` es una función PURA: no muta el estado recibido y devuelve uno nuevo (`r.estado`).
 *    La hora llega en `estado.ahora` (ms epoch); el motor nunca lee el reloj.
 *  - Orden: validación → derivadas → reglas de la acción (estado + navegación) → reglas «mostrar» de la
 *    pantalla de destino (alertas, conductas, visibilidad).
 *  - Conflictos: entre reglas de navegación que cumplen gana la de mayor `prioridad`; las demás se descartan
 *    con su motivo. Alertas, conductas y cambios de estado se acumulan.
 *  - Regla por defecto explícita: si una acción que navega no tiene regla que cumpla, dispara R-DEF-01
 *    (se queda en la pantalla y avisa). Nunca falla en silencio.
 *  - Retroceso y edición: `retroceder` y `reejecutarDesde` reconstruyen el estado desde un punto del historial.
 */
import type {
  AccionRegla, ArchivoManejo, Datos, Disparo, EstadoSesion, Explicacion, ItemMensaje, Medicion, OpcionesEvaluar,
  PantallaDef, Paso, ReglasHPP, Regla, ResultadoEvaluacion, ResultadoValidacion, Snapshot, Valor, VarsSesion,
} from './tipos';
import { calcularDerivadas, fechaHoyISO } from './derivadas';
import { construirMensaje, evaluarCondicion, formatearCondicion, resolverOperando, type CtxCond } from './condiciones';
import { validar } from './validador';

const clonar = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));

export function sesionInicial(): VarsSesion {
  return {
    nivel: null, hpp_confirmada: false, criterio_confirmador: null, resultado_diagnostico: null, estadio_actual: null,
    hemorragia_masiva: false, t_confirmacion: null, hitos_notificados: [], pantalla_retorno: null, cerrada: false,
    resultado_cierre: null, version_parametros_usada: null,
  };
}

export interface ParcialSesion {
  pantalla?: string;
  ahora?: number | null;
  datos?: Datos;
  sesion?: Partial<VarsSesion>;
  marcas?: Record<string, number>;
  mediciones?: Medicion[];
}

interface Candidata {
  regla: Regla;
  ok: boolean | null;
  traza: ReturnType<typeof evaluarCondicion>;
}

export interface Motor {
  cfg: ReglasHPP;
  nuevaSesion(parcial?: ParcialSesion): EstadoSesion;
  conAhora(estado: EstadoSesion, ahora: number): EstadoSesion;
  evaluar(estado: EstadoSesion, pantallaActual: string, accion?: string, opciones?: OpcionesEvaluar): ResultadoEvaluacion;
  retroceder(estado: EstadoSesion): { estado: EstadoSesion; pantalla: string; paso: Paso | null };
  reejecutarDesde(estado: EstadoSesion, indicePaso: number, cambios: Datos, opciones?: OpcionesEvaluar): {
    estado: EstadoSesion; pantalla: string; pasosReejecutados: number;
    divergencia: null | { indice: number; pantalla: string; accion: string; esperada: string; obtenida: string; bloqueado: boolean };
  };
  parametros(sobrescribir?: Record<string, Valor>): Record<string, Valor>;
}

export function crearMotor(cfg: ReglasHPP): Motor {
  const pantallas = new Map<string, PantallaDef>(cfg.pantallas.map((p) => [p.id, p]));
  const cabecera = pantallas.get('P-00');
  const reglasNormales = cfg.reglas.filter((r) => !r.defecto);
  const reglaDefecto = cfg.reglas.find((r) => r.defecto && r.cuando.includes('*navega'));
  const reglaDesconocida = cfg.reglas.find((r) => r.defecto && r.cuando.includes('*desconocida'));
  const camposPorClave = new Map(cfg.pantallas.flatMap((p) => p.campos.map((c) => [c.clave, c] as const)));
  const camposBH = [...camposPorClave.values()].filter((c) => c.tipo === 'BH').map((c) => c.clave);

  const parametros = (sobrescribir: Record<string, Valor> = {}): Record<string, Valor> => {
    const m: Record<string, Valor> = { version: cfg.parametros.version };
    for (const [k, p] of Object.entries(cfg.parametros.valores)) m[k] = p.valor;
    return { ...m, ...sobrescribir };
  };

  const visibleCabecera = (pantalla: string): boolean => !!cabecera?.visibleEn?.includes(pantalla);
  const aplicaPantalla = (r: Regla, pantalla: string): boolean => {
    const o = Array.isArray(r.pantallaOrigen) ? r.pantallaOrigen : [r.pantallaOrigen];
    return o.includes('*') || o.includes(pantalla) || (o.includes('P-00') && visibleCabecera(pantalla));
  };
  const buscarAccion = (pantalla: string, accion: string) =>
    pantallas.get(pantalla)?.acciones.find((a) => a.clave === accion) ??
    (visibleCabecera(pantalla) ? cabecera?.acciones.find((a) => a.clave === accion) : undefined);

  // ───────────────────────────────────────────────────────────── estado
  function nuevaSesion(parcial: ParcialSesion = {}): EstadoSesion {
    return {
      pantalla: parcial.pantalla ?? 'P-01',
      ahora: parcial.ahora ?? null,
      datos: clonar(parcial.datos ?? {}),
      marcas: clonar(parcial.marcas ?? {}),
      confirmaciones: {},
      sesion: { ...sesionInicial(), ...clonar(parcial.sesion ?? {}) } as VarsSesion,
      mediciones: clonar(parcial.mediciones ?? []),
      archivoManejo: [],
      historial: [],
      disparos: [],
    };
  }
  const conAhora = (estado: EstadoSesion, ahora: number): EstadoSesion => ({ ...clonar(estado), ahora });
  const instantanea = (s: EstadoSesion): Snapshot => clonar({
    pantalla: s.pantalla, datos: s.datos, marcas: s.marcas, confirmaciones: s.confirmaciones,
    sesion: s.sesion, mediciones: s.mediciones, archivoManejo: s.archivoManejo,
  });

  /** Hora automática de los pasos Sí/No con hora (B+h): se estampa al registrar y se borra al desmarcar. */
  function sincronizarMarcas(s: EstadoSesion): void {
    for (const k of camposBH) {
      const v = s.datos[k];
      const respondido = v === true || v === false;
      if (respondido && s.marcas[k] === undefined && s.ahora != null) s.marcas[k] = s.ahora;
      if (!respondido) delete s.marcas[k];
    }
  }

  // ───────────────────────────────────────────────────────────── contexto de variables
  function construirCtx(s: EstadoSesion, params: Record<string, Valor>, pantalla: string, accion: string) {
    const derivadas = calcularDerivadas({
      datos: s.datos, sesion: s.sesion, mediciones: s.mediciones, marcas: s.marcas, params, ahora: s.ahora,
    });
    const extra: Record<string, Valor> = {
      ahora: s.ahora, pantalla_actual: pantalla, accion, fecha_hoy: fechaHoyISO(s.ahora),
    };
    const variable = (n: string): Valor => {
      if (n in derivadas) return derivadas[n];
      if (n in extra) return extra[n];
      if (n in s.sesion) return s.sesion[n];
      if (n in s.datos) return s.datos[n];
      return null;
    };
    const ctx: CtxCond = { variable, params };
    return { derivadas, variable, ctx };
  }

  const resumenAccion = (a: AccionRegla): string => {
    switch (a.tipo) {
      case 'navegar': return `navegar → ${typeof a.destino === 'string' ? a.destino : `{${a.destino.var}}`}${a.variante ? ` (variante ${a.variante})` : ''}${a.simultaneas ? ` + ${a.simultaneas.join(', ')} simultáneas` : ''}`;
      case 'alerta': return `alerta ${a.msg}${a.variante ? `/${a.variante}` : ''}`;
      case 'conducta': return `conducta ${a.msg}${a.variante ? `/${a.variante}` : ''}`;
      case 'remision': return `remisión ${a.msg}${a.variante ? `/${a.variante}` : ''}`;
      case 'establecer': return `establecer ${a.var} (${a.modo ?? 'reemplazar'})`;
      case 'visibilidad': return `${a.mostrar ? 'mostrar' : 'ocultar'} «${a.elemento}»`;
      case 'preseleccionar': return `preseleccionar ${a.campo} = ${String(a.valor)}`;
      case 'evento': return `evento ${a.nombre}`;
      case 'reiniciar_manejo': return 'reiniciar la lista de chequeo del manejo (archiva la anterior)';
      case 'limpiar_medicion': return 'limpiar los campos de la medición';
      case 'registrar_medicion': return 'guardar la medición en el historial';
      case 'cerrar': return `cerrar la atención (${a.resultado})`;
    }
  };

  function explicar(c: Candidata, resultado: Explicacion['resultado'], ctx: CtxCond, motivo?: string, destino?: string): Explicacion {
    const r = c.regla;
    return {
      regla: r.id, nombre: r.nombre, hu: r.hu, flujograma: r.trazabilidad.flujograma, pdf: r.trazabilidad.pdf,
      prioridad: r.prioridad, categoria: r.categoria, condicionTexto: formatearCondicion(r.condicion, ctx),
      valoresUsados: c.traza.usados, traza: c.traza.traza, resultado, motivo, acciones: r.acciones.map(resumenAccion),
      destino, supuestos: r.trazabilidad.supuestos, supuesto: r.supuesto,
      datosFaltantes: c.traza.faltantes.length ? c.traza.faltantes : undefined,
    };
  }

  // ───────────────────────────────────────────────────────────── aplicación de acciones
  interface Acum {
    alertas: ItemMensaje[]; conductas: ItemMensaje[]; remisiones: ItemMensaje[];
    visibilidad: Record<string, { visible: boolean; regla?: string }>;
    preselecciones: { campo: string; valor: Valor; regla: string }[];
    eventos: { nombre: string; regla: string }[];
    destino?: string; variante?: string; simultaneas: string[];
    disparadas: string[]; hu: Set<string>;
  }
  const nuevoAcum = (): Acum => ({
    alertas: [], conductas: [], remisiones: [], visibilidad: {}, preselecciones: [], eventos: [],
    simultaneas: [], disparadas: [], hu: new Set(),
  });

  const evaluarParams = (p: Record<string, import('./tipos').Operando> | undefined, ctx: CtxCond): Record<string, Valor> | undefined => {
    if (!p) return undefined;
    const o: Record<string, Valor> = {};
    for (const [k, v] of Object.entries(p)) o[k] = resolverOperando(v, ctx);
    return o;
  };

  function aplicar(
    r: Regla, s: EstadoSesion, ctx: CtxCond, derivadas: Record<string, Valor>, pantallaDestino: string,
    acum: Acum, params: Record<string, Valor>, estadioPrevio: number | null, fase: 'accion' | 'mostrar',
  ): void {
    acum.disparadas.push(r.id);
    r.hu.forEach((h) => acum.hu.add(h));
    const comun = { regla: r.id, hu: r.hu, supuesto: r.supuesto };
    for (const a of r.acciones) {
      switch (a.tipo) {
        case 'alerta': case 'conducta': case 'remision': {
          const cat = a.tipo;
          const item = construirMensaje(cfg, a.msg, {
            ...comun, variante: a.variante, params: evaluarParams(a.params, ctx), categoria: cat,
            pantalla: pantallaDestino, severidad: a.tipo === 'alerta' ? a.severidad : undefined,
          });
          if (a.tipo === 'remision') item.severidad = 'critica';
          const lista = cat === 'alerta' ? acum.alertas : cat === 'conducta' ? acum.conductas : acum.remisiones;
          if (!lista.some((x) => x.msg === item.msg && x.variante === item.variante && x.texto === item.texto)) lista.push(item);
          break;
        }
        case 'establecer': {
          const nuevo = resolverOperando(a.valor, ctx);
          const previo = s.sesion[a.var];
          const modo = a.modo ?? 'reemplazar';
          if (modo === 'reemplazar') s.sesion[a.var] = nuevo;
          else if (modo === 'max') s.sesion[a.var] = typeof previo === 'number' && typeof nuevo === 'number' ? Math.max(previo, nuevo) : nuevo;
          else if (modo === 'o') s.sesion[a.var] = previo === true || nuevo === true;
          else if (modo === 'si_nulo') s.sesion[a.var] = previo === null || previo === undefined ? nuevo : previo;
          else if (modo === 'agregar') {
            const arr = Array.isArray(previo) ? [...previo] : [];
            if (nuevo !== null && !arr.includes(nuevo as string | number)) arr.push(nuevo as string | number);
            s.sesion[a.var] = arr;
          }
          break;
        }
        case 'visibilidad': acum.visibilidad[a.elemento] = { visible: a.mostrar, regla: r.id }; break;
        case 'preseleccionar': acum.preselecciones.push({ campo: a.campo, valor: a.valor, regla: r.id }); break;
        case 'evento': acum.eventos.push({ nombre: a.nombre, regla: r.id }); break;
        case 'navegar':
          if (fase === 'accion') {
            acum.destino = typeof a.destino === 'string' ? a.destino : String(ctx.variable(a.destino.var) ?? '');
            acum.variante = a.variante;
            acum.simultaneas = a.simultaneas ?? [];
          }
          break;
        case 'reiniciar_manejo': {
          const arch: ArchivoManejo = { estadio: estadioPrevio, ts: s.ahora, datos: {}, marcas: {} };
          for (const [k, c] of camposPorClave) {
            if (c.ambito !== 'manejo') continue;
            if (s.datos[k] !== undefined && s.datos[k] !== null) arch.datos[k] = s.datos[k];
            if (s.marcas[k] !== undefined) arch.marcas[k] = s.marcas[k];
            delete s.datos[k]; delete s.marcas[k];
          }
          s.archivoManejo.push(arch);
          break;
        }
        case 'limpiar_medicion':
          for (const [k, c] of camposPorClave) {
            if (c.ambito !== 'medicion') continue;
            delete s.datos[k]; delete s.confirmaciones[k]; delete s.confirmaciones[`${k}:derivada`];
          }
          break;
        case 'registrar_medicion': {
          const m: Medicion = {
            n: s.mediciones.length + 1, ts: s.ahora,
            volumen_sangrado: (s.datos.volumen_sangrado as number) ?? null,
            tiempo_sangrado: (s.datos.tiempo_sangrado as string) ?? null,
            tono_uterino_anormal: typeof s.datos.tono_uterino_anormal === 'boolean' ? s.datos.tono_uterino_anormal : null,
            tas: (s.datos.tas as number) ?? null, tad: (s.datos.tad as number) ?? null, fc: (s.datos.fc as number) ?? null,
            ic: (derivadas.ic as number) ?? null,
            resultado: derivadas.diagnostico_positivo === true ? 'hpp' : 'no_cumple',
            criterio: (derivadas.criterio_confirmador as 'A' | 'B' | null) ?? null,
            estadio_calculado: (derivadas.estadio_calculado as number) ?? null,
            versionParametros: String(params.version),
            datos: clonar(s.datos),
          };
          s.mediciones.push(m);
          break;
        }
        case 'cerrar': s.sesion.cerrada = true; s.sesion.resultado_cierre = a.resultado; break;
        default: break;
      }
    }
  }

  // ───────────────────────────────────────────────────────────── evaluar
  function evaluar(estadoIn: EstadoSesion, pantallaActual: string, accion = 'mostrar', opciones: OpcionesEvaluar = {}): ResultadoEvaluacion {
    const params = parametros(opciones.parametros);
    const s = clonar(estadoIn);
    const esMostrar = accion === 'mostrar';
    const defAccion = esMostrar ? undefined : buscarAccion(pantallaActual, accion);
    const navega = !!defAccion?.navega;
    sincronizarMarcas(s);

    const acum = nuevoAcum();
    const explicacion: Explicacion[] = [];
    const vacioVal: ResultadoValidacion = { ok: true, errores: [], advertencias: [], pendientesConfirmacion: [], reglas: [] };
    const antes = instantanea(estadoIn);
    const estadioPrevio = s.sesion.estadio_actual;

    const terminar = (siguiente: string, bloqueado: boolean, validacion: ResultadoValidacion, derivadas: Record<string, Valor>, pantallaVista: string): ResultadoEvaluacion => {
      const vis: ResultadoEvaluacion['visibilidad'] = {};
      for (const el of cfg.elementosVisibilidad) if (el.pantalla === pantallaVista) vis[el.id] = acum.visibilidad[el.id] ?? { visible: false };
      s.pantalla = siguiente;
      return {
        pantallaActual, accion, siguientePantalla: siguiente, variante: acum.variante, pantallasSimultaneas: acum.simultaneas,
        bloqueado, alertas: acum.alertas, conductas: acum.conductas, remisiones: acum.remisiones, validacion,
        visibilidad: vis, preselecciones: acum.preselecciones, eventos: acum.eventos,
        reglasDisparadas: [...new Set(acum.disparadas)], husCubiertas: [...acum.hu].sort(), derivadas, explicacion, estado: s,
      };
    };

    const registrarDisparos = (ids: string[], acc: string, pant: string): void => {
      for (const id of ids) {
        if (acc === 'mostrar' && s.disparos.some((d) => d.regla === id && d.pantalla === pant && d.accion === 'mostrar')) continue;
        const d: Disparo = { regla: id, pantalla: pant, accion: acc, ahora: s.ahora };
        s.disparos.push(d);
      }
    };

    // 0) acción desconocida → regla por defecto R-DEF-02
    if (!esMostrar && !defAccion) {
      const { ctx, derivadas } = construirCtx(s, params, pantallaActual, accion);
      if (reglaDesconocida) {
        aplicar(reglaDesconocida, s, ctx, derivadas, pantallaActual, acum, params, estadioPrevio, 'accion');
        explicacion.push(explicar({ regla: reglaDesconocida, ok: true, traza: evaluarCondicion(reglaDesconocida.condicion, ctx) }, 'disparada', ctx, 'Acción o pantalla desconocida', pantallaActual));
      }
      registrarDisparos(acum.disparadas, accion, pantallaActual);
      acum.destino = undefined;
      return terminar(pantallaActual, true, vacioVal, derivadas, pantallaActual);
    }

    // 1) validación (antes de evaluar reglas)
    const c0 = construirCtx(s, params, pantallaActual, accion);
    let validacionOk: ResultadoValidacion = vacioVal;
    if (!esMostrar) {
      const val = validar(cfg, pantallas.get(pantallaActual), pantallaActual, accion, navega, {
        datos: s.datos, confirmaciones: s.confirmaciones, variable: c0.variable, params,
      });
      validacionOk = val;
      // errores y advertencias (pendientes de confirmar o ya confirmadas) se informan siempre
      for (const m of [...val.errores, ...val.advertencias]) acum.alertas.push(m);
      for (const id of val.reglas) {
        acum.disparadas.push(id);
        cfg.validaciones.find((x) => x.id === id)?.hu.forEach((h) => acum.hu.add(h));
      }
      if (!val.ok) {
        registrarDisparos(val.reglas, accion, pantallaActual);
        return terminar(pantallaActual, true, val, c0.derivadas, pantallaActual);
      }
    }

    let derivadas = c0.derivadas;
    let pantallaVista = pantallaActual;

    // 2) fase de la acción: estado + navegación
    if (!esMostrar) {
      const candidatas: Candidata[] = [];
      for (const r of reglasNormales) {
        if (!aplicaPantalla(r, pantallaActual) || !r.cuando.includes(accion)) continue;
        const t = evaluarCondicion(r.condicion, c0.ctx);
        candidatas.push({ regla: r, ok: t.ok, traza: t });
      }
      const cumplen = candidatas.filter((c) => c.ok === true).sort((a, b) => b.regla.prioridad - a.regla.prioridad);
      const navegantes = cumplen.filter((c) => c.regla.acciones.some((a) => a.tipo === 'navegar'));
      const ganadora = navegantes[0];
      const perdedoras = new Set(navegantes.slice(1).map((c) => c.regla.id));

      for (const c of candidatas) {
        if (c.ok === true && perdedoras.has(c.regla.id)) {
          explicacion.push(explicar(c, 'descartada', c0.ctx, `Cumple, pero pierde por prioridad ante ${ganadora.regla.id} (${ganadora.regla.prioridad} > ${c.regla.prioridad})${c.regla.prioridad === ganadora.regla.prioridad ? ': empate, gana la primera del JSON' : ''}`));
        } else if (c.ok === null) {
          explicacion.push(explicar(c, 'dato_faltante', c0.ctx, `Falta dato: ${c.traza.faltantes.join(', ')}`));
        } else if (c.ok === false && navega && c.regla.acciones.some((a) => a.tipo === 'navegar')) {
          explicacion.push(explicar(c, 'no_cumple', c0.ctx));
        }
      }
      for (const c of cumplen) {
        if (perdedoras.has(c.regla.id)) continue;
        aplicar(c.regla, s, c0.ctx, c0.derivadas, pantallaActual, acum, params, estadioPrevio, 'accion');
        const dest = c.regla === ganadora?.regla ? acum.destino : undefined;
        explicacion.push(explicar(c, 'disparada', c0.ctx, undefined, dest));
      }

      // regla por defecto: acción que navega y ninguna regla de navegación cumplió
      if (navega && !ganadora && reglaDefecto) {
        const t = evaluarCondicion(reglaDefecto.condicion, c0.ctx);
        aplicar(reglaDefecto, s, c0.ctx, c0.derivadas, pantallaActual, acum, params, estadioPrevio, 'accion');
        explicacion.push(explicar({ regla: reglaDefecto, ok: true, traza: t }, 'disparada', c0.ctx, 'Ninguna regla de navegación cumplió su condición', acum.destino));
      }
      registrarDisparos(acum.disparadas, accion, pantallaActual);
      const dest = acum.destino && acum.destino !== '' ? acum.destino : pantallaActual;
      pantallaVista = dest;
      const c1 = construirCtx(s, params, dest, accion);
      derivadas = c1.derivadas;
    }

    // 3) fase «mostrar» de la pantalla resultante (alertas, conductas, visibilidad)
    const cm = construirCtx(s, params, pantallaVista, 'mostrar');
    derivadas = cm.derivadas;
    const idsMostrar: string[] = [];
    for (const r of reglasNormales) {
      if (!r.cuando.includes('mostrar') || !aplicaPantalla(r, pantallaVista)) continue;
      const t = evaluarCondicion(r.condicion, cm.ctx);
      const cand: Candidata = { regla: r, ok: t.ok, traza: t };
      if (t.ok === true) {
        aplicar(r, s, cm.ctx, cm.derivadas, pantallaVista, acum, params, estadioPrevio, 'mostrar');
        idsMostrar.push(r.id);
        explicacion.push(explicar(cand, 'disparada', cm.ctx));
      } else if (t.ok === null && t.faltantes.length) {
        explicacion.push(explicar(cand, 'dato_faltante', cm.ctx, `Falta dato: ${t.faltantes.join(', ')}`));
      }
    }
    registrarDisparos(idsMostrar, 'mostrar', pantallaVista);
    derivadas = construirCtx(s, params, pantallaVista, 'mostrar').derivadas;

    // 4) historial (solo acciones que navegan)
    let registrar = opciones.registrarHistorial ?? navega;
    if (esMostrar) registrar = false;
    const siguiente = !esMostrar && acum.destino ? acum.destino : pantallaActual;
    if (registrar) {
      s.historial.push({
        n: s.historial.length + 1, pantalla: pantallaActual, accion, entradas: clonar(estadoIn.datos),
        siguientePantalla: siguiente, reglas: [...new Set(acum.disparadas)], ahora: estadoIn.ahora, antes,
      });
    }
    return terminar(siguiente, false, validacionOk, derivadas, pantallaVista);
  }

  // ───────────────────────────────────────────────────────────── retroceso y edición
  function retroceder(estado: EstadoSesion): { estado: EstadoSesion; pantalla: string; paso: Paso | null } {
    if (!estado.historial.length) return { estado: clonar(estado), pantalla: estado.pantalla, paso: null };
    const paso = estado.historial[estado.historial.length - 1];
    const base = clonar(paso.antes);
    const nuevo: EstadoSesion = {
      ...base, ahora: estado.ahora, historial: clonar(estado.historial.slice(0, -1)), disparos: clonar(estado.disparos),
    };
    return { estado: nuevo, pantalla: base.pantalla, paso };
  }

  function reejecutarDesde(estado: EstadoSesion, indicePaso: number, cambios: Datos, opciones: OpcionesEvaluar = {}) {
    const pasos = estado.historial;
    if (indicePaso < 0 || indicePaso >= pasos.length) throw new Error(`Paso inexistente: ${indicePaso}`);
    const base = clonar(pasos[indicePaso].antes);
    let s: EstadoSesion = {
      ...base, ahora: pasos[indicePaso].ahora, historial: clonar(pasos.slice(0, indicePaso)), disparos: clonar(estado.disparos),
    };
    let divergencia: null | { indice: number; pantalla: string; accion: string; esperada: string; obtenida: string; bloqueado: boolean } = null;
    let hechos = 0;
    let pantalla = pasos[indicePaso].pantalla;
    for (let i = indicePaso; i < pasos.length; i++) {
      const p = pasos[i];
      s = { ...s, ahora: p.ahora, datos: { ...clonar(p.entradas), ...clonar(cambios) } };
      const r = evaluar(s, p.pantalla, p.accion, opciones);
      hechos += 1;
      if (r.bloqueado || r.siguientePantalla !== p.siguientePantalla) {
        divergencia = { indice: i, pantalla: p.pantalla, accion: p.accion, esperada: p.siguientePantalla, obtenida: r.siguientePantalla, bloqueado: r.bloqueado };
        s = r.estado;
        pantalla = r.bloqueado ? p.pantalla : r.siguientePantalla;
        s.pantalla = pantalla;
        break;
      }
      s = r.estado;
      pantalla = r.siguientePantalla;
    }
    s.ahora = estado.ahora;
    if (!divergencia) s.datos = { ...clonar(estado.datos), ...clonar(cambios) };
    return { estado: s, pantalla, pasosReejecutados: hechos, divergencia };
  }

  return { cfg, nuevaSesion, conAhora, evaluar, retroceder, reejecutarDesde, parametros };
}
