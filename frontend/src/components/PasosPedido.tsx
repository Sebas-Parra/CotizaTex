import Link from 'next/link';

const PASOS = [
  { id: 1, titulo: 'Prenda y tallas' },
  { id: 2, titulo: 'Diseño' },
  { id: 3, titulo: 'Vista previa 2D' },
  { id: 4, titulo: 'Cotización' },
];

export function PasosPedido({
  pasoActual,
  idPedido,
}: {
  pasoActual: 1 | 2 | 3 | 4;
  idPedido?: string;
}) {
  const enlaces: Record<number, string | null> = {
    1: idPedido ? `/cliente/pedidos/${idPedido}` : null,
    2: idPedido ? `/cliente/pedidos/${idPedido}/diseno` : null,
    3: idPedido ? `/cliente/pedidos/${idPedido}/vista-previa` : null,
    4: idPedido ? `/cliente/pedidos/${idPedido}` : null,
  };

  return (
    <nav aria-label="Pasos del pedido" className="mb-6">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {PASOS.map((p) => {
          const activo = p.id === pasoActual;
          const completado = p.id < pasoActual;
          const href = enlaces[p.id];
          const contenido = (
            <div
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                activo
                  ? 'border-cafe bg-cafe text-crema shadow-sm'
                  : completado
                    ? 'border-cafe-medio/40 bg-white text-cafe hover:border-cafe'
                    : 'border-piedra/50 bg-white/60 text-cafe-medio'
              }`}
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  activo
                    ? 'bg-arena text-cafe'
                    : completado
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-crema text-cafe-medio'
                }`}
              >
                {completado ? '✓' : p.id}
              </span>
              <span className="truncate font-semibold">{p.titulo}</span>
            </div>
          );

          return (
            <li key={p.id}>
              {href && !activo ? <Link href={href}>{contenido}</Link> : contenido}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
