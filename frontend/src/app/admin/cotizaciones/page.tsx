'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { ResumenPedido } from '@/components/ResumenPedido';
import { Alerta, Cargando, InsigniaEstado, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { Pedido } from '@/lib/tipos';

export default function Cotizaciones() {
  const [pendientes, setPendientes] = useState<Pedido[] | null>(null);
  const [enviadas, setEnviadas] = useState<Pedido[]>([]);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [p, e] = await Promise.all([
        api<Pedido[]>(`cotizacion/pedidos?estado=${encodeURIComponent('Por revisar')}`),
        api<Pedido[]>('cotizacion/pedidos?estado=Enviada,Aceptada'),
      ]);
      setPendientes(p);
      setEnviadas(e);
    } catch (err) {
      setError(mensajeError(err));
    }
  }, []);
  useEffect(() => void cargar(), [cargar]);

  async function enviar(p: Pedido) {
    setOcupado(p.idPedido);
    setError(null);
    try {
      const actualizado = await api<Pedido>(`cotizacion/pedidos/${p.idPedido}/enviar`, { method: 'POST' });
      setPendientes((prev) => (prev ? prev.filter((item) => item.idPedido !== p.idPedido) : prev));
      setEnviadas((prev) => [actualizado, ...prev.filter((item) => item.idPedido !== actualizado.idPedido)]);
      setAviso(`Cotización #${codigo(p.idPedido)} enviada al cliente con el PDF adjunto.`);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(null);
    }
  }

  async function vencer() {
    try {
      const r = await api<{ revisados: number; vencidos: string[] }>('cotizacion/tareas/vencer-cotizaciones', { method: 'POST' });
      setAviso(`Tarea de vencimiento: ${r.revisados} revisadas, ${r.vencidos.length} vencidas.`);
      await cargar();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <>
      <Titulo titulo="Cotizaciones" subtitulo="Revisa los pedidos y envía la cotización al cliente.">
        <button className="btn-secundario" onClick={vencer} title="La tarea se ejecuta sola cada día a las 00:05">
          Ejecutar vencimiento ahora
        </button>
      </Titulo>
      <div className="space-y-4">
        {error && <Alerta>{error}</Alerta>}
        {aviso && <Alerta tipo="exito">{aviso}</Alerta>}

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
