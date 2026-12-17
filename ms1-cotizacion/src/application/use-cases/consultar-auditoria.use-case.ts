import { Bitacora, EventoAuditoria, FiltroAuditoria, RegistroAuditoria } from '../ports';

export class ConsultarAuditoria {
  constructor(private readonly bitacora: Bitacora) {}

  listar(filtro: FiltroAuditoria): Promise<RegistroAuditoria[]> {
    return this.bitacora.listar(filtro);
  }

  registrar(evento: EventoAuditoria): Promise<void> {
    return this.bitacora.registrar(evento);
  }
}
