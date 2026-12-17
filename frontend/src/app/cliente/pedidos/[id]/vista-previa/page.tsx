'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Camiseta } from '@/components/Camiseta';
import { PasosPedido } from '@/components/PasosPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, codigo, mensajeError, urlBff } from '@/lib/api';
import { anchoMaximoZonaCm, hexDeColor, vistaDeZona } from '@/lib/prenda';
import type { Diseno, Pedido } from '@/lib/tipos';

interface Config {
  x: number;
  y: number;
  ancho: number;
}

export default function VistaPrevia({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [disenos, setDisenos] = useState<Diseno[]>([]);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [config, setConfig] = useState<Record<string, Config>>({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api<Pedido>(`cotizacion/pedidos/${params.id}`), api<Diseno[]>(`diseno/disenos?id_pedido=${params.id}`)])
      .then(([p, d]) => {
        setPedido(p);
        setDisenos(d);
        setSeleccion(d[0]?.id_diseno ?? null);
        setConfig(Object.fromEntries(d.map((x) => [x.id_diseno, { x: x.coordenada_x ?? 50, y: x.coordenada_y ?? 40, ancho: x.ancho_impresion_cm }])));
      })
      .catch((e) => setError(mensajeError(e)));
  }, [params.id]);

  const zonas = useMemo(() => new Map(pedido?.detalles.flatMap((d) => d.zonas.map((z) => [z.idZona, z.nombreZona] as const)) ?? []), [pedido]);

  if (!pedido) return error ? <Alerta>{error}</Alerta> : <Cargando />;

  const diseno = disenos.find((d) => d.id_diseno === seleccion);
  const actual = diseno ? config[diseno.id_diseno] : null;
  const vista = diseno ? vistaDeZona(zonas.get(diseno.id_zona) ?? 'Frente') : 'Frente';
  const anchoMax = diseno ? Math.max(10, Math.min(diseno.ancho_max_cm, anchoMaximoZonaCm(vista))) : 30;
  const editable = pedido.estado === 'Borrador' || pedido.estado === 'Por revisar';
  const pppActual = diseno && actual ? Math.round(diseno.ancho_px / (actual.ancho / 2.54)) : 0;

  function cambiar(parcial: Partial<Config>) {
    if (!diseno) return;
    setAviso(null);
    setConfig((c) => ({ ...c, [diseno.id_diseno]: { ...c[diseno.id_diseno], ...parcial } }));
  }

  async function guardar() {
    if (!diseno || !actual) return;
    setGuardando(true);
    setError(null);
    try {
      const d = await api<Diseno>(`diseno/disenos/${diseno.id_diseno}/configuracion`, {
        method: 'PATCH',
        json: { coordenada_x: actual.x, coordenada_y: actual.y, ancho_impresion_cm: actual.ancho },
      });
      setDisenos((ds) => ds.map((x) => (x.id_diseno === d.id_diseno ? d : x)));
      const msg = d.advertencia ?? 'Configuración guardada.';
      setAviso(msg);
      notificar(msg, d.advertencia ? 'aviso' : 'exito');
    } catch (e) {
      const msg = mensajeError(e);
      setError(msg);
      notificar(msg, 'error');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <PasosPedido pasoActual={3} idPedido={pedido.idPedido} />
      <Titulo titulo="Vista previa 2D" subtitulo={`Pedido #${codigo(pedido.idPedido)} · arrastra o escala el diseño desde las esquinas`}>
        <Link href={`/cliente/pedidos/${pedido.idPedido}`} className="btn-secundario">Volver al pedido</Link>
      </Titulo>

      {disenos.length === 0 ? (
        <Vacio>
          Aún no hay diseños.{' '}
          <Link className="font-semibold underline" href={`/cliente/pedidos/${pedido.idPedido}/diseno`}>Crea tu diseño</Link>
        </Vacio>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="tarjeta space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Vista">
                {disenos.map((d) => (
                  <button
                    key={d.id_diseno}
                    role="tab"
                    aria-selected={seleccion === d.id_diseno}
                    onClick={() => setSeleccion(d.id_diseno)}
                    className={`btn ${seleccion === d.id_diseno ? 'bg-cafe text-crema' : 'border border-piedra bg-white hover:bg-crema'}`}
                  >
                    {zonas.get(d.id_zona) ?? `Zona ${d.id_zona}`}
                  </button>
                ))}
              </div>
              {editable && diseno && actual && (
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" onClick={() => cambiar({ x: 50 })} className="rounded-lg border border-piedra/80 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-crema">
                    Centrar horizontal
                  </button>
                  <button type="button" onClick={() => cambiar({ y: 50 })} className="rounded-lg border border-piedra/80 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-crema">
                    Centrar vertical
                  </button>
                  <button type="button" onClick={() => cambiar({ x: 50, y: 40, ancho: 10 })} className="rounded-lg border border-piedra/80 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-crema">
                    Restablecer
                  </button>
                </div>
              )}
            </div>
            <div className="rounded-2xl border border-piedra/40 bg-crema/40 bg-[radial-gradient(#C9B5AC_1px,transparent_1px)] p-4 [background-size:16px_16px]">
              <Camiseta
                vista={vista}
                color={hexDeColor(pedido.detalles[0].color)}
                editable={editable}
                anchoMaxCm={anchoMax}
                diseno={
                  diseno && actual
                    ? { src: urlBff(diseno.url), anchoCm: Math.min(actual.ancho, anchoMax), proporcion: diseno.alto_px / diseno.ancho_px, x: actual.x, y: actual.y }
                    : null
                }
                onMover={(x, y) => cambiar({ x, y })}
                onEscalar={(ancho) => cambiar({ ancho })}
                className="mx-auto w-full max-w-md"
              />
            </div>
          </div>

          <aside className="tarjeta space-y-4 lg:self-start">
            <h2>Ajustes</h2>
            {diseno && actual && (
              <>
                <div>
                  <label htmlFor="tam" className="etiqueta">Ancho de impresión: {actual.ancho} cm</label>
                  <input
                    id="tam"
                    type="range"
                    min={10}
                    max={anchoMax}
                    step={0.5}
                    disabled={!editable}
                    value={Math.min(actual.ancho, anchoMax)}
                    onChange={(e) => cambiar({ ancho: Number(e.target.value) })}
                    className="w-full accent-cafe"
                  />
                  <p className="mt-1 text-xs text-cafe-medio">
                    Máximo {anchoMax.toFixed(1)} cm para esta imagen y zona (mínimo 150 ppp). El tamaño no cambia el precio.
                  </p>
                </div>
                <div className="flex items-center justify-between rounded-xl bg-crema/70 px-3 py-2">
                  <span className="text-xs font-medium text-cafe-medio">Calidad de impresión</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      pppActual >= 300
                        ? 'bg-emerald-100 text-emerald-900'
                        : pppActual >= 150
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-red-100 text-red-900'
                    }`}
                  >
                    {pppActual} ppp · {pppActual >= 300 ? 'Óptima' : pppActual >= 150 ? 'Aceptable' : 'Baja'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <label>
                    <span className="etiqueta">Posición horizontal</span>
                    <input type="number" className="campo" min={0} max={100} value={actual.x} disabled={!editable} onChange={(e) => cambiar({ x: Number(e.target.value) })} />
                  </label>
                  <label>
                    <span className="etiqueta">Posición vertical</span>
                    <input type="number" className="campo" min={0} max={100} value={actual.y} disabled={!editable} onChange={(e) => cambiar({ y: Number(e.target.value) })} />
                  </label>
                </div>
                {error && <Alerta>{error}</Alerta>}
                {aviso && <Alerta tipo={aviso.includes('300') ? 'aviso' : 'exito'}>{aviso}</Alerta>}
                <button className="btn-primario w-full" onClick={guardar} disabled={!editable || guardando}>
                  {guardando ? 'Guardando…' : 'Guardar configuración'}
                </button>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
