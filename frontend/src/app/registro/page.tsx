'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useToast } from '@/components/Toast';
import { api, ApiError } from '@/lib/api';

function cedulaValida(c: string): boolean {
  if (!/^\d{10}$/.test(c)) return false;
  const prov = Number(c.slice(0, 2));
  if (!((prov >= 1 && prov <= 24) || prov === 30) || Number(c[2]) >= 6) return false;
  const suma = [...c.slice(0, 9)].reduce((acc, d, i) => {
    let p = Number(d) * (i % 2 === 0 ? 2 : 1);
    if (p >= 10) p -= 9;
    return acc + p;
  }, 0);
  return (10 - (suma % 10)) % 10 === Number(c[9]);
}

const CAMPOS: Array<{ nombre: string; etiqueta: string; tipo?: string; auto?: string; opcional?: boolean; ancho?: boolean; placeholder?: string }> = [
  { nombre: 'nombres', etiqueta: 'Nombres', auto: 'given-name' },
  { nombre: 'apellidos', etiqueta: 'Apellidos', auto: 'family-name' },
  { nombre: 'cedulaIdentidad', etiqueta: 'Cédula de identidad', auto: 'off', placeholder: '10 dígitos' },
  { nombre: 'telefono', etiqueta: 'Teléfono', tipo: 'tel', auto: 'tel', opcional: true },
  { nombre: 'direccion', etiqueta: 'Dirección', auto: 'street-address', opcional: true, ancho: true },
  { nombre: 'nombreUsuario', etiqueta: 'Nombre de usuario', auto: 'username' },
  { nombre: 'correo', etiqueta: 'Correo electrónico', tipo: 'email', auto: 'email' },
  { nombre: 'contrasena', etiqueta: 'Contraseña', tipo: 'password', auto: 'new-password', ancho: true, placeholder: 'Mínimo 8 caracteres, letras y números' },
];

export default function Registro() {
  const { notificar } = useToast();
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [correoEnviado, setCorreoEnviado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const locales: Record<string, string> = {};
    if (!cedulaValida(datos.cedulaIdentidad)) locales.cedulaIdentidad = 'La cédula no es válida';
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(datos.contrasena)) locales.contrasena = 'Mínimo 8 caracteres con letras y números';
    setErrores(locales);
    if (Object.keys(locales).length) {
      notificar('Revisa los datos marcados antes de continuar.', 'error');
      return;
    }
    setEnviando(true);
    try {
      await api('auth/registro', { method: 'POST', json: datos });
      setCorreoEnviado(datos.correo);
      notificar('Cuenta creada. Revisa tu correo para activarla.', 'exito');
    } catch (err) {
      notificar((err as Error).message, 'error');
      if (err instanceof ApiError && err.detalles && typeof err.detalles === 'object') {
        setErrores(err.detalles as Record<string, string>);
      }
    } finally {
      setEnviando(false);
    }
  }

  if (correoEnviado) {
    return (
      <div className="grid min-h-[calc(100dvh-7.5rem)] place-items-center py-4">
        <div className="mx-auto w-full max-w-md tarjeta space-y-4 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-arena-clara text-xl font-bold text-cafe">✉</span>
          <h1>Revisa tu correo</h1>
          <p className="text-sm leading-relaxed text-cafe/80">
            Enviamos un enlace de verificación a <strong>{correoEnviado}</strong>. Es válido por 24 horas.
          </p>
          <Link href="/login" className="btn-primario w-full">Ir a iniciar sesión</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-[calc(100dvh-7.5rem)] place-items-center py-4">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-piedra/60 bg-white shadow-[0_20px_50px_rgb(39,26,22,0.08)] lg:grid-cols-[0.8fr_1.2fr]">
      <aside className="flex flex-col justify-between bg-cafe p-8 text-crema sm:p-10">
        <div className="space-y-4">
          <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-arena">
            Registro gratuito
          </span>
          <h2 className="text-2xl font-bold leading-snug sm:text-3xl">
            Crea tu cuenta en CotizaTex
          </h2>
          <p className="text-sm leading-relaxed text-crema/75">
            Arma tus pedidos de camisetas personalizadas, diseña con IA y descarga tu cotización oficial en PDF.
          </p>
        </div>
        <div className="mt-8 rounded-2xl bg-white/10 p-4 text-xs leading-relaxed text-crema/85">
          Al registrarte te enviaremos un enlace a tu correo para activar tu cuenta de forma segura.
        </div>
      </aside>

      <div className="p-8 sm:p-10">
        <h1>Crea tu cuenta</h1>
        <p className="mt-1 text-sm text-cafe-medio">Completa tus datos para comenzar.</p>
        <form onSubmit={enviar} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
          {CAMPOS.map((c) => (
            <div key={c.nombre} className={c.ancho ? 'sm:col-span-2' : ''}>
              <label htmlFor={c.nombre} className="etiqueta">{c.etiqueta}</label>
              <input
                id={c.nombre}
                name={c.nombre}
                type={c.tipo ?? 'text'}
                autoComplete={c.auto}
                placeholder={c.placeholder}
                required={!c.opcional}
                inputMode={c.nombre === 'cedulaIdentidad' ? 'numeric' : undefined}
                maxLength={c.nombre === 'cedulaIdentidad' ? 10 : undefined}
                aria-invalid={Boolean(errores[c.nombre])}
                className={`campo ${errores[c.nombre] ? 'border-red-500' : ''}`}
              />
              {errores[c.nombre] && <p className="mt-1 text-xs text-red-700">{errores[c.nombre]}</p>}
            </div>
          ))}
          <button type="submit" className="btn-primario sm:col-span-2" disabled={enviando}>
            {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
          </button>
        </form>
        <p className="mt-5 border-t border-piedra/40 pt-4 text-center text-sm text-cafe-medio">
          ¿Ya tienes cuenta?{' '}
          <Link href="/login" className="font-semibold text-cafe underline">
            Inicia sesión
          </Link>
        </p>
      </div>
    </div>
    </div>
  );
}
