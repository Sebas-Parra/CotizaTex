'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Camiseta } from '@/components/Camiseta';
import { PasosPedido } from '@/components/PasosPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Dato, Titulo } from '@/components/ui';
import { api, mensajeError, usd } from '@/lib/api';
import { apiConCache } from '@/lib/cache';
import { COLORES, hexDeColor, TALLAS } from '@/lib/prenda';
import type { Catalogo, Cotizacion, LineaPedido, Pedido } from '@/lib/tipos';

interface GrupoPedido {
  uid: string;
  idPrenda: number;
  color: string;
  cantidades: Record<string, number>;
  zonas: number[];
}

export default function ArmaTuPedido() {
  const router = useRouter();
  const { notificar } = useToast();
  const contadorUid = useRef(1);
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [grupos, setGrupos] = useState<GrupoPedido[]>([]);
  const [grupoActivoUid, setGrupoActivoUid] = useState<string>('');
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  const crearGrupo = (c: Catalogo, base?: Partial<GrupoPedido>): GrupoPedido => {
    const uid = `g-${contadorUid.current++}`;
    return {
      uid,
      idPrenda: base?.idPrenda ?? c.prendas[0]?.idPrenda ?? 1,
      color: base?.color ?? 'Blanco',
      cantidades: base?.cantidades ? { ...base.cantidades } : { M: 1 },
      zonas: base?.zonas ? [...base.zonas] : c.zonas.slice(0, 1).map((z) => z.idZona),
    };
  };

  useEffect(() => {
    apiConCache<Catalogo>('cotizacion/catalogo')
      .then((c) => {
        setCatalogo(c);
        const inicial: GrupoPedido = {
          uid: `g-${contadorUid.current++}`,
          idPrenda: c.prendas[0]?.idPrenda ?? 1,
          color: 'Blanco',
          cantidades: { M: 1 },
          zonas: c.zonas.slice(0, 1).map((z) => z.idZona),
        };
        setGrupos([inicial]);
        setGrupoActivoUid(inicial.uid);
      })
      .catch((e) => setErrorCarga(mensajeError(e)));
  }, []);

  const grupoActivo = grupos.find((g) => g.uid === grupoActivoUid) ?? grupos[0] ?? null;

  const lineas: LineaPedido[] = useMemo(
    () =>
      grupos.flatMap((g) =>
        TALLAS.filter((t) => (g.cantidades[t] ?? 0) >= 1 && g.zonas.length > 0).map((talla) => ({
          idPrenda: g.idPrenda,
          color: g.color,
          talla,
          cantidad: g.cantidades[talla],
          zonas: g.zonas,
        })),
      ),
    [grupos],
  );

  const todosGruposValidos =
    grupos.length > 0 &&
    grupos.every(
      (g) =>
        g.zonas.length > 0 &&
        Object.keys(g.cantidades).length > 0 &&
        Object.values(g.cantidades).every((n) => Number.isInteger(n) && n >= 1),
    );
  const listo = todosGruposValidos && lineas.length > 0 && lineas.length <= 50;

  useEffect(() => {
    if (!listo) {
      setCotizacion(null);
      return;
    }
    const controlador = new AbortController();
    const t = setTimeout(async () => {
      setCalculando(true);
      try {
        setCotizacion(
          await api<Cotizacion>('cotizacion/calcular', {
            method: 'POST',
            json: { detalles: lineas },
            signal: controlador.signal,
          }),
        );
      } catch (e) {
        if ((e as Error).name !== 'AbortError') notificar(mensajeError(e), 'error');
      } finally {
        setCalculando(false);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      controlador.abort();
    };
  }, [lineas, listo, notificar]);

  if (!catalogo || !grupoActivo) return errorCarga ? <Alerta>{errorCarga}</Alerta> : <Cargando />;

  const prendasMap = new Map(catalogo.prendas.map((p) => [p.idPrenda, p.nombrePrenda]));
  const zonasMap = new Map(catalogo.zonas.map((z) => [z.idZona, z.nombreZona]));

  function actualizarGrupoActivo(fn: (g: GrupoPedido) => GrupoPedido) {
    setGrupos((prev) => prev.map((g) => (g.uid === grupoActivo!.uid ? fn(g) : g)));
  }

  function agregarGrupo() {
    if (grupos.length >= 20) {
      notificar('Puedes combinar hasta 20 grupos de camisetas por pedido.', 'aviso');
      return;
    }
    const nuevo = crearGrupo(catalogo!);
    setGrupos((prev) => [...prev, nuevo]);
    setGrupoActivoUid(nuevo.uid);
  }

  function duplicarGrupoActivo() {
    if (grupos.length >= 20) {
      notificar('Puedes combinar hasta 20 grupos de camisetas por pedido.', 'aviso');
      return;
    }
    const copia = crearGrupo(catalogo!, grupoActivo!);
    setGrupos((prev) => [...prev, copia]);
    setGrupoActivoUid(copia.uid);
  }

  function quitarGrupo(uid: string) {
    if (grupos.length <= 1) return;
    const restantes = grupos.filter((g) => g.uid !== uid);
    setGrupos(restantes);
    if (grupoActivoUid === uid) setGrupoActivoUid(restantes[0].uid);
  }

  function alternarTalla(talla: string) {
    actualizarGrupoActivo((g) => {
      if (talla in g.cantidades) {
        const resto = { ...g.cantidades };
        delete resto[talla];
        return { ...g, cantidades: resto };
      }
      return { ...g, cantidades: { ...g.cantidades, [talla]: 1 } };
    });
  }

  function fijarCantidad(talla: string, valor: number) {
    const entero = Math.max(1, Math.floor(Number.isFinite(valor) ? valor : 1));
    actualizarGrupoActivo((g) => ({ ...g, cantidades: { ...g.cantidades, [talla]: entero } }));
  }

  async function crear() {
    if (!todosGruposValidos) {
      notificar('Cada camiseta del pedido debe tener al menos una talla y una zona de estampado.', 'error');
      return;
    }
    if (lineas.length > 50) {
      notificar('El pedido supera el máximo de 50 combinaciones por cotización.', 'error');
      return;
    }
    setCreando(true);
    try {
      const p = await api<Pedido>('cotizacion/pedidos', { method: 'POST', json: { detalles: lineas } });
      router.push(`/cliente/pedidos/${p.idPedido}/diseno`);
    } catch (e) {
      notificar(mensajeError(e), 'error');
      setCreando(false);
    }
  }

  const escala = catalogo.escalas.find((e) => e.porcentaje > 0);
  const cantidadTotal = lineas.reduce((a, l) => a + l.cantidad, 0);
  const tallasSeleccionadas = TALLAS.filter((t) => t in grupoActivo.cantidades);
  const indiceActivo = Math.max(0, grupos.findIndex((g) => g.uid === grupoActivo.uid)) + 1;
  const tallasActivoTexto = TALLAS.filter((t) => (grupoActivo.cantidades[t] ?? 0) >= 1)
    .map((t) => `${t}×${grupoActivo.cantidades[t]}`)
    .join(', ');
  const zonasActivoTexto = grupoActivo.zonas
    .map((idZ) => zonasMap.get(idZ) ?? '')
    .filter(Boolean)
    .join(', ');

  return (
    <>
      <PasosPedido pasoActual={1} />
      <Titulo
        titulo="Arma tu pedido"
        subtitulo="Configura cada camiseta con su prenda, color, tallas y zonas. Puedes combinar varios colores o modelos en el mismo pedido."
      />

      <section className="tarjeta mb-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2>Camisetas en tu pedido ({grupos.length})</h2>
            <p className="text-xs text-cafe-medio">
              Selecciona una para editarla o agrega otra si quieres otro color, prenda o zonas de estampado.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={duplicarGrupoActivo} className="btn-secundario text-xs">
              Duplicar actual
            </button>
            <button type="button" onClick={agregarGrupo} className="btn-primario text-xs">
              + Agregar otra camiseta
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {grupos.map((g, idx) => {
            const totalGrupo = Object.values(g.cantidades).reduce((a, b) => a + b, 0);
            const activo = g.uid === grupoActivo.uid;
            const incompleto = g.zonas.length === 0 || Object.keys(g.cantidades).length === 0;
            return (
              <div
                key={g.uid}
                className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs transition ${
                  activo
                    ? 'border-cafe bg-arena-clara font-bold text-cafe shadow-sm'
                    : 'border-piedra/60 bg-white text-cafe hover:border-cafe-medio'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setGrupoActivoUid(g.uid)}
                  className="flex items-center gap-2 text-left"
                >
                  <Camiseta vista="Frente" color={hexDeColor(g.color)} className="h-11 w-11 shrink-0" />
                  <span>
                    #{idx + 1} · {prendasMap.get(g.idPrenda) ?? 'Prenda'} · {g.color} ({totalGrupo}{' '}
                    {totalGrupo === 1 ? 'ud.' : 'uds.'})
                  </span>
                  {incompleto && <span className="text-red-700">· falta completar</span>}
                </button>
                {grupos.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Quitar camiseta ${idx + 1}`}
                    onClick={() => quitarGrupo(g.uid)}
                    className="ml-1 grid h-5 w-5 place-items-center rounded-full text-cafe-medio hover:bg-red-50 hover:text-red-700"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="tarjeta">
            <h2 className="mb-1">1. Prenda</h2>
            <p className="mb-3 text-xs text-cafe-medio">Ej.: elige «Camiseta cuello redondo» para eventos o «Deportiva» para equipos.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {catalogo.prendas.map((p) => (
                <button
                  key={p.idPrenda}
                  type="button"
                  onClick={() => actualizarGrupoActivo((g) => ({ ...g, idPrenda: p.idPrenda }))}
                  aria-pressed={grupoActivo.idPrenda === p.idPrenda}
                  className={`rounded-xl border-2 p-3 text-left transition-colors ${
                    grupoActivo.idPrenda === p.idPrenda
                      ? 'border-cafe bg-arena-clara'
                      : 'border-piedra/60 bg-white hover:border-cafe-medio'
                  }`}
                >
                  <span className="block font-semibold">{p.nombrePrenda}</span>
                  <span className="text-sm text-cafe-medio">desde {usd(p.precioBase)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="tarjeta">
            <h2 className="mb-1">2. Color</h2>
            <p className="mb-3 text-xs text-cafe-medio">Elige el color de este grupo de camisetas. Puedes agregar otro grupo para otro color.</p>
            <div className="flex flex-wrap gap-2">
              {COLORES.map((c) => (
                <button
                  key={c.nombre}
                  type="button"
                  onClick={() => actualizarGrupoActivo((g) => ({ ...g, color: c.nombre }))}
                  aria-pressed={grupoActivo.color === c.nombre}
                  className={`flex min-h-[44px] items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                    grupoActivo.color === c.nombre ? 'border-cafe ring-2 ring-cafe' : 'border-piedra'
                  }`}
                >
                  <span className="h-5 w-5 rounded-full border border-piedra" style={{ background: c.hex }} />
                  {c.nombre}
                </button>
              ))}
            </div>
          </section>

          <section className="tarjeta">
            <h2 className="mb-1">3. Tallas y cantidades</h2>
            <p className="mb-2 text-xs text-cafe-medio">Selecciona las tallas que necesitas y ajusta cuántas prendas deseas de cada una.</p>
            {escala && (
              <p className="mb-3 text-sm text-cafe-medio">
                Desde {escala.cantidadMinima} prendas en total obtienes {escala.porcentaje} % de descuento. Llevas {cantidadTotal}.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {TALLAS.map((t) => {
                const activa = t in grupoActivo.cantidades;
                return (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => alternarTalla(t)}
                    className={`min-h-[42px] min-w-[3.25rem] rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition ${
                      activa
                        ? 'border-cafe bg-cafe text-crema shadow-sm'
                        : 'border-piedra/70 bg-white text-cafe hover:border-cafe-medio'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>

            {tallasSeleccionadas.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {tallasSeleccionadas.map((t) => {
                  const valor = grupoActivo.cantidades[t] ?? 1;
                  return (
                    <div
                      key={t}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-piedra/60 bg-crema/40 px-4 py-2.5"
                    >
                      <div>
                        <span className="text-sm font-bold text-cafe">Talla {t}</span>
                        <span className="block text-xs text-cafe-medio">Cantidad de prendas</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Disminuir talla ${t}`}
                          disabled={valor <= 1}
                          onClick={() => fijarCantidad(t, valor - 1)}
                          className="grid h-9 w-9 place-items-center rounded-lg border border-piedra bg-white font-bold text-cafe transition hover:bg-crema disabled:opacity-40"
                        >
                          −
                        </button>
                        <input
                          type="text"
                          aria-label={`Cantidad para talla ${t}`}
                          inputMode="numeric"
                          value={String(valor)}
                          onChange={(e) => {
                            const limpio = e.target.value.replace(/\D/g, '');
                            fijarCantidad(t, limpio === '' ? 1 : Number(limpio));
                          }}
                          className="campo w-20 text-center tabular-nums"
                        />
                        <button
                          type="button"
                          aria-label={`Aumentar talla ${t}`}
                          onClick={() => fijarCantidad(t, valor + 1)}
                          className="grid h-9 w-9 place-items-center rounded-lg border border-piedra bg-white font-bold text-cafe transition hover:bg-crema"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          aria-label={`Quitar talla ${t}`}
                          onClick={() => alternarTalla(t)}
                          className="ml-1 grid h-9 w-9 place-items-center rounded-lg text-cafe-medio transition hover:bg-red-50 hover:text-red-700"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-3 text-sm text-cafe-medio">Selecciona al menos una talla arriba.</p>
            )}
          </section>

          <section className="tarjeta">
            <h2 className="mb-1">4. Zonas de estampado</h2>
            <p className="mb-3 text-xs text-cafe-medio">Elige en qué zonas llevará estampado este grupo de camisetas.</p>
            <div className="grid gap-3 sm:grid-cols-3">
              {catalogo.zonas.map((z) => {
                const activa = grupoActivo.zonas.includes(z.idZona);
                return (
                  <label
                    key={z.idZona}
                    aria-label={`Zona ${z.nombreZona}`}
                    className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${
                      activa ? 'border-cafe bg-arena-clara' : 'border-piedra/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={activa}
                      onChange={() =>
                        actualizarGrupoActivo((g) => ({
                          ...g,
                          zonas: activa ? g.zonas.filter((x) => x !== z.idZona) : [...g.zonas, z.idZona],
                        }))
                      }
                      className="h-5 w-5 accent-cafe"
                    />
                    <span>
                      <span className="block font-semibold">{z.nombreZona}</span>
                      <span className="text-sm text-cafe-medio">
                        {z.recargoPrecio > 0 ? `+ ${usd(z.recargoPrecio)} c/u` : 'Sin recargo'}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="tarjeta space-y-2.5 text-center">
            <div className="flex items-center justify-between gap-2 text-left">
              <h2>Camiseta #{indiceActivo}</h2>
              <span className="rounded-full bg-crema px-2.5 py-0.5 text-xs font-semibold text-cafe">
                {grupoActivo.color}
              </span>
            </div>
            <Camiseta vista="Frente" color={hexDeColor(grupoActivo.color)} className="mx-auto w-36" />
            <div className="rounded-xl bg-crema/50 px-3 py-2 text-left text-xs">
              <p className="font-semibold text-cafe">{prendasMap.get(grupoActivo.idPrenda)}</p>
              <p className="mt-0.5 text-cafe-medio">
                {tallasActivoTexto || 'Sin tallas'} · {zonasActivoTexto || 'Sin zonas'}
              </p>
            </div>
          </div>

          <div className="tarjeta">
            <h2>Resumen estimado</h2>
            <p className="mb-3 text-xs text-cafe-medio">Cálculo automático {calculando && '· actualizando…'}</p>

            <ul className="mb-3 space-y-1.5 border-b border-piedra/40 pb-3 text-xs">
              {grupos.map((g, idx) => {
                const resumenTallas = TALLAS.filter((t) => (g.cantidades[t] ?? 0) >= 1)
                  .map((t) => `${t}×${g.cantidades[t]}`)
                  .join(', ');
                const resumenZonas = g.zonas.map((idZ) => zonasMap.get(idZ) ?? '').filter(Boolean).join(', ');
                return (
                  <li key={g.uid} className="rounded-lg bg-crema/50 px-2.5 py-1.5">
                    <span className="font-semibold text-cafe">
                      #{idx + 1} {prendasMap.get(g.idPrenda)} · {g.color}
                    </span>
                    <span className="block text-cafe-medio">
                      {resumenTallas || 'Sin tallas'} · {resumenZonas || 'Sin zonas'}
                    </span>
                  </li>
                );
              })}
            </ul>

            {cotizacion ? (
              <div className="divide-y divide-piedra/40">
                <Dato etiqueta="Total de prendas" valor={`${cantidadTotal}`} />
                <Dato etiqueta="Subtotal" valor={usd(cotizacion.subtotal)} />
                <Dato etiqueta={`Descuento ${cotizacion.porcentajeDescuento} %`} valor={`− ${usd(cotizacion.descuento)}`} />
                <Dato etiqueta="IVA 15 %" valor={usd(cotizacion.iva)} />
                <Dato etiqueta="Total" valor={usd(cotizacion.total)} fuerte />
                <Dato etiqueta="Anticipo mínimo" valor={usd(cotizacion.anticipoMinimo)} />
              </div>
            ) : (
              <p className="text-sm text-cafe-medio">Completa al menos una talla y una zona en cada camiseta.</p>
            )}
            <button type="button" className="btn-primario mt-4 w-full" disabled={!cotizacion || creando || calculando} onClick={crear}>
              {creando ? 'Creando…' : 'Continuar al diseño'}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
