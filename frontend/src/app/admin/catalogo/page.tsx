'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BotonIcono } from '@/components/BotonIcono';
import { Confirmacion } from '@/components/Confirmacion';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/Toast';
import { Alerta, Cargando, Titulo, Vacio } from '@/components/ui';
import { api, ApiError, mensajeError, usd } from '@/lib/api';
import { guardarCache, invalidarCache, leerCache } from '@/lib/cache';
import { invalidarCuentaPago, obtenerCuentaPago, obtenerUrlLan } from '@/lib/cuenta-cache';
import { useAutoRefresco } from '@/lib/useAutoRefresco';
import type { Catalogo, ConfiguracionPago, Escala, Prenda, Zona } from '@/lib/tipos';

type Recurso = 'prendas' | 'zonas' | 'escalas';

type ModalCatalogo =
  | { tipo: 'prendas'; item: Prenda | null }
  | { tipo: 'zonas'; item: Zona | null }
  | { tipo: 'escalas'; item: Escala | null }
  | { tipo: 'cuenta'; item: ConfiguracionPago };

const TITULOS_MODAL: Record<'prendas' | 'zonas' | 'escalas', { nuevo: string; editar: string }> = {
  prendas: { nuevo: 'Nueva prenda', editar: 'Editar prenda' },
  zonas: { nuevo: 'Nueva zona de impresión', editar: 'Editar zona de impresión' },
  escalas: { nuevo: 'Nueva escala de descuento', editar: 'Editar escala de descuento' },
};

function tituloDeModal(modal: ModalCatalogo | null): string {
  if (!modal) return '';
  if (modal.tipo === 'cuenta') return 'Cuenta de cobro QR / Deuna';
  const titulos = TITULOS_MODAL[modal.tipo];
  return modal.item ? titulos.editar : titulos.nuevo;
}

function textoGuardar(guardando: boolean, editando: boolean, crear: string): string {
  if (guardando) return 'Guardando…';
  return editando ? 'Guardar cambios' : crear;
}

interface PorEliminar {
  recurso: Recurso;
  id: number;
  etiqueta: string;
}

function InsigniaCatalogo({ activo }: { activo: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ring-1 ${
        activo
          ? 'bg-emerald-100 text-emerald-950 ring-emerald-400'
          : 'bg-stone-200 text-stone-800 ring-stone-400'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${activo ? 'bg-emerald-600' : 'bg-stone-600'}`} aria-hidden />
      {activo ? 'Activo' : 'Inactivo'}
    </span>
  );
}

function extraerErroresCatalogo(detalles: unknown): Record<string, string> {
  if (!detalles || !Array.isArray(detalles)) return {};
  const mapa: Record<string, string> = {};
  for (const d of detalles) {
    if (d && typeof d === 'object' && 'campo' in d && 'mensaje' in d) {
      mapa[String(d.campo)] = String(d.mensaje);
    }
  }
  return mapa;
}

export default function CatalogoAdmin() {
  const { notificar } = useToast();
  const [cat, setCat] = useState<Catalogo | null>(() => leerCache<Catalogo>('cotizacion/catalogo?todos=true'));
  const [cuenta, setCuenta] = useState<ConfiguracionPago | null>(null);
  const [urlLan, setUrlLan] = useState<string | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [modal, setModal] = useState<ModalCatalogo | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [guardando, setGuardando] = useState(false);
  const [porEliminar, setPorEliminar] = useState<PorEliminar | null>(null);
  const [eliminando, setEliminando] = useState(false);

  const cargar = useCallback(() => {
    api<Catalogo>('cotizacion/catalogo?todos=true')
      .then((datos) => {
        guardarCache('cotizacion/catalogo?todos=true', datos);
        setCat(datos);
      })
      .catch((e) => setErrorCarga(mensajeError(e)));
    obtenerCuentaPago().then(setCuenta).catch(() => undefined);
    obtenerUrlLan().then((r) => setUrlLan(r.urlLan)).catch(() => undefined);
  }, []);
  useEffect(cargar, [cargar]);

  const recargarSilencioso = useCallback(() => {
    api<Catalogo>('cotizacion/catalogo?todos=true')
      .then((datos) => {
        guardarCache('cotizacion/catalogo?todos=true', datos);
        setCat(datos);
      })
      .catch(() => undefined);
  }, []);
  useAutoRefresco(recargarSilencioso, 15000, modal === null && porEliminar === null);

  function abrirModal(nuevo: ModalCatalogo) {
    setErrores({});
    setModal(nuevo);
  }

  function limpiarError(campo: string) {
    setErrores((prev) => {
      if (!(campo in prev)) return prev;
      const copia = { ...prev };
      delete copia[campo];
      return copia;
    });
  }

  async function guardar(
    recurso: Recurso,
    id: number | null,
    cuerpo: Record<string, unknown>,
    mensaje: string,
  ): Promise<boolean> {
    setGuardando(true);
    try {
      const sufijo = id ? `/${id}` : '';
      const guardado = await api<Prenda | Zona | Escala>(`cotizacion/${recurso}${sufijo}`, {
        method: id ? 'PATCH' : 'POST',
        json: cuerpo,
      });
      setCat((prev) => {
        if (!prev) return prev;
        let siguiente: Catalogo;
        if (recurso === 'prendas') {
          const item = guardado as Prenda;
          siguiente = {
            ...prev,
            prendas: id ? prev.prendas.map((x) => (x.idPrenda === id ? item : x)) : [...prev.prendas, item],
          };
        } else if (recurso === 'zonas') {
          const item = guardado as Zona;
          siguiente = {
            ...prev,
            zonas: id ? prev.zonas.map((x) => (x.idZona === id ? item : x)) : [...prev.zonas, item],
          };
        } else {
          const item = guardado as Escala;
          siguiente = {
            ...prev,
            escalas: id
              ? prev.escalas.map((x) => (x.idEscala === id ? item : x))
              : [...prev.escalas, item].sort((a, b) => a.cantidadMinima - b.cantidadMinima),
          };
        }
        invalidarCache('cotizacion/catalogo');
        guardarCache('cotizacion/catalogo?todos=true', siguiente);
        return siguiente;
      });
      invalidarCache('cotizacion/auditoria');
      notificar(mensaje, 'exito');
      setErrores({});
      setModal(null);
      return true;
    } catch (e) {
      if (e instanceof ApiError) {
        const mapa = extraerErroresCatalogo(e.detalles);
        if (Object.keys(mapa).length > 0) setErrores(mapa);
      }
      notificar(mensajeError(e), 'error');
      return false;
    } finally {
      setGuardando(false);
    }
  }

  async function confirmarEliminar() {
    if (!porEliminar) return;
    setEliminando(true);
    try {
      await api(`cotizacion/${porEliminar.recurso}/${porEliminar.id}`, { method: 'DELETE' });
      setCat((prev) => {
        if (!prev) return prev;
        let siguiente: Catalogo;
        if (porEliminar.recurso === 'prendas') {
          siguiente = { ...prev, prendas: prev.prendas.filter((x) => x.idPrenda !== porEliminar.id) };
        } else if (porEliminar.recurso === 'zonas') {
          siguiente = { ...prev, zonas: prev.zonas.filter((x) => x.idZona !== porEliminar.id) };
        } else {
          siguiente = { ...prev, escalas: prev.escalas.filter((x) => x.idEscala !== porEliminar.id) };
        }
        invalidarCache('cotizacion/catalogo');
        guardarCache('cotizacion/catalogo?todos=true', siguiente);
        return siguiente;
      });
      invalidarCache('cotizacion/auditoria');
      notificar('Elemento eliminado.', 'exito');
      setPorEliminar(null);
    } catch (e) {
      notificar(mensajeError(e), 'error');
    } finally {
      setEliminando(false);
    }
  }

  async function guardarCuenta(datos: ConfiguracionPago) {
    setGuardando(true);
    try {
      const guardada = await api<ConfiguracionPago>('cotizacion/configuracion-pago', {
        method: 'PUT',
        json: datos,
      });
      setCuenta(guardada);
      invalidarCuentaPago(guardada);
      notificar('Cuenta de cobro QR actualizada.', 'exito');
      setErrores({});
      setModal(null);
    } catch (e) {
      if (e instanceof ApiError) {
        const mapa = extraerErroresCatalogo(e.detalles);
        if (Object.keys(mapa).length > 0) setErrores(mapa);
      }
      notificar(mensajeError(e), 'error');
    } finally {
      setGuardando(false);
    }
  }

  function enviarModal(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modal) return;
    const d = new FormData(e.currentTarget);
    const locales: Record<string, string> = {};

    if (modal.tipo === 'cuenta') {
      const banco = String(d.get('banco') ?? '').trim();
      const titular = String(d.get('titular') ?? '').trim();
      const numeroCuenta = String(d.get('numeroCuenta') ?? '').trim();
      const tipoCuenta = String(d.get('tipoCuenta') ?? '').trim();
      const urlBaseQr = String(d.get('urlBaseQr') ?? '').trim();
      if (!banco) locales.banco = 'Ingresa el banco o aplicación';
      if (!titular) locales.titular = 'Ingresa el nombre del titular';
      if (!numeroCuenta) locales.numeroCuenta = 'Ingresa el número de cuenta o celular';
      if (!tipoCuenta) locales.tipoCuenta = 'Ingresa el tipo de cuenta';
      if (urlBaseQr && !/^https?:\/\/\S+$/i.test(urlBaseQr)) {
        locales.urlBaseQr = 'Debe iniciar con http:// o https://';
      }
      setErrores(locales);
      if (Object.keys(locales).length > 0) {
        notificar('Revisa los campos marcados en rojo.', 'error');
        return;
      }
      void guardarCuenta({
        banco,
        titular,
        numeroCuenta,
        tipoCuenta,
        urlBaseQr: urlBaseQr || null,
      });
      return;
    }

    if (modal.tipo === 'prendas') {
      const nombre = String(d.get('nombre') ?? '').trim();
      const precio = Number(d.get('precio'));
      if (!nombre) locales.nombre = 'Ingresa el nombre de la prenda';
      if (!Number.isFinite(precio) || precio <= 0) locales.precio = 'Ingresa un precio mayor a 0';
      setErrores(locales);
      if (Object.keys(locales).length > 0) {
        notificar('Revisa los campos marcados en rojo.', 'error');
        return;
      }
      const id = modal.item?.idPrenda ?? null;
      void guardar(
        'prendas',
        id,
        { nombrePrenda: nombre, precioBase: String(d.get('precio')) },
        id ? 'Prenda actualizada.' : 'Prenda creada.',
      );
      return;
    }

    if (modal.tipo === 'zonas') {
      const nombre = String(d.get('nombre') ?? '').trim();
      const precio = Number(d.get('precio'));
      if (!nombre) locales.nombre = 'Ingresa el nombre de la zona';
      if (!Number.isFinite(precio) || precio < 0) locales.precio = 'El recargo no puede ser negativo';
      setErrores(locales);
      if (Object.keys(locales).length > 0) {
        notificar('Revisa los campos marcados en rojo.', 'error');
        return;
      }
      const id = modal.item?.idZona ?? null;
      void guardar(
        'zonas',
        id,
        { nombreZona: nombre, recargoPrecio: String(d.get('precio')) },
        id ? 'Zona actualizada.' : 'Zona creada.',
      );
      return;
    }

    const min = Number(d.get('min'));
    const max = Number(d.get('max'));
    const pct = Number(d.get('pct'));
    if (!Number.isInteger(min) || min < 1) locales.min = 'Mínimo entero mayor o igual a 1';
    if (!Number.isInteger(max) || max < min) locales.max = 'El máximo debe ser mayor o igual al mínimo';
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) locales.pct = 'El porcentaje debe estar entre 0 y 100';
    setErrores(locales);
    if (Object.keys(locales).length > 0) {
      notificar('Revisa los campos marcados en rojo.', 'error');
      return;
    }
    const id = modal.item?.idEscala ?? null;
    void guardar(
      'escalas',
      id,
      { cantidadMinima: min, cantidadMaxima: max, porcentaje: pct },
      id ? 'Escala actualizada.' : 'Escala creada.',
    );
  }

  if (!cat) return errorCarga ? <Alerta>{errorCarga}</Alerta> : <Cargando />;

  const tituloModal = tituloDeModal(modal);

  return (
    <>
      <Titulo
        titulo="Catálogo y tarifas"
        subtitulo="Los cambios aplican a las cotizaciones nuevas; las ya calculadas no se modifican."
      />

      <div className="space-y-6">
        <section className="tarjeta space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>Prendas</h2>
              <p className="text-sm text-cafe-medio">
                Modelos base disponibles para armar pedidos y su precio unitario sin estampado.
              </p>
            </div>
            <button
              type="button"
              className="btn-primario shrink-0"
              onClick={() => abrirModal({ tipo: 'prendas', item: null })}
            >
              + Nueva prenda
            </button>
          </div>

          {cat.prendas.length === 0 ? (
            <Vacio>No hay prendas registradas.</Vacio>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[540px]">
                <thead>
                  <tr>
                    <th>Prenda</th>
                    <th className="text-right">Precio base</th>
                    <th>Estado</th>
                    <th className="w-28 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {cat.prendas.map((p) => (
                    <tr key={p.idPrenda}>
                      <td className={`font-semibold ${p.estado ? 'text-cafe' : 'text-cafe-medio line-through'}`}>
                        {p.nombrePrenda}
                      </td>
                      <td className="text-right font-semibold tabular-nums">{usd(p.precioBase)}</td>
                      <td>
                        <InsigniaCatalogo activo={p.estado} />
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <BotonIcono
                            etiqueta="Editar"
                            icono="editar"
                            onClick={() => abrirModal({ tipo: 'prendas', item: p })}
                          />
                          <BotonIcono
                            etiqueta={p.estado ? 'Desactivar' : 'Activar'}
                            icono={p.estado ? 'desactivar' : 'activar'}
                            onClick={() =>
                              void guardar(
                                'prendas',
                                p.idPrenda,
                                { estado: !p.estado },
                                p.estado ? 'Prenda desactivada.' : 'Prenda activada.',
                              )
                            }
                          />
                          {!p.estado && !p.enUso && (
                            <BotonIcono
                              etiqueta="Eliminar"
                              icono="eliminar"
                              peligroso
                              onClick={() =>
                                setPorEliminar({ recurso: 'prendas', id: p.idPrenda, etiqueta: p.nombrePrenda })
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
          )}
        </section>

        <section className="tarjeta space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>Zonas de impresión</h2>
              <p className="text-sm text-cafe-medio">
                Áreas donde se puede estampar la prenda y el recargo adicional por unidad.
              </p>
            </div>
            <button
              type="button"
              className="btn-primario shrink-0"
              onClick={() => abrirModal({ tipo: 'zonas', item: null })}
            >
              + Nueva zona
            </button>
          </div>

          {cat.zonas.length === 0 ? (
            <Vacio>No hay zonas registradas.</Vacio>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[540px]">
                <thead>
                  <tr>
                    <th>Zona</th>
                    <th className="text-right">Recargo</th>
                    <th>Estado</th>
                    <th className="w-28 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {cat.zonas.map((z) => (
                    <tr key={z.idZona}>
                      <td className={`font-semibold ${z.estado ? 'text-cafe' : 'text-cafe-medio line-through'}`}>
                        {z.nombreZona}
                      </td>
                      <td className="text-right font-semibold tabular-nums">{usd(z.recargoPrecio)}</td>
                      <td>
                        <InsigniaCatalogo activo={z.estado} />
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <BotonIcono
                            etiqueta="Editar"
                            icono="editar"
                            onClick={() => abrirModal({ tipo: 'zonas', item: z })}
                          />
                          <BotonIcono
                            etiqueta={z.estado ? 'Desactivar' : 'Activar'}
                            icono={z.estado ? 'desactivar' : 'activar'}
                            onClick={() =>
                              void guardar(
                                'zonas',
                                z.idZona,
                                { estado: !z.estado },
                                z.estado ? 'Zona desactivada.' : 'Zona activada.',
                              )
                            }
                          />
                          {!z.estado && !z.enUso && (
                            <BotonIcono
                              etiqueta="Eliminar"
                              icono="eliminar"
                              peligroso
                              onClick={() =>
                                setPorEliminar({ recurso: 'zonas', id: z.idZona, etiqueta: z.nombreZona })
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
          )}
        </section>

        <section className="tarjeta space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>Escalas de descuento</h2>
              <p className="text-sm text-cafe-medio">
                Se aplican por cantidad total de prendas del pedido. Los rangos activos no pueden solaparse.
              </p>
            </div>
            <button
              type="button"
              className="btn-primario shrink-0"
              onClick={() => abrirModal({ tipo: 'escalas', item: null })}
            >
              + Nueva escala
            </button>
          </div>

          {cat.escalas.length === 0 ? (
            <Vacio>No hay escalas registradas.</Vacio>
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[540px]">
                <thead>
                  <tr>
                    <th>Rango de prendas</th>
                    <th className="text-right">Descuento</th>
                    <th>Estado</th>
                    <th className="w-28 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {cat.escalas.map((e) => (
                    <tr key={e.idEscala}>
                      <td className={`font-semibold ${e.estado ? 'text-cafe' : 'text-cafe-medio line-through'}`}>
                        {e.cantidadMinima} – {e.cantidadMaxima} prendas
                      </td>
                      <td className="text-right font-semibold tabular-nums">{e.porcentaje} %</td>
                      <td>
                        <InsigniaCatalogo activo={e.estado} />
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <BotonIcono
                            etiqueta="Editar"
                            icono="editar"
                            onClick={() => abrirModal({ tipo: 'escalas', item: e })}
                          />
                          <BotonIcono
                            etiqueta={e.estado ? 'Desactivar' : 'Activar'}
                            icono={e.estado ? 'desactivar' : 'activar'}
                            onClick={() =>
                              void guardar(
                                'escalas',
                                e.idEscala,
                                { estado: !e.estado },
                                e.estado ? 'Escala desactivada.' : 'Escala activada.',
                              )
                            }
                          />
                          {!e.estado && !e.enUso && (
                            <BotonIcono
                              etiqueta="Eliminar"
                              icono="eliminar"
                              peligroso
                              onClick={() =>
                                setPorEliminar({
                                  recurso: 'escalas',
                                  id: e.idEscala,
                                  etiqueta: `${e.cantidadMinima} – ${e.cantidadMaxima} prendas (${e.porcentaje} %)`,
                                })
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
          )}
        </section>

        <section className="tarjeta space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2>Cuenta de cobro QR (Deuna / Transferencia)</h2>
              <p className="text-sm text-cafe-medio">
                Datos mostrados en el código QR del cliente cuando paga anticipos o saldos por transferencia.
              </p>
            </div>
            {cuenta && (
              <button
                type="button"
                className="btn-primario shrink-0"
                onClick={() => abrirModal({ tipo: 'cuenta', item: cuenta })}
              >
                Editar cuenta
              </button>
            )}
          </div>

          {!cuenta ? (
            <Cargando />
          ) : (
            <div className="overflow-x-auto">
              <table className="tabla min-w-[540px]">
                <thead>
                  <tr>
                    <th>Entidad</th>
                    <th>Titular</th>
                    <th>Tipo</th>
                    <th>Cuenta o celular</th>
                    <th>URL base móvil</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-semibold text-cafe">{cuenta.banco}</td>
                    <td>{cuenta.titular}</td>
                    <td>{cuenta.tipoCuenta}</td>
                    <td className="font-mono">{cuenta.numeroCuenta}</td>
                    <td className="text-xs text-cafe-medio">
                      {cuenta.urlBaseQr ?? (urlLan ? `Automática (${urlLan})` : 'Automática según navegador')}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <Modal abierto={modal !== null} titulo={tituloModal} onCerrar={() => setModal(null)}>
        {modal?.tipo === 'cuenta' && (
          <form onSubmit={enviarModal} className="space-y-4" noValidate>
            <label className="block">
              <span className="etiqueta">Banco o billetera</span>
              <input
                name="banco"
                defaultValue={modal.item.banco}
                placeholder="Ej.: Deuna · Banco Pichincha"
                aria-invalid={Boolean(errores.banco)}
                onChange={() => limpiarError('banco')}
                className={`campo ${errores.banco ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.banco && <p className="mt-1 text-xs font-medium text-red-700">{errores.banco}</p>}
            </label>
            <label className="block">
              <span className="etiqueta">Titular de la cuenta</span>
              <input
                name="titular"
                defaultValue={modal.item.titular}
                placeholder="Ej.: CotizaTex Ecuador"
                aria-invalid={Boolean(errores.titular)}
                onChange={() => limpiarError('titular')}
                className={`campo ${errores.titular ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.titular && <p className="mt-1 text-xs font-medium text-red-700">{errores.titular}</p>}
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="etiqueta">Tipo de cuenta</span>
                <input
                  name="tipoCuenta"
                  defaultValue={modal.item.tipoCuenta}
                  placeholder="Ej.: Cuenta Deuna / Ahorros"
                  aria-invalid={Boolean(errores.tipoCuenta)}
                  onChange={() => limpiarError('tipoCuenta')}
                  className={`campo ${errores.tipoCuenta ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                />
                {errores.tipoCuenta && <p className="mt-1 text-xs font-medium text-red-700">{errores.tipoCuenta}</p>}
              </label>
              <label className="block">
                <span className="etiqueta">Número de cuenta o celular</span>
                <input
                  name="numeroCuenta"
                  defaultValue={modal.item.numeroCuenta}
                  placeholder="Ej.: 0999999999"
                  aria-invalid={Boolean(errores.numeroCuenta)}
                  onChange={() => limpiarError('numeroCuenta')}
                  className={`campo ${errores.numeroCuenta ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                />
                {errores.numeroCuenta && <p className="mt-1 text-xs font-medium text-red-700">{errores.numeroCuenta}</p>}
              </label>
            </div>
            <label className="block">
              <span className="etiqueta">URL base para QR móvil (opcional)</span>
              <input
                name="urlBaseQr"
                defaultValue={modal.item.urlBaseQr ?? ''}
                placeholder="Ej.: http://192.168.1.10:3002"
                aria-invalid={Boolean(errores.urlBaseQr)}
                onChange={() => limpiarError('urlBaseQr')}
                className={`campo ${errores.urlBaseQr ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.urlBaseQr && <p className="mt-1 text-xs font-medium text-red-700">{errores.urlBaseQr}</p>}
              <span className="mt-1 block text-xs text-cafe-medio">
                {urlLan
                  ? `Si la dejas vacía, el QR usará automáticamente ${urlLan} para que tu celular abra el enlace en la misma red Wi-Fi.`
                  : 'Útil en pruebas locales si escaneas el QR desde tu celular en la misma red Wi-Fi.'}
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secundario" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primario" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar cuenta'}
              </button>
            </div>
          </form>
        )}
        {modal?.tipo === 'prendas' && (
          <form onSubmit={enviarModal} className="space-y-4" noValidate>
            <label className="block">
              <span className="etiqueta">Nombre de la prenda</span>
              <input
                name="nombre"
                defaultValue={modal.item?.nombrePrenda ?? ''}
                placeholder="Ej.: Camiseta oversize"
                aria-invalid={Boolean(errores.nombre)}
                onChange={() => limpiarError('nombre')}
                className={`campo ${errores.nombre ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.nombre && <p className="mt-1 text-xs font-medium text-red-700">{errores.nombre}</p>}
            </label>
            <label className="block">
              <span className="etiqueta">Precio base (USD)</span>
              <input
                name="precio"
                type="number"
                step="0.01"
                min="0.01"
                defaultValue={modal.item?.precioBase ?? ''}
                placeholder="Ej.: 8.50"
                aria-invalid={Boolean(errores.precio)}
                onChange={() => limpiarError('precio')}
                className={`campo ${errores.precio ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.precio && <p className="mt-1 text-xs font-medium text-red-700">{errores.precio}</p>}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secundario" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primario" disabled={guardando}>
                {textoGuardar(guardando, Boolean(modal.item), 'Crear prenda')}
              </button>
            </div>
          </form>
        )}

        {modal?.tipo === 'zonas' && (
          <form onSubmit={enviarModal} className="space-y-4" noValidate>
            <label className="block">
              <span className="etiqueta">Nombre de la zona</span>
              <input
                name="nombre"
                defaultValue={modal.item?.nombreZona ?? ''}
                placeholder="Ej.: Pecho izquierdo"
                aria-invalid={Boolean(errores.nombre)}
                onChange={() => limpiarError('nombre')}
                className={`campo ${errores.nombre ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.nombre && <p className="mt-1 text-xs font-medium text-red-700">{errores.nombre}</p>}
            </label>
            <label className="block">
              <span className="etiqueta">Recargo por unidad (USD)</span>
              <input
                name="precio"
                type="number"
                step="0.01"
                min="0"
                defaultValue={modal.item?.recargoPrecio ?? ''}
                placeholder="Ej.: 1.50"
                aria-invalid={Boolean(errores.precio)}
                onChange={() => limpiarError('precio')}
                className={`campo ${errores.precio ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.precio && <p className="mt-1 text-xs font-medium text-red-700">{errores.precio}</p>}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secundario" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primario" disabled={guardando}>
                {textoGuardar(guardando, Boolean(modal.item), 'Crear zona')}
              </button>
            </div>
          </form>
        )}

        {modal?.tipo === 'escalas' && (
          <form onSubmit={enviarModal} className="space-y-4" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="etiqueta">Cantidad mínima</span>
                <input
                  name="min"
                  type="number"
                  min="1"
                  defaultValue={modal.item?.cantidadMinima ?? ''}
                  placeholder="Ej.: 12"
                  aria-invalid={Boolean(errores.min)}
                  onChange={() => limpiarError('min')}
                  className={`campo ${errores.min ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                />
                {errores.min && <p className="mt-1 text-xs font-medium text-red-700">{errores.min}</p>}
              </label>
              <label className="block">
                <span className="etiqueta">Cantidad máxima</span>
                <input
                  name="max"
                  type="number"
                  min="1"
                  defaultValue={modal.item?.cantidadMaxima ?? ''}
                  placeholder="Ej.: 9999"
                  aria-invalid={Boolean(errores.max)}
                  onChange={() => limpiarError('max')}
                  className={`campo ${errores.max ? 'border-red-500 ring-1 ring-red-400' : ''}`}
                />
                {errores.max && <p className="mt-1 text-xs font-medium text-red-700">{errores.max}</p>}
              </label>
            </div>
            <label className="block">
              <span className="etiqueta">Porcentaje de descuento (%)</span>
              <input
                name="pct"
                type="number"
                min="0"
                max="100"
                step="0.01"
                defaultValue={modal.item?.porcentaje ?? ''}
                placeholder="Ej.: 5"
                aria-invalid={Boolean(errores.pct)}
                onChange={() => limpiarError('pct')}
                className={`campo ${errores.pct ? 'border-red-500 ring-1 ring-red-400' : ''}`}
              />
              {errores.pct && <p className="mt-1 text-xs font-medium text-red-700">{errores.pct}</p>}
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className="btn-secundario" onClick={() => setModal(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primario" disabled={guardando}>
                {textoGuardar(guardando, Boolean(modal.item), 'Crear escala')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Confirmacion
        abierto={porEliminar !== null}
        titulo="Eliminar elemento del catálogo"
        mensaje={`¿Seguro que deseas eliminar «${porEliminar?.etiqueta ?? ''}» de forma permanente?`}
        textoConfirmar="Sí, eliminar"
        peligroso
        ocupado={eliminando}
        onCancelar={() => setPorEliminar(null)}
        onConfirmar={confirmarEliminar}
      />
    </>
  );
}
