import { fecha, usd } from '@/lib/api';
import type { EstadoPago, Pago } from '@/lib/tipos';

const ESTADOS_PAGO_UI: Record<EstadoPago, { texto: string; clase: string }> = {
  VERIFICADO: { texto: 'Verificado', clase: 'bg-emerald-100 text-emerald-950 ring-emerald-400' },
  PENDIENTE: { texto: 'En verificación', clase: 'bg-amber-100 text-amber-950 ring-amber-400' },
  RECHAZADO: { texto: 'Rechazado', clase: 'bg-red-100 text-red-950 ring-red-400' },
};

export function HistorialPagos({
  pagos,
  conHora = false,
  titulo = 'Pagos',
  mostrarVacio = false,
}: {
  pagos: Pago[];
  conHora?: boolean;
  titulo?: string;
  mostrarVacio?: boolean;
}) {
  if (pagos.length === 0 && !mostrarVacio) return null;

  return (
    <section className="tarjeta">
      <h2 className="mb-3">{titulo}</h2>
      {pagos.length === 0 ? (
        <p className="text-sm text-cafe-medio">Sin pagos registrados.</p>
      ) : (
        <ul className="divide-y divide-piedra/40 text-sm">
          {pagos.map((p) => {
            const estado = p.estado ?? 'VERIFICADO';
            const badge = ESTADOS_PAGO_UI[estado];
            return (
              <li key={p.idPago} className="flex items-start justify-between gap-2 py-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">
                      {p.tipo === 'ANTICIPO' ? 'Anticipo' : 'Saldo'} · {p.medio === 'TRANSFERENCIA' ? 'Transferencia' : 'Efectivo'}
                    </span>
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ${badge.clase}`}>
                      {badge.texto}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-cafe-medio">
                    {conHora ? fecha(p.fecha, true) : fecha(p.fecha)}
                    {p.referencia ? ` · Ref. ${p.referencia}` : ''}
                  </p>
                </div>
                <span className="font-semibold tabular-nums">{usd(p.monto)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
