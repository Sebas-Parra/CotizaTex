'use client';

import { useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { EstadoPedido, Pedido } from '@/lib/tipos';

const COLUMNAS: Array<{ estado: EstadoPedido; siguiente: EstadoPedido; accion: string }> = [
  { estado: 'Aprobado', siguiente: 'En producción', accion: 'Iniciar producción' },
  { estado: 'En producción', siguiente: 'Listo', accion: 'Marcar listo' },
  { estado: 'Listo', siguiente: 'Entregado', accion: 'Marcar entregado' },
];

export default function TableroProduccion() {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api<Pedido[]>(`cotizacion/pedidos?estado=${encodeURIComponent('Aprobado,En producción,Listo')}`)
      .then(setPedidos)
      .catch((e) => setError(mensajeError(e)));
  }, []);
  useEffect(cargar, [cargar]);

  async function avanzar(p: Pedido, destino: EstadoPedido) {
    setOcupado(p.idPedido);
    setError(null);
    try {
      const actualizado = await api<Pedido>(`cotizacion/pedidos/${p.idPedido}/estado`, {
        method: 'PATCH',
        json: { estado: destino },
      });
      setPedidos((prev) =>
        prev
          ? prev
              .map((item) => (item.idPedido === actualizado.idPedido ? actualizado : item))
              .filter((item) => item.estado !== 'Entregado')
          : prev,
      );
      setAviso(`Pedido #${codigo(p.idPedido)} → ${destino}${destino === 'Listo' ? ' (se avisó al cliente por correo)' : ''}.`);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      <Titulo titulo="Tablero de producción" subtitulo="Pedidos con anticipo aprobado. Descarga los diseños y actualiza el estado." />
      {error && <div className="mb-4"><Alerta>{error}</Alerta></div>}
      {aviso && <div className="mb-4"><Alerta tipo="exito">{aviso}</Alerta></div>}
      {!pedidos && !error && <Cargando />}
      {pedidos && (
        <div className="grid gap-4 lg:grid-cols-3">
          {COLUMNAS.map((col) => {
            const items = pedidos.filter((p) => p.estado === col.estado);
            return (
              <section key={col.estado} className="rounded-2xl bg-arena-clara/60 p-3">
                <h2 className="mb-3 flex items-center justify-between px-1">
                  {col.estado}
                  <span className="rounded-full bg-white px-2 text-sm">{items.length}</span>
                </h2>
                <div className="space-y-3">
                  {items.length === 0 && <Vacio>Sin pedidos</Vacio>}
                  {items.map((p) => {
                    const bloqueado = col.siguiente === 'Entregado' && p.saldoPendiente > 0;
                    return (
                      <article key={p.idPedido} className="tarjeta space-y-3 p-4">
                        <div>
                          <p className="font-mono text-sm text-cafe-medio">#{codigo(p.idPedido)} · {fecha(p.fechaCreacion)}</p>
                          <ul className="mt-1 text-sm">
                            {p.detalles.map((d) => (
                              <li key={d.idDetalle}>
                                <strong>{d.cantidad}</strong> × {d.nombrePrenda} {d.color} talla {d.talla} · {d.zonas.map((z) => z.nombreZona).join(', ')}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <DisenosPedido pedido={p} compacto />
                        {col.estado === 'Listo' && <p className="text-sm">Saldo pendiente: <strong>{usd(p.saldoPendiente)}</strong></p>}
                        <button className="btn-primario w-full" disabled={ocupado !== null || bloqueado} onClick={() => avanzar(p, col.siguiente)}>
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
