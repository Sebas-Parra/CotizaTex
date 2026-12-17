import Link from 'next/link';
import { cookies } from 'next/headers';
import { CarruselMuestras } from '@/components/CarruselMuestras';
import { COOKIE_TOKEN, inicioDe, leerToken } from '@/lib/sesion';

const PASOS = [
  {
    numero: '1',
    titulo: 'Arma tu pedido',
    descripcion: 'Elige prenda, color, tallas, cantidades y zonas con cálculo inmediato.',
    ejemplo: 'Ej.: 25 camisetas negras, tallas S–XL, frente y espalda.',
    imagen: '/pasos/paso-1.jpg',
  },
  {
    numero: '2',
    titulo: 'Crea tu diseño',
    descripcion: 'Sube tu arte o descríbelo para que la IA genere propuestas listas para estampar.',
    ejemplo: 'Ej.: «león dorado minimalista» o tu logotipo PNG.',
    imagen: '/pasos/paso-2.jpg',
  },
  {
    numero: '3',
    titulo: 'Vista previa 2D',
    descripcion: 'Ubica y escala el diseño sobre la prenda real en centímetros antes de aprobar.',
    ejemplo: 'Ej.: 20 cm centrado en pecho o 10 cm en manga.',
    imagen: '/pasos/paso-3.jpg',
  },
  {
    numero: '4',
    titulo: 'Cotización formal',
    descripcion: 'Recibe tu proforma en PDF por correo, aprueba con el 50 % y sigue tu pedido.',
    ejemplo: 'Ej.: Total $218,50 · Anticipo requerido $109,25.',
    imagen: '/pasos/paso-4.jpg',
  },
];

const REFERENCIAS = [
  {
    nombre: 'Cuello redondo',
    detalle: 'Algodón y poliéster tacto suave para uso diario o eventos.',
    precio: 'Desde $6,50',
    imagen: '/prendas/cuello-redondo.jpg',
  },
  {
    nombre: 'Deportiva',
    detalle: 'Tela microperforada de secado rápido ideal para equipos.',
    precio: 'Desde $7,80',
    imagen: '/prendas/deportiva.jpg',
  },
  {
    nombre: 'Camiseta polo',
    detalle: 'Cuello tejido con botones, perfecta para uniformes.',
    precio: 'Desde $9,20',
    imagen: '/prendas/polo.jpg',
  },
];

export default function Inicio() {
  const usuario = leerToken(cookies().get(COOKIE_TOKEN)?.value);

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
            {usuario ? (
              <Link href={inicioDe(usuario)} className="btn-primario px-6">
                Ir a mi panel
              </Link>
            ) : (
              <>
                <Link href="/registro" className="btn-primario px-6">
                  Crear mi cuenta
                </Link>
                <Link href="/login" className="btn-secundario px-6">
                  Ya tengo cuenta
                </Link>
              </>
            )}
          </div>
          <dl className="grid grid-cols-3 gap-3 border-t border-piedra/50 pt-5 text-sm">
            <div>
              <dt className="font-bold text-cafe">Al instante</dt>
              <dd className="text-xs text-cafe-medio">Cotización con IVA y descuentos</dd>
            </div>
            <div>
              <dt className="font-bold text-cafe">Alta nitidez</dt>
              <dd className="text-xs text-cafe-medio">Verificamos que no salga borroso</dd>
            </div>
            <div>
              <dt className="font-bold text-cafe">Con IA</dt>
              <dd className="text-xs text-cafe-medio">Crea diseños desde tu descripción</dd>
            </div>
          </dl>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <CarruselMuestras />
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold">¿Cómo funciona?</h2>
          <p className="text-sm text-cafe-medio">Un flujo guiado de principio a fin, con ejemplos claros en cada paso.</p>
        </div>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map((p) => (
            <li key={p.numero} className="tarjeta flex flex-col justify-between gap-4 overflow-hidden p-0 sm:p-0 transition hover:-translate-y-0.5 hover:shadow-md">
              <div>
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-crema">
                  <img src={p.imagen} alt={p.titulo} className="h-full w-full object-cover" />
                  <span className="absolute left-3 top-3 grid h-8 w-8 place-items-center rounded-xl bg-cafe text-sm font-bold text-arena shadow-sm">
                    {p.numero}
                  </span>
                </div>
                <div className="px-5 pt-4">
                  <h3 className="font-bold">{p.titulo}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-cafe/75">{p.descripcion}</p>
                </div>
              </div>
              <p className="mx-5 mb-5 rounded-xl bg-crema/70 px-3 py-2 text-xs font-medium text-cafe-medio">
                {p.ejemplo}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold">Prendas disponibles</h2>
            <p className="text-sm text-cafe-medio">Modelos base listos para personalizar con tus diseños.</p>
          </div>
          <Link href={usuario ? inicioDe(usuario) : '/registro'} className="text-sm font-semibold underline">
            Ver tarifas completas
          </Link>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          {REFERENCIAS.map((item) => (
            <article key={item.nombre} className="tarjeta overflow-hidden p-0 sm:p-0 transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="aspect-[4/3] w-full overflow-hidden bg-crema">
                <img src={item.imagen} alt={item.nombre} className="h-full w-full object-cover" />
              </div>
              <div className="flex items-start justify-between gap-3 p-5">
                <div>
                  <h3 className="font-bold">{item.nombre}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-cafe-medio">{item.detalle}</p>
                </div>
                <span className="shrink-0 rounded-xl bg-arena-clara px-3 py-1.5 text-xs font-bold text-cafe">
                  {item.precio}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
