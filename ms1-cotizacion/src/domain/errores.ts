export type CodigoError =
  | 'VALIDACION'
  | 'NO_ENCONTRADO'
  | 'CONFLICTO'
  | 'REGLA_NEGOCIO'
  | 'ACCESO_DENEGADO'
  | 'NO_DISPONIBLE';

export abstract class ErrorDominio extends Error {
  abstract readonly codigo: CodigoError;
  constructor(mensaje: string) {
    super(mensaje);
    this.name = new.target.name;
  }
}

export class ValidacionError extends ErrorDominio {
  readonly codigo = 'VALIDACION' as const;
}

export class NoEncontradoError extends ErrorDominio {
  readonly codigo = 'NO_ENCONTRADO' as const;
}

export class ConflictoEstadoError extends ErrorDominio {
  readonly codigo = 'CONFLICTO' as const;
}

export class ReglaNegocioError extends ErrorDominio {
  readonly codigo = 'REGLA_NEGOCIO' as const;
}

export class AccesoDenegadoError extends ErrorDominio {
  readonly codigo = 'ACCESO_DENEGADO' as const;
}

export class ServicioNoDisponibleError extends ErrorDominio {
  readonly codigo = 'NO_DISPONIBLE' as const;
}
