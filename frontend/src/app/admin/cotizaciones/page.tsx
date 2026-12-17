'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { ResumenPedido } from '@/components/ResumenPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { EstadoPedido, Pedido } from '@/lib/tipos';

interface ReporteResumen {
  cantidadPedidos: number;
  prendasVendidas: number;
  totalVendido: number;
}

const ESTADOS_VENTA: EstadoPedido[] = ['Aprobado', 'En producción', 'Listo', 'Entregado'];
const ESTADOS_PRODUCCION: EstadoPedido[] = ['Aprobado', 'En producción', 'Listo'];
const ESTADOS_ENVIADOS: EstadoPedido[] = ['Enviada', 'Aceptada', 'Rechazada', 'Vencida', ...ESTADOS_VENTA];

const hoyIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
const inicioMesIso = () => `${hoyIso().slice(0, 8)}01`;

export default function Cotizaciones() {
  const { notificar } = useToast();
  const [todos, setTodos] = useState<Pedido[] | null>(null);
  const [reporte, setReporte] = useState<ReporteResumen | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [lista, rep] = await Promise.all([
        api<Pedido[]>('cotizacion/pedidos'),
        api<ReporteResumen>(`cotizacion/reportes/ventas?desde=${inicioMesIso()}&hasta=${hoyIso()}`),
      ]);
      setTodos(lista);
      setReporte(rep);
    } catch (err) {
      setError(mensajeError(err));
    }
  }, []);
  useEffect(() => void cargar(), [cargar]);

  async function enviar(p: Pedido) {
    setOcupado(p.idPedido);
    try {
      const actualizado = await api<Pedido>(`cotizacion/pedidos/${p.idPedido}/enviar`, { method: 'POST' });
      setTodos((prev) => (prev ? prev.map((item) => (item.idPedido === actualizado.idPedido ? actualizado : item)) : prev));
      notificar(`Cotización #${codigo(p.idPedido)} enviada al cliente con el PDF adjunto.`, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(null);
    }
  }

  async function vencer() {
    try {
      const r = await api<{ revisados: number; vencidos: string[] }>('cotizacion/tareas/vencer-cotizaciones', { method: 'POST' });
      notificar(`Revisión completada: ${r.revisados} revisadas, ${r.vencidos.length} vencidas.`, 'exito');
      await cargar();
    } catch (e) {
      notificar(mensajeError(e), 'error');
    }
  }

  const pendientes = todos?.filter((p) => p.estado === 'Por revisar') ?? null;
  const enviadas = todos?.filter((p) => p.estado === 'Enviada' || p.estado === 'Aceptada') ?? [];

  const inicioMes = inicioMesIso();
  const cotizacionesMes = todos?.filter((p) => p.estado !== 'Borrador' && p.fechaCreacion.slice(0, 10) >= inicioMes).length ?? 0;
  const universoConversion = todos?.filter((p) => ESTADOS_ENVIADOS.includes(p.estado)).length ?? 0;
  const convertidas = todos?.filter((p) => ESTADOS_VENTA.includes(p.estado)).length ?? 0;
  const tasaConversion = universoConversion > 0 ? Math.round((convertidas / universoConversion) * 100) : 0;
  const enProduccion = todos?.filter((p) => ESTADOS_PRODUCCION.includes(p.estado)).length ?? 0;

  return (
    <>
      <Titulo titulo="Panel del emprendedor" subtitulo="Supervisa cotizaciones, conversión del mes y envíos al cliente.">
        <button className="btn-secundario" onClick={vencer}>
          Revisar vencimientos
        </button>
      </Titulo>

      {todos && (
        <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="tarjeta">
            <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Cotizaciones del mes</dt>
            <dd className="mt-1.5 text-2xl font-extrabold tabular-nums">{cotizacionesMes}</dd>
            <p className="mt-1 text-xs text-cafe-medio">{pendientes?.length ?? 0} pendientes de envío</p>
          </div>
          <div className="tarjeta">
            <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Tasa de conversión</dt>
            <dd className="mt-1.5 text-2xl font-extrabold tabular-nums">{tasaConversion} %</dd>
            <p className="mt-1 text-xs text-cafe-medio">{convertidas} de {universoConversion} aprobadas</p>
          </div>
          <div className="tarjeta">
            <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Ventas del mes</dt>
            <dd className="mt-1.5 text-2xl font-extrabold tabular-nums">{usd(reporte?.totalVendido ?? 0)}</dd>
            <p className="mt-1 text-xs text-cafe-medio">{reporte?.prendasVendidas ?? 0} prendas vendidas</p>
          </div>
          <div className="tarjeta">
            <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">En producción activa</dt>
            <dd className="mt-1.5 text-2xl font-extrabold tabular-nums">{enProduccion}</dd>
            <p className="mt-1 text-xs text-cafe-medio">Aprobados, en taller o listos</p>
          </div>
        </dl>
      )}

      <div className="space-y-4">
        {error && <Alerta>{error}</Alerta>}

        <h2>Por revisar</h2>
        {!pendientes && <Cargando />}
        {pendientes?.length === 0 && <Vacio>No hay pedidos por revisar.</Vacio>}
        {pendientes?.map((p) => (
          <article key={p.idPedido} className="tarjeta">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-sm text-cafe-medio">#{codigo(p.idPedido)} · {fecha(p.fechaCreacion, true)}</p>
                <p className="font-semibold">
                  {p.cantidadTotal} × {p.detalles[0]?.nombrePrenda} {p.detalles[0]?.color} · {usd(p.total)}
                </p>
              </div>
              <div className="flex gap-2">
                <button className="btn-secundario" onClick={() => setAbierto(abierto === p.idPedido ? null : p.idPedido)} aria-expanded={abierto === p.idPedido}>
                  {abierto === p.idPedido ? 'Ocultar' : 'Revisar'}
                </button>
                <button className="btn-primario" disabled={ocupado !== null} onClick={() => enviar(p)}>
                  {ocupado === p.idPedido ? 'Enviando…' : 'Enviar cotización'}
                </button>
              </div>
            </div>
            {abierto === p.idPedido && (
              <div className="mt-4 grid gap-6 border-t border-piedra/50 pt-4 lg:grid-cols-[1fr_300px]">
                <ResumenPedido pedido={p} />
                <DisenosPedido pedido={p} compacto />
              </div>
            )}
          </article>
        ))}

        <h2 className="pt-4">Enviadas y aceptadas</h2>
        {enviadas.length === 0 ? (
          <Vacio>No hay cotizaciones en espera del cliente.</Vacio>
        ) : (
          <div className="tarjeta overflow-x-auto p-0 sm:p-0">
            <table className="tabla min-w-[560px]">
              <thead>
                <tr><th>Pedido</th><th>Estado</th><th>Total</th><th>Anticipo pagado</th><th>Vence</th><th /></tr>
              </thead>
              <tbody>
                {enviadas.map((p) => (
                  <tr key={p.idPedido}>
                    <td className="font-mono">#{codigo(p.idPedido)}</td>
                    <td><InsigniaEstado estado={p.estado} /></td>
                    <td className="tabular-nums">{usd(p.total)}</td>
                    <td className="tabular-nums">{usd(p.anticipoPagado)} / {usd(p.anticipoMinimo)}</td>
                    <td>{fecha(p.fechaVencimiento)}</td>
                    <td><Link className="font-semibold underline" href={`/admin/pedidos/${p.idPedido}`}>Gestionar</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
