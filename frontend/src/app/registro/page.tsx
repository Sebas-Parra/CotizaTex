'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { Alerta } from '@/components/ui';
import { api, ApiError } from '@/lib/api';

/** Validación de cédula ecuatoriana en el cliente (MS2 vuelve a validarla). */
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

const CAMPOS: Array<{ nombre: string; etiqueta: string; tipo?: string; auto?: string; opcional?: boolean; ancho?: boolean }> = [
  { nombre: 'nombres', etiqueta: 'Nombres', auto: 'given-name' },
  { nombre: 'apellidos', etiqueta: 'Apellidos', auto: 'family-name' },
  { nombre: 'cedulaIdentidad', etiqueta: 'Cédula de identidad', auto: 'off' },
  { nombre: 'telefono', etiqueta: 'Teléfono (opcional)', tipo: 'tel', auto: 'tel', opcional: true },
  { nombre: 'direccion', etiqueta: 'Dirección (opcional)', auto: 'street-address', opcional: true, ancho: true },
  { nombre: 'nombreUsuario', etiqueta: 'Nombre de usuario', auto: 'username' },
  { nombre: 'correo', etiqueta: 'Correo electrónico', tipo: 'email', auto: 'email' },
  { nombre: 'contrasena', etiqueta: 'Contraseña (8+ caracteres, letras y números)', tipo: 'password', auto: 'new-password', ancho: true },
];

export default function Registro() {
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [correoEnviado, setCorreoEnviado] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const locales: Record<string, string> = {};
    if (!cedulaValida(datos.cedulaIdentidad)) locales.cedulaIdentidad = 'La cédula no es válida';
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,72}$/.test(datos.contrasena)) locales.contrasena = 'Mínimo 8 caracteres con letras y números';
    setErrores(locales);
    setError(null);
    if (Object.keys(locales).length) return;
    setEnviando(true);
    try {
      await api('auth/registro', { method: 'POST', json: datos });
      setCorreoEnviado(datos.correo);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError && err.detalles && typeof err.detalles === 'object') {
        setErrores(err.detalles as Record<string, string>);
      }
    } finally {
      setEnviando(false);
    }
  }

  if (correoEnviado) {
    return (
      <div className="mx-auto max-w-md tarjeta space-y-4 text-center">
        <h1>Revisa tu correo</h1>
        <p>
          Enviamos un enlace de verificación a <strong>{correoEnviado}</strong>. Es válido por 24 horas.
        </p>
        <p className="text-sm text-cafe-medio">En el entorno local, los correos se ven en Mailpit.</p>
        <Link href="/login" className="btn-secundario">Ir a iniciar sesión</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl tarjeta">
      <h1>Crea tu cuenta</h1>
      <p className="mt-1 text-sm text-cafe-medio">Te enviaremos un correo para verificarla.</p>
      {error && <div className="mt-4"><Alerta>{error}</Alerta></div>}
      <form onSubmit={enviar} className="mt-5 grid gap-4 sm:grid-cols-2" noValidate>
        {CAMPOS.map((c) => (
          <div key={c.nombre} className={c.ancho ? 'sm:col-span-2' : ''}>
            <label htmlFor={c.nombre} className="etiqueta">{c.etiqueta}</label>
            <input
              id={c.nombre}
              name={c.nombre}
              type={c.tipo ?? 'text'}
              autoComplete={c.auto}
              required={!c.opcional}
              inputMode={c.nombre === 'cedulaIdentidad' ? 'numeric' : undefined}
              maxLength={c.nombre === 'cedulaIdentidad' ? 10 : undefined}
              aria-invalid={Boolean(errores[c.nombre])}
              className={`campo ${errores[c.nombre] ? 'border-red-500' : ''}`}
            />
            {errores[c.nombre] && <p className="mt-1 text-xs text-red-700">{errores[c.nombre]}</p>}
          </div>
        ))}
        <button className="btn-primario sm:col-span-2" disabled={enviando}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>
    </div>
  );
}
