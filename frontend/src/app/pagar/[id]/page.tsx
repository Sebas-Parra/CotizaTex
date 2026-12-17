'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { ConfiguracionPago, EstadoPedido } from '@/lib/tipos';

interface ResumenQr {
  idPedido: string;
  estado: EstadoPedido;
  fechaVencimiento: string | null;
  total: number;
  anticipoMinimo: number;
  anticipoPagado: number;
  anticipoPendienteVerificacion: number;
  saldoPagado: number;
  saldoPendiente: number;
  saldoPendienteVerificacion: number;
  montoEnVerificacion: number;
  cuenta: ConfiguracionPago;
  tipoPagoPermitido: 'ANTICIPO' | 'SALDO' | null;
  montoSugerido: number;
  montoMaximoPermitido: number;
  puedePagar: boolean;
  motivoBloqueo: string | null;
}

interface RespuestaTransferencia {
  idPedido: string;
  pago: {
    idPago?: string;
    tipo: 'ANTICIPO' | 'SALDO';
    monto: number;
    medio: 'TRANSFERENCIA' | 'EFECTIVO';
    estado: 'PENDIENTE' | 'VERIFICADO' | 'RECHAZADO';
    referencia: string | null;
    fecha: string;
  };
}

export default function PagarPorQr({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [resumen, setResumen] = useState<ResumenQr | null>(null);
  const [monto, setMonto] = useState('');
  const [referencia, setReferencia] = useState('');
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [comprobante, setComprobante] = useState<RespuestaTransferencia['pago'] | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api<ResumenQr>(`cotizacion/pagos-qr/${params.id}`);
      setResumen(r);
      setMonto((actual) => {
        if (!actual) return r.montoSugerido > 0 ? r.montoSugerido.toFixed(2) : '';
        const n = Number(actual);
        if (!Number.isFinite(n) || n > r.montoMaximoPermitido) {
          return r.montoSugerido > 0 ? r.montoSugerido.toFixed(2) : '';
        }
        return actual;
      });
    } catch (e) {
      setErrorCarga(mensajeError(e));
    }
  }, [params.id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useAutoRefresco(() => {
    void cargar();
  }, 4000, true);

  async function enviarTransferencia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resumen) return;
    const valor = Number(monto);
    if (!Number.isFinite(valor) || valor <= 0) {
      notificar('Ingresa un monto válido mayor a $0,00.', 'error');
      return;
    }
    if (valor > resumen.montoMaximoPermitido) {
      notificar(`El monto máximo permitido en este momento es ${usd(resumen.montoMaximoPermitido)}.`, 'error');
      return;
    }
    setEnviando(true);
    try {
      const r = await api<RespuestaTransferencia>(`cotizacion/pagos-qr/${params.id}`, {
        method: 'POST',
        json: {
          monto: valor.toFixed(2),
          ...(referencia.trim() ? { referencia: referencia.trim() } : {}),
        },
      });
      setComprobante(r.pago);
      setReferencia('');
      setMonto('');
      notificar('Transferencia enviada. Espera a que el administrador valide el pago.', 'exito');
      await cargar();
    } catch (err) {
      notificar(mensajeError(err), 'error');
    } finally {
      setEnviando(false);
    }
  }

  if (!resumen) return errorCarga ? <Alerta>{errorCarga}</Alerta> : <Cargando />;

  const confirmado = resumen.anticipoPagado + resumen.saldoPagado;

  return (
    <div className="mx-auto max-w-md space-y-4">
      <section className="tarjeta space-y-3 border-cafe/20">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Pago móvil Deuna</p>
            <h1 className="text-xl font-bold">Pedido #{codigo(resumen.idPedido)}</h1>
          </div>
          <InsigniaEstado estado={resumen.estado} />
        </div>

        <div className="rounded-xl bg-crema/70 p-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-cafe-medio">Cuenta destino</p>
          <p className="mt-1 font-bold text-cafe">{resumen.cuenta.titular}</p>
          <p className="text-cafe/85">{resumen.cuenta.banco}</p>
          <p className="font-mono text-xs text-cafe-medio">
            {resumen.cuenta.tipoCuenta} · {resumen.cuenta.numeroCuenta}
          </p>
        </div>

        <dl className="divide-y divide-piedra/40 text-sm">
          <div className="flex justify-between py-1.5">
            <dt className="text-cafe-medio">Total del pedido</dt>
            <dd className="font-semibold tabular-nums">{usd(resumen.total)}</dd>
          </div>
          <div className="flex justify-between py-1.5">
            <dt className="text-cafe-medio">Confirmado</dt>
            <dd className="font-semibold tabular-nums text-emerald-800">{usd(confirmado)}</dd>
          </div>
          {resumen.montoEnVerificacion > 0 && (
            <div className="flex justify-between py-1.5">
              <dt className="text-cafe-medio">En verificación</dt>
              <dd className="font-semibold tabular-nums text-amber-800">{usd(resumen.montoEnVerificacion)}</dd>
            </div>
          )}
          <div className="flex justify-between py-1.5">
            <dt className="text-cafe-medio">
              {resumen.tipoPagoPermitido === 'ANTICIPO' ? 'Anticipo mínimo' : 'Saldo pendiente'}
            </dt>
            <dd className="font-bold tabular-nums">
              {resumen.tipoPagoPermitido === 'ANTICIPO' ? usd(resumen.anticipoMinimo) : usd(resumen.saldoPendiente)}
            </dd>
          </div>
        </dl>
        {resumen.fechaVencimiento && resumen.estado === 'Aceptada' && (
          <p className="text-xs text-cafe-medio">Válida hasta el {fecha(resumen.fechaVencimiento)}.</p>
        )}
      </section>

      {comprobante && (
        <section className="tarjeta space-y-2 border-emerald-400 bg-emerald-50/70">
          <p className="text-sm font-bold text-emerald-950">Transferencia enviada</p>
          <p className="text-sm text-emerald-900">
            Monto registrado: <strong className="tabular-nums">{usd(comprobante.monto)}</strong>
            {comprobante.referencia ? ` · Ref. ${comprobante.referencia}` : ''}.
          </p>
          <p className="text-xs text-emerald-900">
            Espera a que el administrador valide el pago en la cuenta para actualizar tu pedido.
          </p>
        </section>
      )}

      {resumen.puedePagar ? (
        <form onSubmit={enviarTransferencia} className="tarjeta space-y-4">
          <h2>Completar transferencia</h2>
          <label className="block">
            <span className="etiqueta">Monto a transferir (USD)</span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={resumen.montoMaximoPermitido.toFixed(2)}
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              required
              className="campo text-lg font-bold tabular-nums"
            />
            <span className="mt-1 block text-xs text-cafe-medio">
              Máximo disponible por cubrir: {usd(resumen.montoMaximoPermitido)}
            </span>
          </label>
          <label className="block">
            <span className="etiqueta">Comprobante o nota (opcional)</span>
            <input
              type="text"
              maxLength={80}
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder="Ej.: Transferencia Deuna celular"
              className="campo"
            />
          </label>
          <button type="submit" className="btn-primario w-full py-3 text-base" disabled={enviando}>
            {enviando ? 'Enviando pago…' : 'Pagar ahora'}
          </button>
        </form>
      ) : (
        <Alerta tipo="aviso">{resumen.motivoBloqueo ?? 'No hay pagos pendientes por enviar.'}</Alerta>
      )}
    </div>
  );
}
