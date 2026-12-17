'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Confirmacion } from '@/components/Confirmacion';
import { DisenosPedido } from '@/components/DisenosPedido';
import { PasosPedido } from '@/components/PasosPedido';
import { ResumenPedido } from '@/components/ResumenPedido';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, InsigniaEstado, Titulo } from '@/components/ui';
import { api, codigo, fecha, mensajeError, usd } from '@/lib/api';
import { guardarPasoBorrador, limpiarPasoBorrador } from '@/lib/borrador-paso';
import type { Pedido } from '@/lib/tipos';

export default function CotizacionPedido({ params }: { params: { id: string } }) {
  const { notificar } = useToast();
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmarRechazo, setConfirmarRechazo] = useState(false);

  const cargar = useCallback(() => {
    guardarPasoBorrador(params.id, 'cotizacion');
    api<Pedido>(`cotizacion/pedidos/${params.id}`).then(setPedido).catch((e) => setErrorCarga(mensajeError(e)));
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

  if (!pedido) return errorCarga ? <Alerta>{errorCarga}</Alerta> : <Cargando />;

  return (
    <div className="space-y-6">
      <PasosPedido pasoActual={4} idPedido={pedido.idPedido} />
      <Titulo
        titulo={`Cotización del pedido #${codigo(pedido.idPedido)}`}
        subtitulo={`Creado el ${fecha(pedido.fechaCreacion, true)}`}
      >
        <InsigniaEstado estado={pedido.estado} />
        <Link href="/cliente/pedidos" className="btn-secundario">
          Volver a Mis pedidos
        </Link>
      </Titulo>

      {pedido.estado === 'Borrador' && (
        <section className="tarjeta space-y-3 border-cafe/25">
          <h2>Último paso: envía tu pedido a revisión</h2>
          <p className="text-sm text-cafe/80">
            Revisa que tus prendas, tallas, diseños y vista previa estén correctos y envíalo para recibir tu cotización formal en PDF.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-primario"
              disabled={ocupado}
              onClick={() =>
                void accion(
                  'solicitar-revision',
                  'Enviamos tu pedido a revisión. Te avisaremos por correo cuando la cotización esté lista.',
                )
              }
            >
              {ocupado ? 'Enviando…' : 'Enviar a revisión'}
            </button>
            <Link href={`/cliente/pedidos/${pedido.idPedido}/vista-previa`} className="btn-secundario">
              Editar vista previa 2D
            </Link>
          </div>
        </section>
      )}

      {pedido.estado === 'Por revisar' && (
        <section className="tarjeta flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2>Pedido en revisión</h2>
            <p className="text-sm text-cafe-medio">
              El emprendedor está revisando tu pedido. Recibirás tu cotización oficial en PDF por correo.
            </p>
          </div>
          <Link href="/cliente/pedidos" className="btn-primario">
            Ver en Mis pedidos
          </Link>
        </section>
      )}

      {pedido.estado === 'Enviada' && (
        <section className="tarjeta space-y-3 border-sky-300">
          <h2>Tu cotización está lista</h2>
          <p className="text-sm">
            Total <strong>{usd(pedido.total)}</strong>. Válida hasta el <strong>{fecha(pedido.fechaVencimiento)}</strong>. Al aceptarla, registra un anticipo de al menos{' '}
            <strong>{usd(pedido.anticipoMinimo)}</strong> para aprobar la producción.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn-primario"
              disabled={ocupado}
              onClick={() => void accion('aceptar', '¡Cotización aceptada! Realiza el anticipo para iniciar la producción.')}
            >
              Aceptar cotización
            </button>
            <button className="btn-peligro" disabled={ocupado} onClick={() => setConfirmarRechazo(true)}>
              Rechazar
            </button>
            <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="btn-secundario">
              Descargar PDF
            </a>
          </div>
        </section>
      )}

      <section className="tarjeta">
        <div className="mb-3 flex items-center justify-between">
          <h2>Detalle y totales</h2>
          {pedido.fechaEnvio && (
            <a href={`/bff/cotizacion/pedidos/${pedido.idPedido}/pdf`} className="text-sm font-semibold underline">
              Descargar PDF
            </a>
          )}
        </div>
        <ResumenPedido pedido={pedido} />
      </section>

      <section className="tarjeta">
        <h2 className="mb-3">Diseños configurados</h2>
        <DisenosPedido pedido={pedido} />
      </section>

      <Confirmacion
        abierto={confirmarRechazo}
        titulo="Rechazar cotización"
        mensaje="¿Seguro que deseas rechazar esta cotización?"
        textoConfirmar="Sí, rechazar"
        peligroso
        ocupado={ocupado}
        onCancelar={() => setConfirmarRechazo(false)}
        onConfirmar={() => void accion('rechazar', 'Rechazaste la cotización.')}
      />
    </div>
  );
}
