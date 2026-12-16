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

const ROLES_ETIQUETA: Record<string, string> = {
  ADMIN: 'Administrador',
  CLIENTE: 'Cliente',
  PRODUCCION: 'Producción',
  SISTEMA: 'Sistema',
};

const ELEMENTOS_ETIQUETA: Record<string, string> = {
  pedido: 'Pedido',
  prenda: 'Prenda',
  zona: 'Zona',
  escala: 'Escala',
};

const CLAVES_DETALLE: Record<string, string> = {
  estado: 'Estado',
  tipo: 'Tipo',
  monto: 'Monto',
  medio: 'Medio',
  nombrePrenda: 'Prenda',
  precioBase: 'Precio base',
  nombreZona: 'Zona',
  recargoPrecio: 'Recargo',
  cantidadMinima: 'Mínimo',
  cantidadMaxima: 'Máximo',
  porcentaje: 'Descuento',
  revisados: 'Revisados',
};

function formatearRol(rol: string): string {
  return rol
    .split(',')
    .map((r) => ROLES_ETIQUETA[r.trim()] ?? r.trim())
    .join(', ');
}

function resumen(d: Record<string, unknown> | null): string {
  if (!d) return '—';
  const partes = Object.entries(d)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object')
    .map(([k, v]) => `${CLAVES_DETALLE[k] ?? k}: ${k === 'porcentaje' ? `${v} %` : String(v)}`);
  return partes.length > 0 ? partes.join(' · ') : '—';
}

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
        <div className="tarjeta overflow-x-auto p-0 sm:p-0">
          <table className="tabla min-w-[640px]">
            <thead>
              <tr>
                <th>Fecha y hora</th>
                <th>Acción</th>
                <th>Responsable</th>
                <th>Elemento</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {eventos.map((e) => (
                <tr key={e.idAuditoria}>
                  <td className="whitespace-nowrap tabular-nums">{fecha(e.fecha, true)}</td>
                  <td className="font-medium">{ACCIONES[e.accion] ?? e.accion}</td>
                  <td>{formatearRol(e.rol)}</td>
                  <td>
                    {e.recurso === 'pedido' && e.idRecurso ? (
                      <Link className="underline" href={`/admin/pedidos/${e.idRecurso}`}>
                        Pedido #{e.idRecurso.slice(0, 8).toUpperCase()}
                      </Link>
                    ) : (
                      ELEMENTOS_ETIQUETA[e.recurso] ?? e.recurso
                    )}
                  </td>
                  <td className="max-w-xs break-words text-cafe-medio">{resumen(e.detalle)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
