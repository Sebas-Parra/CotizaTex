'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Confirmacion } from '@/components/Confirmacion';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, mensajeError } from '@/lib/api';
import type { UsuarioCuenta } from '@/lib/tipos';

export default function Encargados() {
  const { notificar } = useToast();
  const [lista, setLista] = useState<UsuarioCuenta[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [porDesactivar, setPorDesactivar] = useState<UsuarioCuenta | null>(null);
  const [ocupadoModal, setOcupadoModal] = useState(false);

  const cargar = useCallback(() => {
    api<UsuarioCuenta[]>('auth/encargados').then(setLista).catch((e) => setError(mensajeError(e)));
  }, []);
  useEffect(cargar, [cargar]);

  async function accion(
    fn: () => Promise<UsuarioCuenta | void>,
    mensaje: string,
    actualizar?: (actual: UsuarioCuenta[], resultado: UsuarioCuenta | void) => UsuarioCuenta[],
  ): Promise<boolean> {
    try {
      const resultado = await fn();
      if (actualizar) {
        setLista((prev) => (prev ? actualizar(prev, resultado) : prev));
      }
      notificar(mensaje, 'exito');
      return true;
    } catch (e) {
      notificar(mensajeError(e), 'error');
      return false;
    }
  }

  async function confirmarDesactivar() {
    if (!porDesactivar) return;
    setOcupadoModal(true);
    await accion(
      () => api<UsuarioCuenta>(`auth/encargados/${porDesactivar.idUsuario}/desactivar`, { method: 'PATCH' }),
      'Cuenta desactivada.',
      (prev, act) => (act ? prev.map((x) => (x.idUsuario === act.idUsuario ? act : x)) : prev),
    );
    setOcupadoModal(false);
    setPorDesactivar(null);
  }

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = Object.fromEntries(new FormData(form));
    const ok = await accion(
      () => api<UsuarioCuenta>('auth/encargados', { method: 'POST', json: datos }),
      `Cuenta creada. Enviamos el enlace de activación a ${datos.correo}.`,
      (prev, creado) => (creado ? [creado, ...prev] : prev),
    );
    if (ok) form.reset();
  }

  return (
    <>
      <Titulo titulo="Cuentas del encargado de producción" subtitulo="La cuenta queda inactiva hasta que el encargado define su contraseña con el enlace del correo." />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="space-y-3">
          {error && <Alerta>{error}</Alerta>}
          {!lista && !error && <Cargando />}
          {lista?.length === 0 && <Vacio>No hay encargados registrados.</Vacio>}
          {lista?.map((u) => (
            <article key={u.idUsuario} className="tarjeta flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{u.nombres} {u.apellidos}</p>
                <p className="text-sm text-cafe-medio">{u.correo} · @{u.nombreUsuario}</p>
                <p className="mt-1 text-xs">
                  {!u.correoVerificado ? (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900 ring-1 ring-amber-300">Pendiente de activación</span>
                  ) : u.estadoActivo ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-emerald-900 ring-1 ring-emerald-300">Activa</span>
                  ) : (
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-stone-700 ring-1 ring-stone-300">Desactivada</span>
                  )}
                </p>
              </div>
              <div className="flex gap-2">
                {!u.correoVerificado && (
                  <button className="btn-secundario" onClick={() => accion(() => api(`auth/encargados/${u.idUsuario}/reenviar-activacion`, { method: 'POST' }), 'Enlace reenviado.')}>
                    Reenviar enlace
                  </button>
                )}
                {u.correoVerificado && u.estadoActivo && (
                  <button className="btn-peligro" onClick={() => setPorDesactivar(u)}>
                    Desactivar
                  </button>
                )}
                {u.correoVerificado && !u.estadoActivo && (
                  <button
                    className="btn-primario"
                    onClick={() =>
                      accion(
                        () => api<UsuarioCuenta>(`auth/encargados/${u.idUsuario}/reactivar`, { method: 'PATCH' }),
                        'Cuenta reactivada.',
                        (prev, act) => (act ? prev.map((x) => (x.idUsuario === act.idUsuario ? act : x)) : prev),
                      )
                    }
                  >
                    Reactivar
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
        <form onSubmit={crear} className="tarjeta space-y-3 lg:self-start">
          <h2>Nuevo encargado</h2>
          {[
            ['nombres', 'Nombres'],
            ['apellidos', 'Apellidos'],
            ['cedulaIdentidad', 'Cédula'],
            ['telefono', 'Teléfono'],
            ['nombreUsuario', 'Nombre de usuario'],
            ['correo', 'Correo'],
          ].map(([n, t]) => (
            <label key={n} className="block">
              <span className="etiqueta">{t}</span>
              <input name={n} type={n === 'correo' ? 'email' : 'text'} required={n !== 'telefono'} maxLength={n === 'cedulaIdentidad' ? 10 : undefined} className="campo" />
            </label>
          ))}
          <button className="btn-primario w-full">Crear y enviar enlace</button>
        </form>
      </div>
      <Confirmacion
        abierto={porDesactivar !== null}
        titulo="Desactivar encargado"
        mensaje={
          porDesactivar
            ? `La cuenta de ${porDesactivar.nombres} ${porDesactivar.apellidos} no podrá iniciar sesión hasta reactivarla.`
            : ''
        }
        textoConfirmar="Sí, desactivar"
        peligroso
        ocupado={ocupadoModal}
        onCancelar={() => setPorDesactivar(null)}
        onConfirmar={confirmarDesactivar}
      />
    </>
  );
}
