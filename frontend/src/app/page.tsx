import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Camiseta } from '@/components/Camiseta';
import { COOKIE_TOKEN, inicioDe, leerToken } from '@/lib/sesion';

const PASOS = [
  ['1', 'Arma tu pedido', 'Elige prenda, color, tallas, cantidades y zonas con cálculo inmediato.'],
  ['2', 'Crea tu diseño', 'Sube tu arte o descríbelo para que la IA genere propuestas listas para estampar.'],
  ['3', 'Vista previa 2D', 'Ubica y escala el diseño sobre la prenda real en centímetros antes de aprobar.'],
  ['4', 'Cotización formal', 'Recibe tu proforma en PDF por correo, aprueba con el 50 % y sigue tu pedido.'],
];

const REFERENCIAS = [
  { nombre: 'Cuello redondo', detalle: 'Algodón y poliéster tacto suave', precio: 'Desde $6,50' },
  { nombre: 'Deportiva', detalle: 'Tela microperforada de secado rápido', precio: 'Desde $7,80' },
  { nombre: 'Camiseta polo', detalle: 'Cuello tejido con botones', precio: 'Desde $9,20' },
];

const MUESTRA_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><circle cx="100" cy="86" r="46" fill="#DEBB96"/><path d="M74 86c14-26 38-26 52 0-14 14-38 14-52 0Z" fill="#271A16"/><text x="100" y="160" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#EEE6E3">COTIZATEX</text></svg>',
)}`;

export default function Inicio() {
  const usuario = leerToken(cookies().get(COOKIE_TOKEN)?.value);
  if (usuario) redirect(inicioDe(usuario));

  return (
    <div className="space-y-14 pb-6">
      <section className="grid items-center gap-10 pt-2 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-piedra/70 bg-white/90 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-cafe-medio shadow-sm">
            Estudio textil · Sublimación con IA
          </span>
          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
            Diseña y cotiza tus camisetas personalizadas en minutos
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-cafe/80 sm:text-lg">
            Configura tallas y zonas, genera artes con inteligencia artificial o sube tu propio diseño, previsualízalo en 2D y obtén tu cotización formal al instante.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/registro" className="btn-primario px-6">
              Crear mi cuenta
            </Link>
            <Link href="/login" className="btn-secundario px-6">
              Ya tengo cuenta
            </Link>
          </div>
          <dl className="grid grid-cols-3 gap-3 border-t border-piedra/50 pt-5 text-sm">
            <div>
              <dt className="font-bold text-cafe">Al instante</dt>
              <dd className="text-xs text-cafe-medio">Cotización con IVA y descuentos</dd>
            </div>
            <div>
              <dt className="font-bold text-cafe">300 ppp</dt>
              <dd className="text-xs text-cafe-medio">Validación automática de nitidez</dd>
            </div>
            <div>
              <dt className="font-bold text-cafe">Con IA</dt>
              <dd className="text-xs text-cafe-medio">Crea diseños desde tu descripción</dd>
            </div>
          </dl>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="tarjeta relative overflow-hidden bg-gradient-to-br from-white via-crema/40 to-arena-clara/60 p-6">
            <div className="mb-3 flex items-center justify-between text-xs text-cafe-medio">
              <span className="font-semibold text-cafe">Vista previa 2D</span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-900">
                Calidad óptima
              </span>
            </div>
            <div className="rounded-2xl bg-[radial-gradient(#C9B5AC_1px,transparent_1px)] p-3 [background-size:14px_14px]">
              <Camiseta
                vista="Frente"
                color="#1F1B1A"
                diseno={{ src: MUESTRA_SVG, anchoCm: 20, proporcion: 1, x: 50, y: 40 }}
                className="mx-auto w-full max-w-[270px]"
              />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-piedra/50 bg-white/90 px-3.5 py-2.5 text-xs">
              <span className="truncate font-medium text-cafe/80">
                Prompt IA: «emblema minimalista dorado»
              </span>
              <span className="font-bold text-cafe">Frente · 20 cm</span>
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">¿Cómo funciona?</h2>
            <p className="text-sm text-cafe-medio">Un flujo guiado de principio a fin, sin cálculos manuales.</p>
          </div>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(([n, t, d]) => (
            <li key={n} className="tarjeta flex flex-col justify-between transition hover:-translate-y-0.5 hover:shadow-md">
              <div>
                <span className="mb-3 grid h-9 w-9 place-items-center rounded-xl bg-cafe text-sm font-bold text-arena">
                  {n}
                </span>
                <h3 className="font-bold">{t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-cafe/75">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold">Prendas disponibles</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {REFERENCIAS.map((item) => (
            <article key={item.nombre} className="tarjeta flex items-center justify-between gap-4">
              <div>
                <h3 className="font-bold">{item.nombre}</h3>
                <p className="mt-0.5 text-xs text-cafe-medio">{item.detalle}</p>
              </div>
              <span className="shrink-0 rounded-xl bg-arena-clara px-3 py-1.5 text-sm font-bold text-cafe">
                {item.precio}
              </span>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
