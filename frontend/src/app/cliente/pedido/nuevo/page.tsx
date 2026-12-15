'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Camiseta } from '@/components/Camiseta';
import { Alerta, Cargando, Dato, Titulo } from '@/components/ui';
import { api, mensajeError, usd } from '@/lib/api';
import { COLORES, hexDeColor, TALLAS } from '@/lib/prenda';
import type { Catalogo, Cotizacion, LineaPedido, Pedido } from '@/lib/tipos';

/** Arma tu pedido: el total se pide al servidor (MS1) cada vez que cambia algo; nunca se calcula aquí. */
export default function ArmaTuPedido() {
  const router = useRouter();
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [idPrenda, setIdPrenda] = useState<number | null>(null);
  const [color, setColor] = useState('Blanco');
  const [cantidades, setCantidades] = useState<Record<string, number>>({ M: 1 });
  const [zonas, setZonas] = useState<number[]>([]);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  useEffect(() => {
    api<Catalogo>('cotizacion/catalogo')
      .then((c) => {
        setCatalogo(c);
        setIdPrenda(c.prendas[0]?.idPrenda ?? null);
        setZonas(c.zonas.slice(0, 1).map((z) => z.idZona));
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  const lineas: LineaPedido[] = useMemo(
    () =>
      idPrenda === null
        ? []
        : Object.entries(cantidades)
            .filter(([, n]) => n > 0)
            .map(([talla, cantidad]) => ({ idPrenda, color, talla, cantidad, zonas })),
    [idPrenda, color, cantidades, zonas],
  );

  const cantidadesValidas = Object.values(cantidades).every((n) => Number.isInteger(n) && n >= 0);
  const listo = lineas.length > 0 && zonas.length > 0 && cantidadesValidas;

  // Total en vivo calculado por el servidor (con retardo para no saturar)
  useEffect(() => {
    if (!listo) {
      setCotizacion(null);
      return;
    }
    const controlador = new AbortController();
    const t = setTimeout(async () => {
      setCalculando(true);
      try {
        setCotizacion(await api<Cotizacion>('cotizacion/calcular', { method: 'POST', json: { detalles: lineas }, signal: controlador.signal }));
        setError(null);
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError(mensajeError(e));
      } finally {
        setCalculando(false);
      }
    }, 350);
    return () => {
      clearTimeout(t);
      controlador.abort();
    };
  }, [lineas, listo]);

  async function crear() {
    setCreando(true);
    try {
      const p = await api<Pedido>('cotizacion/pedidos', { method: 'POST', json: { detalles: lineas } });
      router.push(`/cliente/pedidos/${p.idPedido}/diseno`);
    } catch (e) {
      setError(mensajeError(e));
      setCreando(false);
    }
  }

  if (!catalogo) return error ? <Alerta>{error}</Alerta> : <Cargando />;

  const escala = catalogo.escalas.find((e) => e.porcentaje > 0);
  const cantidadTotal = Object.values(cantidades).reduce((a, b) => a + (b || 0), 0);

  return (
    <>
      <Titulo titulo="Arma tu pedido" subtitulo="Elige la prenda, el color, las tallas y dónde va el estampado." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="tarjeta">
            <h2 className="mb-3">1. Prenda</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {catalogo.prendas.map((p) => (
                <button
                  key={p.idPrenda}
                  type="button"
                  onClick={() => setIdPrenda(p.idPrenda)}
                  aria-pressed={idPrenda === p.idPrenda}
                  className={`rounded-xl border-2 p-3 text-left transition-colors ${idPrenda === p.idPrenda ? 'border-cafe bg-arena-clara' : 'border-piedra/60 bg-white hover:border-cafe-medio'}`}
                >
                  <span className="block font-semibold">{p.nombrePrenda}</span>
                  <span className="text-sm text-cafe-medio">desde {usd(p.precioBase)}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="tarjeta">
            <h2 className="mb-3">2. Color</h2>
            <div className="flex flex-wrap gap-2">
              {COLORES.map((c) => (
                <button
                  key={c.nombre}
                  type="button"
                  onClick={() => setColor(c.nombre)}
                  aria-pressed={color === c.nombre}
                  className={`flex min-h-[44px] items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${color === c.nombre ? 'border-cafe ring-2 ring-cafe' : 'border-piedra'}`}
                >
                  <span className="h-5 w-5 rounded-full border border-piedra" style={{ background: c.hex }} />
                  {c.nombre}
                </button>
              ))}
            </div>
          </section>

          <section className="tarjeta">
            <h2 className="mb-1">3. Tallas y cantidades</h2>
            {escala && (
              <p className="mb-3 text-sm text-cafe-medio">
                Desde {escala.cantidadMinima} prendas obtienes {escala.porcentaje} % de descuento. Llevas {cantidadTotal}.
              </p>
            )}
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {TALLAS.map((t) => (
                <label key={t} className="text-center">
                  <span className="etiqueta">{t}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    value={cantidades[t] ?? 0}
                    onChange={(e) => setCantidades((c) => ({ ...c, [t]: e.target.value === '' ? 0 : Number(e.target.value) }))}
                    className="campo text-center tabular-nums"
                  />
                </label>
              ))}
            </div>
            {!cantidadesValidas && <p className="mt-2 text-sm text-red-700">Las cantidades deben ser números enteros.</p>}
          </section>

          <section className="tarjeta">
            <h2 className="mb-3">4. Zonas de estampado</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {catalogo.zonas.map((z) => {
                const activa = zonas.includes(z.idZona);
                return (
                  <label key={z.idZona} className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border-2 p-3 ${activa ? 'border-cafe bg-arena-clara' : 'border-piedra/60'}`}>
                    <input
                      type="checkbox"
                      checked={activa}
                      onChange={() => setZonas((zs) => (activa ? zs.filter((x) => x !== z.idZona) : [...zs, z.idZona]))}
                      className="h-5 w-5 accent-cafe"
                    />
                    <span>
                      <span className="block font-semibold">{z.nombreZona}</span>
                      <span className="text-sm text-cafe-medio">{z.recargoPrecio > 0 ? `+ ${usd(z.recargoPrecio)} c/u` : 'Sin recargo'}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="tarjeta">
            <Camiseta vista="Frente" color={hexDeColor(color)} className="mx-auto w-40" />
            <h2 className="mt-2">Tu cotización</h2>
            <p className="mb-3 text-xs text-cafe-medio">Calculada por el servidor {calculando && '· actualizando…'}</p>
            {cotizacion ? (
              <div className="divide-y divide-piedra/40">
                <Dato etiqueta={`Subtotal (${cotizacion.cantidadTotal} u.)`} valor={usd(cotizacion.subtotal)} />
                <Dato etiqueta={`Descuento ${cotizacion.porcentajeDescuento} %`} valor={`− ${usd(cotizacion.descuento)}`} />
                <Dato etiqueta="IVA 15 %" valor={usd(cotizacion.iva)} />
                <Dato etiqueta="Total" valor={usd(cotizacion.total)} fuerte />
                <Dato etiqueta="Anticipo (50 %)" valor={usd(cotizacion.anticipoMinimo)} />
              </div>
            ) : (
              <p className="text-sm text-cafe-medio">Elige al menos una talla con cantidad y una zona.</p>
            )}
            {error && <div className="mt-3"><Alerta>{error}</Alerta></div>}
            <button className="btn-primario mt-4 w-full" disabled={!cotizacion || creando || calculando} onClick={crear}>
              {creando ? 'Creando…' : 'Continuar al diseño'}
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
