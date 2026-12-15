'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Alerta, Cargando, InsigniaEstado, Titulo, Vacio } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { Pedido } from '@/lib/tipos';

/** RF-11: el cliente consulta el estado de sus propios pedidos. */
export default function MisPedidos() {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Pedido[]>('cotizacion/pedidos/mios').then(setPedidos).catch((e) => setError(mensajeError(e)));
  }, []);

  return (
    <>
      <Titulo titulo="Mis pedidos" subtitulo="Sigue el estado de tus cotizaciones y pedidos.">
        <Link href="/cliente/pedido/nuevo" className="btn-primario">Nuevo pedido</Link>
      </Titulo>
      {error && <Alerta>{error}</Alerta>}
      {!pedidos && !error && <Cargando />}
      {pedidos?.length === 0 && <Vacio>Aún no tienes pedidos. ¡Arma el primero!</Vacio>}
      <ul className="grid gap-3 md:grid-cols-2">
        {pedidos?.map((p) => (
          <li key={p.idPedido}>
            <Link href={`/cliente/pedidos/${p.idPedido}`} className="tarjeta block transition-shadow hover:shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm text-cafe-medio">#{codigo(p.idPedido)}</p>
                  <p className="font-semibold">
                    {p.cantidadTotal} × {p.detalles[0]?.nombrePrenda} · {p.detalles[0]?.color}
                  </p>
                </div>
                <InsigniaEstado estado={p.estado} />
              </div>
              <div className="mt-3 flex items-end justify-between text-sm">
                <span className="text-cafe-medio">Creado {fecha(p.fechaCreacion)}</span>
                <span className="text-lg font-bold">{usd(p.total)}</span>
              </div>
              {p.estado === 'Enviada' && (
                <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">Tu cotización está lista: revísala antes del {fecha(p.fechaVencimiento)}.</p>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
