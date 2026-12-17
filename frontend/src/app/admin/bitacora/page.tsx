'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, fecha, mensajeError, usd } from '@/lib/api';
import { guardarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';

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
  TRANSFERENCIA_ENVIADA: 'Transferencia QR enviada',
  PAGO_VERIFICADO: 'Transferencia verificada',
  PAGO_RECHAZADO: 'Transferencia rechazada',
  ESTADO_PEDIDO: 'Cambio de estado',
  VENCIMIENTO_MANUAL: 'Vencimiento manual',
  PRENDA_CREADA: 'Prenda creada',
  PRENDA_EDITADA: 'Prenda editada',
  PRENDA_ELIMINADA: 'Prenda eliminada',
  ZONA_CREADA: 'Zona creada',
  ZONA_EDITADA: 'Zona editada',
  ZONA_ELIMINADA: 'Zona eliminada',
  ESCALA_CREADA: 'Escala creada',
  ESCALA_EDITADA: 'Escala editada',
  ESCALA_ELIMINADA: 'Escala eliminada',
  CUENTA_PAGO_EDITADA: 'Cuenta de cobro editada',
};

const ROLES_ETIQUETA: Record<string, string> = {
  ADMIN: 'Administrador',
  CLIENTE: 'Cliente',
  PRODUCCION: 'Producción',
  SISTEMA: 'Sistema',
  QR_PUBLICO: 'Cliente (QR)',
};

const ELEMENTOS_ETIQUETA: Record<string, string> = {
  pedido: 'Pedido',
  prenda: 'Prenda',
  zona: 'Zona',
  escala: 'Escala',
  configuracion: 'Cuenta de pago',
};

const CLAVES_DETALLE: Record<string, string> = {
  estado: 'Estado',
  tipo: 'Tipo',
  monto: 'Monto',
  total: 'Total',
  anticipoMinimo: 'Anticipo mínimo',
  medio: 'Medio',
  referencia: 'Referencia',
  nombrePrenda: 'Prenda',
  precioBase: 'Precio base',
  nombreZona: 'Zona',
  recargoPrecio: 'Recargo',
  rango: 'Rango',
  cantidadMinima: 'Mínimo',
  cantidadMaxima: 'Máximo',
  porcentaje: 'Descuento',
  revisados: 'Revisadas',
  vencidos: 'Vencidas',
  banco: 'Banco',
  titular: 'Titular',
  numeroCuenta: 'Cuenta',
};

const CLAVES_MONTO = new Set(['monto', 'total', 'anticipoMinimo', 'precioBase', 'recargoPrecio']);

const ETIQUETAS_VALOR: Record<string, Record<string, string>> = {
  tipo: { ANTICIPO: 'Anticipo', SALDO: 'Saldo' },
  medio: { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia' },
};

function formatearValor(clave: string, valor: unknown): string {
  if (clave === 'estado' && typeof valor === 'boolean') return valor ? 'Activo' : 'Inactivo';
  const etiqueta = ETIQUETAS_VALOR[clave]?.[String(valor)];
  if (etiqueta) return etiqueta;
  if (CLAVES_MONTO.has(clave)) {
    const num = Number(valor);
    if (Number.isFinite(num)) return usd(num);
  }
  if (clave === 'porcentaje') return `${valor} %`;
  return String(valor);
}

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
    .map(([k, v]) => `${CLAVES_DETALLE[k] ?? k}: ${formatearValor(k, v)}`);
  return partes.length > 0 ? partes.join(' · ') : '—';
}

const rutaAuditoria = (accion: string) => {
  const filtro = accion ? `&accion=${encodeURIComponent(accion)}` : '';
  return `cotizacion/auditoria?limite=100${filtro}`;
};

export default function Bitacora() {
  const [accion, setAccion] = useState('');
  const [eventos, setEventos] = useState<Evento[] | null>(() => leerCache<Evento[]>(rutaAuditoria('')));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const ruta = rutaAuditoria(accion);
    const enCache = leerCache<Evento[]>(ruta);
    if (enCache) setEventos(enCache);
    else setEventos(null);
    setError(null);
    api<Evento[]>(ruta, { signal: ctrl.signal })
      .then((datos) => {
        guardarCache(ruta, datos);
        setEventos(datos);
      })
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setError(mensajeError(e));
      });
    return () => ctrl.abort();
  }, [accion]);

  const recargarSilencioso = useCallback(() => {
    const ruta = rutaAuditoria(accion);
    void api<Evento[]>(ruta)
      .then((datos) => {
        guardarCache(ruta, datos);
        setEventos(datos);
      })
      .catch(() => undefined);
  }, [accion]);

  useAutoRefresco(recargarSilencioso, 5000, true);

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
