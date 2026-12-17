'use client';

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

export function CodigoQr({ valor, etiqueta = 'Código QR de pago' }: { valor: string; etiqueta?: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    void QRCode.toDataURL(valor, { width: 220, margin: 2 })
      .then((url) => {
        if (activo) setSrc(url);
      })
      .catch(() => {
        if (activo) setSrc(null);
      });
    return () => {
      activo = false;
    };
  }, [valor]);

  if (!src) {
    return (
      <div className="flex h-[220px] w-[220px] items-center justify-center rounded-xl border border-piedra bg-white text-xs text-cafe-medio">
        Generando QR…
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={etiqueta}
      width={220}
      height={220}
      className="h-[220px] w-[220px] rounded-xl border border-piedra bg-white p-2 shadow-sm"
    />
  );
}
