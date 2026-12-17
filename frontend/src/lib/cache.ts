import { api } from '@/lib/api';

interface EntradaCache<T> {
  valor: T;
  expira: number;
}

const almacen = new Map<string, EntradaCache<unknown>>();
const enVuelo = new Map<string, Promise<unknown>>();

export function leerCache<T>(clave: string): T | null {
  const entrada = almacen.get(clave);
  if (!entrada) return null;
  if (Date.now() > entrada.expira) {
    almacen.delete(clave);
    return null;
  }
  return entrada.valor as T;
}

export function guardarCache<T>(clave: string, valor: T, ttlMs = 60_000): T {
  almacen.set(clave, { valor, expira: Date.now() + ttlMs });
  return valor;
}

export function invalidarCache(prefijo?: string): void {
  if (!prefijo) {
    almacen.clear();
    return;
  }
  for (const clave of almacen.keys()) {
    if (clave.startsWith(prefijo)) almacen.delete(clave);
  }
}

export async function apiConCache<T>(
  ruta: string,
  opciones: { ttlMs?: number; forzar?: boolean } = {},
): Promise<T> {
  const { ttlMs = 60_000, forzar = false } = opciones;
  if (!forzar) {
    const enMemoria = leerCache<T>(ruta);
    if (enMemoria !== null) return enMemoria;
    const activa = enVuelo.get(ruta);
    if (activa) return activa as Promise<T>;
  }
  const promesa = api<T>(ruta)
    .then((datos) => guardarCache(ruta, datos, ttlMs))
    .finally(() => {
      enVuelo.delete(ruta);
    });
  enVuelo.set(ruta, promesa);
  return promesa;
}
