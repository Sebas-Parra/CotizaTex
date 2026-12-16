export type CodigoError =
  | 'VALIDACION'
  | 'NO_ENCONTRADO'
  | 'CONFLICTO'
  | 'REGLA_NEGOCIO'
  | 'ACCESO_DENEGADO'
  | 'NO_DISPONIBLE';

/** Error base del dominio. La capa de interfaces lo traduce a un código HTTP. */
export abstract class ErrorDominio extends Error {
  abstract readonly codigo: CodigoError;
  constructor(mensaje: string) {
    super(mensaje);
    this.name = new.target.name;
  }
}

/** Datos de entrada inválidos (HTTP 400). */
export class ValidacionError extends ErrorDominio {
  readonly codigo = 'VALIDACION' as const;
}

/** Recurso inexistente (HTTP 404). */
export class NoEncontradoError extends ErrorDominio {
  readonly codigo = 'NO_ENCONTRADO' as const;
}

/** Operación incompatible con el estado actual, p. ej. transición inválida (HTTP 409). */
export class ConflictoEstadoError extends ErrorDominio {
  readonly codigo = 'CONFLICTO' as const;
}

/** Regla de negocio incumplida con datos bien formados (HTTP 422). */
export class ReglaNegocioError extends ErrorDominio {
  readonly codigo = 'REGLA_NEGOCIO' as const;
}

/** El usuario no puede operar sobre el recurso (HTTP 403). */
export class AccesoDenegadoError extends ErrorDominio {
  readonly codigo = 'ACCESO_DENEGADO' as const;
}

/** Un servicio del que depende la operación no respondió (HTTP 503). */
export class ServicioNoDisponibleError extends ErrorDominio {
  readonly codigo = 'NO_DISPONIBLE' as const;
}
