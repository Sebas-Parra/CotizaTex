'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, fechaCorta, mensajeError, usd } from '@/lib/api';
import { guardarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';

interface Reporte {
  cantidadPedidos: number;
  prendasVendidas: number;
  totalVendido: number;
  totalCobrado: number;
  saldoPorCobrar: number;
  porPrenda: Array<{ nombrePrenda: string; cantidad: number; monto: number }>;
  porDia: Array<{ periodo: string; pedidos: number; total: number }>;
}

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Guayaquil' });
const inicioMes = () => `${hoy().slice(0, 8)}01`;

const claveReporte = (r: { desde: string; hasta: string }) => `reporte:${r.desde}:${r.hasta}`;

export default function Reportes() {
  const { notificar } = useToast();
  const [rangoInicial] = useState(() => ({ desde: inicioMes(), hasta: hoy() }));
  const [rango, setRango] = useState(rangoInicial);
  const [reporte, setReporte] = useState<Reporte | null>(() => leerCache<Reporte>(claveReporte(rangoInicial)));
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const consultar = useCallback(
    async (r: { desde: string; hasta: string }) => {
      const enCache = leerCache<Reporte>(claveReporte(r));
      if (enCache) setReporte(enCache);
      else setCargando(true);
      setErrorCarga(null);
      try {
        const datos = await api<Reporte>(`cotizacion/reportes/ventas?desde=${r.desde}&hasta=${r.hasta}`);
        guardarCache(claveReporte(r), datos);
        setReporte(datos);
      } catch (e) {
        const msg = mensajeError(e);
        if (enCache) notificar(msg, 'error');
        else setErrorCarga(msg);
      } finally {
        setCargando(false);
      }
    },
    [notificar],
  );

  useEffect(() => {
    void api<Reporte>(`cotizacion/reportes/ventas?desde=${rangoInicial.desde}&hasta=${rangoInicial.hasta}`)
      .then((datos) => {
        guardarCache(claveReporte(rangoInicial), datos);
        setReporte(datos);
      })
      .catch((e) => setErrorCarga(mensajeError(e)));
  }, [rangoInicial]);

  const recargarSilencioso = useCallback(() => {
    void api<Reporte>(`cotizacion/reportes/ventas?desde=${rango.desde}&hasta=${rango.hasta}`)
      .then((datos) => {
        guardarCache(claveReporte(rango), datos);
        setReporte(datos);
      })
      .catch(() => undefined);
  }, [rango]);

  useAutoRefresco(recargarSilencioso, 10000, !cargando);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const r = { desde: String(d.get('desde')), hasta: String(d.get('hasta')) };
    setRango(r);
    void consultar(r);
  }

  function limpiarFiltros() {
    const porDefecto = { desde: inicioMes(), hasta: hoy() };
    setRango(porDefecto);
    void consultar(porDefecto);
  }

  const maxDia = Math.max(1, ...(reporte?.porDia.map((d) => d.total) ?? [1]));

  return (
    <>
      <Titulo titulo="Reportes de ventas" subtitulo="Pedidos aprobados, en producción, listos o entregados, por fecha de creación." />
      <form onSubmit={enviar} className="tarjeta mb-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label><span className="etiqueta">Desde</span><input type="date" name="desde" value={rango.desde} onChange={(e) => setRango((r) => ({ ...r, desde: e.target.value }))} required className="campo" /></label>
        <label><span className="etiqueta">Hasta</span><input type="date" name="hasta" value={rango.hasta} onChange={(e) => setRango((r) => ({ ...r, hasta: e.target.value }))} required className="campo" /></label>
        <button type="submit" className="btn-primario">Consultar</button>
      </form>
      {errorCarga && !reporte && <Alerta>{errorCarga}</Alerta>}
      {cargando && <Cargando />}
      {reporte && !cargando && (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {[
              ['Pedidos', String(reporte.cantidadPedidos)],
              ['Prendas', String(reporte.prendasVendidas)],
              ['Vendido', usd(reporte.totalVendido)],
              ['Cobrado', usd(reporte.totalCobrado)],
              ['Por cobrar', usd(reporte.saldoPorCobrar)],
            ].map(([k, v]) => (
              <div key={k} className="tarjeta">
                <dt className="text-sm text-cafe-medio">{k}</dt>
                <dd className="mt-1 text-xl font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {reporte.cantidadPedidos === 0 ? (
            <Vacio>
              <p>No hay ventas en el periodo seleccionado.</p>
              <button type="button" className="btn-secundario mt-3" onClick={limpiarFiltros}>
                Limpiar filtros
              </button>
            </Vacio>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="tarjeta">
                <h2 className="mb-3">Ventas por día</h2>
                <ul className="space-y-2">
                  {reporte.porDia.map((d) => (
                    <li key={d.periodo} className="grid grid-cols-[96px_1fr_88px] items-center gap-2 text-sm">
                      <span className="tabular-nums">{fechaCorta(d.periodo)}</span>
                      <span className="h-4 rounded bg-cafe-medio" style={{ width: `${(d.total / maxDia) * 100}%` }} aria-hidden />
                      <span className="text-right tabular-nums">{usd(d.total)}</span>
                    </li>
                  ))}
                </ul>
              </section>
              <section className="tarjeta">
                <h2 className="mb-3">Por prenda</h2>
                <div className="overflow-x-auto">
                  <table className="tabla min-w-[300px]">
                    <thead><tr><th>Prenda</th><th className="text-right">Unidades</th><th className="text-right">Subtotal</th></tr></thead>
                    <tbody>
                      {reporte.porPrenda.map((p) => (
                        <tr key={p.nombrePrenda}><td>{p.nombrePrenda}</td><td className="text-right tabular-nums">{p.cantidad}</td><td className="text-right tabular-nums">{usd(p.monto)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </>
  );
}
