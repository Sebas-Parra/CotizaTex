'use client';

import { useEffect, useState } from 'react';
import { api, urlBff } from '@/lib/api';
import { hexDeColor, vistaDeZona } from '@/lib/prenda';
import type { Diseno, Pedido } from '@/lib/tipos';
import { Camiseta } from './Camiseta';

const TTL_DISENOS_MS = 60_000;
const cacheDisenos = new Map<string, { datos: Diseno[]; expira: number }>();

export function DisenosPedido({ pedido, compacto = false }: { pedido: Pedido; compacto?: boolean }) {
  const [disenos, setDisenos] = useState<Diseno[] | null>(() => {
    const entry = cacheDisenos.get(pedido.idPedido);
    return entry && Date.now() < entry.expira ? entry.datos : null;
  });
  const [error, setError] = useState(false);

  useEffect(() => {
    const entry = cacheDisenos.get(pedido.idPedido);
    if (entry && Date.now() < entry.expira) {
      setDisenos(entry.datos);
      setError(false);
      return;
    }
    let activo = true;
    api<Diseno[]>(`diseno/disenos?id_pedido=${pedido.idPedido}`)
      .then((lista) => {
        cacheDisenos.set(pedido.idPedido, { datos: lista, expira: Date.now() + TTL_DISENOS_MS });
        if (activo) {
          setDisenos(lista);
          setError(false);
        }
      })
      .catch(() => {
        if (activo) setError(true);
      });
    return () => {
      activo = false;
    };
  }, [pedido.idPedido]);

  if (error) return <p className="text-sm text-red-700">No se pudieron cargar los diseños.</p>;
  if (!disenos) return <p className="text-sm text-cafe-medio">Cargando diseños…</p>;

  return (
    <div className="space-y-4">
      {pedido.detalles.map((det, idx) => {
        const configuradas = det.zonas.filter((z) =>
          disenos.some((d) => d.id_detalle === det.idDetalle && d.id_zona === z.idZona),
        ).length;

        return (
          <section key={det.idDetalle} className="rounded-2xl border border-piedra/60 bg-crema/35 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-4 shrink-0 rounded-full border border-piedra"
                  style={{ background: hexDeColor(det.color) }}
                  aria-hidden
                />
                <h3 className="text-sm font-bold text-cafe">
                  #{idx + 1} · {det.nombrePrenda} · {det.color} · Talla {det.talla} (×{det.cantidad})
                </h3>
              </div>
              <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-cafe-medio ring-1 ring-piedra/50">
                {configuradas} de {det.zonas.length} {det.zonas.length === 1 ? 'vista' : 'vistas'}
              </span>
            </div>

            <div
              className={`grid gap-3 ${
                det.zonas.length === 1
                  ? 'max-w-[240px] grid-cols-1'
                  : det.zonas.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
              }`}
            >
              {det.zonas.map((z) => {
                const match = disenos.find((d) => d.id_detalle === det.idDetalle && d.id_zona === z.idZona);
                const nitidez =
                  match?.calidad === 'OPTIMA'
                    ? 'Alta nitidez'
                    : match?.calidad === 'ADVERTENCIA'
                      ? 'Nitidez aceptable'
                      : 'Baja nitidez';

                return (
                  <div
                    key={z.idZona}
                    className="flex flex-col justify-between rounded-xl border border-piedra/60 bg-white p-3 text-xs"
                  >
                    <Camiseta
                      vista={vistaDeZona(z.nombreZona)}
                      color={hexDeColor(det.color)}
                      diseno={
                        match
                          ? {
                              src: urlBff(match.url),
                              anchoCm: match.ancho_impresion_cm,
                              proporcion: match.alto_px / match.ancho_px,
                              x: match.coordenada_x ?? 50,
                              y: match.coordenada_y ?? 40,
                              rotacion: match.rotacion_grados ?? 0,
                            }
                          : null
                      }
                      className="mx-auto w-full max-w-[190px]"
                    />
                    <div className="mt-2 border-t border-piedra/35 pt-2">
                      <p className="font-bold text-cafe">{z.nombreZona}</p>
                      {match ? (
                        <>
                          {!compacto && (
                            <p className="text-cafe-medio">
                              {match.ancho_impresion_cm} cm · {nitidez} · {match.origen_diseno === 'IA' ? 'IA' : 'Subido'}
                            </p>
                          )}
                          <a href={urlBff(match.url)} download className="mt-1 inline-block font-semibold text-cafe underline">
                            Descargar arte
                          </a>
                        </>
                      ) : (
                        <p className="text-cafe-medio">Sin diseño asignado</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
