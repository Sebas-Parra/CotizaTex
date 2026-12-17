import { ValidacionError } from '../../domain/errores';
import { ConfiguracionPago, ConfiguracionPagoRepositorio } from '../ports';

function textoObligatorio(valor: string, campo: string, max: number): string {
  const limpio = valor.trim();
  if (!limpio) throw new ValidacionError(`${campo} es obligatorio`);
  if (limpio.length > max) throw new ValidacionError(`${campo} supera el máximo de ${max} caracteres`);
  return limpio;
}

function normalizarUrlBase(url?: string | null): string | null {
  const limpio = url?.trim();
  if (!limpio) return null;
  if (!esUrlWeb(limpio)) {
    throw new ValidacionError('La URL base del QR debe comenzar con http:// o https://');
  }
  let sinBarraFinal = limpio;
  while (sinBarraFinal.endsWith('/')) sinBarraFinal = sinBarraFinal.slice(0, -1);
  return sinBarraFinal;
}

/** Valida con el parser de URL (sin expresiones regulares con retroceso). */
function esUrlWeb(valor: string): boolean {
  if (/\s/.test(valor)) return false;
  try {
    const url = new URL(valor);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.length > 0;
  } catch {
    return false;
  }
}

export class GestionarConfiguracionPago {
  constructor(private readonly repo: ConfiguracionPagoRepositorio) {}

  obtener(): Promise<ConfiguracionPago> {
    return this.repo.obtener();
  }

  async actualizar(datos: {
    banco: string;
    titular: string;
    numeroCuenta: string;
    tipoCuenta: string;
    urlBaseQr?: string | null;
  }): Promise<ConfiguracionPago> {
    return this.repo.guardar({
      banco: textoObligatorio(datos.banco, 'El banco o entidad', 80),
      titular: textoObligatorio(datos.titular, 'El titular de la cuenta', 120),
      numeroCuenta: textoObligatorio(datos.numeroCuenta, 'El número de cuenta o celular Deuna', 50),
      tipoCuenta: textoObligatorio(datos.tipoCuenta, 'El tipo de cuenta', 40),
      urlBaseQr: normalizarUrlBase(datos.urlBaseQr),
    });
  }
}
