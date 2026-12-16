'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DisenosPedido } from '@/components/DisenosPedido';
import { ResumenPedido } from '@/components/ResumenPedido';
import { Alerta, Cargando, InsigniaEstado, Titulo } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import type { EstadoPedido, Pedido } from '@/lib/tipos';

const LINEA: EstadoPedido[] = ['Borrador', 'Por revisar', 'Enviada', 'Aceptada', 'Aprobado', 'En producción', 'Listo', 'Entregado'];

/** Detalle del pedido y Cotización: el cliente la acepta o la rechaza (RF-05). */
export default function DetallePedido({ params }: { params: { id: string } }) {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);

  const cargar = useCallback(() => {
    api<Pedido>(`cotizacion/pedidos/${params.id}`).then(setPedido).catch((e) => setError(mensajeError(e)));
  }, [params.id]);
  useEffect(cargar, [cargar]);

  async function accion(ruta: string, exito: string) {
    setOcupado(true);
    setError(null);
    try {
      setPedido(await api<Pedido>(`cotizacion/pedidos/${params.id}/${ruta}`, { method: 'POST' }));
      setAviso(exito);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
      setConfirmarRechazo(false);
    }
  }

  if (!pedido) return error ? <Alerta>{error}</Alerta> : <Cargando />;
  const paso = LINEA.indexOf(pedido.estado);

  return (
    <>
      <Titulo titulo={`Pedido #${codigo(pedido.idPedido)}`} subtitulo={`Creado el ${fecha(pedido.fechaCreacion, true)}`}>
        <InsigniaEstado estado={pedido.estado} />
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
        {aviso && <Alerta tipo="exito">{aviso}</Alerta>}
        {error && <Alerta>{error}</Alerta>}

        {pedido.estado === 'Borrador' && (
          <div className="tarjeta space-y-3">
            <h2>Siguiente paso: tu diseño</h2>
            <p className="text-sm text-cafe/80">Sube o genera tu diseño (es obligatorio), ajústalo en la vista previa y envía el pedido a revisión.</p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/cliente/pedidos/${pedido.idPedido}/diseno`} className="btn-secundario">Crea tu diseño</Link>
              <Link href={`/cliente/pedidos/${pedido.idPedido}/vista-previa`} className="btn-secundario">Vista previa 2D</Link>
              <button className="btn-primario" disabled={ocupado} onClick={() => accion('solicitar-revision', 'Enviamos tu pedido a revisión. Te avisaremos por correo cuando la cotización esté lista.')}>
                Enviar a revisión
              </button>
            </div>
          </div>
        )}

        {pedido.estado === 'Por revisar' && <Alerta tipo="info">El emprendedor está revisando tu pedido. Recibirás la cotización por correo.</Alerta>}

        {pedido.estado === 'Enviada' && (
          <div className="tarjeta space-y-3 border-sky-300">
            <h2>Tu cotización está lista</h2>
            <p className="text-sm">
              Total <strong>{usd(pedido.total)}</strong>. Válida hasta el <strong>{fecha(pedido.fechaVencimiento)}</strong>. Al aceptarla, registra un
              anticipo de al menos <strong>{usd(pedido.anticipoMinimo)}</strong> para aprobar la producción.
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-primario" disabled={ocupado} onClick={() => accion('aceptar', '¡Cotización aceptada! Realiza el anticipo para iniciar la producción.')}>
                Aceptar cotización
              </button>
              {confirmarRechazo ? (
                <>
                  <button className="btn-peligro" disabled={ocupado} onClick={() => accion('rechazar', 'Rechazaste la cotización.')}>Sí, rechazar</button>
                  <button className="btn-secundario" onClick={() => setConfirmarRechazo(false)}>Cancelar</button>
                </>
              ) : (
                <button className="btn-peligro" onClick={() => setConfirmarRechazo(true)}>Rechazar</button>
              )}
              <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="btn-secundario">Descargar PDF</a>
            </div>
          </div>
        )}

        {pedido.estado === 'Aceptada' && (
          <Alerta tipo="aviso">
            Registra un anticipo de al menos {usd(pedido.anticipoMinimo)} (transferencia o efectivo) antes del {fecha(pedido.fechaVencimiento)}. Pagado hasta ahora:{' '}
            {usd(pedido.anticipoPagado)}.
          </Alerta>
        )}
        {pedido.estado === 'Listo' && <Alerta tipo="exito">¡Tu pedido está listo! Saldo pendiente: {usd(pedido.saldoPendiente)}.</Alerta>}
        {pedido.estado === 'Vencida' && <Alerta tipo="aviso">La cotización venció sin anticipo. Puedes armar un pedido nuevo.</Alerta>}

        <section className="tarjeta">
          <div className="mb-3 flex items-center justify-between">
            <h2>Detalle y totales</h2>
            {pedido.fechaEnvio && (
              <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="text-sm font-semibold underline">PDF</a>
            )}
          </div>
          <ResumenPedido pedido={pedido} />
        </section>

        <section className="tarjeta">
          <h2 className="mb-3">Diseños</h2>
          <DisenosPedido pedido={pedido} />
        </section>

        {pedido.pagos.length > 0 && (
          <section className="tarjeta">
            <h2 className="mb-3">Pagos registrados</h2>
            <ul className="divide-y divide-piedra/40 text-sm">
              {pedido.pagos.map((p) => (
                <li key={p.idPago} className="flex justify-between py-2">
                  <span>{p.tipo === 'ANTICIPO' ? 'Anticipo' : 'Saldo'} · {p.medio.toLowerCase()} · {fecha(p.fecha)}</span>
                  <span className="font-semibold tabular-nums">{usd(p.monto)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
