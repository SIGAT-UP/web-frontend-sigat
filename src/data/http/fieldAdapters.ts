/**
 * Adaptadores de los contratos del backend (`snake_case`, nombres de la BD) a los modelos
 * de pantalla (`models/types.ts`). Se usan en `httpLots`, `httpReviews`, `httpPlanning`
 * y `httpProgram`.
 */
import { ApiError } from './client';
import type {
  ActivityItem, FieldRecord, HistoryEntry, InspectionProgram, Lot, LotControl,
  RecordType, ReviewState, Trap, TrapOptions, TrappingScenario,
} from '../models/types';

const numOrNull = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  return Number.isFinite(n) ? n : null;
};
const num = (v: unknown, fallback = 0): number => numOrNull(v) ?? fallback;
const decimalText = (v: unknown): string | null => (v == null || v === '' ? null : String(v));

const SCENARIOS: readonly TrappingScenario[] = ['Área infestada', 'Supresión', 'Erradicación', 'Exclusión', 'Sin revisar'];
const scenario = (v: string | null | undefined): TrappingScenario =>
  (SCENARIOS as readonly string[]).includes(v ?? '') ? (v as TrappingScenario) : 'Sin revisar';

const SHAPES = [
  { x: 6, y: 8, w: 38, h: 38 },
  { x: 50, y: 8, w: 40, h: 32 },
  { x: 8, y: 52, w: 34, h: 38 },
  { x: 48, y: 46, w: 42, h: 42 },
  { x: 22, y: 28, w: 32, h: 32 },
  { x: 58, y: 18, w: 34, h: 28 },
];
const shapeFor = (seed: number) => SHAPES[Math.abs(seed) % SHAPES.length] ?? { x: 5, y: 5, w: 90, h: 90 };

export interface ApiIndicadoresLote {
  escenario: string | null;
  trampas_leidas_periodo: number;
  ultima_visita: string | null;
  ultima_sincronizacion: string | null;
  tecnico_asignado: string | null;
  registros_sin_verificar: number;
  requiere_revision: boolean;
  cobertura: 'completo' | 'parcial' | 'sin_visitar';
  codigos_trampa: string[];
}
export interface ApiLote {
  lote_id: number; lote_codigo: string | null; lote_descripcion: string; lote_area: number | string | null;
  pred_id: number; pred_nombre: string; productor: string; municipio: string;
  cultivo: string | null; variedad: string | null; vigilancia_activa: boolean; trampas_vigentes: number;
  indicadores?: ApiIndicadoresLote | null;
}

/** Fila de `/lotes` o `/lotes/{id}` → `Lot` de las pantallas. `shape` siempre existe. */
export function toLot(l: ApiLote, index = 0): Lot {
  const ind = l.indicadores ?? null;
  const trapsTotal = Number(l.trampas_vigentes ?? 0);
  const trapsRead = Number(ind?.trampas_leidas_periodo ?? 0);
  const coverage = ind?.cobertura
    ?? (trapsTotal === 0 || trapsRead === 0 ? 'sin_visitar' : trapsRead >= trapsTotal ? 'completo' : 'parcial');
  return {
    id: String(l.lote_id),
    name: l.lote_descripcion?.trim() || `Lote ${l.lote_codigo ?? l.lote_id}`,
    shortName: l.lote_codigo ?? l.lote_descripcion ?? `Lote ${l.lote_id}`,
    farmId: String(l.pred_id),
    owner: l.productor ?? '',
    crop: l.cultivo ?? '',
    areaHa: num(l.lote_area, 0),
    scenario: scenario(ind?.escenario),
    status: l.vigilancia_activa ? 'Vigilancia activa' : 'Sin vigilancia activa',
    trapCodes: Array.isArray(ind?.codigos_trampa) ? ind.codigos_trampa : [],
    trapsTotal,
    trapsRead,
    lastVisit: ind?.ultima_visita ?? null,
    lastSync: ind?.ultima_sincronizacion ?? null,
    technician: ind?.tecnico_asignado ?? null,
    unverified: Number(ind?.registros_sin_verificar ?? 0),
    needsReview: ind?.requiere_revision ? 1 : 0,
    coverage,
    shape: shapeFor(Number(l.lote_id) + index),
  };
}

/** `ResumenLote` del backend → `LotControl` de las pantallas. */
export interface ApiResumenLote {
  lote_id: number; lote_descripcion: string; mtd: string | number | null;
  periodo_actual: { peri_inicio: string; peri_fin: string; peri_estado: string } | null;
  escenario: string | null; umbral: string | number | null; contraste: string | null;
  concepto: string | null; concepto_fecha_efecto: string | null;
  inspecciones: number; inspecciones_mes: number; aplicaciones: number; ultima_aplicacion: string | null;
  lecturas: number; especimenes: number; trampas_vigentes: number; trampas_con_capturas: number; ultima_visita: string | null;
  etapa?: { derivada?: string | null; declarada?: string | null; declarada_el?: string | null; discrepancia?: boolean };
  ultima_cosecha: string | null; cosecha_esperada: string | null;
  rendimiento_estimado: string | number | null; rendimiento_real: string | number | null;
  hallazgos: number; revision_pendiente: string | null;
  serie?: { peri_id: number; peri_inicio: string; peri_fin: string; mtd: string | number | null; umbral: string | number | null }[];
}
export function toLotControl(r: ApiResumenLote): LotControl {
  const series = (r.serie ?? []).map(p => ({
    label: p.peri_inicio.slice(5, 10),
    value: numOrNull(p.mtd) ?? 0,
  }));
  const lastThreshold = (r.serie ?? []).map(p => numOrNull(p.umbral)).filter((x): x is number => x != null).at(-1);
  const threshold = numOrNull(r.umbral);
  const concept = r.concepto === 'apto' ? 'Apto' : r.concepto === 'no_apto' ? 'No apto' : 'No emitido';
  return {
    lotId: String(r.lote_id),
    mtd: numOrNull(r.mtd),
    mtdPeriod: r.periodo_actual ? `${r.periodo_actual.peri_inicio} – ${r.periodo_actual.peri_fin}` : 'Sin periodo',
    exportThreshold: decimalText(r.umbral),
    aptitudeConcept: concept,
    scenario: scenario(r.escenario),
    scenarioLimit: lastThreshold ?? threshold ?? 0,
    series,
    periodReadings: r.lecturas,
    specimens: r.especimenes,
    activeFindings: r.hallazgos,
    phenologicalStage: r.etapa?.declarada ?? r.etapa?.derivada ?? null,
    expectedHarvest: r.cosecha_esperada,
    expectedKg: numOrNull(r.rendimiento_estimado),
    actualKg: numOrNull(r.rendimiento_real),
    bpaStatus: null,
  };
}

/** `Trampa` del backend → `Trap` de las pantallas. */
export interface ApiTrampa {
  tram_id: number; tram_codigo: string; tipo: string; lote_id: number | null; pred_id: number;
  longitud: number | string; latitud: number | string; celda: string | null; estado: string;
  atrayente: string | null; ubic_id: number | null; dentro_del_lote?: boolean | null;
  ultima_lectura: string | null; ultima_lectura_especimenes: number | null;
}
export function toTrap(t: ApiTrampa): Trap {
  const read = t.ultima_lectura != null;
  return {
    id: String(t.tram_id),
    code: t.tram_codigo,
    lotId: t.lote_id != null ? String(t.lote_id) : '',
    status: t.estado === 'activo' ? 'Activa' : t.estado === 'inactivo' ? 'Inactiva' : 'En mantenimiento',
    lastReadingCaptures: Number(t.ultima_lectura_especimenes ?? 0),
    observedAt: t.ultima_lectura ?? '',
    config: 'Correcta',
    sync: 'Sincronizada',
    read,
    attractant: t.atrayente ?? undefined,
    type: t.tipo === 'McPhail' ? 'McPhail' : 'Jackson',
    lat: num(t.latitud),
    lng: num(t.longitud),
    x: 12 + ((Number(t.tram_id) * 37) % 76),
    y: 12 + ((Number(t.tram_id) * 53) % 76),
  };
}

export interface ApiOpcionTrampa { id: number; descripcion: string; activo: boolean }
export interface ApiOpcionesTrampa {
  tipos: ApiOpcionTrampa[]; atrayentes: ApiOpcionTrampa[]; estados: ApiOpcionTrampa[];
  vigencias: ApiOpcionTrampa[]; tecnicos: ApiOpcionTrampa[]; tecnico_predio_id: number | null;
}
const opcion = (o: ApiOpcionTrampa) => ({ id: Number(o.id), label: o.descripcion, active: o.activo !== false });
export function toTrapOptions(o: ApiOpcionesTrampa): TrapOptions {
  return {
    tipos: (o.tipos ?? []).map(opcion),
    atrayentes: (o.atrayentes ?? []).map(opcion),
    estados: (o.estados ?? []).map(opcion),
    vigencias: (o.vigencias ?? []).map(opcion),
    tecnicos: (o.tecnicos ?? []).map(opcion),
    tecnicoPredioId: o.tecnico_predio_id ?? null,
  };
}

/** `ActividadReciente` del backend → `ActivityItem` web. */
export interface ApiActividadReciente { tipo: 'sincronizacion' | 'visita' | 'lectura' | 'aplicacion'; texto: string; t: string }
export function toActivityItem(a: ApiActividadReciente): ActivityItem {
  const kind = a.tipo === 'sincronizacion' ? 'sync' : a.tipo === 'visita' ? 'visit' : a.tipo === 'lectura' ? 'reading' : 'application';
  return { kind, text: a.texto, at: a.t };
}

/** `EntradaActividad` del backend → `HistoryEntry` web. */
export interface ApiEntradaActividad {
  lote_id: number; lote_descripcion: string; tipo: string; registro_id: string; t_observacion: string;
  usua_id: number; autor: string; rol_autor: string; linaje: string; titulo: string; detalle: string | null;
}
const TYPE_MAP: Record<string, RecordType> = {
  vigilancia: 'Inspección', aplicacion: 'Aplicación', cosecha: 'Cosecha', correccion: 'Corrección',
  hallazgo: 'Corrección', etapa: 'Inspección',
};
const USER_MAP: Record<string, HistoryEntry['user']> = {
  TECNICO: 'Técnico', PRODUCTOR: 'Productor', AGRONOMO_SUPERVISOR: 'Agrónomo', ADMINISTRADOR: 'Agrónomo',
};
export function toHistoryEntry(a: ApiEntradaActividad): HistoryEntry {
  return {
    id: `${a.tipo}:${a.registro_id}:${a.lote_id}`,
    type: TYPE_MAP[a.tipo] ?? 'Inspección',
    at: a.t_observacion,
    user: USER_MAP[a.rol_autor] ?? 'Técnico',
    lotId: String(a.lote_id),
    detail: [a.titulo, a.detalle].filter(Boolean).join(' · '),
  };
}

/* ------------------------------------------------------------------ revisiones y lecturas */
export interface ApiLectura {
  lect_id: string; lect_registro_id: string; lect_version: number; visi_id: string; tram_id: number;
  tram_codigo: string; lote_id: number | null; lect_leida: boolean; lect_especimenes: number | null;
  lect_justificacion: string | null; condicion: string; t_observacion: string; t_sincronizacion: string;
  anulada: boolean; motivo_anulacion: string | null; motivo_correccion?: string | null;
  estado_revision?: 'sin_verificar' | 'confirmado' | 'corregido' | 'rechazado' | 'autorreporte';
  autor?: string;
}
export interface ApiVersionRegistro {
  version: number; accion: 'crear' | 'corregir' | 'anular'; anulada: boolean; motivo: string | null;
  autor: string; t_sincronizacion: string; valores: Record<string, unknown>;
}
export interface ApiHistorialVersiones { entidad: string; registro_id: string; versiones: ApiVersionRegistro[] }
export interface ApiRegistroRevision {
  visi_id: string; usua_id: number; tecnico: string; pred_id: number; pred_nombre: string;
  observada_el: string; recibida_el: string; lotes: string[]; trampas_leidas: number;
  estado_revision: 'pendiente' | 'en_revision' | 'aceptado'; motivo_revision: string | null;
  estados_lecturas?: ('sin_verificar' | 'confirmado' | 'corregido' | 'rechazado' | 'autorreporte')[];
  advertencias?: string[];
}
export interface ApiRevisionDetalle extends ApiRegistroRevision { lecturas: ApiLectura[]; versiones?: ApiHistorialVersiones[] }

function estadoRevision(r: ApiRegistroRevision): ReviewState {
  const lecturas = r.estados_lecturas ?? [];
  if (lecturas.includes('rechazado')) return 'Rechazado';
  if (lecturas.includes('corregido')) return 'Corregido';
  if (r.estado_revision === 'aceptado') return 'Confirmado';
  if (lecturas.length > 0 && lecturas.every(e => e === 'confirmado')) return 'Confirmado';
  if (lecturas.length > 0 && lecturas.every(e => e === 'autorreporte')) return 'Autoreporte';
  return 'Sin verificar';
}
const estadoLectura = (e?: string): ReviewState | null => {
  if (e === 'confirmado') return 'Confirmado';
  if (e === 'corregido') return 'Corregido';
  if (e === 'rechazado') return 'Rechazado';
  if (e === 'autorreporte') return 'Autoreporte';
  return null;
};
const VERSION_LABEL: Record<string, string> = { crear: 'Original', corregir: 'Corrección', anular: 'Anulación' };

function lecturaPrincipal(r: ApiRevisionDetalle): ApiLectura | undefined {
  return r.lecturas.find(l => l.estado_revision === 'sin_verificar' || l.estado_revision === 'corregido' || l.estado_revision === 'rechazado') ?? r.lecturas[0];
}
/** Registro lógico de la lectura que la pantalla de revisión está mostrando. */
export function lecturaObjetivoId(r: ApiRevisionDetalle): string | null {
  return lecturaPrincipal(r)?.lect_registro_id ?? null;
}
function versionesDeLectura(r: ApiRevisionDetalle, lectura: ApiLectura | undefined) {
  if (!lectura) return [];
  const grupo = r.versiones?.find(v => String(v.registro_id) === String(lectura.lect_registro_id));
  if (grupo?.versiones?.length) {
    return grupo.versiones.map(v => ({
      v: v.version,
      label: VERSION_LABEL[v.accion] ?? v.accion,
      captures: numOrNull(v.valores.lect_especimenes) ?? undefined,
      at: v.t_sincronizacion,
      reason: v.motivo ?? undefined,
    }));
  }
  return [{
    v: lectura.lect_version,
    label: lectura.anulada ? 'Anulación' : lectura.lect_version > 1 ? 'Corrección' : 'Original',
    captures: lectura.lect_especimenes ?? undefined,
    at: lectura.t_sincronizacion,
    reason: lectura.motivo_anulacion ?? lectura.motivo_correccion ?? undefined,
  }];
}

export function toFieldRecordListItem(r: ApiRegistroRevision): FieldRecord {
  const lotLabel = (r.lotes ?? []).join(', ');
  return {
    visitId: r.visi_id,
    id: r.visi_id,
    observedAt: r.observada_el,
    type: 'Inspección',
    detail: `${r.trampas_leidas} trampa${r.trampas_leidas === 1 ? '' : 's'} leída${r.trampas_leidas === 1 ? '' : 's'}${lotLabel ? ` · ${lotLabel}` : ''}`,
    lotId: null,
    lotLabel,
    user: 'Técnico',
    userName: r.tecnico,
    state: estadoRevision(r),
    warning: r.advertencias?.[0],
    reviewReason: r.motivo_revision ?? undefined,
    receivedAt: r.recibida_el,
    versions: [],
  };
}

export function toFieldRecordDetalle(r: ApiRevisionDetalle): FieldRecord {
  const base = toFieldRecordListItem(r);
  const lectura = lecturaPrincipal(r);
  const lotLabel = (r.lotes ?? []).join(', ');
  return {
    ...base,
    lotId: lectura?.lote_id != null ? String(lectura.lote_id) : null,
    lotLabel,
    state: estadoLectura(lectura?.estado_revision) ?? base.state,
    trapCode: lectura?.tram_codigo,
    captures: lectura?.lect_especimenes ?? undefined,
    trapStatus: lectura ? (lectura.lect_leida ? 'Activa' : 'Inactiva') : undefined,
    versions: versionesDeLectura(r, lectura),
    warning: r.advertencias?.[0],
  };
}

/* ------------------------------------------------------------------ planificación */
export interface ApiDestinatario { usua_id: number; nombre: string; subtitulo: string; tipo: 'productor' | 'tecnico' }
export function toRecipient(d: ApiDestinatario) {
  return { id: String(d.usua_id), name: d.nombre, subtitle: d.subtitulo };
}
/* ------------------------------------------------------------------ programa de inspección */
export interface ApiEscenarioPrograma { esce_id: number; descripcion: string; orden: number; mtd_desde: string | number; mtd_hasta: string | number | null }
export interface ApiProgramaInspeccion {
  prog_id: number; pred_id: number; prog_version: number; vigente_desde: string; vigente_hasta: string | null;
  ciclo_inicio: string | null; ciclo_fin: string | null; periodo_lectura_dias: number; distancia_min_trampas_m: number;
  reti_id: number | null; resolucion_reticula_m: number | null; proveedor_imagen: string | null;
  umbral_exportacion_mtd: string | number | null; norm_id?: number | null; norma?: { norm_id: number } | null;
  escenarios: ApiEscenarioPrograma[]; criterios_bpa: number[]; motivo_cambio: string | null; creado_en: string;
}
export function toInspectionProgram(p: ApiProgramaInspeccion, farmName: string): InspectionProgram {
  return {
    farm: farmName,
    version: p.prog_version,
    since: p.vigente_desde,
    readingPeriodDays: p.periodo_lectura_dias,
    resolution: p.resolucion_reticula_m != null ? `${p.resolucion_reticula_m} m` : '',
    imageProvider: p.proveedor_imagen ?? '',
    scenarios: [...(p.escenarios ?? [])].sort((a, b) => a.orden - b.orden).map(s => ({
      id: s.esce_id, name: s.descripcion, from: String(s.mtd_desde), to: s.mtd_hasta == null ? '' : String(s.mtd_hasta),
    })),
    exportThreshold: p.umbral_exportacion_mtd == null ? '' : String(p.umbral_exportacion_mtd),
    history: p.motivo_cambio ?? '',
    predId: p.pred_id,
    distanceMinTraps: p.distancia_min_trampas_m,
    cicloInicio: p.ciclo_inicio,
    cicloFin: p.ciclo_fin,
    retiId: p.reti_id,
    normId: p.norm_id ?? p.norma?.norm_id ?? null,
    criteriosBpa: p.criterios_bpa ?? [],
    motivoCambio: p.motivo_cambio,
  };
}
export function toNuevaVersionPrograma(p: InspectionProgram, since: string) {
  const escenarios = p.scenarios.map((s, i) => {
    if (s.id == null) throw new ApiError('El escenario de trampeo no tiene identificador del servidor.', 500, { escenario: s, i });
    const desde = s.from.trim().replace(',', '.');
    const hasta = s.to.trim().replace(',', '.');
    return { esce_id: s.id, mtd_desde: desde, mtd_hasta: hasta || null };
  });
  const umbral = p.exportThreshold.trim().replace(',', '.');
  return {
    vigente_desde: since,
    periodo_lectura_dias: p.readingPeriodDays,
    distancia_min_trampas_m: p.distanceMinTraps ?? 50,
    reti_id: p.retiId ?? null,
    ciclo_inicio: p.cicloInicio ?? null,
    ciclo_fin: p.cicloFin ?? null,
    proveedor_imagen: p.imageProvider.trim() || null,
    umbral_exportacion_mtd: umbral || null,
    norm_id: p.normId ?? null,
    escenarios,
    criterios_bpa: p.criteriosBpa ?? [],
    motivo_cambio: p.motivoCambio?.trim() || 'Actualización desde la web',
  };
}
