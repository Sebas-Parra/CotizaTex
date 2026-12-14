import { Injectable, Logger } from '@nestjs/common';
import { config } from '../config';

export interface Contacto {
  correo: string;
  nombres: string;
  apellidos: string;
}

/** Obtiene el correo del cliente desde MS2 (HTTP con clave interna; MS1 no lee el esquema auth). */
@Injectable()
export class DirectorioUsuariosClient {
  private readonly log = new Logger(DirectorioUsuariosClient.name);

  async contacto(idUsuario: string): Promise<Contacto | null> {
    try {
      const resp = await fetch(`${config.authInternalUrl}/usuarios/${encodeURIComponent(idUsuario)}/contacto`, {
        headers: { 'X-Internal-Key': config.internalApiKey },
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) {
        this.log.warn(`MS2 respondió ${resp.status} al pedir el contacto de ${idUsuario}`);
        return null;
      }
      return (await resp.json()) as Contacto;
    } catch (e) {
      this.log.error(`No se pudo consultar MS2: ${(e as Error).message}`);
      return null;
    }
  }
}
