import { api } from '@/lib/api';
import type { ConfiguracionPago } from '@/lib/tipos';

const TTL_MS = 60_000;

let cacheCuenta: { valor: ConfiguracionPago; expira: number } | null = null;
let promesaCuenta: Promise<ConfiguracionPago> | null = null;

let cacheRed: { valor: { ip: string | null; urlLan: string | null }; expira: number } | null = null;
let promesaRed: Promise<{ ip: string | null; urlLan: string | null }> | null = null;

export async function obtenerCuentaPago(forzar = false): Promise<ConfiguracionPago> {
  const ahora = Date.now();
  if (!forzar && cacheCuenta && ahora < cacheCuenta.expira) return cacheCuenta.valor;
  if (!forzar && promesaCuenta) return promesaCuenta;
  promesaCuenta = api<ConfiguracionPago>('cotizacion/configuracion-pago')
    .then((valor) => {
      cacheCuenta = { valor, expira: Date.now() + TTL_MS };
      return valor;
    })
    .finally(() => {
      promesaCuenta = null;
    });
  return promesaCuenta;
}

export function invalidarCuentaPago(nueva?: ConfiguracionPago) {
  cacheCuenta = nueva ? { valor: nueva, expira: Date.now() + TTL_MS } : null;
}

export async function obtenerUrlLan(): Promise<{ ip: string | null; urlLan: string | null }> {
  const ahora = Date.now();
  if (cacheRed && ahora < cacheRed.expira) return cacheRed.valor;
  if (promesaRed) return promesaRed;
  promesaRed = fetch('/api/red-local', { cache: 'no-store' })
    .then(async (r) => {
      if (!r.ok) return { ip: null, urlLan: null };
      const datos = (await r.json()) as { ip?: string | null; urlLan?: string | null };
      const valor = { ip: datos.ip ?? null, urlLan: datos.urlLan ?? null };
      cacheRed = { valor, expira: Date.now() + TTL_MS };
      return valor;
    })
    .catch(() => ({ ip: null, urlLan: null }))
    .finally(() => {
      promesaRed = null;
    });
  return promesaRed;
}
