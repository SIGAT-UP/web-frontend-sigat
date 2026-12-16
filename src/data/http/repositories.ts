/**
 * Implementación HTTP de los contratos de `repositories/contracts.ts` contra `sigat-durazno-api`.
 * Las reglas de negocio (motivo ≥ 10 caracteres, paridad RN-005, versiones de corrección…)
 * las aplica el backend; las pantallas además validan antes de enviar.
 *
 * Cierre (16-dic-2026): la traducción API → pantallas cubre autenticación, usuarios, avisos,
 *   predios, lotes, trampas, revisiones, planificación, productor, programa, panel, auditoría,
 *   cartografía, edición de catálogos e importación masiva. Un 501 del backend es un hallazgo,
 *   no un estado esperado; las pantallas muestran el error real.
 */
import type {
  AuthRepository, LotRepository, ReviewRepository, PlanningRepository, AdminRepository, ProgramRepository, NotificationRepository,
} from '../repositories/contracts';
import type {
  SessionUser, Role, UserRole, NewUserInput, UpdateUserInput, UserFarmAssignment, NewFarmAssignmentInput, Farm,
  AppNotification, AppUser, Option, DeletePreview, DeleteResult, AuditEntry, AdminOverview, CatalogCard, OwnProfile, TrapCreateInput,
} from '../models/types';
import { env } from '@/config/env';
import { http, tokenStore, deviceStore, ApiError } from './client';
import { API } from './endpoints';
import { todas, type ApiPagina } from './pagination';
import { toPlanning, type ApiPlanificacion } from './planning';
import {
  toLot, toLotControl, toTrap, toTrapOptions, toHistoryEntry, toActivityItem, toFieldRecordListItem,
  toFieldRecordDetalle, toRecipient, toInspectionProgram, toNuevaVersionPrograma, lecturaObjetivoId,
  type ApiLote, type ApiResumenLote, type ApiTrampa, type ApiOpcionesTrampa, type ApiActividadReciente,
  type ApiEntradaActividad, type ApiRegistroRevision, type ApiRevisionDetalle, type ApiDestinatario,
  type ApiProgramaInspeccion,
} from './fieldAdapters';

/** El repositorio del productor y sus adaptadores (contrato ↔ pantallas) viven en `producer.ts`. */
export { httpProducer } from './producer';

/* ------------------------------------------------------------------ autenticación */
/** `UsuarioSesion` del backend (GET /auth/sesion y `user` del login). */
interface ApiUsuarioSesion {
  id: number;
  nombre: string;
  iniciales: string;
  usuario: string;
  correo: string | null;
  rol: 'ADMINISTRADOR' | 'AGRONOMO_SUPERVISOR' | 'TECNICO' | 'PRODUCTOR';
  rol_descripcion: string;
  predio_etiqueta: string | null;
  requiere_cambio_contrasena: boolean;
}
/** `RespuestaLogin` del backend. En la web `token_refresco` es null: viaja en una cookie HttpOnly. */
interface ApiRespuestaLogin { token: string; expira_en: number; disp_id: string; user: ApiUsuarioSesion }

const ROLES: Record<ApiUsuarioSesion['rol'], { role: Role; label: string } | null> = {
  ADMINISTRADOR: { role: 'ADMIN', label: 'Administrador' },
  AGRONOMO_SUPERVISOR: { role: 'AGRONOMO', label: 'Agrónomo' },
  PRODUCTOR: { role: 'PRODUCTOR', label: 'Productor' },
  TECNICO: null, // el técnico solo usa la app móvil (el backend ya lo rechaza con ROL_SOLO_MOVIL)
};

/** Traduce la sesión del backend al `SessionUser` que usan las pantallas. */
export function toSessionUser(u: ApiUsuarioSesion): SessionUser {
  const r = ROLES[u.rol];
  if (!r) throw new ApiError('Este rol no tiene acceso a la versión web. Usa la aplicación móvil.', 403);
  return {
    id: String(u.id),
    name: u.nombre,
    initials: u.iniciales,
    role: r.role,
    roleLabel: r.label,
    email: u.correo ?? u.usuario,
    farmLabel: u.predio_etiqueta ? `${r.label} · ${u.predio_etiqueta}` : undefined,
    mustChangePassword: u.requiere_cambio_contrasena,
  };
}

/** `PerfilPropio` de GET /yo/perfil: la cuenta completa, con nombres de la BD. */
interface ApiPerfilPropio {
  usua_id: number; nombre: string; usuario: string; correo: string | null; telefono: string | null;
  rol: string; rol_descripcion: string; foto_arch_id: string | null; foto_url: string | null; actualizado_en: string | null;
}

/** Traduce el perfil del backend al modelo de la pantalla. */
export function toOwnProfile(p: ApiPerfilPropio): OwnProfile {
  return {
    name: p.nombre,
    username: p.usuario,
    email: p.correo,
    phone: p.telefono,
    roleLabel: p.rol_descripcion,
    photoUrl: p.foto_url,
    updatedAt: p.actualizado_en,
  };
}

export const httpAuth: AuthRepository = {
  async login(identifier, password, remember = false) {
    const disp = deviceStore.get();
    const r = await http.post<ApiRespuestaLogin>(API.auth.login, {
      usuario: identifier.trim(),
      contrasena: password,
      cliente: 'web',
      recordar: remember,
      dispositivo: { plataforma: 'otro', disp_id: disp ?? undefined, version_app: `web ${env.appVersion}`, nombre: 'Navegador web' },
    }, { auth: false });
    if (!r?.token || !r.user) throw new ApiError('El servidor no devolvió una sesión válida.', 500, r);
    const user = toSessionUser(r.user);
    tokenStore.set(r.token);
    if (r.disp_id) deviceStore.set(r.disp_id);
    return user;
  },
  async logout() {
    try { if (tokenStore.get()) await http.post(API.auth.logout); } catch { /* la sesión se cierra igual en el cliente */ }
    tokenStore.clear();
  },
  async current() {
    // Sin token guardado se intenta renovar con la cookie (sesión «recordada» tras cerrar el navegador).
    if (!tokenStore.get() && !(await http.refreshSession())) return null;
    try { return toSessionUser(await http.get<ApiUsuarioSesion>(API.auth.me)); }
    catch (e) { if (e instanceof ApiError && (e.status === 401 || e.status === 403)) { tokenStore.clear(); return null; } throw e; }
  },
  async requestPasswordReset(identifier) {
    await http.post(API.auth.passwordReset, { identificador: identifier.trim() }, { auth: false });
  },
  profile: async () => toOwnProfile(await http.get<ApiPerfilPropio>(API.auth.profile)),
  async changePassword(actual, nueva) {
    await http.post(API.auth.changePassword, { actual, nueva });
  },
  async dataAsOf() {
    const r = await http.get<{ datos_al: string }>(API.auth.home);
    return r.datos_al;
  },
};

/* ------------------------------------------------------------------ predio */
/** `PredioAccesible` de GET /yo/predios. */
interface ApiPredioAccesible { pred_id: number; pred_nombre: string; origen: 'asignacion' | 'propietario' | 'global' }
/** Lo que /yo/predios no trae (extensión, lotes…) queda en null y la pantalla muestra «Sin definir». */
export const toFarm = (p: ApiPredioAccesible): Farm => ({ id: String(p.pred_id), name: p.pred_nombre, extensionHa: null, lotCount: null });

/** El predio de trabajo: el primero de los que el usuario tiene acceso. */
async function currentFarm(): Promise<Farm> {
  const farms = await http.get<ApiPredioAccesible[]>(API.farm);
  if (!farms?.length) throw new ApiError('No tienes predios asignados. Pide al administrador que te asigne uno.', 404);
  return toFarm(farms[0]);
}

/* ------------------------------------------------------------------ lotes y trampas */
async function trapIdPorCodigo(code: string): Promise<string> {
  const r = await http.get<{ trampa?: ApiTrampa }>(API.trapByCode(code));
  if (!r?.trampa?.tram_id) throw new ApiError('No se encontró la trampa en el servidor.', 404);
  return String(r.trampa.tram_id);
}
function cuerpoUbicacion(input: TrapCreateInput) {
  return {
    lote_id: Number(input.lotId),
    ubic_fecha: input.date,
    vigi_id: input.vigilanceId,
    tecn_id: input.technicianId,
    ubic_lat: input.lat,
    ubic_long: input.lng,
    ...(input.reference?.trim() ? { ubic_referencia: input.reference.trim() } : {}),
  };
}

export const httpLots: LotRepository = {
  farm: currentFarm,
  list: async () => (await http.get<ApiLote[]>(API.lots, { incluir: 'indicadores' })).map(toLot),
  get: async id => toLot(await http.get<ApiLote>(API.lot(id))),
  control: async id => toLotControl(await http.get<ApiResumenLote>(API.lotControl(id))),
  traps: async lotId => (await http.get<ApiTrampa[]>(API.traps, lotId ? { lote_id: lotId } : undefined)).map(toTrap),
  recentActivity: async lotId => (await http.get<ApiActividadReciente[]>(API.lotActivity(lotId))).map(toActivityItem),
  history: async lotId => (await todas<ApiEntradaActividad>(API.lotHistory(lotId))).map(toHistoryEntry),
  trapOptions: async lotId => toTrapOptions(await http.get<ApiOpcionesTrampa>(API.trapOptions, lotId ? { lote_id: lotId } : undefined)),
  createTrap: async input => toTrap(await http.post<ApiTrampa>(API.traps, {
    tram_codigo: input.code.trim(), tipt_id: input.typeId, atra_id: input.attractantId, ubicacion: cuerpoUbicacion(input),
  })),
  async updateTrap(idOrCode, input) {
    const id = /^\d+$/.test(idOrCode) ? idOrCode : await trapIdPorCodigo(idOrCode);
    const body: Record<string, unknown> = {};
    if (input.attractantId != null) body.atra_id = input.attractantId;
    if (input.stateId != null) body.esta_id = input.stateId;
    if (input.technicianId != null) body.tecn_id_estado = input.technicianId;
    return toTrap(await http.patch<ApiTrampa>(API.trap(id), body));
  },
  async relocateTrap(id, input) {
    await http.post(`${API.trap(id)}/ubicaciones`, cuerpoUbicacion(input));
    const actualizada = await http.get<ApiTrampa>(API.trap(id));
    if (!actualizada) throw new ApiError('No se pudo consultar la trampa reubicada.', 404);
    return toTrap(actualizada);
  },
  async updateLot(id, input) {
    const body: Record<string, unknown> = {};
    if (input.name !== undefined) body.lote_descripcion = input.name.trim();
    if (input.areaHa !== undefined) body.lote_area = input.areaHa;
    return toLot(await http.patch<ApiLote>(API.lot(id), body));
  },
};

/* ------------------------------------------------------------------ revisiones */
export const httpReviews: ReviewRepository = {
  list: async () => {
    const [abiertas, aceptadas] = await Promise.all([
      todas<ApiRegistroRevision>(API.reviews),
      todas<ApiRegistroRevision>(API.reviews, { estado: 'aceptado' }),
    ]);
    const porVisita = new Map<string, ApiRegistroRevision>();
    for (const r of [...abiertas, ...aceptadas]) porVisita.set(r.visi_id, r);
    return [...porVisita.values()]
      .map(toFieldRecordListItem)
      .sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  },
  get: async id => toFieldRecordDetalle(await http.get<ApiRevisionDetalle>(API.review(id))),
  async resolve(id, action) {
    if (action.kind === 'confirmar') {
      return toFieldRecordDetalle(await http.post<ApiRevisionDetalle>(API.visitAcceptance(id)));
    }
    const detalle = await http.get<ApiRevisionDetalle>(API.review(id));
    const registroId = lecturaObjetivoId(detalle);
    if (!registroId) throw new ApiError('La visita no tiene lecturas para revisar.', 422);
    if (action.kind === 'corregir') {
      await http.post(API.readingCorrections(registroId), { lect_especimenes: action.captures, motivo: action.reason.trim() });
    } else {
      await http.post(API.readingCancellations(registroId), { motivo: action.reason.trim() });
    }
    return toFieldRecordDetalle(await http.get<ApiRevisionDetalle>(API.review(id)));
  },
};

/* ------------------------------------------------------------------ planeación */
async function sha256Hex(data: ArrayBuffer): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new ApiError('El navegador no permite calcular la huella del archivo (se requiere contexto seguro/HTTPS).', 0);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function mimeDocumento(file: File): string {
  if (file.type && ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(file.type)) return file.type;
  const n = file.name.toLowerCase();
  if (n.endsWith('.doc')) return 'application/msword';
  if (n.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return 'application/pdf';
}
async function subirDocumento(file: File): Promise<string> {
  const archId = crypto.randomUUID();
  const mime = mimeDocumento(file);
  const contenido = await file.arrayBuffer();
  const hash = await sha256Hex(contenido);
  await http.post(API.files, {
    arch_id: archId, arch_clase: 'documento_instruccion', arch_nombre_original: file.name, arch_mime: mime,
    arch_tamano_bytes: file.size, arch_hash_sha256: hash, arch_t_captura: new Date().toISOString(),
  });
  const archivo = await http.putRaw<{ arch_estado?: string; arch_motivo_rechazo?: string | null }>(
    API.fileContent(archId), contenido, mime,
  );
  if (archivo?.arch_estado && archivo.arch_estado !== 'almacenado') {
    throw new ApiError(archivo.arch_motivo_rechazo || 'El servidor rechazó el documento.', 422);
  }
  return archId;
}

export const httpPlanning: PlanningRepository = {
  list: async () => (await todas<ApiPlanificacion>(API.plannings)).map(toPlanning),
  get: async id => toPlanning(await http.get<ApiPlanificacion>(API.planning(id))),
  recipients: async kind => (await http.get<ApiDestinatario[]>(API.planningRecipients, { tipo: kind })).map(toRecipient),
  async create(input) {
    let archId: string | undefined;
    if (input.document) archId = await subirDocumento(input.document);
    const actividad = (input.activity ?? (input.kind === 'tecnico' ? 'Asignación de actividad' : 'Planeación para productor')).trim();
    const payload = {
      usua_id_destinatario: Number(input.recipientId),
      plan_actividad: actividad.length >= 3 ? actividad : 'Visita de inspección',
      plan_fecha_inicio: input.date,
      plan_fecha_fin: input.dateEnd || null,
      plan_hora_desde: null,
      plan_hora_hasta: null,
      plan_observaciones: input.observations?.trim() || null,
      lote_ids: input.lotIds.map(Number).filter(n => Number.isInteger(n) && n > 0),
      plan_id_origen: input.originId || null,
      arch_id_documento: archId ?? null,
    };
    return toPlanning(await http.post<ApiPlanificacion>(API.plannings, payload));
  },
  respond: async (id, decision, reason) => toPlanning(
    decision === 'Aceptada'
      ? await http.post<ApiPlanificacion>(API.planningAccept(id), { observacion: reason?.trim() || null })
      : await http.post<ApiPlanificacion>(API.planningReject(id), { motivo: reason?.trim() ?? '' }),
  ),
  downloadDocument: id => http.getBlob(API.fileContent(id)),
};

/* ------------------------------------------------------------------ administración: usuarios */
type ApiRol = ApiUsuarioSesion['rol'];
/** `UsuarioAdmin` del backend (vista sigat.v_usuario_admin). */
interface ApiUsuarioAdmin {
  usua_id: number; pers_cc: number; nombre: string; apellido: string; nombre_completo: string; iniciales: string;
  correo: string | null; telefono: string | null; direccion: string | null; usuario: string;
  rol: ApiRol; rol_descripcion: string; acceso: 'solo_movil' | 'web_y_movil'; activo: boolean; proveedor: 'local' | 'externo';
  ultimo_acceso: string | null; requiere_cambio_contrasena: boolean; cent_id?: number | null; muni_id?: number | null; tecn_codigo?: string | null; predios?: number;
}
const ROL_A_PANTALLA: Record<ApiRol, UserRole> = {
  ADMINISTRADOR: 'Administrador', AGRONOMO_SUPERVISOR: 'Agrónomo', TECNICO: 'Técnico', PRODUCTOR: 'Productor',
};
const PANTALLA_A_ROL: Record<UserRole, ApiRol> = {
  Administrador: 'ADMINISTRADOR', 'Agrónomo': 'AGRONOMO_SUPERVISOR', 'Técnico': 'TECNICO', Productor: 'PRODUCTOR',
};

export function toAppUser(u: ApiUsuarioAdmin): AppUser {
  const role = ROL_A_PANTALLA[u.rol];
  return {
    id: String(u.usua_id), cedula: String(u.pers_cc), firstName: u.nombre, lastName: u.apellido, name: u.nombre_completo,
    initials: u.iniciales, email: u.correo ?? '', phone: u.telefono ?? undefined, address: u.direccion ?? undefined,
    username: u.usuario, role, active: u.activo,
    access: u.acceso === 'solo_movil' ? 'Solo móvil' : role === 'Administrador' ? 'Web' : 'Móvil y web',
    note: u.proveedor === 'externo' ? 'Cuenta institucional' : u.requiere_cambio_contrasena ? 'Debe cambiar la contraseña' : undefined,
    mustChangePassword: u.requiere_cambio_contrasena, lastAccess: u.ultimo_acceso,
    centerId: u.cent_id != null ? String(u.cent_id) : undefined, municipalityId: u.muni_id != null ? String(u.muni_id) : undefined,
    technicianCode: u.tecn_codigo ?? undefined, farmCount: u.predios,
  };
}

const vacioANull = (v?: string) => (v?.trim() ? v.trim() : null);
const idONull = (v?: string) => (v ? Number(v) : null);

/** `NuevoUsuario`. Técnico y administrador llevan centro de acopio (técnico además `tecn_codigo`); productor, municipio. */
export function toNuevoUsuario(i: NewUserInput) {
  const rol = PANTALLA_A_ROL[i.role];
  return {
    pers_cc: Number(i.cedula), nombre: i.firstName.trim(), apellido: i.lastName.trim(), correo: vacioANull(i.email),
    telefono: vacioANull(i.phone), direccion: vacioANull(i.address), usuario: i.username.trim(), rol,
    contrasena_temporal: i.password ? i.password : null,
    datos_rol: {
      cent_id: rol === 'TECNICO' || rol === 'ADMINISTRADOR' ? idONull(i.centerId) : null,
      muni_id: rol === 'PRODUCTOR' ? idONull(i.municipalityId) : null,
      tecn_codigo: rol === 'TECNICO' ? vacioANull(i.technicianCode) : null,
    },
  };
}

/** `ActualizacionUsuario` (PATCH): solo los campos que cambiaron. Un campo vaciado viaja como null. */
export function toActualizacionUsuario(i: UpdateUserInput) {
  const c: Record<string, unknown> = {};
  if (i.cedula !== undefined) c.pers_cc = Number(i.cedula);
  if (i.firstName !== undefined) c.nombre = i.firstName.trim();
  if (i.lastName !== undefined) c.apellido = i.lastName.trim();
  if (i.email !== undefined) c.correo = vacioANull(i.email);
  if (i.phone !== undefined) c.telefono = vacioANull(i.phone);
  if (i.address !== undefined) c.direccion = vacioANull(i.address);
  if (i.username !== undefined) c.usuario = i.username.trim();
  if (i.role !== undefined) c.rol = PANTALLA_A_ROL[i.role];
  if (i.role !== undefined || i.centerId !== undefined || i.municipalityId !== undefined || i.technicianCode !== undefined) {
    c.datos_rol = {
      cent_id: idONull(i.centerId),
      muni_id: idONull(i.municipalityId),
      tecn_codigo: vacioANull(i.technicianCode),
    };
  }
  return c;
}

/** `AsignacionPredio` de GET/POST `/usuarios/{usua_id}/predios`. */
interface ApiAsignacionPredio {
  usup_id: number; usua_id: number; pred_id: number; pred_nombre: string;
  desde: string; hasta: string | null; asignado_por: number | null;
}
export const toFarmAssignment = (a: ApiAsignacionPredio): UserFarmAssignment => ({
  id: String(a.usup_id),
  userId: String(a.usua_id),
  farmId: String(a.pred_id),
  farmName: a.pred_nombre,
  from: a.desde,
  to: a.hasta,
  assignedBy: a.asignado_por != null ? String(a.asignado_por) : null,
});
export const toNuevaAsignacionPredio = (i: NewFarmAssignmentInput) => ({
  pred_id: Number(i.farmId),
  desde: i.from,
  hasta: vacioANull(i.to ?? undefined),
});

/** `Predio` de GET `/predios`. */
interface ApiPredio {
  pred_id: number; pred_nombre: string; pred_codigo: string | null; pred_area: string | number | null;
  total_lotes: number | null; municipio: string | null; departamento: string | null; responsable_tecnico: string | null;
}
export const toAdminFarm = (p: ApiPredio): Farm => {
  const area = p.pred_area != null && p.pred_area !== '' ? Number(p.pred_area) : null;
  return {
    id: String(p.pred_id),
    name: p.pred_nombre,
    extensionHa: area !== null && Number.isFinite(area) ? area : null,
    lotCount: p.total_lotes ?? null,
    code: p.pred_codigo,
    municipality: p.municipio,
    department: p.departamento,
    responsible: p.responsable_tecnico,
  };
};

interface ApiItemCatalogo { id: number; descripcion: string; codigo?: string | number | null; activo?: boolean }
interface ApiMunicipio { muni_id: number; muni_descripcion: string; muni_codigo: string | null; divipola?: string | null; depa_id: number }

/** `EntradaAuditoria` del backend (GET /auditoria y `recientes` de GET /admin/resumen). */
export interface ApiEntradaAuditoria {
  bita_id: number;
  bita_t_registro: string;
  usua_id: number | null;
  usuario: string | null;
  bita_tabla: string;
  bita_registro: string;
  bita_accion: 'INSERT' | 'UPDATE' | 'DELETE' | 'ACCESO' | 'SYNC';
  categoria: AuditEntry['type'];
  resumen: string;
  detalle: Record<string, unknown> | null;
}

/** `ResumenAdministracion` del backend (GET /admin/resumen). */
export interface ApiResumenAdministracion {
  usuarios_activos: number;
  roles: number;
  trampas: number;
  predios: number;
  sistema: { etiqueta: string; valor: string; tono: 'ok' | 'warn' }[];
  recientes: ApiEntradaAuditoria[];
  pendientes: { titulo: string; nota: string; destacado?: boolean }[];
}

export function toAuditEntry(e: ApiEntradaAuditoria): AuditEntry {
  return {
    at: e.bita_t_registro,
    user: e.usuario ?? 'Sistema',
    action: e.resumen,
    entity: `${e.bita_tabla} #${e.bita_registro}`,
    type: e.categoria,
  };
}

export function toAdminOverview(r: ApiResumenAdministracion): AdminOverview {
  return {
    activeUsers: r.usuarios_activos,
    roles: r.roles,
    traps: r.trampas,
    farms: r.predios,
    system: (r.sistema ?? []).map(s => ({ label: s.etiqueta, value: s.valor, tone: s.tono })),
    recent: (r.recientes ?? []).map(e => ({
      text: e.resumen,
      meta: `${e.usuario ?? 'Sistema'} · ${e.categoria} · ${e.bita_t_registro}`,
    })),
    pending: (r.pendientes ?? []).map(p => ({ title: p.titulo, note: p.nota, highlight: p.destacado })),
  };
}

export const httpAdmin: AdminRepository = {
  overview: async () => toAdminOverview(await http.get<ApiResumenAdministracion>(API.admin.overview)),
  users: async () => (await todas<ApiUsuarioAdmin>(API.users)).map(toAppUser),
  user: async id => toAppUser(await http.get<ApiUsuarioAdmin>(API.user(id))),
  async userFormOptions() {
    const [centros, municipios] = await Promise.all([
      http.get<ApiItemCatalogo[]>(API.centers), http.get<ApiMunicipio[]>(API.municipalities),
    ]);
    return {
      centers: centros.filter(c => c.activo !== false).map((c): Option => ({ id: String(c.id), label: c.descripcion })),
      municipalities: municipios.map((m): Option => ({ id: String(m.muni_id), label: m.divipola ? `${m.muni_descripcion} (${m.divipola})` : m.muni_descripcion })),
    };
  },
  createUser: async i => toAppUser(await http.post<ApiUsuarioAdmin>(API.users, toNuevoUsuario(i))),
  updateUser: async (id, i) => toAppUser(await http.patch<ApiUsuarioAdmin>(API.user(id), toActualizacionUsuario(i))),
  async deletePreview(id) {
    const r = await http.get<{ tiene_actividad: boolean; resultado_esperado: DeletePreview['outcome']; explicacion: string }>(API.userDeletion(id));
    return { hasActivity: r.tiene_actividad, outcome: r.resultado_esperado, explanation: r.explicacion };
  },
  async deleteUser(id, reason) {
    const r = await http.post<{ resultado: DeleteResult['outcome']; mensaje: string }>(API.userDeletion(id), { motivo: reason.trim() });
    return { outcome: r.resultado, message: r.mensaje };
  },
  setUserActive: async (id, active) => toAppUser(await http.post<ApiUsuarioAdmin>(API.userStatus(id), { activo: active })),
  assignPassword: async (id, newPassword) => {
    await http.post(API.userPasswordReset(id), { nueva_contrasena: newPassword, exigir_cambio: true });
  },
  userFarms: async id => (await http.get<ApiAsignacionPredio[]>(API.userFarms(id))).map(toFarmAssignment),
  assignUserFarm: async (id, input) => toFarmAssignment(await http.post<ApiAsignacionPredio>(API.userFarms(id), toNuevaAsignacionPredio(input))),
  revokeUserFarm: async (id, assignmentId) => { await http.delete(API.userFarm(id, assignmentId)); },
  audit: async filters => (await todas<ApiEntradaAuditoria>(API.admin.audit, filters ? { ...filters } : {})).map(toAuditEntry),
  importUsers: async csv => {
    const r = await http.post<{ total: number; creados: number; errores: { fila: number; campo: string; mensaje: string }[] }>(
      API.admin.importUsers, { contenido: csv },
    );
    return { total: r.total, created: r.creados, errors: r.errores.map(e => ({ row: e.fila, field: e.campo, message: e.mensaje })) };
  },
  farms: async () => (await http.get<ApiPredio[]>(API.farms)).map(toAdminFarm),
  async updateFarm(f) {
    const body: Record<string, unknown> = {};
    if (f.name.trim()) body.pred_nombre = f.name.trim();
    if (f.code !== undefined) body.pred_codigo = f.code?.trim() || null;
    if (f.extensionHa != null) body.pred_area = f.extensionHa;
    return toAdminFarm(await http.patch<ApiPredio>(API.farmById(f.id), body));
  },
};

/* ------------------------------------------------------------------ programa y catálogos */
export const httpProgram: ProgramRepository = {
  async get() {
    const farm = await currentFarm();
    return toInspectionProgram(await http.get<ApiProgramaInspeccion>(API.program(farm.id)), farm.name);
  },
  async saveNewVersion(p, since) {
    const farm = await currentFarm();
    const r = await http.post<ApiProgramaInspeccion>(API.programVersions(farm.id), toNuevaVersionPrograma(p, since));
    return toInspectionProgram(r, farm.name);
  },
  async catalogs() {
    const r = await http.get<{ codigo: string; titulo: string; editable: boolean; total_items: number; resumen: string }[]>(API.catalogs);
    return r.map((c): CatalogCard => ({
      id: c.codigo, title: c.titulo, summary: c.resumen, detail: `${c.total_items} elementos`,
      mode: c.editable ? 'Editable' : 'Solo lectura', action: c.editable ? 'Editar' : 'Ver',
    }));
  },
  catalogItems: async id => (await http.get<ApiItemCatalogo[]>(API.catalogItems(id))).map(x => x.descripcion),
  async saveCatalogItems(id, items) {
    const c = await http.put<{ codigo: string; titulo: string; editable: boolean; total_items: number; resumen: string }>(
      API.catalogItems(id),
      { items: items.map(x => x.trim()).filter(Boolean).map(descripcion => ({ descripcion })) },
    );
    return {
      id: c.codigo, title: c.titulo, summary: c.resumen, detail: `${c.total_items} elementos`,
      mode: c.editable ? 'Editable' : 'Solo lectura', action: c.editable ? 'Editar' : 'Ver',
    };
  },
};

/* ------------------------------------------------------------------ notificaciones */
/** `Notificacion` del backend. `destino` = pantalla que abre el aviso (y el id del registro, si aplica). */
interface ApiNotificacion {
  noti_id: number; categoria: string; titulo: string; cuerpo: string; creada_en: string; leida_en: string | null; leida: boolean;
  destino: { ruta: string; argumento: string | null } | null;
}
const RUTAS_WEB_NOTIFICACION: Array<[RegExp, (arg: string | null) => string | undefined]> = [
  // Móvil: /plannings/detail?id=... (productor) o /plannings/detail?id=... (agronomo/técnico)
  [/^\/plannings\/detail$/, (arg) => arg ? `/productor/planeaciones/${encodeURIComponent(arg)}` : '/productor/planeaciones'],
  [/^\/planeacion\b/, (arg) => arg ? `/agronomo/planeacion/${encodeURIComponent(arg)}` : '/agronomo/planeacion'],
];

export function rutaNotificacionWeb(destino: ApiNotificacion['destino'], role?: Role): string | undefined {
  if (!destino) return undefined;
  const { ruta, argumento } = destino;
  // Ya es una ruta web conocida.
  if (/^\/(admin|agronomo|productor|tecnico)\b/.test(ruta)) {
    return argumento ? `${ruta}?id=${encodeURIComponent(argumento)}` : ruta;
  }
  // Rutas móviles conocidas -> equivalente web (prioriza el rol actual cuando aplica).
  if (ruta === '/plannings/detail') {
    if (role === 'AGRONOMO') return argumento ? `/agronomo/planeacion/${encodeURIComponent(argumento)}` : '/agronomo/planeacion';
    return argumento ? `/productor/planeaciones/${encodeURIComponent(argumento)}` : '/productor/planeaciones';
  }
  for (const [pat, map] of RUTAS_WEB_NOTIFICACION) {
    if (pat.test(ruta)) return map(argumento);
  }
  // Ruta desconocida: no navegar a una pantalla inexistente.
  return undefined;
}

export const toAppNotification = (n: ApiNotificacion, role?: Role): AppNotification => ({
  id: String(n.noti_id), title: n.titulo, body: n.cuerpo, at: n.creada_en, read: n.leida,
  to: rutaNotificacionWeb(n.destino, role),
});

export const httpNotifications: NotificationRepository = {
  // Los 50 más recientes (primera página): es lo que cabe en el panel de la campana.
  list: async () => ((await http.get<ApiPagina<ApiNotificacion>>(API.notifications))?.items ?? []).map((n) => toAppNotification(n)), 
  count: async () => (await http.get<{ no_leidas: number }>(API.notificationsCount))?.no_leidas ?? 0,
  markRead: async id => { await http.post(API.notificationRead(id)); },
  markAllRead: async () => { await http.post(API.notificationsRead); },
};
