'use client';

import { useEffect, useRef } from 'react';

export function useAutoRefresco(fn: () => void, intervaloMs: number, activo = true) {
  const refFn = useRef(fn);
  refFn.current = fn;

  useEffect(() => {
    if (!activo) return;
    const ejecutar = () => {
      if (document.visibilityState === 'visible') refFn.current();
    };
    const timer = window.setInterval(ejecutar, intervaloMs);
    const alVolver = () => ejecutar();
    window.addEventListener('focus', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [intervaloMs, activo]);
}
