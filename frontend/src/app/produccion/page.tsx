'use client';

import { useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { guardarCache, invalidarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { EstadoPedido, Pedido } from '@/lib/tipos';

const COLUMNAS: Array<{ estado: EstadoPedido; siguiente: EstadoPedido; accion: string; acento: string }> = [
  { estado: 'Aprobado', siguiente: 'En producción', accion: 'Iniciar producción', acento: 'bg-emerald-600' },
  { estado: 'En producción', siguiente: 'Listo', accion: 'Marcar listo', acento: 'bg-orange-500' },
  { estado: 'Listo', siguiente: 'Entregado', accion: 'Marcar entregado', acento: 'bg-lime-600' },
];

export default function TableroProduccion() {
  const { notificar } = useToast();
  const [pedidos, setPedidos] = useState<Pedido[] | null>(() => leerCache<Pedido[]>('produccion/pedidos'));
  const [busqueda, setBusqueda] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api<Pedido[]>(`cotizacion/pedidos?estado=${encodeURIComponent('Aprobado,En producción,Listo')}`)
      .then((datos) => {
        guardarCache('produccion/pedidos', datos);
        setPedidos(datos);
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);
  useEffect(cargar, [cargar]);

  const recargarSilencioso = useCallback(() => {
    void api<Pedido[]>(`cotizacion/pedidos?estado=${encodeURIComponent('Aprobado,En producción,Listo')}`)
      .then((datos) => {
        guardarCache('produccion/pedidos', datos);
        setPedidos(datos);
      })
      .catch(() => undefined);
  }, []);
  useAutoRefresco(recargarSilencioso, 4000, true);

  async function avanzar(p: Pedido, destino: EstadoPedido) {
    setOcupado(p.idPedido);
    try {
      const actualizado = await api<Pedido>(`cotizacion/pedidos/${p.idPedido}/estado`, {
        method: 'PATCH',
        json: { estado: destino },
      });
      setPedidos((prev) => {
        if (!prev) return prev;
        const siguiente = prev
          .map((item) => (item.idPedido === actualizado.idPedido ? actualizado : item))
          .filter((item) => item.estado !== 'Entregado');
        guardarCache('produccion/pedidos', siguiente);
        return siguiente;
      });
      guardarCache(`cotizacion/pedidos/${p.idPedido}`, actualizado);
      invalidarCache('cotizacion/auditoria');
      notificar(`Pedido #${codigo(p.idPedido)} → ${destino}${destino === 'Listo' ? ' (se avisó al cliente por correo)' : ''}.`, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(null);
    }
  }

  const termino = busqueda.trim().toLowerCase();
  const filtrados =
    pedidos?.filter(
      (p) =>
        !termino ||
        codigo(p.idPedido).toLowerCase().includes(termino) ||
        p.detalles.some((d) => `${d.nombrePrenda} ${d.color}`.toLowerCase().includes(termino)),
    ) ?? null;

  return (
    <>
      <Titulo titulo="Tablero de producción" subtitulo="Pedidos con anticipo aprobado. Descarga los diseños y actualiza el estado.">
        <label className="w-full sm:w-64">
          <span className="sr-only">Buscar pedido o prenda</span>
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar pedido o prenda…"
            className="campo"
          />
        </label>
      </Titulo>
      {error && <div className="mb-4"><Alerta>{error}</Alerta></div>}
      {!filtrados && !error && <Cargando />}
      {filtrados && (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNAS.map((col) => {
            const items = filtrados.filter((p) => p.estado === col.estado);
            return (
              <section key={col.estado} className="rounded-2xl border border-piedra/40 bg-arena-clara/45 p-3.5">
                <h2 className="mb-3 flex items-center justify-between px-1">
                  <span className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${col.acento}`} aria-hidden />
                    {col.estado}
                  </span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold shadow-sm">{items.length}</span>
                </h2>
                <div className="space-y-3">
                  {items.length === 0 && (
                    <Vacio>
                      <p>{termino ? 'Sin coincidencias' : 'Sin pedidos'}</p>
                      {termino && (
                        <button type="button" className="btn-secundario mt-2" onClick={() => setBusqueda('')}>
                          Limpiar búsqueda
                        </button>
                      )}
                    </Vacio>
                  )}
                  {items.map((p) => {
                    const bloqueado = col.siguiente === 'Entregado' && p.saldoPendiente > 0;
                    return (
                      <article key={p.idPedido} className="tarjeta space-y-3 p-4">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-sm font-bold text-cafe">#{codigo(p.idPedido)}</span>
                          <span className="text-xs text-cafe-medio">{fecha(p.fechaCreacion)}</span>
                        </div>
                        <ul className="space-y-1 text-sm">
                          {p.detalles.map((d) => (
                            <li key={d.idDetalle} className="rounded-lg bg-crema/60 px-2.5 py-1.5">
                              <strong>{d.cantidad}</strong> × {d.nombrePrenda} {d.color} · {d.talla}
                              <span className="block text-xs text-cafe-medio">{d.zonas.map((z) => z.nombreZona).join(', ')}</span>
                            </li>
                          ))}
                        </ul>
                        <DisenosPedido pedido={p} compacto />
                        {col.estado === 'Listo' && (
                          <div className="flex items-center justify-between rounded-xl bg-crema px-3 py-2 text-sm">
                            <span className="text-cafe-medio">Saldo pendiente</span>
                            <div className="flex items-center gap-2">
                              {p.saldoPendiente === 0 && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900 ring-1 ring-emerald-400">
                                  Pagado
                                </span>
                              )}
                              <strong className="tabular-nums">{usd(p.saldoPendiente)}</strong>
                            </div>
                          </div>
                        )}
                        <button type="button" className="btn-primario w-full" disabled={ocupado !== null || bloqueado} onClick={() => avanzar(p, col.siguiente)}>
                          {ocupado === p.idPedido ? 'Actualizando…' : col.accion}
                        </button>
                        {bloqueado && <p className="text-xs text-cafe-medio">El administrador debe registrar el saldo antes de la entrega.</p>}
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
