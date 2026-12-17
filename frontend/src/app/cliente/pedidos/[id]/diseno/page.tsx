'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Confirmacion } from '@/components/Confirmacion';
import { PasosPedido } from '@/components/PasosPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo } from '@/components/ui';
import { api, ApiError, codigo, mensajeError, urlBff } from '@/lib/api';
import type { Cupo, Diseno, Generacion, Pedido } from '@/lib/tipos';

type Pestana = 'subir' | 'ia';

export default function CreaTuDiseno({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [disenos, setDisenos] = useState<Diseno[]>([]);
  const [cupo, setCupo] = useState<Cupo | null>(null);
  const [zona, setZona] = useState<number | null>(null);
  const [pestana, setPestana] = useState<Pestana>('subir');
  const [ancho, setAncho] = useState(10);
  const [prompt, setPrompt] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);

  const recargar = useCallback(async () => {
    const [p, d, c] = await Promise.all([
      api<Pedido>(`cotizacion/pedidos/${params.id}`),
      api<Diseno[]>(`diseno/disenos?id_pedido=${params.id}`),
      api<Cupo>(`diseno/ia/pedidos/${params.id}/cupo`),
    ]);
    setPedido(p);
    setDisenos(d);
    setCupo(c);
    setZona((z) => z ?? p.detalles[0]?.zonas[0]?.idZona ?? null);
  }, [params.id]);

  useEffect(() => {
    recargar().catch((e) => setError(mensajeError(e)));
  }, [recargar]);

  if (!pedido) return error ? <Alerta>{error}</Alerta> : <Cargando />;

  const detalle = pedido.detalles[0];
  const editable = pedido.estado === 'Borrador' || pedido.estado === 'Por revisar';
  const disenoZona = disenos.find((d) => d.id_zona === zona);
  const nombreZona = detalle.zonas.find((z) => z.idZona === zona)?.nombreZona ?? '';

  async function ejecutar<T>(etiqueta: string, fn: () => Promise<T>, exito?: string) {
    setOcupado(etiqueta);
    setError(null);
    setAviso(null);
    try {
      await fn();
      if (exito) {
        setAviso(exito);
        notificar(exito, 'exito');
      }
    } catch (e) {
      const msg = mensajeError(e);
      setError(msg);
      notificar(msg, 'error');
      if (e instanceof ApiError && e.status === 503) setPestana('subir');
    } finally {
      setOcupado(null);
    }
  }

  function subir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const archivo = datos.get('archivo') as File | null;
    if (!archivo || archivo.size === 0) return setError('Elige un archivo PNG o JPG');
    if (archivo.size > 10 * 1024 * 1024) return setError('El archivo supera los 10 MB');
    datos.set('id_pedido', pedido!.idPedido);
    datos.set('id_detalle', detalle.idDetalle);
    datos.set('id_zona', String(zona));
    datos.set('ancho_impresion_cm', String(ancho));
    const form = e.currentTarget;
    void ejecutar('subir', async () => {
      const d = await api<Diseno>('diseno/disenos', { method: 'POST', body: datos });
      setDisenos((prev) => [...prev.filter((x) => x.id_zona !== d.id_zona), d]);
      form.reset();
      setAviso(d.advertencia ?? `Diseño cargado: ${d.resolucion_dpi} ppp a ${d.ancho_impresion_cm} cm.`);
    });
  }

  const generar = (e: FormEvent) => {
    e.preventDefault();
    void ejecutar('ia', async () => {
      const g = await api<Generacion>('diseno/ia/generaciones', {
        method: 'POST',
        json: { id_pedido: pedido.idPedido, prompt },
      });
      setCupo((prev) =>
        prev
          ? {
              ...prev,
              usados: prev.usados + 1,
              restantes: Math.max(prev.restantes - 1, 0),
              generaciones: [g, ...prev.generaciones],
            }
          : prev,
      );
      setAviso('Diseño generado. Elige «Usar este diseño» para colocarlo en la prenda.');
    });
  };

  return (
    <>
      <PasosPedido pasoActual={2} idPedido={pedido.idPedido} />
      <Titulo titulo="Crea tu diseño" subtitulo={`Pedido #${codigo(pedido.idPedido)} · ${detalle.nombrePrenda} ${detalle.color}`}>
        <Link href={`/cliente/pedidos/${pedido.idPedido}/vista-previa`} className="btn-primario">
          Ir a la vista previa
        </Link>
      </Titulo>

      {!editable && <Alerta tipo="aviso">El pedido está «{pedido.estado}»: el diseño ya no puede modificarse.</Alerta>}

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Zona">
        {detalle.zonas.map((z) => {
          const tiene = disenos.some((d) => d.id_zona === z.idZona);
          return (
            <button
              key={z.idZona}
              role="tab"
              aria-selected={zona === z.idZona}
              onClick={() => setZona(z.idZona)}
              className={`btn ${zona === z.idZona ? 'bg-cafe text-crema' : 'border border-piedra bg-white'}`}
            >
              {z.nombreZona} {tiene ? '✓' : ''}
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="tarjeta space-y-4">
          <div className="flex rounded-xl bg-crema p-1" role="tablist" aria-label="Origen del diseño">
            {(['subir', 'ia'] as const).map((p) => (
              <button
                key={p}
                role="tab"
                aria-selected={pestana === p}
                onClick={() => setPestana(p)}
                className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold ${pestana === p ? 'bg-white shadow' : 'text-cafe-medio'}`}
              >
                {p === 'subir' ? 'Subir imagen' : 'Generar con IA'}
              </button>
            ))}
          </div>

          {error && <Alerta>{error}</Alerta>}
          {aviso && <Alerta tipo={aviso.includes('inferior a 300') ? 'aviso' : 'exito'}>{aviso}</Alerta>}

          {pestana === 'subir' ? (
            <form onSubmit={subir} className="space-y-4">
              <div>
                <label htmlFor="archivo" className="etiqueta">Imagen para «{nombreZona}»</label>
                <input id="archivo" name="archivo" type="file" accept="image/png,image/jpeg" disabled={!editable} className="campo file:mr-3 file:rounded-lg file:border-0 file:bg-arena file:px-3 file:py-1.5 file:font-semibold" />
                <p className="mt-1 text-xs text-cafe-medio">Formatos PNG o JPG hasta 10 MB.</p>
              </div>
              <div>
                <label htmlFor="ancho" className="etiqueta">Ancho de impresión: {ancho} cm</label>
                <input id="ancho" type="range" min={10} max={30} step={0.5} value={ancho} onChange={(e) => setAncho(Number(e.target.value))} className="w-full accent-cafe" />
                <p className="mt-1 text-xs text-cafe-medio">
                  Para imprimir a {ancho} cm se necesitan al menos {Math.ceil((ancho / 2.54) * 150)} px de ancho (150 ppp); lo ideal son{' '}
                  {Math.ceil((ancho / 2.54) * 300)} px (300 ppp).
                </p>
              </div>
              <button className="btn-primario w-full" disabled={!editable || ocupado !== null}>
                {ocupado === 'subir' ? 'Validando…' : 'Subir diseño'}
              </button>
            </form>
          ) : (
            <form onSubmit={generar} className="space-y-4">
              <p className="rounded-xl bg-arena-clara px-4 py-3 text-sm font-semibold" aria-live="polite">
                Te quedan {cupo?.restantes ?? '…'} de {cupo?.limite ?? 5} generaciones para este pedido
              </p>
              <div>
                <label htmlFor="prompt" className="etiqueta">Describe tu diseño</label>
                <textarea
                  id="prompt"
                  rows={3}
                  maxLength={500}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Ej.: un colibrí geométrico en tonos café y dorado, estilo minimalista"
                  className="campo"
                />
              </div>
              <button className="btn-primario w-full" disabled={!editable || ocupado !== null || prompt.trim().length < 3 || cupo?.restantes === 0}>
                {ocupado === 'ia' ? 'Generando (hasta 30 s)…' : 'Generar con IA'}
              </button>
              {cupo && cupo.generaciones.length > 0 && (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {cupo.generaciones.map((g) => (
                    <li key={g.id_generacion} className="rounded-xl border border-piedra/60 p-2 text-xs">
                      {g.url_resultado ? (
                        <img src={urlBff(g.url_resultado)} alt={g.prompt_texto} className="aspect-square w-full rounded-lg bg-crema object-contain" />
                      ) : (
                        <div className="grid aspect-square place-items-center rounded-lg bg-crema text-cafe-medio">{g.estado_api === 'FALLIDA' ? 'Falló' : 'Pendiente'}</div>
                      )}
                      <p className="mt-1 line-clamp-2" title={g.prompt_texto}>{g.prompt_texto}</p>
                      {g.url_resultado && editable && (
                        <button
                          type="button"
                          className="mt-1 font-semibold underline"
                          disabled={ocupado !== null}
                          onClick={() =>
                            ejecutar(
                              'usar',
                              async () => {
                                const d = await api<Diseno>(`diseno/ia/generaciones/${g.id_generacion}/usar`, {
                                  method: 'POST',
                                  json: { id_detalle: detalle.idDetalle, id_zona: zona, ancho_impresion_cm: 10 },
                                });
                                setDisenos((prev) => [...prev.filter((x) => x.id_zona !== d.id_zona), d]);
                              },
                              `Diseño colocado en «${nombreZona}».`,
                            )
                          }
                        >
                          Usar en {nombreZona}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </form>
          )}
        </section>

        <aside className="tarjeta space-y-3 lg:self-start">
          <h2>Diseño de «{nombreZona}»</h2>
          {disenoZona ? (
            <>
              <img src={urlBff(disenoZona.url)} alt={`Diseño ${nombreZona}`} className="aspect-square w-full rounded-xl fondo-cuadricula object-contain" />
              <p className="text-sm">
                {disenoZona.ancho_px}×{disenoZona.alto_px} px · {disenoZona.resolucion_dpi} ppp a {disenoZona.ancho_impresion_cm} cm
              </p>
              <p className={`text-sm font-semibold ${disenoZona.calidad === 'OPTIMA' ? 'text-emerald-800' : 'text-amber-800'}`}>
                {disenoZona.calidad === 'OPTIMA' ? 'Calidad óptima' : 'Calidad aceptable (bajo 300 ppp)'}
              </p>
              {editable && (
                <div className="flex flex-wrap gap-2">
                  <button
                    className="btn-secundario"
                    disabled={ocupado !== null || disenoZona.fondo_removido}
                    onClick={() =>
                      ejecutar(
                        'fondo',
                        async () => {
                          const d = await api<Diseno>(`diseno/disenos/${disenoZona.id_diseno}/quitar-fondo`, {
                            method: 'POST',
                          });
                          setDisenos((prev) => prev.map((x) => (x.id_diseno === d.id_diseno ? d : x)));
                        },
                        'Fondo eliminado.',
                      )
                    }
                  >
                    {disenoZona.fondo_removido ? 'Fondo quitado' : ocupado === 'fondo' ? 'Procesando…' : 'Quitar fondo'}
                  </button>
                  <button
                    className="btn-peligro"
                    disabled={ocupado !== null}
                    onClick={() => setConfirmarEliminar(true)}
                  >
                    Eliminar
                  </button>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-cafe-medio">Todavía no hay diseño para esta zona.</p>
          )}
        </aside>
      </div>
      <Confirmacion
        abierto={confirmarEliminar && Boolean(disenoZona)}
        titulo="Eliminar diseño"
        mensaje={`Se quitará el diseño asignado a «${nombreZona}» de este pedido.`}
        textoConfirmar="Sí, eliminar"
        peligroso
        ocupado={ocupado === 'borrar'}
        onCancelar={() => setConfirmarEliminar(false)}
        onConfirmar={() => {
          if (!disenoZona) return;
          void ejecutar(
            'borrar',
            async () => {
              await api(`diseno/disenos/${disenoZona.id_diseno}`, { method: 'DELETE' });
              setDisenos((prev) => prev.filter((x) => x.id_diseno !== disenoZona.id_diseno));
              setConfirmarEliminar(false);
            },
            'Diseño eliminado.',
          );
        }}
      />
    </>
  );
}
