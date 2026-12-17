'use client';

export type TipoIcono = 'editar' | 'activar' | 'desactivar' | 'eliminar' | 'reenviar' | 'ver';

function IconoSvg({ tipo }: { tipo: TipoIcono }) {
  if (tipo === 'editar') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 20h9M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
      </svg>
    );
  }
  if (tipo === 'activar') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2 2 4-4" />
      </svg>
    );
  }
  if (tipo === 'desactivar') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path strokeLinecap="round" strokeLinejoin="round" d="m5.6 5.6 12.8 12.8" />
      </svg>
    );
  }
  if (tipo === 'reenviar') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4V4Z" opacity="0" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16v12H4V6Zm0 0 8 6 8-6" />
      </svg>
    );
  }
  if (tipo === 'ver') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14M10 11v6m4-6v6" />
    </svg>
  );
}

export function BotonIcono({
  etiqueta,
  icono,
  peligroso = false,
  deshabilitado = false,
  onClick,
}: {
  etiqueta: string;
  icono: TipoIcono;
  peligroso?: boolean;
  deshabilitado?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      disabled={deshabilitado}
      onClick={onClick}
      className={`group relative inline-grid h-8 w-8 place-items-center rounded-lg border transition disabled:opacity-50 ${
        peligroso
          ? 'border-red-200 bg-white text-red-700 hover:bg-red-50'
          : 'border-piedra/60 bg-white text-cafe hover:bg-crema'
      }`}
    >
      <IconoSvg tipo={icono} />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 z-30 mb-1.5 whitespace-nowrap rounded-md bg-cafe px-2 py-1 text-[11px] font-semibold text-crema opacity-0 shadow-md transition group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {etiqueta}
      </span>
    </button>
  );
}
