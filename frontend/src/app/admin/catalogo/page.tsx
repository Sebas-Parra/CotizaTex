'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Alerta, Cargando, Titulo } from '@/components/ui';
import { api, mensajeError, usd } from '@/lib/api';
import type { Catalogo, Escala, Prenda, Zona } from '@/lib/tipos';

type Recurso = 'prendas' | 'zonas' | 'escalas';

function Estado({ activo, onClick }: { activo: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${activo ? 'bg-emerald-50 text-emerald-900 ring-emerald-300' : 'bg-stone-100 text-stone-600 ring-stone-300'}`}
    >
      {activo ? 'Activo · desactivar' : 'Inactivo · activar'}
    </button>
  );
}

export default function CatalogoAdmin() {
  const [cat, setCat] = useState<Catalogo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api<Catalogo>('cotizacion/catalogo?todos=true').then(setCat).catch((e) => setError(mensajeError(e)));
  }, []);
  useEffect(cargar, [cargar]);

  async function guardar(recurso: Recurso, id: number | null, cuerpo: Record<string, unknown>, mensaje: string): Promise<boolean> {
    setError(null);
    setAviso(null);
    try {
      const guardado = await api<Prenda | Zona | Escala>(`cotizacion/${recurso}${id ? `/${id}` : ''}`, {
        method: id ? 'PATCH' : 'POST',
        json: cuerpo,
      });
      setCat((prev) => {
        if (!prev) return prev;
        if (recurso === 'prendas') {
          const item = guardado as Prenda;
          return {
            ...prev,
            prendas: id
              ? prev.prendas.map((x) => (x.idPrenda === id ? item : x))
              : [...prev.prendas, item],
          };
        }
        if (recurso === 'zonas') {
          const item = guardado as Zona;
          return {
            ...prev,
            zonas: id ? prev.zonas.map((x) => (x.idZona === id ? item : x)) : [...prev.zonas, item],
          };
        }
        const item = guardado as Escala;
        return {
          ...prev,
          escalas: id
            ? prev.escalas.map((x) => (x.idEscala === id ? item : x))
            : [...prev.escalas, item],
        };
      });
      setAviso(mensaje);
      setEditando(null);
      return true;
    } catch (e) {
      setError(mensajeError(e));
      return false;
    }
  }

  function enviar(recurso: Recurso, id: number | null, conversor: (d: FormData) => Record<string, unknown>) {
    return async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const ok = await guardar(recurso, id, conversor(new FormData(form)), id ? 'Cambios guardados.' : 'Elemento creado.');
      if (ok && !id) form.reset();
    };
  }

  if (!cat) return error ? <Alerta>{error}</Alerta> : <Cargando />;

  const prenda = (d: FormData) => ({ nombrePrenda: d.get('nombre'), precioBase: d.get('precio') });
  const zona = (d: FormData) => ({ nombreZona: d.get('nombre'), recargoPrecio: d.get('precio') });
  const escala = (d: FormData) => ({ cantidadMinima: Number(d.get('min')), cantidadMaxima: Number(d.get('max')), porcentaje: Number(d.get('pct')) });

  return (
    <>
      <Titulo titulo="Catálogo y tarifas" subtitulo="Los cambios aplican a las cotizaciones nuevas; las ya calculadas no se modifican." />
      <div className="space-y-6">
        {error && <Alerta>{error}</Alerta>}
        {aviso && <Alerta tipo="exito">{aviso}</Alerta>}

        <section className="tarjeta">
          <h2 className="mb-3">Prendas</h2>
          <ul className="divide-y divide-piedra/40">
            {cat.prendas.map((p) =>
              editando === `p${p.idPrenda}` ? (
                <li key={p.idPrenda} className="py-2">
                  <form onSubmit={enviar('prendas', p.idPrenda, prenda)} className="grid gap-2 sm:grid-cols-[1fr_140px_auto_auto]">
                    <input name="nombre" defaultValue={p.nombrePrenda} className="campo" required aria-label="Nombre" />
                    <input name="precio" type="number" step="0.01" min="0.01" defaultValue={p.precioBase} className="campo" required aria-label="Precio base" />
                    <button className="btn-primario">Guardar</button>
                    <button type="button" className="btn-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                  </form>
                </li>
              ) : (
                <li key={p.idPrenda} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className={p.estado ? '' : 'text-cafe-medio line-through'}>{p.nombrePrenda} · <strong>{usd(p.precioBase)}</strong></span>
                  <span className="flex gap-2">
                    <Estado activo={p.estado} onClick={() => guardar('prendas', p.idPrenda, { estado: !p.estado }, 'Estado actualizado.')} />
                    <button className="text-sm font-semibold underline" onClick={() => setEditando(`p${p.idPrenda}`)}>Editar</button>
                  </span>
                </li>
              ),
            )}
          </ul>
          <form onSubmit={enviar('prendas', null, prenda)} className="mt-3 grid gap-2 border-t border-piedra/50 pt-3 sm:grid-cols-[1fr_140px_auto]">
            <input name="nombre" placeholder="Nueva prenda" className="campo" required aria-label="Nombre de la nueva prenda" />
            <input name="precio" type="number" step="0.01" min="0.01" placeholder="Precio base" className="campo" required aria-label="Precio base" />
            <button className="btn-primario">Agregar</button>
          </form>
        </section>

        <section className="tarjeta">
          <h2 className="mb-3">Zonas de impresión</h2>
          <ul className="divide-y divide-piedra/40">
            {cat.zonas.map((z) =>
              editando === `z${z.idZona}` ? (
                <li key={z.idZona} className="py-2">
                  <form onSubmit={enviar('zonas', z.idZona, zona)} className="grid gap-2 sm:grid-cols-[1fr_140px_auto_auto]">
                    <input name="nombre" defaultValue={z.nombreZona} className="campo" required aria-label="Nombre" />
                    <input name="precio" type="number" step="0.01" min="0" defaultValue={z.recargoPrecio} className="campo" required aria-label="Recargo" />
                    <button className="btn-primario">Guardar</button>
                    <button type="button" className="btn-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                  </form>
                </li>
              ) : (
                <li key={z.idZona} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className={z.estado ? '' : 'text-cafe-medio line-through'}>{z.nombreZona} · recargo <strong>{usd(z.recargoPrecio)}</strong></span>
                  <span className="flex gap-2">
                    <Estado activo={z.estado} onClick={() => guardar('zonas', z.idZona, { estado: !z.estado }, 'Estado actualizado.')} />
                    <button className="text-sm font-semibold underline" onClick={() => setEditando(`z${z.idZona}`)}>Editar</button>
                  </span>
                </li>
              ),
            )}
          </ul>
          <form onSubmit={enviar('zonas', null, zona)} className="mt-3 grid gap-2 border-t border-piedra/50 pt-3 sm:grid-cols-[1fr_140px_auto]">
            <input name="nombre" placeholder="Nueva zona" className="campo" required aria-label="Nombre de la nueva zona" />
            <input name="precio" type="number" step="0.01" min="0" placeholder="Recargo" className="campo" required aria-label="Recargo" />
            <button className="btn-primario">Agregar</button>
          </form>
        </section>

        <section className="tarjeta">
          <h2 className="mb-1">Escalas de descuento</h2>
          <p className="mb-3 text-sm text-cafe-medio">Se aplican por cantidad total de prendas del pedido. Los rangos activos no pueden solaparse.</p>
          <ul className="divide-y divide-piedra/40">
            {cat.escalas.map((e) =>
              editando === `e${e.idEscala}` ? (
                <li key={e.idEscala} className="py-2">
                  <form onSubmit={enviar('escalas', e.idEscala, escala)} className="grid grid-cols-3 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]">
                    <input name="min" type="number" min="1" defaultValue={e.cantidadMinima} className="campo" required aria-label="Mínimo" />
                    <input name="max" type="number" min="1" defaultValue={e.cantidadMaxima} className="campo" required aria-label="Máximo" />
                    <input name="pct" type="number" min="0" max="100" step="0.01" defaultValue={e.porcentaje} className="campo" required aria-label="Porcentaje" />
                    <button className="btn-primario">Guardar</button>
                    <button type="button" className="btn-secundario" onClick={() => setEditando(null)}>Cancelar</button>
                  </form>
                </li>
              ) : (
                <li key={e.idEscala} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className={e.estado ? '' : 'text-cafe-medio line-through'}>
                    {e.cantidadMinima} – {e.cantidadMaxima} prendas → <strong>{e.porcentaje} %</strong>
                  </span>
                  <span className="flex gap-2">
                    <Estado activo={e.estado} onClick={() => guardar('escalas', e.idEscala, { estado: !e.estado }, 'Estado actualizado.')} />
                    <button className="text-sm font-semibold underline" onClick={() => setEditando(`e${e.idEscala}`)}>Editar</button>
                  </span>
                </li>
              ),
            )}
          </ul>
          <form onSubmit={enviar('escalas', null, escala)} className="mt-3 grid grid-cols-3 gap-2 border-t border-piedra/50 pt-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input name="min" type="number" min="1" placeholder="Mínimo" className="campo" required aria-label="Cantidad mínima" />
            <input name="max" type="number" min="1" placeholder="Máximo" className="campo" required aria-label="Cantidad máxima" />
            <input name="pct" type="number" min="0" max="100" step="0.01" placeholder="%" className="campo" required aria-label="Porcentaje" />
            <button className="btn-primario col-span-3 sm:col-span-1">Agregar</button>
          </form>
        </section>
      </div>
    </>
  );
}
