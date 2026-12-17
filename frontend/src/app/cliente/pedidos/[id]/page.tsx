'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { CodigoQr } from '@/components/CodigoQr';
import { DisenosPedido } from '@/components/DisenosPedido';
import { HistorialPagos } from '@/components/HistorialPagos';
import { ResumenPedido } from '@/components/ResumenPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado, Titulo } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import {
  etiquetaPasoBorrador,
  leerPasoBorrador,
  limpiarPasoBorrador,
  type PasoBorrador,
} from '@/lib/borrador-paso';
import { guardarCache, invalidarCache, leerCache } from '@/lib/cache';
import { obtenerCuentaPago, obtenerUrlLan } from '@/lib/cuenta-cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { ConfiguracionPago, EstadoPedido, Pedido } from '@/lib/tipos';

const LINEA: EstadoPedido[] = ['Borrador', 'Aceptada', 'Aprobado', 'En producción', 'Listo', 'Entregado'];

export default function DetallePedido({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(() => leerCache<Pedido>(`cotizacion/pedidos/${params.id}`));
  const [cuenta, setCuenta] = useState<ConfiguracionPago | null>(null);
  const [urlLan, setUrlLan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);
  const [ultimoPaso, setUltimoPaso] = useState<PasoBorrador>('diseno');

  useEffect(() => {
    setUltimoPaso(leerPasoBorrador(params.id));
  }, [params.id]);

  const cargar = useCallback(() => {
    api<Pedido>(`cotizacion/pedidos/${params.id}`)
      .then((datos) => {
        guardarCache(`cotizacion/pedidos/${params.id}`, datos);
        setPedido(datos);
      })
      .catch((e) => setError(mensajeError(e)));
    obtenerCuentaPago().then(setCuenta).catch(() => undefined);
    obtenerUrlLan().then((r) => setUrlLan(r.urlLan)).catch(() => undefined);
  }, [params.id]);
  useEffect(cargar, [cargar]);

  const recargarSilencioso = useCallback(() => {
    void api<Pedido>(`cotizacion/pedidos/${params.id}`)
      .then((datos) => {
        guardarCache(`cotizacion/pedidos/${params.id}`, datos);
        setPedido(datos);
      })
      .catch(() => undefined);
    obtenerCuentaPago().then(setCuenta).catch(() => undefined);
  }, [params.id]);

  const activoAutoRefresco = Boolean(
    pedido &&
      (['Aceptada', 'Aprobado', 'En producción', 'Listo'].includes(pedido.estado) ||
        (pedido.montoEnVerificacion ?? 0) > 0),
  );
  useAutoRefresco(recargarSilencioso, 4000, activoAutoRefresco);

  async function accion(ruta: string, exito: string) {
    setOcupado(true);
    try {
      const actualizado = await api<Pedido>(`cotizacion/pedidos/${params.id}/${ruta}`, { method: 'POST' });
      guardarCache(`cotizacion/pedidos/${params.id}`, actualizado);
      invalidarCache('cotizacion/pedidos/mios');
      setPedido(actualizado);
      if (ruta === 'confirmar' || ruta === 'solicitar-revision') limpiarPasoBorrador(params.id);
      notificar(exito, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setOcupado(false);
      setConfirmarRechazo(false);
    }
  }

  if (!pedido) return error ? <Alerta>{error}</Alerta> : <Cargando />;
  const paso = pedido.estado === 'Por revisar' || pedido.estado === 'Enviada' ? 1 : LINEA.indexOf(pedido.estado);

  return (
    <>
      <Titulo titulo={`Pedido #${codigo(pedido.idPedido)}`} subtitulo={`Creado el ${fecha(pedido.fechaCreacion, true)}`}>
        <InsigniaEstado estado={pedido.estado} />
        <Link href="/cliente/pedidos" className="btn-secundario">
          ← Volver a Mis pedidos
        </Link>
      </Titulo>

      {paso >= 0 && (
        <ol className="mb-6 flex gap-1 overflow-x-auto pb-2 text-xs" aria-label="Progreso del pedido">
          {LINEA.map((e, i) => (
            <li key={e} className={`flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-center ${i <= paso ? 'bg-cafe text-crema' : 'bg-white text-cafe-medio'}`}>
              {e}
            </li>
          ))}
        </ol>
      )}

      <div className="space-y-4">

        {pedido.estado === 'Borrador' && (
          <div className="tarjeta space-y-3">
            <h2>Continúa o confirma tu pedido</h2>
            <p className="text-sm text-cafe/80">
              Retoma exactamente donde te quedaste o confirma tu cotización para generar tu factura y continuar con el anticipo.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/cliente/pedidos/${pedido.idPedido}/${ultimoPaso}`} className="btn-primario">
                Regresar a {etiquetaPasoBorrador(ultimoPaso)}
              </Link>
              <button type="button"
                className="btn-secundario"
                disabled={ocupado}
                onClick={() =>
                  accion(
                    'confirmar',
                    '¡Cotización confirmada! Te enviamos la factura por correo. Realiza el anticipo del 50 % para iniciar la producción.',
                  )
                }
              >
                {ocupado ? 'Confirmando…' : 'Aceptar y generar cotización'}
              </button>
            </div>
          </div>
        )}

        {pedido.estado === 'Por revisar' && <Alerta tipo="info">El emprendedor está revisando tu pedido. Recibirás la factura por correo.</Alerta>}

        {pedido.estado === 'Enviada' && (
          <div className="tarjeta space-y-3 border-sky-300">
            <h2>Tu cotización está lista</h2>
            <p className="text-sm">
              Total <strong>{usd(pedido.total)}</strong>. Válida hasta el <strong>{fecha(pedido.fechaVencimiento)}</strong>. Al aceptarla, registra un
              anticipo de al menos <strong>{usd(pedido.anticipoMinimo)}</strong> para aprobar la producción.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primario" disabled={ocupado} onClick={() => accion('aceptar', '¡Cotización aceptada! Realiza el anticipo para iniciar la producción.')}>
                Aceptar cotización
              </button>
              {confirmarRechazo ? (
                <>
                  <button type="button" className="btn-peligro" disabled={ocupado} onClick={() => accion('rechazar', 'Rechazaste la cotización.')}>Sí, rechazar</button>
                  <button type="button" className="btn-secundario" onClick={() => setConfirmarRechazo(false)}>Cancelar</button>
                </>
              ) : (
                <button type="button" className="btn-peligro" onClick={() => setConfirmarRechazo(true)}>Rechazar</button>
              )}
              <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="btn-secundario">Descargar factura</a>
            </div>
          </div>
        )}

        {(pedido.estado === 'Aprobado' || pedido.estado === 'En producción') && pedido.saldoPendiente > 0 && (
          <Alerta tipo="info">
            Anticipo confirmado. El código QR para pagar el saldo pendiente ({usd(pedido.saldoPendiente)}) se habilitará cuando tu pedido esté «Listo» para entrega.
          </Alerta>
        )}

        {(pedido.estado === 'Aceptada' || (pedido.estado === 'Listo' && pedido.saldoPendiente > 0)) && (() => {
          const origen = typeof window !== 'undefined' ? window.location.origin : '';
          const esLocalHost =
            typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
          const base = cuenta?.urlBaseQr || (esLocalHost && urlLan ? urlLan : origen);
          const urlQr = base ? `${base}/pagar/${pedido.idPedido}` : `/pagar/${pedido.idPedido}`;
          const enVerificacion = pedido.montoEnVerificacion ?? 0;
          const esAnticipo = pedido.estado === 'Aceptada';
          const confirmado = esAnticipo ? pedido.anticipoPagado : pedido.saldoPagado;
          const requerido = esAnticipo ? pedido.anticipoMinimo : pedido.saldoPendiente;
          const qrDeshabilitado = esAnticipo
            ? pedido.anticipoPagado + (pedido.anticipoPendienteVerificacion ?? 0) >= pedido.anticipoMinimo
            : pedido.saldoPendiente - (pedido.saldoPendienteVerificacion ?? 0) <= 0;
          return (
            <section className="tarjeta space-y-4 border-amber-300 bg-amber-50/40">
              <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
                <div className="space-y-3">
                  <h2>{esAnticipo ? 'Paga tu anticipo con QR Deuna o en efectivo' : 'Paga el saldo pendiente con QR Deuna o en efectivo'}</h2>
                  <p className="text-sm text-cafe/85">
                    {esAnticipo
                      ? `Registra un anticipo de al menos ${usd(pedido.anticipoMinimo)} antes del ${fecha(pedido.fechaVencimiento)} para aprobar la producción.`
                      : `Tu pedido está listo. Cancela el saldo pendiente de ${usd(pedido.saldoPendiente)} antes de la entrega.`}
                  </p>
                  <div className="flex flex-wrap gap-3 text-sm">
                    <span className="rounded-lg bg-white px-3 py-1.5 font-medium ring-1 ring-piedra/60">
                      Confirmado: <strong className="tabular-nums text-emerald-800">{usd(confirmado)}</strong>
                    </span>
                    {enVerificacion > 0 && (
                      <span className="rounded-lg bg-amber-100 px-3 py-1.5 font-medium text-amber-950 ring-1 ring-amber-400">
                        En verificación: <strong className="tabular-nums">{usd(enVerificacion)}</strong>
                      </span>
                    )}
                    <span className="rounded-lg bg-white px-3 py-1.5 font-medium ring-1 ring-piedra/60">
                      {esAnticipo ? 'Faltante mínimo' : 'Pendiente'}:{' '}
                      <strong className="tabular-nums">{usd(Math.max(requerido - (esAnticipo ? confirmado : 0), 0))}</strong>
                    </span>
                  </div>
                  {enVerificacion > 0 && (
                    <Alerta tipo="info">
                      Ya recibimos tu transferencia por {usd(enVerificacion)}. Espera a que el administrador valide el pago en cuenta.
                    </Alerta>
                  )}
                  {cuenta && (
                    <p className="text-xs text-cafe-medio">
                      Cuenta Deuna: <strong>{cuenta.titular}</strong> · {cuenta.banco} · {cuenta.tipoCuenta} {cuenta.numeroCuenta}
                    </p>
                  )}
                  {qrDeshabilitado ? (
                    <p className="text-xs font-medium text-cafe-medio">
                      Enlace QR deshabilitado temporalmente mientras se valida el pago.
                    </p>
                  ) : (
                    <div>
                      <a
                        href={`/pagar/${pedido.idPedido}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-secundario inline-block px-3 py-1.5 text-xs"
                      >
                        Abrir enlace de pago
                      </a>
                    </div>
                  )}
                </div>
                {qrDeshabilitado ? (
                  <div className="flex h-[220px] w-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-piedra bg-white/80 p-4 text-center">
                    <span className="text-sm font-bold text-cafe">QR en pausa</span>
                    <span className="mt-1 text-xs text-cafe-medio">
                      Esperando validación del administrador para evitar pagos duplicados.
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 rounded-2xl bg-white p-3 ring-1 ring-piedra/60">
                    <CodigoQr valor={urlQr} etiqueta={`QR Deuna para pedido #${codigo(pedido.idPedido)}`} />
                    <span className="text-xs font-medium text-cafe-medio">Escanea desde tu celular</span>
                    <span className="max-w-[220px] break-all text-center font-mono text-[10px] text-cafe-medio">{urlQr}</span>
                  </div>
                )}
              </div>
            </section>
          );
        })()}

        {pedido.estado === 'Listo' && <Alerta tipo="exito">¡Tu pedido está listo! Saldo pendiente: {usd(pedido.saldoPendiente)}.</Alerta>}
        {pedido.estado === 'Vencida' && <Alerta tipo="aviso">La cotización venció sin anticipo. Puedes armar un pedido nuevo.</Alerta>}

        <section className="tarjeta">
          <div className="mb-3 flex items-center justify-between">
            <h2>Detalle y totales</h2>
            {pedido.fechaEnvio && (
              <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="text-sm font-semibold underline">Factura</a>
            )}
          </div>
          <ResumenPedido pedido={pedido} />
        </section>

        <section className="tarjeta">
          <h2 className="mb-3">Diseños</h2>
          <DisenosPedido pedido={pedido} />
        </section>

        <HistorialPagos pagos={pedido.pagos} titulo="Pagos registrados" />
      </div>
    </>
  );
}
