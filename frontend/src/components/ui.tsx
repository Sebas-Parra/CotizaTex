import type { EstadoPedido } from '@/lib/tipos';

const COLORES: Record<EstadoPedido, string> = {
  Borrador: 'bg-crema text-cafe ring-piedra',
  'Por revisar': 'bg-amber-50 text-amber-900 ring-amber-300',
  Enviada: 'bg-sky-50 text-sky-900 ring-sky-300',
  Aceptada: 'bg-indigo-50 text-indigo-900 ring-indigo-300',
  Rechazada: 'bg-red-50 text-red-900 ring-red-300',
  Vencida: 'bg-stone-100 text-stone-700 ring-stone-300',
  Aprobado: 'bg-emerald-50 text-emerald-900 ring-emerald-300',
  'En producción': 'bg-orange-50 text-orange-900 ring-orange-300',
  Listo: 'bg-lime-50 text-lime-900 ring-lime-400',
  Entregado: 'bg-cafe text-crema ring-cafe',
};

export function InsigniaEstado({ estado }: { estado: EstadoPedido }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${COLORES[estado]}`}>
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
      {children}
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
      {children}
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
