/**
 * tipos.ts · Tipos del motor de reglas HPP (Hemorragia Post Parto).
 *
 * Todo el motor es TypeScript sin dependencias: sirve igual en React Native / Expo y en Node.
 * Los nombres de campos, pantallas, mensajes y HU son los de la documentación
 * (P-01…P-14, PXX-Enn, MSG-nn, HU-nn, FL-xx, V-nn, N-nn).
 */

// ─────────────────────────────────────────────────────────────── Valores y datos
export type Valor = string | number | boolean | null | undefined | Array<string | number>;
export type Datos = Record<string, Valor>;

export type NivelComplejidad = 'baja' | 'mediana_alta';
export type Estadio = 1 | 2 | 3;

// ─────────────────────────────────────────────────────────────── Condiciones
export type Operador =
  | '==' | '!=' | '<' | '<=' | '>' | '>='
  | 'in' | 'not in' | 'between' | 'is null' | 'not null';

/** Operando: literal, parámetro versionado ({param}) o variable ({var}). */
export type Operando = Valor | { param: string } | { var: string } | Array<Valor | { param: string } | { var: string }>;

export interface CondHoja { var: string; op: Operador; valor?: Operando }
export type Condicion =
  | CondHoja
  | { all: Condicion[] }
  | { any: Condicion[] }
  | { not: Condicion }
  | { siempre: true };

// ─────────────────────────────────────────────────────────────── Acciones de una regla
export type ModoEstablecer = 'reemplazar' | 'max' | 'o' | 'agregar' | 'si_nulo';

export type AccionRegla =
  | { tipo: 'navegar'; destino: string | { var: string }; variante?: string; simultaneas?: string[] }
  | { tipo: 'alerta'; msg: string; variante?: string; params?: Record<string, Operando>; severidad?: Severidad }
  | { tipo: 'conducta'; msg: string; variante?: string; params?: Record<string, Operando> }
  | { tipo: 'remision'; msg: string; variante?: string; params?: Record<string, Operando> }
  | { tipo: 'establecer'; var: string; valor: Operando; modo?: ModoEstablecer }
  | { tipo: 'visibilidad'; elemento: string; mostrar: boolean }
  | { tipo: 'preseleccionar'; campo: string; valor: Valor }
  | { tipo: 'evento'; nombre: string }
  | { tipo: 'reiniciar_manejo' }
  | { tipo: 'limpiar_medicion' }
  | { tipo: 'registrar_medicion' }
  | { tipo: 'cerrar'; resultado: string };

export type Severidad = 'critica' | 'advertencia' | 'info' | 'error';

export interface Trazabilidad {
  flujograma: string[];      // FL-xx
  pdf: string;               // texto literal del flujograma
  variables: string;         // sección de [V]
  reglasNegocio: string[];   // RN-xx.y
  supuestos: string[];       // IDs de vacíos (V-nn / N-nn)
  notas: string;
}

export interface Regla {
  id: string;
  nombre: string;
  hu: string[];
  pantallaOrigen: string | string[];
  cuando: string[];
  prioridad: number;
  categoria: string;
  condicion: Condicion;
  acciones: AccionRegla[];
  trazabilidad: Trazabilidad;
  supuesto: boolean;
  defecto?: boolean;
}

export type TipoValidacion = 'requerido' | 'cruzada' | 'rango' | 'tipo';
export interface Validacion {
  id: string;
  nombre: string;
  hu: string[];
  pantalla: string | string[];
  cuando: string[];
  tipo: TipoValidacion;
  msg: string;
  campos?: string[];
  errorSi?: Condicion;
  trazabilidad: Trazabilidad;
  supuesto: boolean;
}

// ─────────────────────────────────────────────────────────────── Catálogos
export interface Opcion { valor: string | number | boolean; etiqueta: string }
export interface CampoDef {
  clave: string; id: string; nombre: string;
  tipo: 'N' | 'D' | 'L' | 'LM' | 'B' | 'BH' | 'F' | 'A';
  ambito: 'atencion' | 'medicion' | 'manejo';
  unidad?: string; min?: number; max?: number; rangoFuente?: string;
  obligatorio: boolean | 'condicional' | 'al_cerrar';
  valores?: Opcion[]; supuesto?: boolean; nota?: string; hu?: string[];
  rangoDerivada?: { var: string; min: number; max: number; unidad: string; fuente: string };
}
export interface AccionUI { id: string; clave: string; texto: string; navega: boolean; supuesto?: boolean; hu?: string[] }
export interface PantallaDef {
  id: string; nombre: string; tipo: string; hu: string[];
  campos: CampoDef[]; acciones: AccionUI[]; variantes?: string[]; visibleEn?: string[];
}
export interface ElementoVis {
  id: string; pantalla: string; nombre: string; hu: string[];
  /** Campos y acciones de la pantalla que se muestran u ocultan con este elemento (la UI los lee de aquí). */
  controla?: { campos?: string[]; acciones?: string[] };
}
export interface DerivadaDef { clave: string; descripcion: string; depende: string[]; fuente: string; tipoValor: string; supuesto: boolean; pendientes: string[] }
export interface MensajeDef {
  id: string; tipo: string; severidad: Severidad; pantalla: string; disparador: string;
  texto: string; textos?: Record<string, string>; respuesta?: string; fuente: string; hu: string[];
  propuesto?: boolean; sistema?: boolean; notaVariante?: string;
}
export interface ParametroDef { valor: Valor; unidad: string; fuente: string; supuesto: boolean; nota: string; pendientes: string[] }
export interface Supuesto { id: string; tema: string; valorAplicado: string; tipo: string; referencia: string }
export interface HUDef {
  id: string; titulo: string; como: string; quiero: string; para: string; descripcion: string; vigente: boolean;
  pantallas: string[]; coberturaDoc01: string | null; queDecideDoc01: string | null; bloquesFlujograma: string[]; pendientes: string; reglas: string[];
}
export interface NodoFL { id: string; carril: string; tipo: string; pantalla: string; rol: string; reglas: string[] }

export interface ReglasHPP {
  meta: { nombre: string; esquema: string; version: string; fecha: string; aviso: string; fuentes: Record<string, string>; convenciones: Record<string, string> };
  parametros: { version: string; valores: Record<string, ParametroDef> };
  hu: HUDef[];
  pantallas: PantallaDef[];
  elementosVisibilidad: ElementoVis[];
  derivadas: DerivadaDef[];
  mensajes: Record<string, MensajeDef>;
  validaciones: Validacion[];
  reglas: Regla[];
  nodosFlujograma: NodoFL[];
  supuestos: Supuesto[];
}

// ─────────────────────────────────────────────────────────────── Estado de sesión
/** Variables persistentes del motor (las escriben las reglas con la acción «establecer»). */
export interface VarsSesion {
  nivel: NivelComplejidad | null;
  hpp_confirmada: boolean;
  criterio_confirmador: 'A' | 'B' | null;
  resultado_diagnostico: 'hpp' | 'no_cumple' | null;
  estadio_actual: Estadio | null;
  hemorragia_masiva: boolean;
  t_confirmacion: number | null;
  hitos_notificados: number[];
  pantalla_retorno: string | null;
  cerrada: boolean;
  resultado_cierre: string | null;
  version_parametros_usada: string | null;
  [clave: string]: Valor;
}

export interface Medicion {
  n: number;
  ts: number | null;
  volumen_sangrado: number | null;
  tiempo_sangrado: string | null;
  tono_uterino_anormal: boolean | null;
  tas: number | null; tad: number | null; fc: number | null;
  ic: number | null;
  resultado: 'hpp' | 'no_cumple';
  criterio: 'A' | 'B' | null;
  estadio_calculado: number | null;
  versionParametros: string;
  datos: Datos;
}

export interface ArchivoManejo { estadio: number | null; ts: number | null; datos: Datos; marcas: Record<string, number> }

export interface Snapshot {
  pantalla: string;
  datos: Datos;
  marcas: Record<string, number>;
  confirmaciones: Record<string, Valor>;
  sesion: VarsSesion;
  mediciones: Medicion[];
  archivoManejo: ArchivoManejo[];
}

export interface Paso {
  n: number;
  pantalla: string;
  accion: string;
  /** Datos completos al momento de la acción (para reejecutar). */
  entradas: Datos;
  siguientePantalla: string;
  reglas: string[];
  ahora: number | null;
  antes: Snapshot;
}

export interface EstadoSesion extends Snapshot {
  ahora: number | null;
  historial: Paso[];
  disparos: Disparo[];
}

export interface Disparo { regla: string; pantalla: string; accion: string; ahora: number | null }

// ─────────────────────────────────────────────────────────────── Resultado de evaluar
export interface ItemMensaje {
  msg: string;
  variante?: string;
  texto: string;
  severidad: Severidad;
  categoria: 'alerta' | 'conducta' | 'remision' | 'validacion';
  pantalla: string;
  regla: string;
  hu: string[];
  params?: Record<string, Valor>;
  supuesto?: boolean;
}

export interface TrazaNodo {
  texto: string;
  ok: boolean | null;
  valores?: Record<string, Valor>;
  hijos?: TrazaNodo[];
}

export interface Explicacion {
  regla: string;
  nombre: string;
  hu: string[];
  flujograma: string[];
  pdf: string;
  prioridad: number;
  categoria: string;
  condicionTexto: string;
  valoresUsados: Record<string, Valor>;
  traza: TrazaNodo;
  resultado: 'disparada' | 'descartada' | 'no_cumple' | 'dato_faltante';
  motivo?: string;
  acciones: string[];
  destino?: string;
  supuestos: string[];
  supuesto: boolean;
  datosFaltantes?: string[];
}

export interface ResultadoValidacion {
  ok: boolean;
  errores: ItemMensaje[];
  advertencias: ItemMensaje[];
  /** Advertencias de rango que esperan «Confirmar» del usuario. */
  pendientesConfirmacion: { clave: string; valor: Valor }[];
  reglas: string[];
}

export interface ResultadoEvaluacion {
  pantallaActual: string;
  accion: string;
  siguientePantalla: string;
  variante?: string;
  pantallasSimultaneas: string[];
  bloqueado: boolean;
  alertas: ItemMensaje[];
  conductas: ItemMensaje[];
  remisiones: ItemMensaje[];
  validacion: ResultadoValidacion;
  visibilidad: Record<string, { visible: boolean; regla?: string }>;
  preselecciones: { campo: string; valor: Valor; regla: string }[];
  eventos: { nombre: string; regla: string }[];
  reglasDisparadas: string[];
  husCubiertas: string[];
  derivadas: Record<string, Valor>;
  explicacion: Explicacion[];
  estado: EstadoSesion;
}

export interface OpcionesEvaluar {
  /** Sustituye valores de parámetros (HU-24: umbrales versionados) sin tocar código. */
  parametros?: Record<string, Valor>;
  /** Si es false, no agrega el paso al historial (p. ej. al refrescar). Por defecto se agrega cuando la acción navega o cambia estado. */
  registrarHistorial?: boolean;
}
