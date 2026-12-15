'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { ResumenPedido } from '@/components/ResumenPedido';
import { Alerta, Cargando, InsigniaEstado, Titulo } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { Pedido } from '@/lib/tipos';

/** Registrar anticipo y saldo (RN-08, RN-09) y controlar los estados del pedido. */
export default function GestionPedido({ params }: { params: { id: string } }) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    api<Pedido>(`cotizacion/pedidos/${params.id}`).then(setPedido).catch((e) => setError(mensajeError(e)));
  }, [params.id]);
  useEffect(cargar, [cargar]);

  async function ejecutar(fn: () => Promise<Pedido>, exito: string) {
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      setPedido(await fn());
      setAviso(exito);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  }

  if (!pedido) return error ? <Alerta>{error}</Alerta> : <Cargando />;

  const tipoPago = pedido.estado === 'Aceptada' ? 'ANTICIPO' : ['Aprobado', 'En producción', 'Listo'].includes(pedido.estado) ? 'SALDO' : null;
  const sugerido = tipoPago === 'ANTICIPO' ? Math.max(pedido.anticipoMinimo - pedido.anticipoPagado, 0) : pedido.saldoPendiente;
  const siguientes = pedido.transicionesPermitidas.filter((e) => ['En producción', 'Listo', 'Entregado'].includes(e));

  function pagar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    void ejecutar(
      () => api<Pedido>(`cotizacion/pedidos/${params.id}/pagos`, { method: 'POST', json: { tipo: tipoPago, monto: d.get('monto'), medio: d.get('medio') } }),
      'Pago registrado.',
    );
  }

  return (
    <>
      <Titulo titulo={`Pedido #${codigo(pedido.idPedido)}`} subtitulo={`Creado ${fecha(pedido.fechaCreacion, true)} · vence ${fecha(pedido.fechaVencimiento)}`}>
        <InsigniaEstado estado={pedido.estado} />
      </Titulo>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <section className="tarjeta">
            <div className="mb-3 flex items-center justify-between">
              <h2>Detalle</h2>
              <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="text-sm font-semibold underline">Descargar PDF</a>
            </div>
            <ResumenPedido pedido={pedido} />
          </section>
          <section className="tarjeta">
            <h2 className="mb-3">Diseños</h2>
            <DisenosPedido pedido={pedido} />
          </section>
        </div>

        <aside className="space-y-4 lg:self-start">
          {error && <Alerta>{error}</Alerta>}
          {aviso && <Alerta tipo="exito">{aviso}</Alerta>}

          {pedido.estado === 'Por revisar' && (
            <button className="btn-primario w-full" disabled={ocupado} onClick={() => ejecutar(() => api(`cotizacion/pedidos/${params.id}/enviar`, { method: 'POST' }), 'Cotización enviada.')}>
              Enviar cotización
            </button>
          )}

          {tipoPago && (
            <form onSubmit={pagar} className="tarjeta space-y-3" key={`${pedido.estado}-${pedido.pagos.length}`}>
              <h2>{tipoPago === 'ANTICIPO' ? 'Registrar anticipo' : 'Registrar saldo'}</h2>
              <p className="text-sm text-cafe-medio">
                {tipoPago === 'ANTICIPO'
                  ? `Se aprueba con al menos ${usd(pedido.anticipoMinimo)} antes del ${fecha(pedido.fechaVencimiento)}.`
                  : `Saldo pendiente: ${usd(pedido.saldoPendiente)}.`}
              </p>
              <label className="block">
                <span className="etiqueta">Monto (USD)</span>
                <input name="monto" type="number" step="0.01" min="0.01" required defaultValue={sugerido.toFixed(2)} className="campo tabular-nums" />
              </label>
              <label className="block">
                <span className="etiqueta">Medio</span>
                <select name="medio" className="campo">
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="EFECTIVO">Efectivo</option>
                </select>
              </label>
              <button className="btn-primario w-full" disabled={ocupado}>Registrar pago</button>
            </form>
          )}

          {siguientes.length > 0 && (
            <div className="tarjeta space-y-2">
              <h2>Estado de producción</h2>
              {siguientes.map((e) => (
                <button
                  key={e}
                  className="btn-secundario w-full"
                  disabled={ocupado || (e === 'Entregado' && pedido.saldoPendiente > 0)}
                  onClick={() => ejecutar(() => api(`cotizacion/pedidos/${params.id}/estado`, { method: 'PATCH', json: { estado: e } }), `Pedido marcado como «${e}».`)}
                >
                  Marcar «{e}»
                </button>
              ))}
              {siguientes.includes('Entregado') && pedido.saldoPendiente > 0 && (
                <p className="text-xs text-cafe-medio">Para entregar, el saldo debe ser $0,00.</p>
              )}
            </div>
          )}

          <div className="tarjeta">
            <h2 className="mb-2">Pagos</h2>
            {pedido.pagos.length === 0 ? (
              <p className="text-sm text-cafe-medio">Sin pagos registrados.</p>
            ) : (
              <ul className="divide-y divide-piedra/40 text-sm">
                {pedido.pagos.map((p) => (
                  <li key={p.idPago} className="flex justify-between py-2">
                    <span>{p.tipo === 'ANTICIPO' ? 'Anticipo' : 'Saldo'} · {p.medio.toLowerCase()}<br /><span className="text-xs text-cafe-medio">{fecha(p.fecha, true)}</span></span>
                    <span className="font-semibold tabular-nums">{usd(p.monto)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
