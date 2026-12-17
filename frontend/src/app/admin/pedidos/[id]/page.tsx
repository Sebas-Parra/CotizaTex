'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { HistorialPagos } from '@/components/HistorialPagos';
import { ResumenPedido } from '@/components/ResumenPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado, Titulo } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { Pedido } from '@/lib/tipos';

export default function GestionPedido({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    api<Pedido>(`cotizacion/pedidos/${params.id}`).then(setPedido).catch((e) => setError(mensajeError(e)));
  }, [params.id]);
  useEffect(cargar, [cargar]);

  async function ejecutar(fn: () => Promise<Pedido>, exito: string) {
    setOcupado(true);
    try {
      setPedido(await fn());
      notificar(exito, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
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
        <Link href="/admin/pedidos" className="btn-secundario">
          ← Volver a pedidos
        </Link>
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
                <span className="etiqueta">Monto</span>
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

          <HistorialPagos pagos={pedido.pagos} conHora mostrarVacio />
        </aside>
      </div>
    </>
  );
}
