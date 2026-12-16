import { describe, expect, it, vi } from 'vitest';
import {
  toFieldRecordDetalle, toFieldRecordListItem, toHistoryEntry, toInspectionProgram, toLot, toLotControl,
  toNuevaVersionPrograma, toTrap, type ApiLote, type ApiProgramaInspeccion, type ApiRegistroRevision,
  type ApiResumenLote, type ApiRevisionDetalle, type ApiTrampa,
} from './fieldAdapters';
import { httpLots, httpReviews } from './repositories';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('QA-04/QA-05/QA-06: adaptadores de lotes, resumen y trampas', () => {
  const apiLote: ApiLote = {
    lote_id: 11, lote_codigo: 'A', lote_descripcion: 'Lote A', lote_area: '2.50',
    pred_id: 7, pred_nombre: 'Finca', productor: 'Ana', municipio: 'Pamplona', cultivo: 'Durazno',
    variedad: 'Rubidoux', vigilancia_activa: true, trampas_vigentes: 3,
    indicadores: {
      escenario: 'Supresión', trampas_leidas_periodo: 2, ultima_visita: '2026-12-10T10:00:00Z',
      ultima_sincronizacion: '2026-12-10T10:05:00Z', tecnico_asignado: 'Tomás Técnico',
      registros_sin_verificar: 1, requiere_revision: true, cobertura: 'parcial',
      codigos_trampa: ['54518-602-001', '54518-602-002', '54518-602-003'],
    },
  };

  it('toLot traduce el contrato y garantiza shape aunque el backend no lo envíe', () => {
    const lote = toLot(apiLote, 0);
    expect(lote).toMatchObject({
      id: '11', name: 'Lote A', owner: 'Ana', crop: 'Durazno', areaHa: 2.5,
      trapsTotal: 3, trapsRead: 2, technician: 'Tomás Técnico', unverified: 1, needsReview: 1,
      coverage: 'parcial', scenario: 'Supresión', lastVisit: '2026-12-10T10:00:00Z',
    });
    expect(lote.shape.x).toBeTypeOf('number');
    expect(lote.shape.w).toBeGreaterThan(0);
    const sinIndicadores = toLot({ ...apiLote, indicadores: null });
    expect(sinIndicadores.shape).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }));
    expect(sinIndicadores.coverage).toBe('sin_visitar');
  });

  it('toLotControl traduce ResumenLote y conserva el valor exacto del MTD', () => {
    const resumen: ApiResumenLote = {
      lote_id: 11, lote_descripcion: 'Lote A', mtd: '0.199999',
      periodo_actual: { peri_inicio: '2026-12-01', peri_fin: '2026-12-15', peri_estado: 'abierto' },
      escenario: 'Supresión', umbral: '0.2000', contraste: 'por_debajo_umbral', concepto: 'apto',
      concepto_fecha_efecto: '2026-12-15', inspecciones: 2, inspecciones_mes: 1, aplicaciones: 1,
      ultima_aplicacion: null, lecturas: 4, especimenes: 8, trampas_vigentes: 3, trampas_con_capturas: 2,
      ultima_visita: '2026-12-10T10:00:00Z', etapa: { declarada: 'Cuajado', discrepancia: false },
      ultima_cosecha: null, cosecha_esperada: '2027-01-10', rendimiento_estimado: '1200.5',
      rendimiento_real: null, hallazgos: 1, revision_pendiente: null,
      serie: [{ peri_id: 1, peri_inicio: '2026-11-01', peri_fin: '2026-11-15', mtd: '0.15', umbral: '0.2' }],
    };
    const c = toLotControl(resumen);
    expect(c.mtd).toBeCloseTo(0.199999, 6);
    expect(c.exportThreshold).toBe('0.2000');
    expect(c.aptitudeConcept).toBe('Apto');
    expect(c.scenario).toBe('Supresión');
    expect(c.scenarioLimit).toBe(0.2);
    expect(c.series).toEqual([{ label: '11-01', value: 0.15 }]);
    expect(c.phenologicalStage).toBe('Cuajado');
    expect(c.expectedHarvest).toBe('2027-01-10');
    expect(c.expectedKg).toBe(1200.5);
  });

  it('toTrap traduce la trampa y siempre tiene coordenadas de mapa finitas', () => {
    const api: ApiTrampa = {
      tram_id: 50, tram_codigo: '54518-602-001', tipo: 'Jackson', lote_id: 11, pred_id: 7,
      longitud: -72.65, latitud: 7.37, celda: 'C3', estado: 'activo', atrayente: 'Metil eugenol',
      ubic_id: 99, dentro_del_lote: true, ultima_lectura: null, ultima_lectura_especimenes: null,
    };
    const t = toTrap(api);
    expect(t).toMatchObject({ id: '50', code: '54518-602-001', lotId: '11', status: 'Activa', read: false, lat: 7.37, lng: -72.65 });
    expect(Number.isFinite(t.x) && Number.isFinite(t.y)).toBe(true);
  });

  it('httpLots.list pide indicadores y httpLots.get adapta la respuesta', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce(json(200, [apiLote]));
    const list = await httpLots.list();
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/lotes?incluir=indicadores');
    expect(list[0].shape).toBeDefined();
    expect(list[0].trapsRead).toBe(2);
    vi.unstubAllGlobals();
  });
});

describe('QA-07: adaptador de revisión y versiones', () => {
  it('toFieldRecordListItem clasifica la bandeja con los estados de lectura', () => {
    const base: ApiRegistroRevision = {
      visi_id: '0190f0d0-0000-7000-8000-000000000001', usua_id: 2, tecnico: 'Tomás Técnico',
      pred_id: 7, pred_nombre: 'Finca', observada_el: '2026-12-10T10:00:00Z', recibida_el: '2026-12-10T10:05:00Z',
      lotes: ['A'], trampas_leidas: 2, estado_revision: 'pendiente', motivo_revision: null,
    };
    expect(toFieldRecordListItem({ ...base, estado_revision: 'aceptado', estados_lecturas: ['confirmado'] }).state).toBe('Confirmado');
    expect(toFieldRecordListItem({ ...base, estados_lecturas: ['corregido', 'sin_verificar'] }).state).toBe('Corregido');
    expect(toFieldRecordListItem({ ...base, estados_lecturas: ['rechazado', 'corregido'] }).state).toBe('Rechazado');
    expect(toFieldRecordListItem({ ...base, estados_lecturas: ['sin_verificar'] }).state).toBe('Sin verificar');
  });

  it('httpReviews.list pide pendientes y aceptadas al servidor', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const abierta: ApiRegistroRevision = {
      visi_id: '0190f0d0-0000-7000-8000-000000000010', usua_id: 2, tecnico: 'Tomás Técnico',
      pred_id: 7, pred_nombre: 'Finca', observada_el: '2026-12-10T10:00:00Z', recibida_el: '2026-12-10T10:05:00Z',
      lotes: ['A'], trampas_leidas: 1, estado_revision: 'pendiente', motivo_revision: null, estados_lecturas: ['sin_verificar'],
    };
    const aceptada: ApiRegistroRevision = {
      ...abierta, visi_id: '0190f0d0-0000-7000-8000-000000000011', observada_el: '2026-12-09T10:00:00Z',
      estado_revision: 'aceptado', estados_lecturas: ['confirmado'],
    };
    fetchMock
      .mockResolvedValueOnce(json(200, { items: [abierta], siguiente: null }))
      .mockResolvedValueOnce(json(200, { items: [aceptada], siguiente: null }));
    const lista = await httpReviews.list();
    expect(fetchMock.mock.calls.map(c => String(c[0]))).toEqual([
      expect.stringContaining('/api/v1/revisiones'),
      expect.stringContaining('estado=aceptado'),
    ]);
    expect(lista.map(r => r.id)).toEqual([abierta.visi_id, aceptada.visi_id]);
    expect(lista.map(r => r.state)).toEqual(['Sin verificar', 'Confirmado']);
    vi.unstubAllGlobals();
  });

  it('toFieldRecordDetalle elige la lectura y expone sus versiones', () => {
    const detalle: ApiRevisionDetalle = {
      visi_id: '0190f0d0-0000-7000-8000-000000000001', usua_id: 2, tecnico: 'Tomás Técnico',
      pred_id: 7, pred_nombre: 'Finca', observada_el: '2026-12-10T10:00:00Z', recibida_el: '2026-12-10T10:05:00Z',
      lotes: ['A'], trampas_leidas: 1, estado_revision: 'pendiente', motivo_revision: null,
      advertencias: ['Trampa fuera del lote'],
      lecturas: [{
        lect_id: 'l1', lect_registro_id: 'r1', lect_version: 2, visi_id: 'v1', tram_id: 50,
        tram_codigo: '54518-602-001', lote_id: 11, lect_leida: true, lect_especimenes: 4,
        lect_justificacion: null, condicion: 'Buena', t_observacion: '2026-12-10T09:00:00Z',
        t_sincronizacion: '2026-12-10T10:00:00Z', anulada: false, motivo_anulacion: null,
        estado_revision: 'corregido',
      }],
      versiones: [{
        entidad: 'lectura_trampa', registro_id: 'r1', versiones: [
          { version: 1, accion: 'crear', anulada: false, motivo: null, autor: 'Tomás', t_sincronizacion: '2026-12-10T10:00:00Z', valores: { lect_especimenes: 5 } },
          { version: 2, accion: 'corregir', anulada: false, motivo: 'Se contó dos veces', autor: 'Agro', t_sincronizacion: '2026-12-11T10:00:00Z', valores: { lect_especimenes: 4 } },
        ],
      }],
    };
    const r = toFieldRecordDetalle(detalle);
    expect(r).toMatchObject({ id: detalle.visi_id, visitId: detalle.visi_id, state: 'Corregido', trapCode: '54518-602-001', captures: 4 });
    expect(r.versions).toHaveLength(2);
    expect(r.versions[0]).toMatchObject({ v: 1, label: 'Original', captures: 5 });
    expect(r.versions[1]).toMatchObject({ v: 2, label: 'Corrección', captures: 4, reason: 'Se contó dos veces' });
  });
});

describe('QA-08/QA-09: adaptador de programa e historial', () => {
  it('toHistoryEntry traduce EntradaActividad a la fila del historial', () => {
    const h = toHistoryEntry({
      lote_id: 11, lote_descripcion: 'Lote A', tipo: 'aplicacion', registro_id: 'reg-1',
      t_observacion: '2026-12-10T09:00:00Z', usua_id: 2, autor: 'Ana', rol_autor: 'PRODUCTOR',
      linaje: 'autorreporte', titulo: 'Aplicación', detalle: 'Producto X',
    });
    expect(h).toMatchObject({ type: 'Aplicación', user: 'Productor', lotId: '11', detail: 'Aplicación · Producto X' });
  });

  it('toInspectionProgram y toNuevaVersionPrograma conservan escenarios y campos del backend', () => {
    const api: ApiProgramaInspeccion = {
      prog_id: 1, pred_id: 7, prog_version: 2, vigente_desde: '2026-12-01', vigente_hasta: null,
      ciclo_inicio: '2026-01-01', ciclo_fin: '2026-06-30', periodo_lectura_dias: 7, distancia_min_trampas_m: 50,
      reti_id: 3, resolucion_reticula_m: null, proveedor_imagen: 'SAT', umbral_exportacion_mtd: null,
      norma: { norm_id: 4 }, escenarios: [{ esce_id: 9, descripcion: 'Supresión', orden: 1, mtd_desde: '0.0', mtd_hasta: '0.5' }],
      criterios_bpa: [1, 2], motivo_cambio: 'Inicial', creado_en: '2026-12-01T00:00:00Z',
    };
    const program = toInspectionProgram(api, 'Finca');
    expect(program).toMatchObject({ farm: 'Finca', version: 2, since: '2026-12-01', distanceMinTraps: 50, retiId: 3, normId: 4, cicloInicio: '2026-01-01', cicloFin: '2026-06-30' });
    expect(program.scenarios).toEqual([{ id: 9, name: 'Supresión', from: '0.0', to: '0.5' }]);
    expect(program.exportThreshold).toBe('');
    expect(toNuevaVersionPrograma(program, '2026-12-05')).toEqual({
      vigente_desde: '2026-12-05', periodo_lectura_dias: 7, distancia_min_trampas_m: 50, reti_id: 3,
      ciclo_inicio: '2026-01-01', ciclo_fin: '2026-06-30', proveedor_imagen: 'SAT', umbral_exportacion_mtd: null,
      norm_id: 4, escenarios: [{ esce_id: 9, mtd_desde: '0.0', mtd_hasta: '0.5' }],
      criterios_bpa: [1, 2], motivo_cambio: 'Inicial',
    });
  });
});
