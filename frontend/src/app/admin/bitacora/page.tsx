'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, fecha, mensajeError } from '@/lib/api';

interface Evento {
  idAuditoria: number;
  fecha: string;
  idUsuario: string | null;
  rol: string;
  accion: string;
  recurso: string;
  idRecurso: string | null;
  detalle: Record<string, unknown> | null;
}

const ACCIONES: Record<string, string> = {
  COTIZACION_ENVIADA: 'Cotización enviada',
  COTIZACION_ACEPTADA: 'Cotización aceptada',
  COTIZACION_RECHAZADA: 'Cotización rechazada',
  COTIZACION_VENCIDA: 'Cotización vencida',
  PAGO_REGISTRADO: 'Pago registrado',
  ESTADO_PEDIDO: 'Cambio de estado',
  VENCIMIENTO_MANUAL: 'Vencimiento manual',
  PRENDA_CREADA: 'Prenda creada',
  PRENDA_EDITADA: 'Prenda editada',
  ZONA_CREADA: 'Zona creada',
  ZONA_EDITADA: 'Zona editada',
  ESCALA_CREADA: 'Escala creada',
  ESCALA_EDITADA: 'Escala editada',
};

const resumen = (d: Record<string, unknown> | null) =>
  d ? Object.entries(d).map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' · ') : '—';

export default function Bitacora() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [accion, setAccion] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setError(null);
    api<Evento[]>(`cotizacion/auditoria?limite=100${accion ? `&accion=${accion}` : ''}`, { signal: ctrl.signal })
      .then(setEventos)
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setError(mensajeError(e));
      });
    return () => ctrl.abort();
  }, [accion]);

  return (
    <>
      <Titulo
        titulo="Bitácora"
        subtitulo="Cambios de precios, envíos y respuestas de cotizaciones, pagos y cambios de estado, con fecha y responsable."
      >
        <label className="w-full sm:w-64">
          <span className="sr-only">Filtrar por acción</span>
          <select className="campo" value={accion} onChange={(e) => setAccion(e.target.value)}>
            <option value="">Todas las acciones</option>
            {Object.entries(ACCIONES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
      </Titulo>
      {error && <Alerta>{error}</Alerta>}
      {!eventos && !error && <Cargando />}
      {eventos?.length === 0 && (
        <Vacio>
          <p>{accion ? 'No hay acciones para el filtro seleccionado.' : 'Todavía no hay acciones registradas.'}</p>
          {accion && (
            <button type="button" className="btn-secundario mt-3" onClick={() => setAccion('')}>
              Limpiar filtros
            </button>
          )}
        </Vacio>
      )}
      {eventos && eventos.length > 0 && (
        <div className="tarjeta overflow-x-auto p-0">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-arena/60 text-cafe-medio">
              <tr>
                <th className="px-4 py-3 font-medium">Fecha y hora</th>
                <th className="px-4 py-3 font-medium">Acción</th>
                <th className="px-4 py-3 font-medium">Responsable</th>
                <th className="px-4 py-3 font-medium">Recurso</th>
                <th className="px-4 py-3 font-medium">Datos</th>
              </tr>
            </thead>
            <tbody>
              {eventos.map((e) => (
                <tr key={e.idAuditoria} className="border-b border-arena/30 align-top last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 tabular-nums">{fecha(e.fecha, true)}</td>
                  <td className="px-4 py-3 font-medium">{ACCIONES[e.accion] ?? e.accion}</td>
                  <td className="px-4 py-3">
                    {e.rol}
                    {e.idUsuario && <span className="block text-xs text-cafe-medio">{e.idUsuario.slice(0, 8)}</span>}
                  </td>
                  <td className="px-4 py-3">
                    {e.recurso === 'pedido' && e.idRecurso ? (
                      <Link className="underline" href={`/admin/pedidos/${e.idRecurso}`}>
                        Pedido {e.idRecurso.slice(0, 8)}
                      </Link>
                    ) : (
                      `${e.recurso} ${e.idRecurso ?? ''}`
                    )}
                  </td>
                  <td className="max-w-xs break-words px-4 py-3 text-cafe-medio">{resumen(e.detalle)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
