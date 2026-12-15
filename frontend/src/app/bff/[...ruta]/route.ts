import { NextRequest } from 'next/server';
import { COOKIE_TOKEN } from '@/lib/sesion';

export const dynamic = 'force-dynamic';
const BASE = process.env.API_INTERNAL_URL ?? 'http://localhost:8080';
const SERVICIOS = new Set(['auth', 'cotizacion', 'diseno']);
const CABECERAS_RESPUESTA = ['content-type', 'content-disposition', 'cache-control'];

/**
 * BFF: reenvía /bff/{servicio}/... al gateway (/api/{servicio}/...) agregando el JWT
 * guardado en la cookie httpOnly como cabecera Authorization.
 */
async function reenviar(req: NextRequest, { params }: { params: { ruta: string[] } }) {
  const [servicio] = params.ruta;
  if (!SERVICIOS.has(servicio) || params.ruta.some((p) => p === '..')) {
    return Response.json({ mensaje: 'Ruta no permitida' }, { status: 404 });
  }
  const url = `${BASE}/api/${params.ruta.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;
  const headers = new Headers();
  const tipo = req.headers.get('content-type');
  if (tipo) headers.set('content-type', tipo);
  const token = req.cookies.get(COOKIE_TOKEN)?.value;
  if (token) headers.set('authorization', `Bearer ${token}`);

  const conCuerpo = !['GET', 'HEAD'].includes(req.method);
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: req.method,
      headers,
      body: conCuerpo ? req.body : undefined,
      cache: 'no-store',
      redirect: 'manual',
      // @ts-expect-error: necesario en Node para reenviar el cuerpo como stream
      duplex: conCuerpo ? 'half' : undefined,
    });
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
