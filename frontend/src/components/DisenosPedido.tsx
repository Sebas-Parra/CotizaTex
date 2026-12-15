'use client';

import { useEffect, useState } from 'react';
import { api, urlBff } from '@/lib/api';
import type { Diseno, Pedido } from '@/lib/tipos';

/** Miniaturas de los diseños del pedido con enlace de descarga (cliente, administrador y producción). */
export function DisenosPedido({ pedido, compacto = false }: { pedido: Pedido; compacto?: boolean }) {
  const [disenos, setDisenos] = useState<Diseno[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    api<Diseno[]>(`diseno/disenos?id_pedido=${pedido.idPedido}`)
      .then(setDisenos)
      .catch(() => setError(true));
  }, [pedido.idPedido]);

  const zonas = new Map(pedido.detalles.flatMap((d) => d.zonas.map((z) => [z.idZona, z.nombreZona] as const)));

  if (error) return <p className="text-sm text-red-700">No se pudieron cargar los diseños.</p>;
  if (!disenos) return <p className="text-sm text-cafe-medio">Cargando diseños…</p>;
  if (disenos.length === 0) return <p className="text-sm text-cafe-medio">Sin diseños cargados.</p>;

  return (
    <ul className={`grid gap-3 ${compacto ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
      {disenos.map((d) => (
        <li key={d.id_diseno} className="rounded-xl border border-piedra/60 bg-crema/50 p-2 text-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urlBff(d.url)} alt={`Diseño ${zonas.get(d.id_zona) ?? ''}`} className="aspect-square w-full rounded-lg bg-[conic-gradient(#eee_25%,#fff_0_50%,#eee_0_75%,#fff_0)] bg-[length:16px_16px] object-contain" />
          <p className="mt-1 font-semibold">{zonas.get(d.id_zona) ?? `Zona ${d.id_zona}`}</p>
          {!compacto && (
            <p className="text-cafe-medio">
              {d.ancho_impresion_cm} cm · {d.resolucion_dpi} ppp · {d.origen_diseno === 'IA' ? 'IA' : 'Subido'}
            </p>
          )}
          <a href={urlBff(d.url)} download className="mt-1 inline-block font-semibold underline">
            Descargar
          </a>
        </li>
      ))}
    </ul>
  );
}
