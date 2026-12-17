'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { HistorialPagos } from '@/components/HistorialPagos';
import { ResumenPedido } from '@/components/ResumenPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado, Titulo } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { guardarCache, invalidarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { Pedido } from '@/lib/tipos';

export default function GestionPedido({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(() => leerCache<Pedido>(`cotizacion/pedidos/${params.id}`));
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(() => {
    api<Pedido>(`cotizacion/pedidos/${params.id}`)
      .then((datos) => {
        guardarCache(`cotizacion/pedidos/${params.id}`, datos);
        setPedido(datos);
      })
      .catch((e) => setError(mensajeError(e)));
  }, [params.id]);
  useEffect(cargar, [cargar]);

  const activoAuto = Boolean(pedido && !['Entregado', 'Rechazada', 'Vencida'].includes(pedido.estado));
  useAutoRefresco(cargar, 4000, activoAuto);

  async function ejecutar(fn: () => Promise<Pedido>, exito: string) {
    setOcupado(true);
    try {
      const actualizado = await fn();
      guardarCache(`cotizacion/pedidos/${params.id}`, actualizado);
      invalidarCache('cotizacion/pedidos');
      guardarCache(`cotizacion/pedidos/${params.id}`, actualizado);
      invalidarCache('cotizacion/auditoria');
      invalidarCache('reporte:');
      setPedido(actualizado);
      notificar(exito, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(false);
    }
  }

  if (!pedido) return error ? <Alerta>{error}</Alerta> : <Cargando />;

  const tipoPago = pedido.estado === 'Aceptada' ? 'ANTICIPO' : pedido.estado === 'Listo' && pedido.saldoPendiente > 0 ? 'SALDO' : null;
  const enVerificacionAnticipo = pedido.anticipoPendienteVerificacion ?? 0;
  const enVerificacionSaldo = pedido.saldoPendienteVerificacion ?? 0;
  const sugerido =
    tipoPago === 'ANTICIPO'
      ? Math.max(pedido.anticipoMinimo - pedido.anticipoPagado - enVerificacionAnticipo, 0)
      : Math.max(pedido.saldoPendiente - enVerificacionSaldo, 0);
  const maximoPermitido =
    tipoPago === 'ANTICIPO'
      ? Math.max(pedido.total - pedido.anticipoPagado - enVerificacionAnticipo, 0)
      : Math.max(pedido.saldoPendiente - enVerificacionSaldo, 0);
  const pendientesQr = pedido.pagos.filter((p) => (p.estado ?? 'VERIFICADO') === 'PENDIENTE');
  const siguientes = pedido.transicionesPermitidas.filter((e) => ['En producción', 'Listo', 'Entregado'].includes(e));

  function pagar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const monto = Number(d.get('monto'));
    if (!Number.isFinite(monto) || monto <= 0) {
      notificar('Ingresa un monto válido mayor a $0,00.', 'error');
      return;
    }
    if (monto > maximoPermitido) {
      notificar(`El monto máximo permitido por cubrir es ${usd(maximoPermitido)}.`, 'error');
      return;
    }
    void ejecutar(
      () => api<Pedido>(`cotizacion/pedidos/${params.id}/pagos`, { method: 'POST', json: { tipo: tipoPago, monto: monto.toFixed(2), medio: 'EFECTIVO' } }),
      'Pago en efectivo registrado y confirmado.',
    );
  }

  return (
    <div className={siguientes.length > 0 ? 'pb-24' : ''}>
      <Titulo titulo={`Pedido #${codigo(pedido.idPedido)}`} subtitulo={`Creado ${fecha(pedido.fechaCreacion, true)} · vence ${fecha(pedido.fechaVencimiento)}`}>
        <InsigniaEstado estado={pedido.estado} />
        <Link href="/admin/pedidos" className="btn-secundario">
          ← Volver a pedidos
        </Link>
      </Titulo>

      {pendientesQr.length > 0 && (
        <section className="tarjeta mb-6 space-y-2.5 border-amber-300 bg-amber-50/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Transferencias por verificar ({pendientesQr.length})</h2>
            <p className="text-xs text-cafe-medio">Confirma en tu cuenta antes de validar.</p>
          </div>
          <ul className="space-y-2">
            {pendientesQr.map((pg) => (
              <li key={pg.idPago} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 text-sm">
                <div className="min-w-0">
                  <span className="font-semibold text-cafe">
                    {pg.tipo === 'ANTICIPO' ? 'Anticipo' : 'Saldo'} · {usd(pg.monto)}
                  </span>
                  <span className="ml-2 text-xs text-cafe-medio">
                    {fecha(pg.fecha, true)}
                    {pg.referencia ? ` · Ref. ${pg.referencia}` : ''}
                  </span>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    className="btn-primario px-3 py-1.5 text-xs"
                    disabled={ocupado}
                    onClick={() =>
                      void ejecutar(
                        () => api<Pedido>(`cotizacion/pedidos/${params.id}/pagos/${pg.idPago}/verificar`, { method: 'POST' }),
                        'Transferencia verificada y acreditada al pedido.',
                      )
                    }
                  >
                    Verificar
                  </button>
                  <button
                    type="button"
                    className="btn-peligro px-3 py-1.5 text-xs"
                    disabled={ocupado}
                    onClick={() =>
                      void ejecutar(
                        () => api<Pedido>(`cotizacion/pedidos/${params.id}/pagos/${pg.idPago}/rechazar`, { method: 'POST' }),
                        'Transferencia rechazada.',
                      )
                    }
                  >
                    Rechazar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <section className="tarjeta">
            <div className="mb-3 flex items-center justify-between">
              <h2>Detalle</h2>
              <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="text-sm font-semibold underline">Descargar factura</a>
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
            <button type="button" className="btn-primario w-full" disabled={ocupado} onClick={() => ejecutar(() => api(`cotizacion/pedidos/${params.id}/enviar`, { method: 'POST' }), 'Cotización enviada.')}>
              Enviar cotización
            </button>
          )}

          {tipoPago && (
            <form
              onSubmit={pagar}
              className="tarjeta space-y-3"
              key={`${pedido.estado}-${pedido.pagos.length}-${enVerificacionAnticipo}-${enVerificacionSaldo}`}
            >
              <h2>{tipoPago === 'ANTICIPO' ? 'Cobro en efectivo · Anticipo' : 'Cobro en efectivo · Saldo'}</h2>
              <p className="text-sm text-cafe-medio">
                {tipoPago === 'ANTICIPO'
                  ? `El pago en efectivo se confirma de inmediato. Se aprueba con al menos ${usd(pedido.anticipoMinimo)} antes del ${fecha(pedido.fechaVencimiento)}.`
                  : `El pago en efectivo se confirma de inmediato. Saldo pendiente: ${usd(pedido.saldoPendiente)}.`}
              </p>
              {maximoPermitido <= 0 ? (
                <p className="rounded-lg bg-amber-50 p-2.5 text-xs font-medium text-amber-950">
                  El monto restante está cubierto o en verificación de transferencia.
                </p>
              ) : (
                <>
                  <label className="block">
                    <span className="etiqueta">Monto en efectivo (USD)</span>
                    <input
                      name="monto"
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={maximoPermitido.toFixed(2)}
                      required
                      defaultValue={sugerido.toFixed(2)}
                      className="campo tabular-nums"
                    />
                  </label>
                  <button type="submit" className="btn-primario w-full" disabled={ocupado}>
                    Registrar cobro en efectivo
                  </button>
                </>
              )}
            </form>
          )}

          <HistorialPagos pagos={pedido.pagos} conHora mostrarVacio />
        </aside>
      </div>

      {siguientes.length > 0 && (
        <div className="fixed bottom-5 left-1/2 z-40 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-2xl border border-cafe/20 bg-white/95 px-4 py-2.5 shadow-xl backdrop-blur">
          <span className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Producción</span>
          {siguientes.map((e) => (
            <button
              key={e}
              type="button"
              className="btn-primario px-4 py-2 text-sm"
              disabled={ocupado || (e === 'Entregado' && pedido.saldoPendiente > 0)}
              onClick={() =>
                ejecutar(
                  () => api(`cotizacion/pedidos/${params.id}/estado`, { method: 'PATCH', json: { estado: e } }),
                  `Pedido marcado como «${e}».`,
                )
              }
            >
              Marcar «{e}»
            </button>
          ))}
          {siguientes.includes('Entregado') && pedido.saldoPendiente > 0 && (
            <span className="text-xs font-medium text-cafe-medio">Falta saldo de {usd(pedido.saldoPendiente)} para entregar</span>
          )}
        </div>
      )}
    </div>
  );
}
