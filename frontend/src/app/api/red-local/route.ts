import os from 'node:os';
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const VIRTUALES = /vethernet|wsl|hyper-v|docker|virtual|vmware|vbox|tailscale|loopback/i;

function detectarIpLan(): string | null {
  const interfaces = os.networkInterfaces();
  const candidatas: Array<{ nombre: string; ip: string; prioridad: number }> = [];

  for (const [nombre, lista] of Object.entries(interfaces)) {
    if (!lista || VIRTUALES.test(nombre)) continue;
    for (const item of lista) {
      if (item.family !== 'IPv4' || item.internal) continue;
      if (item.address.startsWith('127.') || item.address.startsWith('169.254.')) continue;
      const esWifiOEth = /wi-?fi|ethernet|wlan|en/i.test(nombre) ? 0 : 10;
      const rango = item.address.startsWith('192.168.')
        ? 1
        : item.address.startsWith('10.')
          ? 2
          : /^172\.(1[6-9]|2\d|3[01])\./.test(item.address)
            ? 3
            : 4;
      candidatas.push({ nombre, ip: item.address, prioridad: esWifiOEth + rango });
    }
  }

  candidatas.sort((a, b) => a.prioridad - b.prioridad);
  return candidatas[0]?.ip ?? null;
}

export async function GET(req: NextRequest) {
  const ip = detectarIpLan();
  const puerto = req.nextUrl.port || '3002';
  const urlLan = ip ? `http://${ip}:${puerto}` : null;
  return Response.json({ ip, urlLan }, { headers: { 'cache-control': 'no-store' } });
}
