'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BotonIcono } from '@/components/BotonIcono';
import { DisenosPedido } from '@/components/DisenosPedido';
import { Modal } from '@/components/Modal';
import { ResumenPedido } from '@/components/ResumenPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { guardarCache, invalidarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { EstadoPedido, Pedido } from '@/lib/tipos';

interface ReporteResumen {
  cantidadPedidos: number;
  prendasVendidas: number;
  totalVendido: number;
}

const ESTADOS_VENTA = new Set<EstadoPedido>(['Aprobado', 'En producción', 'Listo', 'Entregado']);
const ESTADOS_PRODUCCION = new Set<EstadoPedido>(['Aprobado', 'En producción', 'Listo']);
const ESTADOS_ENVIADOS = new Set<EstadoPedido>(['Enviada', 'Aceptada', 'Rechazada', 'Vencida', ...ESTADOS_VENTA]);

const hoyIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
const inicioMesIso = () => `${hoyIso().slice(0, 8)}01`;

export default function Cotizaciones() {
  const { notificar } = useToast();
  const [todos, setTodos] = useState<Pedido[] | null>(() => leerCache<Pedido[]>('cotizacion/pedidos'));
  const [reporte, setReporte] = useState<ReporteResumen | null>(() =>
    leerCache<ReporteResumen>(`reporte:${inicioMesIso()}:${hoyIso()}`),
  );
  const [abierto, setAbierto] = useState<Pedido | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const claveRep = `reporte:${inicioMesIso()}:${hoyIso()}`;
      const [lista, rep] = await Promise.all([
        api<Pedido[]>('cotizacion/pedidos'),
        api<ReporteResumen>(`cotizacion/reportes/ventas?desde=${inicioMesIso()}&hasta=${hoyIso()}`),
      ]);
      guardarCache('cotizacion/pedidos', lista);
      guardarCache(claveRep, rep);
      setTodos(lista);
      setReporte(rep);
    } catch (err) {
      setError(mensajeError(err));
    }
  }, []);
  useEffect(() => void cargar(), [cargar]);
  useAutoRefresco(() => {
    void cargar();
  }, 6000, true);

  async function enviar(p: Pedido) {
    setOcupado(p.idPedido);
    try {
      const actualizado = await api<Pedido>(`cotizacion/pedidos/${p.idPedido}/enviar`, { method: 'POST' });
      setTodos((prev) => {
        if (!prev) return prev;
        const siguiente = prev.map((item) => (item.idPedido === actualizado.idPedido ? actualizado : item));
        guardarCache('cotizacion/pedidos', siguiente);
        return siguiente;
      });
      invalidarCache('cotizacion/auditoria');
      notificar(`Cotización #${codigo(p.idPedido)} enviada al cliente con la factura adjunta.`, 'exito');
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

  const aceptadas = todos?.filter((p) => p.estado === 'Aceptada') ?? null;
  const pendientes = todos?.filter((p) => p.estado === 'Por revisar') ?? [];
  const enviadas = todos?.filter((p) => p.estado === 'Enviada') ?? [];

  const inicioMes = inicioMesIso();
  const cotizacionesMes = todos?.filter((p) => p.estado !== 'Borrador' && p.fechaCreacion.slice(0, 10) >= inicioMes).length ?? 0;
  const universoConversion = todos?.filter((p) => ESTADOS_ENVIADOS.has(p.estado)).length ?? 0;
  const convertidas = todos?.filter((p) => ESTADOS_VENTA.has(p.estado)).length ?? 0;
  const tasaConversion = universoConversion > 0 ? Math.round((convertidas / universoConversion) * 100) : 0;
  const enProduccion = todos?.filter((p) => ESTADOS_PRODUCCION.has(p.estado)).length ?? 0;

  return (
    <>
      <Titulo titulo="Panel del emprendedor" subtitulo="Supervisa cotizaciones aceptadas, registra anticipos y controla envíos.">
        <button type="button" className="btn-secundario" onClick={vencer}>
          Revisar vencimientos
        </button>
      </Titulo>

      {todos && (
        <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="tarjeta">
            <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Cotizaciones del mes</dt>
            <dd className="mt-1.5 text-2xl font-extrabold tabular-nums">{cotizacionesMes}</dd>
            <p className="mt-1 text-xs text-cafe-medio">{aceptadas?.length ?? 0} aceptadas por aprobar</p>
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

        <h2>Cotizaciones aceptadas (pendientes de anticipo)</h2>
        {!aceptadas && <Cargando />}
        {aceptadas?.length === 0 && <Vacio>No hay cotizaciones aceptadas pendientes de anticipo.</Vacio>}
        {aceptadas && aceptadas.length > 0 && (
          <div className="tarjeta overflow-x-auto p-0 sm:p-0">
            <table className="tabla min-w-[760px]">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Creado</th>
                  <th>Vence</th>
                  <th>Prendas</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Anticipo</th>
                  <th className="text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {aceptadas.map((p) => {
                  const enVerificacion = p.montoEnVerificacion ?? 0;
                  return (
                    <tr key={p.idPedido}>
                      <td className="font-mono font-semibold">#{codigo(p.idPedido)}</td>
                      <td className="whitespace-nowrap">{fecha(p.fechaCreacion, true)}</td>
                      <td className="whitespace-nowrap">{fecha(p.fechaVencimiento)}</td>
                      <td>
                        {p.cantidadTotal} × {p.detalles[0]?.nombrePrenda} {p.detalles[0]?.color}
                      </td>
                      <td className="text-right font-semibold tabular-nums">{usd(p.total)}</td>
                      <td className="text-right tabular-nums">
                        <span className="font-semibold">
                          {usd(p.anticipoPagado)} / {usd(p.anticipoMinimo)}
                        </span>
                        {enVerificacion > 0 && (
                          <span className="mt-0.5 block text-xs font-semibold text-amber-800">
                            Por verificar: {usd(enVerificacion)}
                          </span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <BotonIcono etiqueta="Ver detalle y diseños" icono="ver" onClick={() => setAbierto(p)} />
                          <a href={`/bff/cotizacion/pedidos/${p.idPedido}/pdf`} className="btn-secundario px-3 py-1.5 text-xs">
                            Factura
                          </a>
                          <Link href={`/admin/pedidos/${p.idPedido}`} className="btn-primario px-3 py-1.5 text-xs">
                            {enVerificacion > 0 ? 'Verificar pago' : 'Gestionar pago'}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {pendientes.length > 0 && (
          <>
            <h2 className="pt-4">Por revisar</h2>
            <div className="tarjeta overflow-x-auto p-0 sm:p-0">
              <table className="tabla min-w-[680px]">
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Creado</th>
                    <th>Prendas</th>
                    <th className="text-right">Total</th>
                    <th className="text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {pendientes.map((p) => (
                    <tr key={p.idPedido}>
                      <td className="font-mono font-semibold">#{codigo(p.idPedido)}</td>
                      <td className="whitespace-nowrap">{fecha(p.fechaCreacion, true)}</td>
                      <td>
                        {p.cantidadTotal} × {p.detalles[0]?.nombrePrenda} {p.detalles[0]?.color}
                      </td>
                      <td className="text-right font-semibold tabular-nums">{usd(p.total)}</td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <BotonIcono etiqueta="Ver detalle y diseños" icono="ver" onClick={() => setAbierto(p)} />
                          <button type="button" className="btn-primario px-3 py-1.5 text-xs" disabled={ocupado !== null} onClick={() => enviar(p)}>
                            {ocupado === p.idPedido ? 'Enviando…' : 'Enviar cotización'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {enviadas.length > 0 && (
          <>
            <h2 className="pt-4">Enviadas (en espera de respuesta)</h2>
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
          </>
        )}
      </div>

      <Modal
        abierto={abierto !== null}
        titulo={abierto ? `Detalle de cotización #${codigo(abierto.idPedido)}` : ''}
        ancho="amplio"
        onCerrar={() => setAbierto(null)}
      >
        {abierto && (
          <div className="space-y-6">
            <ResumenPedido pedido={abierto} />
            <DisenosPedido pedido={abierto} compacto />
          </div>
        )}
      </Modal>
    </>
  );
}
