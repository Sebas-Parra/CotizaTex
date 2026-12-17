export type Servicio = 'auth' | 'cotizacion' | 'diseno';

export function baseDeServicio(servicio: Servicio): string {
  const gateway = process.env.API_INTERNAL_URL ?? 'http://localhost:8080';
  if (servicio === 'auth') return process.env.MS2_INTERNAL_URL ?? gateway;
  if (servicio === 'cotizacion') return process.env.MS1_INTERNAL_URL ?? gateway;
  return process.env.MS3_INTERNAL_URL ?? gateway;
}
