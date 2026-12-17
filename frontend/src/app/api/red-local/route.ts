import os from 'node:os';
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const VIRTUALES = /vethernet|wsl|hyper-v|docker|virtual|vmware|vbox|tailscale|loopback/i;
const FISICAS = /wi-?fi|ethernet|wlan|en/i;
const PRIVADA_172 = /^172\.(1[6-9]|2\d|3[01])\./;

type Candidata = { ip: string; prioridad: number };

function esIpv4Util(item: os.NetworkInterfaceInfo): boolean {
  if (item.family !== 'IPv4' || item.internal) return false;
  return !item.address.startsWith('127.') && !item.address.startsWith('169.254.');
}

/** Prefiere las redes domésticas (192.168) sobre 10.x, luego 172.16–31 y al final cualquier otra. */
function prioridadRango(ip: string): number {
  if (ip.startsWith('192.168.')) return 1;
  if (ip.startsWith('10.')) return 2;
  if (PRIVADA_172.test(ip)) return 3;
  return 4;
}

function candidatasDe(nombre: string, lista: os.NetworkInterfaceInfo[]): Candidata[] {
  const extra = FISICAS.test(nombre) ? 0 : 10;
  return lista.filter(esIpv4Util).map((item) => ({ ip: item.address, prioridad: extra + prioridadRango(item.address) }));
}

function detectarIpLan(): string | null {
  const candidatas = Object.entries(os.networkInterfaces())
    .filter(([nombre, lista]) => lista && !VIRTUALES.test(nombre))
    .flatMap(([nombre, lista]) => candidatasDe(nombre, lista ?? []));
  candidatas.sort((a, b) => a.prioridad - b.prioridad);
  return candidatas[0]?.ip ?? null;
}

export function GET(req: NextRequest) {
  const ip = detectarIpLan();
  const puerto = req.nextUrl.port || '3002';
  const urlLan = ip ? `http://${ip}:${puerto}` : null;
  return Response.json({ ip, urlLan }, { headers: { 'cache-control': 'no-store' } });
}
