import { NextRequest } from 'next/server';
import { COOKIE_TOKEN } from '@/lib/sesion';
import { baseDeServicio, type Servicio } from '@/lib/servicios';

export const dynamic = 'force-dynamic';
const SERVICIOS = new Set<Servicio>(['auth', 'cotizacion', 'diseno']);
const CABECERAS_RESPUESTA = ['content-type', 'content-disposition', 'cache-control'];

async function reenviar(req: NextRequest, { params }: { params: { ruta: string[] } }) {
  const [servicio] = params.ruta;
  if (!SERVICIOS.has(servicio as Servicio) || params.ruta.some((p) => p === '..')) {
    return Response.json({ mensaje: 'Ruta no permitida' }, { status: 404 });
  }
  const base = baseDeServicio(servicio as Servicio);
  const url = `${base}/api/${params.ruta.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const headers = new Headers();
  const tipo = req.headers.get('content-type');
  if (tipo) headers.set('content-type', tipo);
  const token = req.cookies.get(COOKIE_TOKEN)?.value;
  if (token) headers.set('authorization', `Bearer ${token}`);

  const conCuerpo = !['GET', 'HEAD'].includes(req.method);
  const opciones: RequestInit & { duplex?: 'half' } = {
    method: req.method,
    headers,
    body: conCuerpo ? req.body : undefined,
    cache: 'no-store',
    redirect: 'manual',
    duplex: conCuerpo ? 'half' : undefined,
  };
  let resp: Response;
  try {
    resp = await fetch(url, opciones);
  } catch {
    return Response.json({ mensaje: 'Servicio no disponible, intenta en unos segundos' }, { status: 503 });
  }
  const salida = new Headers();
  for (const h of CABECERAS_RESPUESTA) {
    const v = resp.headers.get(h);
    if (v) salida.set(h, v);
  }
  return new Response(resp.body, { status: resp.status, headers: salida });
}

export { reenviar as GET, reenviar as POST, reenviar as PUT, reenviar as PATCH, reenviar as DELETE };
