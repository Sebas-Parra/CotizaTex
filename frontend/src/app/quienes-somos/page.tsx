import Link from 'next/link';

const VALORES = [
  {
    titulo: 'Calidad de estampado',
    descripcion: 'Trabajamos con calandras térmicas calibradas a 200 °C y tintas de alta fijación que no se agrietan ni pierden color con los lavados.',
  },
  {
    titulo: 'Transparencia en precios',
    descripcion: 'Cada cotización aplica tarifas claras por prenda, zona y volumen, con desglose de descuentos e IVA antes de producir.',
  },
  {
    titulo: 'Diseño asistido por IA',
    descripcion: 'Si no tienes un arte listo, nuestra herramienta de inteligencia artificial genera propuestas listas para ubicar en tu camiseta.',
  },
];

const CIFRAS = [
  ['+12.000', 'Prendas estampadas'],
  ['3–5 días', 'Tiempo promedio de entrega'],
  ['24 provincias', 'Envíos a todo Ecuador'],
  ['100 %', 'Verificación previa en 2D'],
];

export default function QuienesSomos() {
  return (
    <div className="space-y-12 pb-6">
      <section className="overflow-hidden rounded-3xl border border-piedra/60 bg-cafe p-8 text-crema shadow-lg sm:p-12">
        <div className="max-w-3xl space-y-5">
          <span className="inline-block rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-arena">
            Sobre nosotros · Quito, Ecuador
          </span>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
            Un taller textil ecuatoriano pensado para emprendedores, equipos y empresas
          </h1>
          <p className="text-base leading-relaxed text-crema/80">
            CotizaTex nació en Quito con una meta clara: eliminar las idas y vueltas por mensajes para cotizar camisetas personalizadas. Combinamos confección nacional, sublimación de alta definición y un estudio digital para que veas exactamente cómo quedará tu prenda antes de pasar a producción.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/registro" className="rounded-xl bg-arena px-5 py-3 text-sm font-bold text-cafe transition hover:bg-arena-clara">
              Cotizar mi pedido
            </Link>
            <Link href="/" className="rounded-xl border border-white/25 px-5 py-3 text-sm font-semibold text-crema transition hover:bg-white/10">
              Volver al inicio
            </Link>
          </div>
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {CIFRAS.map(([dato, texto]) => (
          <div key={texto} className="tarjeta text-center">
            <dt className="text-2xl font-extrabold text-cafe sm:text-3xl">{dato}</dt>
            <dd className="mt-1 text-xs font-medium text-cafe-medio sm:text-sm">{texto}</dd>
          </div>
        ))}
      </dl>

      <section className="space-y-4">
        <h2>Cómo trabajamos cada pedido</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {VALORES.map((v) => (
            <article key={v.titulo} className="tarjeta space-y-2">
              <h3 className="font-bold">{v.titulo}</h3>
              <p className="text-sm leading-relaxed text-cafe/75">{v.descripcion}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="tarjeta flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-arena-clara/60 to-white">
        <div className="space-y-1">
          <h2>¿Listo para armar tu primer lote?</h2>
          <p className="text-sm text-cafe-medio">Crea tu cuenta en segundos y prueba la vista previa 2D sin compromiso.</p>
        </div>
        <Link href="/registro" className="btn-primario">
          Crear mi cuenta
        </Link>
      </section>
    </div>
  );
}
