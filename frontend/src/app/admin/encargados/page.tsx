'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BotonIcono } from '@/components/BotonIcono';
import { Confirmacion } from '@/components/Confirmacion';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, ApiError, mensajeError } from '@/lib/api';
import { guardarCache, leerCache } from '@/lib/cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { UsuarioCuenta } from '@/lib/tipos';

/** Valida el correo sin expresiones regulares con retroceso: usuario@dominio.tld, sin espacios. */
function esCorreoValido(correo: string): boolean {
  if (/\s/.test(correo)) return false;
  const partes = correo.split('@');
  if (partes.length !== 2) return false;
  const [usuario, dominio] = partes;
  const punto = dominio.lastIndexOf('.');
  return usuario.length > 0 && punto > 0 && punto < dominio.length - 1;
}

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

function extraerDetalles(detalles: unknown): Record<string, string> {
  if (!detalles) return {};
  if (Array.isArray(detalles)) {
    const mapa: Record<string, string> = {};
    for (const item of detalles) {
      if (item && typeof item === 'object' && 'campo' in item && 'mensaje' in item) {
        mapa[String(item.campo)] = String(item.mensaje);
      }
    }
    return mapa;
  }
  if (typeof detalles === 'object') {
    const mapa: Record<string, string> = {};
    for (const [k, v] of Object.entries(detalles)) {
      if (typeof v === 'string') mapa[k] = v;
    }
    return mapa;
  }
  return {};
}

export default function Encargados() {
  const { notificar } = useToast();
  const [lista, setLista] = useState<UsuarioCuenta[] | null>(() => leerCache<UsuarioCuenta[]>('auth/encargados'));
  const [error, setError] = useState<string | null>(null);
  const [modalCrear, setModalCrear] = useState(false);
  const [creando, setCreando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [porDesactivar, setPorDesactivar] = useState<UsuarioCuenta | null>(null);
  const [ocupadoModal, setOcupadoModal] = useState(false);

  const cargar = useCallback(() => {
    api<UsuarioCuenta[]>('auth/encargados')
      .then((datos) => {
        guardarCache('auth/encargados', datos);
        setLista(datos);
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);
  useEffect(cargar, [cargar]);

  const recargarSilencioso = useCallback(() => {
    api<UsuarioCuenta[]>('auth/encargados')
      .then((datos) => {
        guardarCache('auth/encargados', datos);
        setLista(datos);
      })
      .catch(() => undefined);
  }, []);
  useAutoRefresco(recargarSilencioso, 10000, !modalCrear && !porDesactivar);

  async function accion(
    fn: () => Promise<UsuarioCuenta | void>,
    mensaje: string,
    actualizar?: (actual: UsuarioCuenta[], resultado: UsuarioCuenta | void) => UsuarioCuenta[],
  ): Promise<boolean> {
    try {
      const resultado = await fn();
      if (actualizar) {
        setLista((prev) => {
          if (!prev) return prev;
          const siguiente = actualizar(prev, resultado);
          guardarCache('auth/encargados', siguiente);
          return siguiente;
        });
      }
      notificar(mensaje, 'exito');
      return true;
    } catch (e) {
      if (e instanceof ApiError) {
        const mapa = extraerDetalles(e.detalles);
        if (Object.keys(mapa).length > 0) {
          setErrores(mapa);
          const primero = Object.values(mapa)[0];
          notificar(primero || mensajeError(e), 'error');
          return false;
        }
      }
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
    const datos = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const locales: Record<string, string> = {};
    if (!datos.nombres?.trim()) locales.nombres = 'Ingresa los nombres';
    if (!datos.apellidos?.trim()) locales.apellidos = 'Ingresa los apellidos';
    if (!cedulaValida(datos.cedulaIdentidad ?? '')) {
      locales.cedulaIdentidad = 'Debe ser una cédula ecuatoriana válida de 10 dígitos';
    }
    if (datos.telefono?.trim() && !/^\d{7,15}$/.test(datos.telefono.trim())) {
      locales.telefono = 'Ingresa entre 7 y 15 dígitos';
    }
    if (!datos.nombreUsuario?.trim() || datos.nombreUsuario.trim().length < 3) {
      locales.nombreUsuario = 'Mínimo 3 caracteres';
    }
    if (!esCorreoValido(datos.correo ?? '')) {
      locales.correo = 'Ingresa un correo electrónico válido';
    }
    setErrores(locales);
    if (Object.keys(locales).length > 0) {
      notificar('Revisa los campos marcados en rojo.', 'error');
      return;
    }
    setCreando(true);
    const ok = await accion(
      () => api<UsuarioCuenta>('auth/encargados', { method: 'POST', json: datos }),
      `Cuenta creada. Enviamos el enlace de activación a ${datos.correo}.`,
      (prev, creado) => (creado ? [creado, ...prev] : prev),
    );
    setCreando(false);
    if (ok) {
      form.reset();
      setErrores({});
      setModalCrear(false);
    }
  }

  return (
    <>
      <Titulo
        titulo="Cuentas del encargado de producción"
        subtitulo="La cuenta queda inactiva hasta que el encargado define su contraseña con el enlace del correo."
      >
        <button
          type="button"
          className="btn-primario"
          onClick={() => {
            setErrores({});
            setModalCrear(true);
          }}
        >
          + Nuevo encargado
        </button>
      </Titulo>

      {error && <Alerta>{error}</Alerta>}
      {!lista && !error && <Cargando />}
      {lista?.length === 0 && <Vacio>No hay encargados registrados.</Vacio>}

      {lista && lista.length > 0 && (
        <div className="tarjeta overflow-hidden p-0 sm:p-0">
          <div className="overflow-x-auto">
            <table className="tabla min-w-[600px]">
              <thead>
                <tr>
                  <th>Encargado</th>
                  <th>Correo y usuario</th>
                  <th>Estado</th>
                  <th className="w-24 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((u) => (
                  <tr key={u.idUsuario}>
                    <td className="font-semibold text-cafe">
                      {u.nombres} {u.apellidos}
                    </td>
                    <td className="text-sm text-cafe-medio">
                      {u.correo} · @{u.nombreUsuario}
                    </td>
                    <td>
                      {!u.correoVerificado ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950 ring-1 ring-amber-400">
                          <span className="h-2 w-2 rounded-full bg-amber-600" aria-hidden />
                          <span>Pendiente de activación</span>
                        </span>
                      ) : u.estadoActivo ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-950 ring-1 ring-emerald-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden />
                          <span>Activa</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1 text-xs font-bold text-stone-800 ring-1 ring-stone-400">
                          <span className="h-2 w-2 rounded-full bg-stone-600" aria-hidden />
                          <span>Desactivada</span>
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!u.correoVerificado && (
                          <BotonIcono
                            etiqueta="Reenviar enlace"
                            icono="reenviar"
                            onClick={() =>
                              void accion(
                                () => api(`auth/encargados/${u.idUsuario}/reenviar-activacion`, { method: 'POST' }),
                                'Enlace reenviado.',
                              )
                            }
                          />
                        )}
                        {u.correoVerificado && u.estadoActivo && (
                          <BotonIcono
                            etiqueta="Desactivar"
                            icono="desactivar"
                            peligroso
                            onClick={() => setPorDesactivar(u)}
                          />
                        )}
                        {u.correoVerificado && !u.estadoActivo && (
                          <BotonIcono
                            etiqueta="Reactivar"
                            icono="activar"
                            onClick={() =>
                              void accion(
                                () => api<UsuarioCuenta>(`auth/encargados/${u.idUsuario}/reactivar`, { method: 'PATCH' }),
                                'Cuenta reactivada.',
                                (prev, act) => (act ? prev.map((x) => (x.idUsuario === act.idUsuario ? act : x)) : prev),
                              )
                            }
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        abierto={modalCrear}
        titulo="Nuevo encargado de producción"
        subtitulo="Se enviará un correo para que defina su contraseña de acceso."
        onCerrar={() => {
          setErrores({});
          setModalCrear(false);
        }}
      >
        <form onSubmit={crear} className="grid gap-3 sm:grid-cols-2" noValidate>
          {[
            ['nombres', 'Nombres', false, undefined],
            ['apellidos', 'Apellidos', false, undefined],
            ['cedulaIdentidad', 'Cédula', false, '10 dígitos'],
            ['telefono', 'Teléfono (opcional)', false, 'Ej.: 0991234567'],
            ['nombreUsuario', 'Nombre de usuario', true, 'Ej.: juan.produccion'],
            ['correo', 'Correo', true, 'encargado@cotizatex.local'],
          ].map(([n, t, ancho, placeholder]) => {
            const nombreCampo = String(n);
            const msgError = errores[nombreCampo];
            return (
              <label key={nombreCampo} className={ancho ? 'sm:col-span-2' : ''}>
                <span className="etiqueta">{t}</span>
                <input
                  name={nombreCampo}
                  type={nombreCampo === 'correo' ? 'email' : 'text'}
                  inputMode={nombreCampo === 'cedulaIdentidad' || nombreCampo === 'telefono' ? 'numeric' : undefined}
                  maxLength={nombreCampo === 'cedulaIdentidad' ? 10 : undefined}
                  placeholder={placeholder ? String(placeholder) : undefined}
                  aria-invalid={Boolean(msgError)}
                  onChange={() => {
                    if (msgError) {
                      setErrores((prev) => {
                        const copia = { ...prev };
                        delete copia[nombreCampo];
                        return copia;
                      });
                    }
                  }}
                  className={`campo ${msgError ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                />
                {msgError && <p className="mt-1 text-xs font-medium text-red-700">{msgError}</p>}
              </label>
            );
          })}
          <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              className="btn-secundario"
              onClick={() => {
                setErrores({});
                setModalCrear(false);
              }}
            >
              Cancelar
            </button>
            <button type="submit" className="btn-primario" disabled={creando}>
              {creando ? 'Creando…' : 'Crear y enviar enlace'}
            </button>
          </div>
        </form>
      </Modal>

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
