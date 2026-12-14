/* Datos semilla idempotentes del esquema cotizacion. Se ejecuta al arrancar el contenedor. */
import { PrismaClient } from '@prisma/client';
import { ESTADOS } from '../../domain/estado-pedido';

export async function sembrar(prisma: PrismaClient): Promise<void> {
  for (const [i, nombreEstado] of ESTADOS.entries()) {
    await prisma.estadoPedido.upsert({
      where: { idEstado: i + 1 },
      update: { nombreEstado },
      create: { idEstado: i + 1, nombreEstado },
    });
  }

  const prendas = [
    { nombrePrenda: 'Camiseta cuello redondo', precioBase: '6.50' },
    { nombrePrenda: 'Camiseta deportiva', precioBase: '7.80' },
    { nombrePrenda: 'Camiseta polo', precioBase: '9.20' },
  ];
  for (const p of prendas) {
    await prisma.prenda.upsert({ where: { nombrePrenda: p.nombrePrenda }, update: {}, create: p });
  }

  const zonas = [
    { nombreZona: 'Frente', recargoPrecio: '0.00' },
    { nombreZona: 'Espalda', recargoPrecio: '1.50' },
    { nombreZona: 'Manga', recargoPrecio: '1.00' },
  ];
  for (const z of zonas) {
    await prisma.zonaImpresion.upsert({ where: { nombreZona: z.nombreZona }, update: {}, create: z });
  }

  if ((await prisma.escalaDescuento.count()) === 0) {
    await prisma.escalaDescuento.createMany({
      data: [
        { cantidadMinima: 1, cantidadMaxima: 19, porcentaje: '0' },
        { cantidadMinima: 20, cantidadMaxima: 9999, porcentaje: '5' },
      ],
    });
  }
}

if (require.main === module) {
  const prisma = new PrismaClient();
  sembrar(prisma)
    .then(() => process.stdout.write('Datos semilla de cotizacion listos\n'))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
