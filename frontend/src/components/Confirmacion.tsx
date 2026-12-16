'use client';

export function Confirmacion({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = 'Confirmar',
  peligroso = false,
  ocupado = false,
  onConfirmar,
  onCancelar,
}: {
  abierto: boolean;
  titulo: string;
  mensaje: string;
  textoConfirmar?: string;
  peligroso?: boolean;
  ocupado?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  if (!abierto) return null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-cafe/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmacion-titulo"
    >
      <div className="tarjeta w-full max-w-md space-y-4">
        <h2 id="confirmacion-titulo">{titulo}</h2>
        <p className="text-sm text-cafe/80">{mensaje}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="btn-secundario" disabled={ocupado} onClick={onCancelar}>
            Cancelar
          </button>
          <button
            type="button"
            className={peligroso ? 'btn-peligro' : 'btn-primario'}
            disabled={ocupado}
            onClick={onConfirmar}
          >
            {ocupado ? 'Procesando…' : textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
