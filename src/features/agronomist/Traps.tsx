import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Button, Card, DataTable, ErrorBox, Field, Input, Modal, Select, StateBadge, Tabs, useToast } from '@/core/ui';
import { services } from '@/data/services';
import { usePageMeta } from '@/app/pageMeta';
import { useLot, useTraps } from '@/data/hooks';
import { WithActiveLot } from '@/app/activeLot';
import { fNumericTime, plural, todayIso } from '@/core/utils/format';
import { Q } from '@/features/shared/Query';
import type { Trap, TrapOptions } from '@/data/models/types';
import { errorCodigoTrampa, tipoPorNumero } from '@/core/utils/validaciones';

type Mode = 'create' | 'edit' | 'relocate';

export default function Traps() {
  return <WithActiveLot>{id => <TrapsView lotId={id} />}</WithActiveLot>;
}

function TrapsView({ lotId }: { lotId: string }) {
  const lot = useLot(lotId); const traps = useTraps(lotId); const toast = useToast(); const qc = useQueryClient();
  const [view, setView] = useState<'lista' | 'mapa'>('lista'); const [q, setQ] = useState(''); const [detail, setDetail] = useState<Trap | null>(null); const [form, setForm] = useState<{ mode: Mode; trap?: Trap } | null>(null);
  usePageMeta('Trampas', `Trampas del ${lot.data?.name ?? ''}`);
  return (
    <Q q={traps}>{ts => {
      const rows = ts.filter(t => t.code.toLowerCase().includes(q.toLowerCase()));
      return (
        <Card>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative w-64"><Search size={14} className="absolute left-3 top-3 text-ink-3" /><Input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar" className="pl-9" aria-label="Buscar trampa" /></div>
            <Tabs variant="pill" value={view} onChange={setView} items={[{ value: 'lista', label: 'Lista' }, { value: 'mapa', label: 'Mapa' }]} />
            <Button className="ml-auto" onClick={() => setForm({ mode: 'create' })}>Agregar trampa</Button>
          </div>
          {view === 'lista' ? (
            <DataTable rows={rows} rowKey={t => t.code} noun="registros" footnote={`${plural(ts.length, 'trampa', 'trampas')} · todas pertenecen al ${lot.data?.name}`}
              columns={[
                { header: 'Código ICA', cell: t => <b>{t.code}</b> }, { header: 'Estado', cell: t => <StateBadge s={t.status} /> },
                { header: 'Última lectura', cell: t => plural(t.lastReadingCaptures, 'captura', 'capturas') }, { header: 'Fecha de observación', cell: t => t.observedAt ? fNumericTime(t.observedAt).replace(/(\d{4}) /, '$1 · ') : '—' },
                { header: 'Configuración', cell: t => <StateBadge s={t.config} /> },
                { header: 'Acciones', cell: t => <span className="flex gap-3 text-[12px] font-semibold text-brand"><button onClick={() => setDetail(t)}>Ver</button><button onClick={() => setForm({ mode: 'edit', trap: t })}>Editar</button><button onClick={() => setForm({ mode: 'relocate', trap: t })}>Reubicar</button></span> },
              ]} />
          ) : (
            <div className="relative aspect-[16/7] rounded-xl border border-line bg-surface-raised">
              {rows.map(t => <span key={t.code} style={{ left: `${t.x}%`, top: `${t.y}%` }} className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-dark px-2 py-1 text-[10px] font-semibold text-white">{t.code}</span>)}
            </div>
          )}
          <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.code} subtitle="Datos de la trampa">
            {detail && <dl className="space-y-2 text-[13px]">{[['Estado', detail.status], ['Última lectura', plural(detail.lastReadingCaptures, 'captura', 'capturas')], ['Observada', detail.observedAt ? fNumericTime(detail.observedAt) : '—'], ['Configuración', detail.config], ['Atrayente', detail.attractant ?? 'Sin definir'], ['Tipo', detail.type ?? '—']].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-ink-2">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>}
          </Modal>
          {form && <TrapForm lotId={lotId} mode={form.mode} edit={form.trap} onClose={() => setForm(null)} onDone={msg => { setForm(null); qc.invalidateQueries({ queryKey: ['traps'] }); qc.invalidateQueries({ queryKey: ['lots'] }); toast(msg); }} />}
        </Card>
      );
    }}</Q>
  );
}

const activos = <T extends { active: boolean }>(xs: T[]) => xs.filter(x => x.active);

function TrapForm({ lotId, edit, mode, onClose, onDone }: { lotId: string; mode: Mode; edit?: Trap; onClose: () => void; onDone: (m: string) => void }) {
  const optsQ = useQuery({ queryKey: ['trapOptions', lotId], queryFn: () => services.lots.trapOptions(lotId) });
  const o = optsQ.data;
  const [code, setCode] = useState(edit?.code ?? '');
  const [typeId, setTypeId] = useState<number | null>(null);
  const [attractantId, setAttractantId] = useState<number | null>(null);
  const [stateId, setStateId] = useState<number | null>(null);
  const [technicianId, setTechnicianId] = useState<number | null>(null);
  const [vigilanceId, setVigilanceId] = useState<number | null>(null);
  const [date, setDate] = useState(todayIso());
  const [lat, setLat] = useState(edit?.lat != null ? String(edit.lat) : '');
  const [lng, setLng] = useState(edit?.lng != null ? String(edit.lng) : '');
  const [reference, setReference] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!o) return;
    setTypeId(prev => prev ?? (activos(o.tipos)[0]?.id ?? o.tipos[0]?.id ?? null));
    setAttractantId(prev => prev ?? (o.atrayentes.find(x => x.label.trim().toLowerCase() === (edit?.attractant ?? '').trim().toLowerCase())?.id ?? activos(o.atrayentes)[0]?.id ?? o.atrayentes[0]?.id ?? null));
    setStateId(prev => prev ?? (o.estados.find(x => x.label.trim().toLowerCase() === (edit?.status === 'Inactiva' ? 'inactivo' : 'activo'))?.id ?? activos(o.estados)[0]?.id ?? o.estados[0]?.id ?? null));
    setTechnicianId(prev => prev ?? (o.tecnicoPredioId ?? activos(o.tecnicos)[0]?.id ?? o.tecnicos[0]?.id ?? null));
    setVigilanceId(prev => prev ?? (activos(o.vigencias)[0]?.id ?? o.vigencias[0]?.id ?? null));
  }, [o, edit]);

  const m = useMutation({
    mutationFn: async () => {
      if (!code.trim()) throw new Error('Ingresa el código ICA.');
      if (!attractantId) throw new Error('Selecciona el atrayente.');
      if (!technicianId) throw new Error('Selecciona el técnico responsable.');
      if (mode === 'edit') {
        return services.lots.updateTrap(edit?.id ?? edit?.code ?? '', { attractantId, stateId: stateId ?? undefined, technicianId });
      }
      if (!typeId) throw new Error('Selecciona el tipo de trampa.');
      if (!vigilanceId) throw new Error('Selecciona la vigilancia.');
      if (mode === 'create') {
        const aviso = errorCodigoTrampa(code, /[13579]$/.test(code) ? 'Jackson' : 'McPhail');
        if (aviso) throw new Error(aviso);
      }
      const latN = Number(lat.replace(',', '.'));
      const lngN = Number(lng.replace(',', '.'));
      if (!Number.isFinite(latN) || latN < -90 || latN > 90) throw new Error('La latitud debe estar entre -90 y 90.');
      if (!Number.isFinite(lngN) || lngN < -180 || lngN > 180) throw new Error('La longitud debe estar entre -180 y 180.');
      const location = {
        code: code.trim(), typeId, attractantId, lotId, date, vigilanceId, technicianId, lat: latN, lng: lngN, reference: reference.trim() || undefined,
      };
      if (mode === 'relocate') return services.lots.relocateTrap(edit?.id ?? '', location);
      return services.lots.createTrap(location);
    },
    onSuccess: () => onDone(mode === 'edit' ? 'Trampa actualizada.' : mode === 'relocate' ? 'Trampa reubicada.' : 'Trampa creada.'),
  });

  const choices = (xs: TrapOptions[keyof TrapOptions] | undefined) => (Array.isArray(xs) ? xs.filter(x => x.active) : []);
  const selectTitle = mode === 'edit' ? `Editar ${edit?.code ?? ''}` : mode === 'relocate' ? `Reubicar ${edit?.code ?? ''}` : 'Agregar trampa';
  return (
    <Modal open onClose={onClose} title={selectTitle} subtitle="Registro de trampas">
      {optsQ.isLoading && <p className="text-[12px] text-ink-2">Cargando opciones…</p>}
      {optsQ.error && <ErrorBox error={optsQ.error} />}
      {o && (
        <div className="space-y-3">
          <Field label="Código ICA" hint="Divipola (5 dígitos) - ruta - número, como está impreso en la trampa" error={mode === 'create' && code.trim().length >= 9 ? errorCodigoTrampa(code, typeId && choices(o.tipos).find(t => t.id === typeId)?.label === 'McPhail' ? 'McPhail' : 'Jackson') ?? undefined : undefined}>
            <Input value={code} disabled={mode !== 'create'} placeholder="54518-602-017" onChange={e => { const v = e.target.value; setErr(''); setCode(v); if (mode === 'create' && /[0-9]$/.test(v) && !typeId) { const t = choices(o.tipos).find(x => x.label.toLowerCase().includes(tipoPorNumero(v).toLowerCase())); if (t) setTypeId(t.id); } }} />
          </Field>
          {mode !== 'edit' && (
            <>
              <Field label="Tipo de trampa"><Select value={typeId ?? ''} disabled={mode === 'relocate'} onChange={e => setTypeId(Number(e.target.value) || null)}>{choices(o.tipos).map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
              <Field label="Fecha"><Input type="date" value={date} max={todayIso()} onChange={e => setDate(e.target.value)} /></Field>
            </>
          )}
          <Field label="Atrayente"><Select value={attractantId ?? ''} onChange={e => setAttractantId(Number(e.target.value) || null)}><option value="">Selecciona un atrayente</option>{choices(o.atrayentes).map(a => <option key={a.id} value={a.id}>{a.label}</option>)}</Select></Field>
          {mode === 'edit' && <Field label="Estado"><Select value={stateId ?? ''} onChange={e => setStateId(Number(e.target.value) || null)}>{o.estados.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>}
          <Field label="Técnico responsable"><Select value={technicianId ?? ''} onChange={e => setTechnicianId(Number(e.target.value) || null)}><option value="">Selecciona un técnico</option>{o.tecnicos.map(t => <option key={t.id} value={t.id}>{t.label}{t.active ? '' : ' (inactivo)'}</option>)}</Select></Field>
          {mode !== 'edit' && (
            <>
              <Field label="Vigilancia"><Select value={vigilanceId ?? ''} onChange={e => setVigilanceId(Number(e.target.value) || null)}>{choices(o.vigencias).map(v => <option key={v.id} value={v.id}>{v.label}</option>)}</Select></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Latitud"><Input type="number" step="any" value={lat} onChange={e => setLat(e.target.value)} placeholder="7.37500" /></Field>
                <Field label="Longitud"><Input type="number" step="any" value={lng} onChange={e => setLng(e.target.value)} placeholder="-72.65000" /></Field>
              </div>
              <Field label="Referencia de ubicación (opcional)"><Input value={reference} onChange={e => setReference(e.target.value)} placeholder="Ej.: borde norte del lote" /></Field>
            </>
          )}
          {err && <ErrorBox error={new Error(err)} />}
          {m.error && <ErrorBox error={m.error} />}
          <Button block disabled={m.isPending || !o} onClick={() => { setErr(''); m.mutate(); }}>{m.isPending ? 'Guardando…' : mode === 'edit' ? 'Guardar cambios' : mode === 'relocate' ? 'Reubicar trampa' : 'Crear trampa'}</Button>
          <Button block variant="secondary" onClick={onClose}>Cancelar</Button>
        </div>
      )}
    </Modal>
  );
}
