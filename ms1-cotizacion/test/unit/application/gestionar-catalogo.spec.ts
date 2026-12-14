import { GestionarCatalogo } from '../../../src/application/use-cases/gestionar-catalogo.use-case';
import { dinero } from '../../../src/domain/dinero';
import {
  ConflictoEstadoError,
  NoEncontradoError,
  ReglaNegocioError,
  ValidacionError,
} from '../../../src/domain/errores';
import { CatalogoRepositorioEnMemoria } from '../../helpers/dobles';

describe('GestionarCatalogo (RF-02)', () => {
  let repo: CatalogoRepositorioEnMemoria;
  let uc: GestionarCatalogo;

  beforeEach(() => {
    repo = new CatalogoRepositorioEnMemoria();
    uc = new GestionarCatalogo(repo);
  });

  it('lista catálogo completo o solo activos', async () => {
    await uc.actualizarPrenda(3, { estado: false });
    expect((await uc.catalogo(true)).prendas).toHaveLength(2);
    expect((await uc.catalogo(false)).prendas).toHaveLength(3);
  });

  it('crea, edita y desactiva prendas', async () => {
    const p = await uc.crearPrenda({ nombrePrenda: ' Camiseta oversize ', precioBase: dinero('10.00'), estado: true });
    expect(p.nombrePrenda).toBe('Camiseta oversize');
    const e = await uc.actualizarPrenda(p.idPrenda, { precioBase: dinero('11.50') });
    expect(e.precioBase.toFixed(2)).toBe('11.50');
    expect((await uc.actualizarPrenda(p.idPrenda, { estado: false })).estado).toBe(false);
    await expect(
      uc.crearPrenda({ nombrePrenda: 'Camiseta polo', precioBase: dinero(1), estado: true }),
    ).rejects.toThrow(ConflictoEstadoError);
    await expect(uc.actualizarPrenda(1, { nombrePrenda: 'Camiseta polo' })).rejects.toThrow(ConflictoEstadoError);
    await expect(uc.actualizarPrenda(1, { precioBase: dinero(0) })).rejects.toThrow(ValidacionError);
    await expect(uc.actualizarPrenda(99, { estado: false })).rejects.toThrow(NoEncontradoError);
    expect((await uc.actualizarPrenda(1, { nombrePrenda: 'Cuello redondo' })).nombrePrenda).toBe('Cuello redondo');
  });

  it('crea, edita y desactiva zonas', async () => {
    const z = await uc.crearZona({ nombreZona: 'Cuello', recargoPrecio: dinero('0.75'), estado: true });
    expect(z.idZona).toBe(4);
    expect((await uc.actualizarZona(4, { recargoPrecio: dinero('0.80') })).recargoPrecio.toFixed(2)).toBe('0.80');
    expect((await uc.actualizarZona(4, { estado: false })).estado).toBe(false);
    expect((await uc.actualizarZona(4, { nombreZona: 'Cuello trasero' })).nombreZona).toBe('Cuello trasero');
    await expect(uc.crearZona({ nombreZona: 'Frente', recargoPrecio: dinero(0), estado: true })).rejects.toThrow(
      ConflictoEstadoError,
    );
    await expect(uc.actualizarZona(4, { nombreZona: 'Manga' })).rejects.toThrow(ConflictoEstadoError);
    await expect(uc.actualizarZona(4, { recargoPrecio: dinero(-1) })).rejects.toThrow(ValidacionError);
    await expect(uc.actualizarZona(99, {})).rejects.toThrow(NoEncontradoError);
  });

  it('crea escalas sin solapamientos y permite desactivarlas', async () => {
    await expect(
      uc.crearEscala({ cantidadMinima: 50, cantidadMaxima: 100, porcentaje: dinero(8), estado: true }),
    ).rejects.toThrow(ReglaNegocioError);
    // Una escala inactiva puede solaparse
    const inactiva = await uc.crearEscala({
      cantidadMinima: 50,
      cantidadMaxima: 100,
      porcentaje: dinero(8),
      estado: false,
    });
    expect(inactiva.idEscala).toBe(3);
    // Reducir la escala mayor y luego activar la nueva
    await uc.actualizarEscala(2, { cantidadMaxima: 49 });
    expect((await uc.actualizarEscala(3, { estado: true })).estado).toBe(true);
    await expect(uc.actualizarEscala(1, { cantidadMaxima: 25 })).rejects.toThrow(ReglaNegocioError);
    await expect(uc.actualizarEscala(1, { porcentaje: dinero(200) })).rejects.toThrow(ValidacionError);
    await expect(uc.actualizarEscala(99, {})).rejects.toThrow(NoEncontradoError);
  });
});
