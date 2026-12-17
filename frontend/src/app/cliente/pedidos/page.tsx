'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Alerta, Cargando, InsigniaEstado, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { guardarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { Pedido } from '@/lib/tipos';

type FiltroCliente = 'todos' | 'pendientes' | 'activos' | 'cerrados';

export default function MisPedidos() {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(() => leerCache<Pedido[]>('cotizacion/pedidos/mios'));
  const [filtro, setFiltro] = useState<FiltroCliente>('todos');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api<Pedido[]>('cotizacion/pedidos/mios')
      .then((datos) => {
        guardarCache('cotizacion/pedidos/mios', datos);
        setPedidos(datos);
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  const recargarSilencioso = useCallback(() => {
    api<Pedido[]>('cotizacion/pedidos/mios')
      .then((datos) => {
        guardarCache('cotizacion/pedidos/mios', datos);
        setPedidos(datos);
      })
      .catch(() => undefined);
  }, []);

  useEffect(cargar, [cargar]);
  useAutoRefresco(recargarSilencioso, 6000, true);

  const pendientes = pedidos?.filter((p) => ['Borrador', 'Por revisar', 'Enviada', 'Aceptada'].includes(p.estado)).length ?? 0;
  const enProceso = pedidos?.filter((p) => ['Aprobado', 'En producción', 'Listo'].includes(p.estado)).length ?? 0;
  const porRevisarCliente = pedidos?.filter((p) => p.estado === 'Enviada').length ?? 0;

  const visibles =
    pedidos?.filter((p) => {
      if (filtro === 'pendientes') return ['Borrador', 'Por revisar', 'Enviada', 'Aceptada'].includes(p.estado);
      if (filtro === 'activos') return ['Aprobado', 'En producción', 'Listo'].includes(p.estado);
      if (filtro === 'cerrados') return ['Entregado', 'Rechazada', 'Vencida'].includes(p.estado);
      return true;
    }) ?? null;

  return (
    <>
      <Titulo titulo="Mis pedidos" subtitulo="Sigue el estado de tus cotizaciones y pedidos en tiempo real.">
        <Link href="/cliente/pedido/nuevo" className="btn-primario">Nuevo pedido</Link>
      </Titulo>

      {pedidos && pedidos.length > 0 && (
        <div className="mb-6 space-y-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="tarjeta">
              <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Total de pedidos</dt>
              <dd className="mt-1 text-2xl font-extrabold tabular-nums">{pedidos.length}</dd>
            </div>
            <div className="tarjeta">
              <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Cotizaciones por revisar</dt>
              <dd className="mt-1 text-2xl font-extrabold tabular-nums">{porRevisarCliente}</dd>
            </div>
            <div className="tarjeta col-span-2 sm:col-span-1">
              <dt className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">En taller o listos</dt>
              <dd className="mt-1 text-2xl font-extrabold tabular-nums">{enProceso}</dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar pedidos">
            {[
              ['todos', `Todos (${pedidos.length})`],
              ['pendientes', `Cotizaciones (${pendientes})`],
              ['activos', `En producción (${enProceso})`],
              ['cerrados', 'Finalizados'],
            ].map(([clave, texto]) => (
              <button
                key={clave}
                type="button"
                onClick={() => setFiltro(clave as FiltroCliente)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  filtro === clave
                    ? 'bg-cafe text-crema shadow-sm'
                    : 'border border-piedra/70 bg-white text-cafe hover:bg-arena-clara/40'
                }`}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <Alerta>{error}</Alerta>}
      {!visibles && !error && <Cargando />}
      {visibles?.length === 0 && (
        <Vacio>
          <p>{filtro === 'todos' ? 'Aún no tienes pedidos. ¡Arma el primero!' : 'No hay pedidos en esta categoría.'}</p>
          {filtro !== 'todos' && (
            <button type="button" className="btn-secundario mt-3" onClick={() => setFiltro('todos')}>
              Ver todos
            </button>
          )}
        </Vacio>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {visibles?.map((p) => (
          <li key={p.idPedido}>
            <Link
              href={`/cliente/pedidos/${p.idPedido}`}
              className="tarjeta block transition-all hover:-translate-y-0.5 hover:border-cafe-medio/60 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-cafe-medio">#{codigo(p.idPedido)}</p>
                  <p className="mt-0.5 text-base font-bold">
                    {p.cantidadTotal} × {p.detalles[0]?.nombrePrenda} · {p.detalles[0]?.color}
                  </p>
                </div>
                <InsigniaEstado estado={p.estado} />
              </div>
              <div className="mt-4 flex items-end justify-between border-t border-piedra/30 pt-3 text-sm">
                <span className="text-cafe-medio">Creado {fecha(p.fechaCreacion)}</span>
                <span className="text-lg font-extrabold tabular-nums">{usd(p.total)}</span>
              </div>
              {p.estado === 'Enviada' && (
                <p className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">
                  Tu cotización está lista: revísala antes del {fecha(p.fechaVencimiento)}.
                </p>
              )}
              {p.estado === 'Listo' && (
                <p className="mt-3 rounded-xl bg-lime-50 px-3 py-2 text-xs font-medium text-lime-900">
                  ¡Tu pedido está listo! Saldo pendiente: {usd(p.saldoPendiente)}.
                </p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
