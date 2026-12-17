import type { EstadoPedido } from '@/lib/tipos';

const COLORES: Record<EstadoPedido, string> = {
  Borrador: 'bg-arena text-cafe ring-cafe-medio/60',
  'Por revisar': 'bg-amber-100 text-amber-950 ring-amber-400',
  Enviada: 'bg-sky-100 text-sky-950 ring-sky-400',
  Aceptada: 'bg-indigo-100 text-indigo-950 ring-indigo-400',
  Rechazada: 'bg-red-100 text-red-950 ring-red-400',
  Vencida: 'bg-stone-200 text-stone-800 ring-stone-400',
  Aprobado: 'bg-emerald-100 text-emerald-950 ring-emerald-400',
  'En producción': 'bg-orange-100 text-orange-950 ring-orange-400',
  Listo: 'bg-lime-100 text-lime-950 ring-lime-500',
  Entregado: 'bg-cafe text-crema ring-cafe',
};

const PUNTOS: Record<EstadoPedido, string> = {
  Borrador: 'bg-cafe',
  'Por revisar': 'bg-amber-600',
  Enviada: 'bg-sky-600',
  Aceptada: 'bg-indigo-600',
  Rechazada: 'bg-red-600',
  Vencida: 'bg-stone-600',
  Aprobado: 'bg-emerald-600',
  'En producción': 'bg-orange-600',
  Listo: 'bg-lime-600',
  Entregado: 'bg-arena',
};

export function InsigniaEstado({ estado }: { estado: EstadoPedido }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold shadow-sm ring-1 ${COLORES[estado]}`}
    >
      <span className={`h-2 w-2 rounded-full ${PUNTOS[estado]}`} aria-hidden />
      {estado}
    </span>
  );
}

export function Alerta({ tipo = 'error', children }: { tipo?: 'error' | 'exito' | 'aviso' | 'info'; children: React.ReactNode }) {
  const estilos = {
    error: 'border-red-300 bg-red-50 text-red-900',
    exito: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    aviso: 'border-amber-300 bg-amber-50 text-amber-900',
    info: 'border-piedra bg-white text-cafe',
  }[tipo];
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${estilos}`}>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return (
    <p className="flex items-center gap-2 py-8 text-sm text-cafe-medio" role="status">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-cafe-medio border-t-transparent" />
      {texto}
    </p>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl border border-dashed border-piedra bg-white/60 px-4 py-10 text-center text-sm text-cafe-medio">{children}</p>;
}

export function Titulo({ titulo, subtitulo, children }: { titulo: string; subtitulo?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1>{titulo}</h1>
        {subtitulo && <p className="mt-1 text-sm text-cafe-medio">{subtitulo}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Dato({ etiqueta, valor, fuerte = false }: { etiqueta: string; valor: React.ReactNode; fuerte?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <span className="text-sm text-cafe-medio">{etiqueta}</span>
      <span className={fuerte ? 'text-lg font-bold' : 'font-medium tabular-nums'}>{valor}</span>
    </div>
  );
}
