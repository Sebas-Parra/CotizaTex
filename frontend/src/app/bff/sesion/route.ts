import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_TOKEN, inicioDe, leerToken } from '@/lib/sesion';

export const dynamic = 'force-dynamic';
const BASE = process.env.API_INTERNAL_URL ?? 'http://localhost:8080';

/** Inicia sesión en MS2 y guarda el JWT en una cookie httpOnly (el navegador nunca lo lee). */
export async function POST(req: NextRequest) {
  const cuerpo = await req.text();
  const resp = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: cuerpo,
    cache: 'no-store',
  });
  const datos = await resp.json().catch(() => ({ mensaje: 'Servicio de autenticación no disponible' }));
  if (!resp.ok) return NextResponse.json(datos, { status: resp.status });

  const usuario = leerToken(datos.accessToken);
  if (!usuario) return NextResponse.json({ mensaje: 'Token inválido' }, { status: 502 });
  const res = NextResponse.json({ usuario, inicio: inicioDe(usuario) });
  res.cookies.set(COOKIE_TOKEN, datos.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.nextUrl.protocol === 'https:',
    path: '/',
    maxAge: Number(datos.expiraEnSegundos) || 3600,
  });
  return res;
}

export async function GET() {
  const usuario = leerToken(cookies().get(COOKIE_TOKEN)?.value);
  return usuario ? NextResponse.json({ usuario }) : NextResponse.json({ mensaje: 'Sin sesión' }, { status: 401 });
}

export async function DELETE() {
  const res = NextResponse.json({ mensaje: 'Sesión cerrada' });
  res.cookies.delete(COOKIE_TOKEN);
  return res;
}
