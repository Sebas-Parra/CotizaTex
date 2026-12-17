'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Camiseta } from '@/components/Camiseta';
import { Confirmacion } from '@/components/Confirmacion';
import { PasosPedido } from '@/components/PasosPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo } from '@/components/ui';
import { api, ApiError, codigo, mensajeError, urlBff } from '@/lib/api';
import { guardarPasoBorrador } from '@/lib/borrador-paso';
import { anchoMaximoZonaCm, hexDeColor, vistaDeZona } from '@/lib/prenda';
import type { Diseno, ImagenGaleria, Pedido } from '@/lib/tipos';

interface Config {
  x: number;
  y: number;
  ancho: number;
  rotacion: number;
}

export default function VistaPrevia({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [disenos, setDisenos] = useState<Diseno[]>([]);
  const [galeria, setGaleria] = useState<ImagenGaleria[]>([]);
  const [detalleActivo, setDetalleActivo] = useState<string>('');
  const [zonaActiva, setZonaActiva] = useState<number | null>(null);
  const [config, setConfig] = useState<Record<string, Config>>({});
  const [origenGaleria, setOrigenGaleria] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [confirmarBaja, setConfirmarBaja] = useState(false);
  const [confirmarQuitarZona, setConfirmarQuitarZona] = useState(false);
  const [pendienteForzarUso, setPendienteForzarUso] = useState<{
    idImagen: string;
    idDetalle: string;
    idZona: number;
    nombreZona: string;
    mensaje: string;
  } | null>(null);

  useEffect(() => {
    guardarPasoBorrador(params.id, 'vista-previa');
    Promise.all([
      api<Pedido>(`cotizacion/pedidos/${params.id}`),
      api<Diseno[]>(`diseno/disenos?id_pedido=${params.id}`),
      api<ImagenGaleria[]>(`diseno/galeria?id_pedido=${params.id}`),
    ])
      .then(([p, d, g]) => {
        setPedido(p);
        setDisenos(d);
        setGaleria(g);
        const primero = p.detalles[0];
        setDetalleActivo(primero?.idDetalle ?? '');
        setZonaActiva(primero?.zonas[0]?.idZona ?? null);
        setConfig(
          Object.fromEntries(
            d.map((x) => [
              x.id_diseno,
              {
                x: x.coordenada_x ?? 50,
                y: x.coordenada_y ?? 40,
                ancho: x.ancho_impresion_cm,
                rotacion: x.rotacion_grados ?? 0,
              },
            ]),
          ),
        );
      })
      .catch((e) => setErrorCarga(mensajeError(e)));
  }, [params.id]);

  if (!pedido) return errorCarga ? <Alerta>{errorCarga}</Alerta> : <Cargando />;

  const detalleSeleccionado = pedido.detalles.find((d) => d.idDetalle === detalleActivo) ?? pedido.detalles[0];
  const zonasPedido = detalleSeleccionado?.zonas ?? [];
  const zonaSeleccionada = zonasPedido.find((z) => z.idZona === zonaActiva) ?? zonasPedido[0];
  const diseno =
    detalleSeleccionado && zonaSeleccionada
      ? disenos.find(
          (d) => d.id_detalle === detalleSeleccionado.idDetalle && d.id_zona === zonaSeleccionada.idZona,
        )
      : undefined;
  const actual = diseno ? config[diseno.id_diseno] : null;
  const vista = vistaDeZona(zonaSeleccionada?.nombreZona ?? 'Frente');
  const anchoMax = anchoMaximoZonaCm(vista);
  const anchoRecomendado = diseno ? Math.max(10, Math.min(diseno.ancho_max_cm, anchoMax)) : anchoMax;
  const editable = pedido.estado === 'Borrador' || pedido.estado === 'Por revisar';
  const pppActual = diseno && actual ? Math.round(diseno.ancho_px / (actual.ancho / 2.54)) : 0;

  const otrosCompatibles =
    diseno && zonaSeleccionada && origenGaleria[diseno.id_diseno]
      ? pedido.detalles.filter(
          (d) => d.idDetalle !== detalleSeleccionado.idDetalle && d.zonas.some((z) => z.idZona === zonaSeleccionada.idZona),
        )
      : [];

  function seleccionarDetalle(idDetalle: string) {
    setDetalleActivo(idDetalle);
    const det = pedido?.detalles.find((d) => d.idDetalle === idDetalle);
    if (!det) return;
    setZonaActiva((actualZona) =>
      actualZona && det.zonas.some((z) => z.idZona === actualZona) ? actualZona : det.zonas[0]?.idZona ?? null,
    );
  }

  function cambiar(parcial: Partial<Config>) {
    if (!diseno) return;
    setConfig((c) => ({ ...c, [diseno.id_diseno]: { ...c[diseno.id_diseno], ...parcial } }));
  }

  async function aplicarImagen(
    idImagen: string,
    idDetalle: string,
    idZona: number,
    nombreZona: string,
    forzar = false,
  ) {
    setOcupado(`usar-${idImagen}`);
    try {
      const d = await api<Diseno>(`diseno/galeria/${idImagen}/usar`, {
        method: 'POST',
        json: {
          id_detalle: idDetalle,
          id_zona: idZona,
          ancho_impresion_cm: 10,
          forzar,
        },
      });
      setDisenos((prev) => [...prev.filter((x) => !(x.id_detalle === d.id_detalle && x.id_zona === d.id_zona)), d]);
      setConfig((prev) => ({
        ...prev,
        [d.id_diseno]: {
          x: d.coordenada_x ?? 50,
          y: d.coordenada_y ?? 40,
          ancho: d.ancho_impresion_cm,
          rotacion: d.rotacion_grados ?? 0,
        },
      }));
      setOrigenGaleria((prev) => ({ ...prev, [d.id_diseno]: idImagen }));
      setPendienteForzarUso(null);
      if (d.advertencia) {
        notificar(`${nombreZona}: ${d.advertencia}`, 'aviso');
      } else {
        notificar(`Diseño cargado en «${nombreZona}».`, 'exito');
      }
    } catch (e) {
      if (e instanceof ApiError && e.status === 422 && !forzar) {
        setPendienteForzarUso({ idImagen, idDetalle, idZona, nombreZona, mensaje: mensajeError(e) });
        return;
      }
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(null);
    }
  }

  async function guardar(forzar = false) {
    if (!diseno || !actual) return;
    if (pppActual < 150 && !forzar) {
      setConfirmarBaja(true);
      return;
    }
    setOcupado('guardar');
    try {
      const d = await api<Diseno>(`diseno/disenos/${diseno.id_diseno}/configuracion`, {
        method: 'PATCH',
        json: {
          coordenada_x: actual.x,
          coordenada_y: actual.y,
          ancho_impresion_cm: actual.ancho,
          rotacion_grados: actual.rotacion,
          forzar,
        },
      });
      setDisenos((ds) => ds.map((x) => (x.id_diseno === d.id_diseno ? d : x)));
      setConfirmarBaja(false);
      const msg = d.advertencia ?? 'Configuración guardada.';
      notificar(msg, d.advertencia ? 'aviso' : 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(null);
    }
  }

  async function copiarADemasCamisetas() {
    if (!diseno || !actual || !zonaSeleccionada) return;
    const idImagen = origenGaleria[diseno.id_diseno];
    if (!idImagen || otrosCompatibles.length === 0) return;
    setOcupado('copiar-todas');
    try {
      const forzar = pppActual < 150;
      const creados: Diseno[] = [];
      for (const det of otrosCompatibles) {
        const aplicado = await api<Diseno>(`diseno/galeria/${idImagen}/usar`, {
          method: 'POST',
          json: {
            id_detalle: det.idDetalle,
            id_zona: zonaSeleccionada.idZona,
            ancho_impresion_cm: actual.ancho,
            forzar,
          },
        });
        const ajustado = await api<Diseno>(`diseno/disenos/${aplicado.id_diseno}/configuracion`, {
          method: 'PATCH',
          json: {
            coordenada_x: actual.x,
            coordenada_y: actual.y,
            ancho_impresion_cm: actual.ancho,
            rotacion_grados: actual.rotacion,
            forzar,
          },
        });
        creados.push(ajustado);
      }
      setDisenos((prev) => {
        const clavesNuevas = new Set(creados.map((c) => `${c.id_detalle}:${c.id_zona}`));
        return [...prev.filter((x) => !clavesNuevas.has(`${x.id_detalle}:${x.id_zona}`)), ...creados];
      });
      setConfig((prev) => ({
        ...prev,
        ...Object.fromEntries(
          creados.map((c) => [
            c.id_diseno,
            {
              x: c.coordenada_x ?? 50,
              y: c.coordenada_y ?? 40,
              ancho: c.ancho_impresion_cm,
              rotacion: c.rotacion_grados ?? 0,
            },
          ]),
        ),
      }));
      setOrigenGaleria((prev) => ({
        ...prev,
        ...Object.fromEntries(creados.map((c) => [c.id_diseno, idImagen])),
      }));
      notificar(`Diseño copiado a ${creados.length} camiseta(s) más en «${zonaSeleccionada.nombreZona}».`, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(null);
    }
  }

  async function quitarDeZona() {
    if (!diseno || !zonaSeleccionada) return;
    setOcupado('quitar-zona');
    try {
      await api(`diseno/disenos/${diseno.id_diseno}`, { method: 'DELETE' });
      setDisenos((prev) => prev.filter((x) => x.id_diseno !== diseno.id_diseno));
      setConfirmarQuitarZona(false);
      notificar(`Diseño quitado de «${zonaSeleccionada.nombreZona}».`, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(null);
    }
  }

  return (
    <>
      <PasosPedido pasoActual={3} idPedido={pedido.idPedido} />
      <Titulo
        titulo="Vista previa 2D"
        subtitulo={`Pedido #${codigo(pedido.idPedido)} · configura cada camiseta con tus imágenes guardadas`}
      >
        <Link href={`/cliente/pedidos/${pedido.idPedido}/cotizacion`} className="btn-primario">
          Ir a cotización
        </Link>
      </Titulo>

      {pedido.detalles.length > 1 && (
        <section className="tarjeta mb-6 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Camisetas del pedido ({pedido.detalles.length})</h2>
            <p className="text-xs text-cafe-medio">Elige cada camiseta para configurar sus diseños y ubicación.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {pedido.detalles.map((det) => {
              const asignadas = det.zonas.filter((z) =>
                disenos.some((d) => d.id_detalle === det.idDetalle && d.id_zona === z.idZona),
              ).length;
              const completa = asignadas === det.zonas.length;
              const seleccionada = det.idDetalle === detalleSeleccionado.idDetalle;
              return (
                <button
                  key={det.idDetalle}
                  type="button"
                  onClick={() => seleccionarDetalle(det.idDetalle)}
                  className={`flex items-center gap-2 rounded-xl border-2 px-3 py-2 text-xs font-semibold transition ${
                    seleccionada
                      ? 'border-cafe bg-arena-clara text-cafe shadow-sm'
                      : 'border-piedra/60 bg-white text-cafe hover:border-cafe-medio'
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border border-piedra"
                    style={{ background: hexDeColor(det.color) }}
                    aria-hidden
                  />
                  <span>
                    {det.nombrePrenda} · {det.color} · {det.talla} (×{det.cantidad})
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      completa ? 'bg-emerald-100 text-emerald-900' : 'bg-crema text-cafe-medio'
                    }`}
                  >
                    {completa ? '✓' : `${asignadas}/${det.zonas.length}`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="tarjeta space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Zonas de la camiseta">
              {zonasPedido.map((z) => {
                const tiene = disenos.some(
                  (d) => d.id_detalle === detalleSeleccionado.idDetalle && d.id_zona === z.idZona,
                );
                const activa = zonaSeleccionada?.idZona === z.idZona;
                return (
                  <button
                    key={z.idZona}
                    type="button"
                    role="tab"
                    aria-selected={activa}
                    onClick={() => setZonaActiva(z.idZona)}
                    className={`btn ${
                      activa ? 'bg-cafe text-crema' : 'border border-piedra bg-white hover:bg-crema'
                    }`}
                  >
                    {z.nombreZona} {tiene ? '✓' : ''}
                  </button>
                );
              })}
            </div>
            {editable && diseno && actual && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => cambiar({ x: 50 })}
                  className="rounded-lg border border-piedra/80 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-crema"
                >
                  Centrar horizontal
                </button>
                <button
                  type="button"
                  onClick={() => cambiar({ y: 50 })}
                  className="rounded-lg border border-piedra/80 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-crema"
                >
                  Centrar vertical
                </button>
                <button
                  type="button"
                  onClick={() => cambiar({ x: 50, y: 40, ancho: 10, rotacion: 0 })}
                  className="rounded-lg border border-piedra/80 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-crema"
                >
                  Restablecer
                </button>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-piedra/40 bg-crema/40 bg-[radial-gradient(#C9B5AC_1px,transparent_1px)] p-4 [background-size:16px_16px]">
            <Camiseta
              vista={vista}
              color={hexDeColor(detalleSeleccionado.color)}
              editable={editable}
              anchoMaxCm={anchoMax}
              diseno={
                diseno && actual
                  ? {
                      src: urlBff(diseno.url),
                      anchoCm: Math.min(actual.ancho, anchoMax),
                      proporcion: diseno.alto_px / diseno.ancho_px,
                      x: actual.x,
                      y: actual.y,
                      rotacion: actual.rotacion,
                    }
                  : null
              }
              onMover={(x, y) => cambiar({ x, y })}
              onEscalar={(ancho) => cambiar({ ancho })}
              className="mx-auto w-full max-w-md"
            />
          </div>
        </div>

        <aside className="space-y-4 lg:self-start">
          <section className="tarjeta space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2>Imágenes guardadas</h2>
              {zonaSeleccionada && (
                <span className="rounded-full bg-crema px-2.5 py-0.5 text-xs font-semibold text-cafe">
                  {detalleSeleccionado.color} · {detalleSeleccionado.talla} · {zonaSeleccionada.nombreZona}
                </span>
              )}
            </div>
            <p className="text-xs text-cafe-medio">
              Haz clic en una imagen para cargarla en «{zonaSeleccionada?.nombreZona ?? 'la zona'}» de esta camiseta.
            </p>

            {galeria.length === 0 ? (
              <div className="rounded-xl border border-dashed border-piedra/70 bg-crema/30 p-4 text-center text-sm text-cafe-medio">
                No tienes imágenes guardadas.{' '}
                <Link href={`/cliente/pedidos/${pedido.idPedido}/diseno`} className="font-semibold text-cafe underline">
                  Crea o sube una
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {galeria.map((img) => (
                  <button
                    key={img.id_imagen}
                    type="button"
                    disabled={!editable || !zonaSeleccionada || ocupado !== null}
                    onClick={() => {
                      if (!zonaSeleccionada) return;
                      void aplicarImagen(
                        img.id_imagen,
                        detalleSeleccionado.idDetalle,
                        zonaSeleccionada.idZona,
                        zonaSeleccionada.nombreZona,
                        false,
                      );
                    }}
                    className="group rounded-xl border border-piedra/70 bg-white p-2 text-left transition hover:border-cafe hover:shadow-sm disabled:opacity-60"
                  >
                    <div className="overflow-hidden rounded-lg border border-piedra/30 fondo-cuadricula">
                      <img
                        src={urlBff(img.url)}
                        alt={img.etiqueta}
                        className="aspect-square w-full object-contain p-1.5 transition group-hover:scale-105"
                      />
                    </div>
                    <p className="mt-1.5 truncate text-xs font-semibold text-cafe" title={img.etiqueta}>
                      {ocupado === `usar-${img.id_imagen}` ? 'Cargando…' : img.etiqueta}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>

          {diseno && actual && (
            <section className="tarjeta space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2>Ajustes</h2>
                {editable && (
                  <button
                    type="button"
                    disabled={ocupado !== null}
                    onClick={() => setConfirmarQuitarZona(true)}
                    className="text-xs font-semibold text-red-700 underline"
                  >
                    Quitar de esta zona
                  </button>
                )}
              </div>

              <div>
                <label htmlFor="tam" className="etiqueta">
                  Ancho de impresión: {actual.ancho} cm
                </label>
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
                  Recomendado hasta {anchoRecomendado.toFixed(1)} cm para buena nitidez (máximo de zona: {anchoMax} cm). El tamaño no cambia el precio.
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
                  {pppActual >= 300 ? 'Alta nitidez' : pppActual >= 150 ? 'Nitidez aceptable' : 'Baja nitidez'}
                </span>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="rotacion" className="etiqueta">
                    Rotación: {actual.rotacion}°
                  </label>
                  <div className="flex gap-1">
                    {[-90, 0, 90].map((ang) => (
                      <button
                        key={ang}
                        type="button"
                        disabled={!editable}
                        onClick={() => cambiar({ rotacion: ang })}
                        className="rounded-md border border-piedra/80 bg-white px-2 py-0.5 text-[11px] font-semibold hover:bg-crema"
                      >
                        {ang > 0 ? `+${ang}°` : `${ang}°`}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="rotacion"
                  type="range"
                  min={-180}
                  max={180}
                  step={1}
                  disabled={!editable}
                  value={actual.rotacion}
                  onChange={(e) => cambiar({ rotacion: Number(e.target.value) })}
                  className="w-full accent-cafe"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm">
                <label>
                  <span className="etiqueta">Posición horizontal</span>
                  <input
                    type="number"
                    className="campo"
                    min={0}
                    max={100}
                    value={actual.x}
                    disabled={!editable}
                    onChange={(e) => cambiar({ x: Number(e.target.value) })}
                  />
                </label>
                <label>
                  <span className="etiqueta">Posición vertical</span>
                  <input
                    type="number"
                    className="campo"
                    min={0}
                    max={100}
                    value={actual.y}
                    disabled={!editable}
                    onChange={(e) => cambiar({ y: Number(e.target.value) })}
                  />
                </label>
              </div>

              <button type="button"
                className="btn-primario w-full"
                onClick={() => void guardar(false)}
                disabled={!editable || ocupado !== null}
              >
                {ocupado === 'guardar' ? 'Guardando…' : 'Guardar configuración'}
              </button>

              {editable && otrosCompatibles.length > 0 && (
                <button
                  type="button"
                  className="btn-secundario w-full text-xs"
                  disabled={ocupado !== null}
                  onClick={() => void copiarADemasCamisetas()}
                >
                  {ocupado === 'copiar-todas'
                    ? 'Copiando…'
                    : `Aplicar también a las demás (${otrosCompatibles.length})`}
                </button>
              )}
            </section>
          )}
        </aside>
      </div>

      <Confirmacion
        abierto={confirmarBaja}
        titulo="¿Guardar con baja nitidez?"
        mensaje={`A ${actual?.ancho ?? 10} cm esta imagen podría verse borrosa o pixelada al estampar (recomendado hasta ${anchoRecomendado.toFixed(1)} cm). ¿Deseas guardarla así de todas formas?`}
        textoConfirmar="Sí, guardar así"
        ocupado={ocupado === 'guardar'}
        onCancelar={() => setConfirmarBaja(false)}
        onConfirmar={() => void guardar(true)}
      />

      <Confirmacion
        abierto={Boolean(pendienteForzarUso)}
        titulo="¿Usar imagen con baja nitidez?"
        mensaje={
          pendienteForzarUso
            ? `${pendienteForzarUso.mensaje} Si continúas, la aplicaremos en «${pendienteForzarUso.nombreZona}» bajo tu confirmación.`
            : ''
        }
        textoConfirmar="Sí, usar de todas formas"
        ocupado={ocupado !== null}
        onCancelar={() => setPendienteForzarUso(null)}
        onConfirmar={() => {
          if (!pendienteForzarUso) return;
          void aplicarImagen(
            pendienteForzarUso.idImagen,
            pendienteForzarUso.idDetalle,
            pendienteForzarUso.idZona,
            pendienteForzarUso.nombreZona,
            true,
          );
        }}
      />

      <Confirmacion
        abierto={confirmarQuitarZona}
        titulo="Quitar diseño de la zona"
        mensaje={`¿Deseas quitar el diseño asignado a «${zonaSeleccionada?.nombreZona ?? ''}» en esta camiseta?`}
        textoConfirmar="Sí, quitar"
        peligroso
        ocupado={ocupado === 'quitar-zona'}
        onCancelar={() => setConfirmarQuitarZona(false)}
        onConfirmar={() => void quitarDeZona()}
      />
    </>
  );
}
