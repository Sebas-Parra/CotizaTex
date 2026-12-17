import {
  EscalaDescuento,
  escalasSeSolapan,
  Prenda,
  validarEscala,
  validarNombre,
  validarPrecioBase,
  validarRecargo,
  ZonaImpresion,
} from '../../domain/catalogo';
import { ConflictoEstadoError, NoEncontradoError, ReglaNegocioError } from '../../domain/errores';
import { CatalogoRepositorio, DatosEscala, DatosPrenda, DatosZona, ROLES } from '../ports';

export class GestionarCatalogo {
  constructor(private readonly repo: CatalogoRepositorio) {}

  catalogoParaUsuario(roles: string[], todos?: string) {
    const incluirInactivos = todos === 'true' && roles.includes(ROLES.ADMIN);
    return this.catalogo(!incluirInactivos);
  }

  async catalogo(soloActivos: boolean) {
    const [prendas, zonas, escalas] = await Promise.all([
      this.repo.listarPrendas(soloActivos),
      this.repo.listarZonas(soloActivos),
      this.repo.listarEscalas(soloActivos),
    ]);
    return { prendas, zonas, escalas };
  }

  async crearPrenda(datos: DatosPrenda): Promise<Prenda> {
    const nombrePrenda = validarNombre(datos.nombrePrenda, 'El nombre de la prenda');
    validarPrecioBase(datos.precioBase);
    if (await this.repo.existeNombrePrenda(nombrePrenda)) {
      throw new ConflictoEstadoError('Ya existe una prenda con ese nombre');
    }
    return this.repo.crearPrenda({ ...datos, nombrePrenda });
  }

  async actualizarPrenda(id: number, datos: Partial<DatosPrenda>): Promise<Prenda> {
    await this.prenda(id);
    const cambios = { ...datos };
    if (datos.nombrePrenda !== undefined) {
      cambios.nombrePrenda = validarNombre(datos.nombrePrenda, 'El nombre de la prenda');
      if (await this.repo.existeNombrePrenda(cambios.nombrePrenda, id)) {
        throw new ConflictoEstadoError('Ya existe una prenda con ese nombre');
      }
    }
    if (datos.precioBase !== undefined) validarPrecioBase(datos.precioBase);
    return this.repo.actualizarPrenda(id, cambios);
  }

  async crearZona(datos: DatosZona): Promise<ZonaImpresion> {
    const nombreZona = validarNombre(datos.nombreZona, 'El nombre de la zona');
    validarRecargo(datos.recargoPrecio);
    if (await this.repo.existeNombreZona(nombreZona)) {
      throw new ConflictoEstadoError('Ya existe una zona con ese nombre');
    }
    return this.repo.crearZona({ ...datos, nombreZona });
  }

  async actualizarZona(id: number, datos: Partial<DatosZona>): Promise<ZonaImpresion> {
    await this.zona(id);
    const cambios = { ...datos };
    if (datos.nombreZona !== undefined) {
      cambios.nombreZona = validarNombre(datos.nombreZona, 'El nombre de la zona');
      if (await this.repo.existeNombreZona(cambios.nombreZona, id)) {
        throw new ConflictoEstadoError('Ya existe una zona con ese nombre');
      }
    }
    if (datos.recargoPrecio !== undefined) validarRecargo(datos.recargoPrecio);
    return this.repo.actualizarZona(id, cambios);
  }

  async crearEscala(datos: DatosEscala): Promise<EscalaDescuento> {
    validarEscala(datos);
    if (datos.estado) await this.verificarSolapamiento(datos);
    return this.repo.crearEscala(datos);
  }

  async actualizarEscala(id: number, datos: Partial<DatosEscala>): Promise<EscalaDescuento> {
    const actual = await this.escala(id);
    const resultante = { ...actual, ...datos };
    validarEscala(resultante);
    if (resultante.estado) await this.verificarSolapamiento(resultante, id);
    return this.repo.actualizarEscala(id, datos);
  }

  async eliminarPrenda(id: number): Promise<void> {
    const p = await this.prenda(id);
    if (p.estado) throw new ReglaNegocioError('Desactiva la prenda antes de eliminarla');
    if (await this.repo.prendaEnUso(id)) {
      throw new ConflictoEstadoError('No se puede eliminar una prenda usada en pedidos');
    }
    await this.repo.eliminarPrenda(id);
  }

  async eliminarZona(id: number): Promise<void> {
    const z = await this.zona(id);
    if (z.estado) throw new ReglaNegocioError('Desactiva la zona antes de eliminarla');
    if (await this.repo.zonaEnUso(id)) {
      throw new ConflictoEstadoError('No se puede eliminar una zona usada en pedidos');
    }
    await this.repo.eliminarZona(id);
  }

  async eliminarEscala(id: number): Promise<void> {
    const e = await this.escala(id);
    if (e.estado) throw new ReglaNegocioError('Desactiva la escala antes de eliminarla');
    await this.repo.eliminarEscala(id);
  }

  private async verificarSolapamiento(escala: DatosEscala, excluirId?: number): Promise<void> {
    const activas = await this.repo.listarEscalas(true);
    const choque = activas.find((e) => e.idEscala !== excluirId && escalasSeSolapan(e, escala));
    if (choque) {
      throw new ReglaNegocioError(`El rango se solapa con la escala ${choque.cantidadMinima}–${choque.cantidadMaxima}`);
    }
  }

  private async prenda(id: number): Promise<Prenda> {
    const p = await this.repo.obtenerPrenda(id);
    if (!p) throw new NoEncontradoError('Prenda no encontrada');
    return p;
  }

  private async zona(id: number): Promise<ZonaImpresion> {
    const z = await this.repo.obtenerZona(id);
    if (!z) throw new NoEncontradoError('Zona no encontrada');
    return z;
  }

  private async escala(id: number): Promise<EscalaDescuento> {
    const e = await this.repo.obtenerEscala(id);
    if (!e) throw new NoEncontradoError('Escala no encontrada');
    return e;
  }
}
