import { fecha, usd } from '@/lib/api';
import type { Pago } from '@/lib/tipos';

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
          {pagos.map((p) => (
            <li key={p.idPago} className="flex justify-between gap-2 py-2">
              <span>
                {p.tipo === 'ANTICIPO' ? 'Anticipo' : 'Saldo'} · {p.medio.toLowerCase()}
                {conHora ? (
                  <>
                    <br />
                    <span className="text-xs text-cafe-medio">{fecha(p.fecha, true)}</span>
                  </>
                ) : (
                  ` · ${fecha(p.fecha)}`
                )}
              </span>
              <span className="font-semibold tabular-nums">{usd(p.monto)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
