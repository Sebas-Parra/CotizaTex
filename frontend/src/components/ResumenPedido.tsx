import { usd } from '@/lib/api';
import type { Pedido } from '@/lib/tipos';
import { Dato } from './ui';

/** Detalle de líneas y totales calculados por MS1. */
export function ResumenPedido({ pedido }: { pedido: Pedido }) {
  return (
    <div className="space-y-4">
      <div className="-mx-4 overflow-x-auto sm:mx-0">
        <table className="tabla min-w-[520px]">
          <thead>
            <tr>
              <th>Prenda</th>
              <th>Color</th>
              <th>Talla</th>
              <th>Zonas</th>
              <th className="text-right">Cant.</th>
              <th className="text-right">P. unit.</th>
              <th className="text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {pedido.detalles.map((d) => (
              <tr key={d.idDetalle}>
                <td>{d.nombrePrenda}</td>
                <td>{d.color}</td>
                <td>{d.talla}</td>
                <td className="text-xs">{d.zonas.map((z) => z.nombreZona).join(', ')}</td>
                <td className="text-right tabular-nums">{d.cantidad}</td>
                <td className="text-right tabular-nums">{usd(d.precioUnitario)}</td>
                <td className="text-right tabular-nums">{usd(d.subtotalLinea)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ml-auto max-w-sm divide-y divide-piedra/40">
        <Dato etiqueta={`Subtotal (${pedido.cantidadTotal} prendas)`} valor={usd(pedido.subtotal)} />
        <Dato etiqueta="Descuento" valor={`− ${usd(pedido.descuentoAplicado)}`} />
        <Dato etiqueta="IVA 15 %" valor={usd(pedido.iva)} />
        <Dato etiqueta="Total" valor={usd(pedido.total)} fuerte />
        <Dato etiqueta="Anticipo mínimo (50 %)" valor={usd(pedido.anticipoMinimo)} />
        {(pedido.anticipoPagado > 0 || pedido.saldoPagado > 0) && (
          <>
            <Dato etiqueta="Anticipo pagado" valor={usd(pedido.anticipoPagado)} />
            <Dato etiqueta="Saldo pagado" valor={usd(pedido.saldoPagado)} />
            <Dato etiqueta="Saldo pendiente" valor={usd(pedido.saldoPendiente)} fuerte />
          </>
        )}
      </div>
    </div>
  );
}
