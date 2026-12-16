import { Injectable, Logger } from '@nestjs/common';
import { VerificadorDisenos } from '../../application/ports';
import { ServicioNoDisponibleError } from '../../domain/errores';
import { config } from '../config';

/**
 * Pregunta a MS3 si el pedido tiene diseños. Se reenvía el JWT del usuario para que MS3 aplique sus propias
 * reglas de acceso (igual que MS3 hace con MS1). Todo diseño guardado en MS3 ya pasó la validación de ≥ 150 ppp.
 */
@Injectable()
export class HttpVerificadorDisenos implements VerificadorDisenos {
  private readonly log = new Logger(HttpVerificadorDisenos.name);

  async tieneDisenos(idPedido: string, token: string): Promise<boolean> {
    let resp: Response;
    try {
      resp = await fetch(`${config.disenoUrl}/disenos?id_pedido=${encodeURIComponent(idPedido)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
    } catch (e) {
      this.log.error(`No se pudo consultar MS3: ${(e as Error).message}`);
      throw new ServicioNoDisponibleError('No se pudo verificar el diseño del pedido; inténtalo en unos segundos');
    }
    if (!resp.ok) {
      this.log.warn(`MS3 respondió ${resp.status} al listar los diseños del pedido ${idPedido}`);
      throw new ServicioNoDisponibleError('No se pudo verificar el diseño del pedido; inténtalo en unos segundos');
    }
    const disenos = (await resp.json()) as unknown[];
    return Array.isArray(disenos) && disenos.length > 0;
  }
}
