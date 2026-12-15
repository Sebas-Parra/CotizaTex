import Link from 'next/link';

export default function NoEncontrado() {
  return (
    <div className="mx-auto max-w-md tarjeta space-y-3 text-center">
      <h1>Página no encontrada</h1>
      <Link href="/" className="btn-secundario">Ir al inicio</Link>
    </div>
  );
}
