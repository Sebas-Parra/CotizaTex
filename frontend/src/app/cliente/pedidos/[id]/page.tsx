'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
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
import type { EstadoPedido, Pedido } from '@/lib/tipos';

const LINEA: EstadoPedido[] = ['Borrador', 'Por revisar', 'Enviada', 'Aceptada', 'Aprobado', 'En producción', 'Listo', 'Entregado'];

export default function DetallePedido({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);
  const [ultimoPaso, setUltimoPaso] = useState<PasoBorrador>('diseno');

  useEffect(() => {
    setUltimoPaso(leerPasoBorrador(params.id));
  }, [params.id]);

  const cargar = useCallback(() => {
    api<Pedido>(`cotizacion/pedidos/${params.id}`).then(setPedido).catch((e) => setError(mensajeError(e)));
  }, [params.id]);
  useEffect(cargar, [cargar]);

  async function accion(ruta: string, exito: string) {
    setOcupado(true);
    try {
      setPedido(await api<Pedido>(`cotizacion/pedidos/${params.id}/${ruta}`, { method: 'POST' }));
      if (ruta === 'solicitar-revision') limpiarPasoBorrador(params.id);
      notificar(exito, 'exito');
    } catch (e) {
      notificar(mensajeError(e), 'error');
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
            <h2>Continúa configurando tu pedido</h2>
            <p className="text-sm text-cafe/80">
              Retoma exactamente donde te quedaste o envía tu pedido a revisión cuando ya esté listo.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/cliente/pedidos/${pedido.idPedido}/${ultimoPaso}`} className="btn-primario">
                Regresar a {etiquetaPasoBorrador(ultimoPaso)}
              </Link>
              <button
                className="btn-secundario"
                disabled={ocupado}
                onClick={() =>
                  accion(
                    'solicitar-revision',
                    'Enviamos tu pedido a revisión. Te avisaremos por correo cuando la cotización esté lista.',
                  )
                }
              >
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

        <HistorialPagos pagos={pedido.pagos} titulo="Pagos registrados" />
      </div>
    </>
  );
}
