import type { Metadata, Viewport } from 'next';
import { Encabezado } from '@/components/Encabezado';
import { ProveedorToast } from '@/components/Toast';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'CotizaTex', template: '%s · CotizaTex' },
  description: 'Cotiza camisetas personalizadas por sublimación con vista previa y diseño con IA.',
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#271A16' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body
        style={{ ['--fuente' as string]: '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, "Segoe UI", sans-serif' }}
        className="min-h-screen bg-gradient-to-b from-crema via-crema to-arena-clara/30 font-sans"
      >
        <ProveedorToast>
          <Encabezado />
          <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6">{children}</main>
        </ProveedorToast>
      </body>
    </html>
  );
}
