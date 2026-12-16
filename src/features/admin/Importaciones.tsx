import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { Badge, Button, Card, CardTitle, DataTable, ErrorBox, useToast } from '@/core/ui';
import { usePageMeta } from '@/app/pageMeta';
import { services } from '@/data/services';
import type { ImportReport } from '@/data/models/types';

const CABECERA = 'usuario,nombre,apellido,correo,rol,cedula,centro_id,municipio_id,telefono,direccion,contrasena,tecnico_codigo';

/** QA-14: carga masiva con validación y reporte de errores fila por fila. */
export default function Importaciones() {
  usePageMeta('Importación masiva', 'Carga de usuarios desde CSV');
  const toast = useToast();
  const [csv, setCsv] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  const [reporte, setReporte] = useState<ImportReport | null>(null);

  const carga = useMutation({
    mutationFn: (contenido: string) => services.admin.importUsers(contenido),
    onSuccess: r => { setReporte(r); toast(`Importación terminada: ${r.created} de ${r.total} filas creadas.`); },
  });

  const leer = async (f: File | undefined) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith('.csv')) return setError('Selecciona un archivo .csv.');
    setError(''); setReporte(null); setNombre(f.name);
    setCsv(await f.text());
  };

  const descargarPlantilla = () => {
    const url = URL.createObjectURL(new Blob([`${CABECERA}\nusuario.ejemplo,Nombre,Apellido,correo@ejemplo.test,AGRONOMO,1000000001,,,3001234567,,ClaveSegura123,\n`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'plantilla_usuarios_sigat.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const enviar = () => {
    if (!csv.trim()) return setError('Selecciona un archivo CSV antes de importar.');
    setError('');
    carga.mutate(csv);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardTitle>Cargar usuarios</CardTitle>
        <p className="mt-1 text-[12px] text-ink-2">
          El archivo debe tener cabecera <code className="rounded bg-surface px-1">{CABECERA}</code>.
          El servidor valida cada fila y devuelve un reporte con las filas rechazadas.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 py-2 text-[12px] font-semibold text-white">
            <Upload size={15} /> Seleccionar CSV
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={e => void leer(e.target.files?.[0])} />
          </label>
          <Button variant="secondary" onClick={descargarPlantilla}><Download size={15} /> Descargar plantilla</Button>
          {nombre && <span className="text-[12px] text-ink-2">{nombre} · {csv.split('\n').filter(Boolean).length - 1} filas</span>}
        </div>
        <div className="mt-4 flex justify-end">
          <Button disabled={!csv.trim() || carga.isPending} onClick={enviar}>{carga.isPending ? 'Importando…' : 'Importar'}</Button>
        </div>
        {(error || carga.error) && <div className="mt-3"><ErrorBox error={error ? new Error(error) : carga.error} /></div>}
      </Card>

      {reporte && (
        <Card>
          <div className="flex items-center justify-between">
            <CardTitle>Reporte de importación</CardTitle>
            <Badge tone={reporte.errors.length ? 'warn' : 'ok'}>
              {reporte.created}/{reporte.total} creados
            </Badge>
          </div>
          {reporte.errors.length === 0 ? (
            <p className="mt-3 text-[13px]">Todas las filas se crearon correctamente.</p>
          ) : (
            <div className="mt-3">
              <DataTable rows={reporte.errors} rowKey={e => `${e.row}-${e.field}`} noun="error" columns={[
                { header: 'Fila', cell: e => String(e.row) },
                { header: 'Campo', cell: e => e.field },
                { header: 'Motivo', cell: e => e.message },
              ]} />
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
