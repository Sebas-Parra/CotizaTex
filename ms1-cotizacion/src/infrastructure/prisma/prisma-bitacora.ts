import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Bitacora, EventoAuditoria, FiltroAuditoria, RegistroAuditoria } from '../../application/ports';
import { PrismaService } from './prisma.service';

@Injectable()
export class PrismaBitacora implements Bitacora {
  private readonly log = new Logger(PrismaBitacora.name);

  constructor(private readonly prisma: PrismaService) {}

  async registrar(e: EventoAuditoria): Promise<void> {
    try {
      await this.prisma.auditoria.create({
        data: {
          idUsuario: e.idUsuario,
          rol: e.rol,
          accion: e.accion,
          recurso: e.recurso,
          idRecurso: e.idRecurso ?? null,
          detalle: (e.detalle ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        },
      });
    } catch (err) {
      this.log.error(`No se pudo registrar la auditoría ${e.accion}: ${(err as Error).message}`);
    }
  }

  async registrarLote(eventos: EventoAuditoria[]): Promise<void> {
    if (eventos.length === 0) return;
    try {
      await this.prisma.auditoria.createMany({
        data: eventos.map((e) => ({
          idUsuario: e.idUsuario,
          rol: e.rol,
          accion: e.accion,
          recurso: e.recurso,
          idRecurso: e.idRecurso ?? null,
          detalle: (e.detalle ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        })),
      });
    } catch (err) {
      this.log.error(`No se pudo registrar el lote de auditoría: ${(err as Error).message}`);
    }
  }

  async listar(f: FiltroAuditoria): Promise<RegistroAuditoria[]> {
    const filas = await this.prisma.auditoria.findMany({
      where: { accion: f.accion, idRecurso: f.idRecurso },
      orderBy: { idAuditoria: 'desc' },
      take: f.limite,
    });
    return filas.map((r) => ({
      idAuditoria: r.idAuditoria,
      fecha: r.fecha,
      idUsuario: r.idUsuario,
      rol: r.rol,
      accion: r.accion,
      recurso: r.recurso,
      idRecurso: r.idRecurso,
      detalle: (r.detalle as Record<string, unknown> | null) ?? null,
    }));
  }
}
