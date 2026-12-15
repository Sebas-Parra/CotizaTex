import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE_TOKEN, inicioDe, leerToken } from '@/lib/sesion';

const PASOS = [
  ['1', 'Arma tu pedido', 'Elige prenda, color, tallas, cantidades y zonas. El total se calcula al instante.'],
  ['2', 'Crea tu diseño', 'Sube tu imagen o descríbela y la IA la genera. Validamos la resolución por ti.'],
  ['3', 'Mira la vista previa', 'Ubica y escala el diseño sobre la camiseta, de 10 a 30 cm.'],
  ['4', 'Recibe tu cotización', 'Te llega por correo en PDF. Acéptala y paga el 50 % para empezar.'],
];

export default function Inicio() {
  const usuario = leerToken(cookies().get(COOKIE_TOKEN)?.value);
  if (usuario) redirect(inicioDe(usuario));

  return (
    <div className="space-y-12">
      <section className="grid items-center gap-8 pt-4 md:grid-cols-2">
        <div className="space-y-5">
          <p className="text-sm font-semibold uppercase tracking-widest text-cafe-medio">Sublimación a tu medida</p>
          <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Cotiza tus camisetas personalizadas en minutos</h1>
          <p className="max-w-prose text-cafe/80">
            CotizaTex calcula el precio exacto de tu pedido, valida la calidad de tu diseño y te muestra cómo quedará
            antes de producirlo.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/registro" className="btn-primario">
              Crear mi cuenta
            </Link>
            <Link href="/login" className="btn-secundario">
              Ya tengo cuenta
            </Link>
          </div>
        </div>
        <div className="relative mx-auto aspect-square w-full max-w-sm rounded-3xl bg-arena-clara p-8">
          <svg viewBox="0 0 200 200" className="h-full w-full drop-shadow-md" aria-hidden>
            <path
              d="M70 20 30 40l10 35 15-6v111h90V69l15 6 10-35-40-20c-4 14-16 22-30 22S74 34 70 20Z"
              fill="#fff"
              stroke="#9D795F"
              strokeWidth="2"
            />
            <circle cx="100" cy="95" r="22" fill="#9D795F" />
            <path d="M85 120h30l-15 20Z" fill="#DEBB96" />
          </svg>
        </div>
      </section>
      <section>
        <h2 className="mb-4 text-xl">¿Cómo funciona?</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(([n, t, d]) => (
            <li key={n} className="tarjeta">
              <span className="mb-3 grid h-8 w-8 place-items-center rounded-full bg-cafe text-sm font-bold text-crema">{n}</span>
              <h3 className="font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-cafe/70">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
