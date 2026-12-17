'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Alerta, Cargando, InsigniaEstado, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { guardarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { EstadoPedido, Pedido } from '@/lib/tipos';

const ESTADOS: EstadoPedido[] = ['Por revisar', 'Enviada', 'Aceptada', 'Rechazada', 'Vencida', 'Aprobado', 'En producción', 'Listo', 'Entregado'];

const rutaPedidos = (f: string) => `cotizacion/pedidos${f ? `?estado=${encodeURIComponent(f)}` : ''}`;

export default function PedidosAdmin() {
  const [filtro, setFiltro] = useState<string>('');
  const [pedidos, setPedidos] = useState<Pedido[] | null>(() => leerCache<Pedido[]>(rutaPedidos('')));
  const [error, setError] = useState<string | null>(null);

  const cargarSilencioso = useCallback(() => {
    const ruta = rutaPedidos(filtro);
    api<Pedido[]>(ruta)
      .then((datos) => {
        guardarCache(ruta, datos);
        setPedidos(datos);
      })
      .catch(() => undefined);
  }, [filtro]);

  useEffect(() => {
    const ctrl = new AbortController();
    const ruta = rutaPedidos(filtro);
    const enCache = leerCache<Pedido[]>(ruta);
    if (enCache) setPedidos(enCache);
    else setPedidos(null);
    setError(null);
    api<Pedido[]>(ruta, { signal: ctrl.signal })
      .then((datos) => {
        guardarCache(ruta, datos);
        setPedidos(datos);
      })
      .catch((e) => {
        if ((e as Error).name !== 'AbortError') setError(mensajeError(e));
      });
    return () => ctrl.abort();
  }, [filtro]);

  useAutoRefresco(cargarSilencioso, 6000, true);

  return (
    <>
      <Titulo titulo="Pedidos" subtitulo="Registra anticipos y saldos, y controla el estado de cada pedido.">
        <label className="w-full sm:w-56">
          <span className="sr-only">Filtrar por estado</span>
          <select className="campo" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todos los estados</option>
            {ESTADOS.map((e) => <option key={e}>{e}</option>)}
          </select>
        </label>
      </Titulo>
      {error && <Alerta>{error}</Alerta>}
      {!pedidos && !error && <Cargando />}
      {pedidos?.length === 0 && (
        <Vacio>
          <p>No hay pedidos con ese filtro.</p>
          {filtro && (
            <button type="button" className="btn-secundario mt-3" onClick={() => setFiltro('')}>
              Limpiar filtros
            </button>
          )}
        </Vacio>
      )}
      {pedidos && pedidos.length > 0 && (
        <div className="tarjeta overflow-x-auto p-0 sm:p-0">
          <table className="tabla min-w-[640px]">
            <thead>
              <tr><th>Pedido</th><th>Creado</th><th>Prendas</th><th>Estado</th><th className="text-right">Total</th><th className="text-right">Saldo</th><th /></tr>
            </thead>
            <tbody>
              {pedidos.map((p) => (
                <tr key={p.idPedido}>
                  <td className="font-mono">#{codigo(p.idPedido)}</td>
                  <td>{fecha(p.fechaCreacion)}</td>
                  <td>{p.cantidadTotal} × {p.detalles[0]?.nombrePrenda}</td>
                  <td><InsigniaEstado estado={p.estado} /></td>
                  <td className="text-right tabular-nums">{usd(p.total)}</td>
                  <td className="text-right tabular-nums">{usd(p.saldoPendiente)}</td>
                  <td><Link className="font-semibold underline" href={`/admin/pedidos/${p.idPedido}`}>Abrir</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
