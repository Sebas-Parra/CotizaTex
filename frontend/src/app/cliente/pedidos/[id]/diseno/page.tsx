'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Confirmacion } from '@/components/Confirmacion';
import { PasosPedido } from '@/components/PasosPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo } from '@/components/ui';
import { api, ApiError, codigo, mensajeError, urlBff } from '@/lib/api';
import { guardarPasoBorrador } from '@/lib/borrador-paso';
import type { Cupo, ImagenGaleria, Pedido } from '@/lib/tipos';

type Pestana = 'subir' | 'ia';

export default function CreaTuDiseno({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [galeria, setGaleria] = useState<ImagenGaleria[]>([]);
  const [cupo, setCupo] = useState<Cupo | null>(null);
  const [pestana, setPestana] = useState<Pestana>('subir');
  const [prompt, setPrompt] = useState('');
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [vistaPreviaArchivo, setVistaPreviaArchivo] = useState<string | null>(null);
  const [imagenAEliminar, setImagenAEliminar] = useState<ImagenGaleria | null>(null);

  useEffect(() => {
    return () => {
      if (vistaPreviaArchivo) URL.revokeObjectURL(vistaPreviaArchivo);
    };
  }, [vistaPreviaArchivo]);

  const recargar = useCallback(async () => {
    const [p, c, g] = await Promise.all([
      api<Pedido>(`cotizacion/pedidos/${params.id}`),
      api<Cupo>(`diseno/ia/pedidos/${params.id}/cupo`),
      api<ImagenGaleria[]>(`diseno/galeria?id_pedido=${params.id}`),
    ]);
    setPedido(p);
    setCupo(c);
    setGaleria(g);
  }, [params.id]);

  useEffect(() => {
    guardarPasoBorrador(params.id, 'diseno');
    recargar().catch((e) => setErrorCarga(mensajeError(e)));
  }, [params.id, recargar]);

  if (!pedido) return errorCarga ? <Alerta>{errorCarga}</Alerta> : <Cargando />;

  const detalle = pedido.detalles[0];
  const editable = pedido.estado === 'Borrador' || pedido.estado === 'Por revisar';
  const limiteGaleria = 10;
  const galeriaLlena = galeria.length >= limiteGaleria;

  async function ejecutar<T>(etiqueta: string, fn: () => Promise<T>, exito?: string) {
    setOcupado(etiqueta);
    try {
      await fn();
      if (exito) notificar(exito, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
      if (e instanceof ApiError && e.status === 503) setPestana('subir');
    } finally {
      setOcupado(null);
    }
  }

  function subirAGaleria(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = new FormData(form);
    const archivo = datos.get('archivo') as File | null;
    if (!archivo || archivo.size === 0) {
      notificar('Elige un archivo PNG o JPG.', 'error');
      return;
    }
    if (archivo.size > 10 * 1024 * 1024) {
      notificar('El archivo supera los 10 MB.', 'error');
      return;
    }
    datos.set('id_pedido', pedido!.idPedido);
    void ejecutar(
      'subir',
      async () => {
        const img = await api<ImagenGaleria>('diseno/galeria', { method: 'POST', body: datos });
        setGaleria((prev) => [img, ...prev]);
        form.reset();
        setVistaPreviaArchivo(null);
      },
      'Imagen guardada en tu galería.',
    );
  }

  const generarConIA = (e: FormEvent) => {
    e.preventDefault();
    void ejecutar(
      'ia',
      async () => {
        const g = await api('diseno/ia/generaciones', {
          method: 'POST',
          json: { id_pedido: pedido.idPedido, prompt },
        });
        setCupo((prev) =>
          prev
            ? {
                ...prev,
                usados: prev.usados + 1,
                restantes: Math.max(prev.restantes - 1, 0),
                generaciones: [g as Cupo['generaciones'][number], ...prev.generaciones],
              }
            : prev,
        );
        const listaActualizada = await api<ImagenGaleria[]>(`diseno/galeria?id_pedido=${pedido.idPedido}`);
        setGaleria(listaActualizada);
        setPrompt('');
      },
      'Diseño generado y guardado en tu galería.',
    );
  };

  return (
    <div className="space-y-6">
      <PasosPedido pasoActual={2} idPedido={pedido.idPedido} />
      <Titulo
        titulo="Crea tu diseño"
        subtitulo={`Pedido #${codigo(pedido.idPedido)} · ${detalle.nombrePrenda} ${detalle.color}`}
      >
        <Link href={`/cliente/pedidos/${pedido.idPedido}/vista-previa`} className="btn-primario">
          Ir a la vista previa
        </Link>
      </Titulo>

      <section className="tarjeta space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2>Crea o sube tu imagen</h2>
            <p className="text-xs text-cafe-medio">
              Guarda tus diseños aquí y luego colócalos en la zona que elijas dentro de la vista previa 2D.
            </p>
          </div>
          <span className="rounded-full bg-crema px-3 py-1 text-xs font-semibold text-cafe">
            {galeria.length} de {limiteGaleria} guardadas
          </span>
        </div>

        <div className="flex rounded-xl bg-crema p-1" role="tablist" aria-label="Origen del diseño">
          {(['subir', 'ia'] as const).map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={pestana === p}
              onClick={() => setPestana(p)}
              className={`flex-1 rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                pestana === p ? 'bg-white text-cafe shadow' : 'text-cafe-medio hover:text-cafe'
              }`}
            >
              {p === 'subir' ? 'Subir imagen' : 'Generar con IA'}
            </button>
          ))}
        </div>

        {pestana === 'subir' ? (
          <form onSubmit={subirAGaleria} className="space-y-4">
            <div>
              <label htmlFor="archivo" className="etiqueta">
                Archivo PNG o JPG
              </label>
              <input
                id="archivo"
                name="archivo"
                type="file"
                accept="image/png,image/jpeg"
                disabled={!editable || galeriaLlena}
                onChange={(e) => {
                  const archivo = e.target.files?.[0];
                  setVistaPreviaArchivo(archivo ? URL.createObjectURL(archivo) : null);
                }}
                className="campo file:mr-3 file:rounded-lg file:border-0 file:bg-arena file:px-3 file:py-1.5 file:font-semibold"
              />
              <p className="mt-1 text-xs text-cafe-medio">Formatos PNG o JPG hasta 10 MB.</p>
              {vistaPreviaArchivo && (
                <div className="mt-3 rounded-xl border border-piedra/60 bg-crema/50 p-3">
                  <p className="mb-2 text-xs font-semibold text-cafe-medio">Vista previa del archivo seleccionado</p>
                  <img
                    src={vistaPreviaArchivo}
                    alt="Vista previa de la imagen seleccionada"
                    className="mx-auto max-h-48 rounded-lg object-contain"
                  />
                </div>
              )}
            </div>
            <button className="btn-primario w-full" disabled={!editable || galeriaLlena || ocupado !== null}>
              {ocupado === 'subir' ? 'Guardando…' : galeriaLlena ? 'Galería llena (máx. 10)' : 'Guardar en galería'}
            </button>
          </form>
        ) : (
          <form onSubmit={generarConIA} className="space-y-4">
            <p className="rounded-xl bg-arena-clara px-4 py-3 text-sm font-semibold" aria-live="polite">
              Te quedan {cupo?.restantes ?? '…'} de {cupo?.limite ?? 5} generaciones para este pedido
            </p>
            <div>
              <label htmlFor="prompt" className="etiqueta">
                Describe tu diseño
              </label>
              <textarea
                id="prompt"
                rows={3}
                maxLength={500}
                value={prompt}
                disabled={!editable}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ej.: un colibrí geométrico en tonos café y dorado, estilo minimalista"
                className="campo"
              />
            </div>
            <button
              className="btn-primario w-full"
              disabled={
                !editable || galeriaLlena || ocupado !== null || prompt.trim().length < 3 || cupo?.restantes === 0
              }
            >
              {ocupado === 'ia'
                ? 'Generando…'
                : galeriaLlena
                  ? 'Galería llena (máx. 10)'
                  : 'Generar con IA'}
            </button>
          </form>
        )}
      </section>

      <section className="tarjeta space-y-4">
        <div>
          <h2>Imágenes guardadas ({galeria.length} / {limiteGaleria})</h2>
          <p className="text-xs text-cafe-medio">
            Puedes quitar el fondo o eliminar las que no necesites. Para ubicarlas en la camiseta, continúa a la vista previa 2D.
          </p>
        </div>

        {galeria.length === 0 ? (
          <p className="rounded-xl border border-dashed border-piedra/70 bg-crema/30 px-4 py-8 text-center text-sm text-cafe-medio">
            Todavía no tienes imágenes guardadas en este pedido. Sube una imagen o créala con IA arriba.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {galeria.map((img) => (
              <article
                key={img.id_imagen}
                className="relative flex flex-col justify-between gap-3 rounded-2xl border border-piedra/70 bg-white p-3.5 shadow-sm"
              >
                {editable && (
                  <button
                    type="button"
                    aria-label={`Eliminar imagen ${img.etiqueta}`}
                    disabled={ocupado !== null}
                    onClick={() => setImagenAEliminar(img)}
                    className="absolute right-2.5 top-2.5 z-10 grid h-7 w-7 place-items-center rounded-full border border-piedra/80 bg-white/95 text-sm font-bold text-cafe shadow-sm transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                  >
                    ×
                  </button>
                )}

                <div className="space-y-2">
                  <div className="overflow-hidden rounded-xl border border-piedra/40 fondo-cuadricula">
                    <img
                      src={urlBff(img.url)}
                      alt={img.etiqueta}
                      className="aspect-square w-full object-contain p-2"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-cafe" title={img.etiqueta}>
                      {img.etiqueta}
                    </span>
                    <span className="shrink-0 rounded-full bg-crema px-2 py-0.5 font-semibold text-cafe-medio">
                      {img.origen === 'IA' ? 'IA' : 'Subida'}
                    </span>
                  </div>
                </div>

                {editable && (
                  <button
                    type="button"
                    className="btn-secundario w-full text-xs"
                    disabled={ocupado !== null || img.fondo_removido}
                    onClick={() =>
                      void ejecutar(
                        `fondo-${img.id_imagen}`,
                        async () => {
                          const actualizada = await api<ImagenGaleria>(`diseno/galeria/${img.id_imagen}/quitar-fondo`, {
                            method: 'POST',
                          });
                          setGaleria((prev) =>
                            prev.map((x) => (x.id_imagen === actualizada.id_imagen ? actualizada : x)),
                          );
                        },
                        'Fondo eliminado.',
                      )
                    }
                  >
                    {img.fondo_removido
                      ? 'Fondo quitado'
                      : ocupado === `fondo-${img.id_imagen}`
                        ? 'Procesando…'
                        : 'Quitar fondo'}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <Confirmacion
        abierto={Boolean(imagenAEliminar)}
        titulo="Eliminar imagen guardada"
        mensaje={`¿Seguro que deseas eliminar «${imagenAEliminar?.etiqueta ?? ''}» de tus imágenes guardadas?`}
        textoConfirmar="Sí, eliminar"
        peligroso
        ocupado={ocupado === 'eliminar-galeria'}
        onCancelar={() => setImagenAEliminar(null)}
        onConfirmar={() => {
          if (!imagenAEliminar) return;
          const objetivo = imagenAEliminar;
          void ejecutar(
            'eliminar-galeria',
            async () => {
              await api(`diseno/galeria/${objetivo.id_imagen}`, { method: 'DELETE' });
              setGaleria((prev) => prev.filter((x) => x.id_imagen !== objetivo.id_imagen));
              setImagenAEliminar(null);
            },
            'Imagen eliminada de tu galería.',
          );
        }}
      />
    </div>
  );
}
