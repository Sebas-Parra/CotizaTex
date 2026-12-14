import {
  calcularCotizacion,
  calcularPrecioUnitario,
  calcularTotales,
  porcentajeDescuento,
  validarCantidad,
} from '../../../src/domain/calculadora-cotizacion';
import { dinero } from '../../../src/domain/dinero';
import { ReglaNegocioError, ValidacionError } from '../../../src/domain/errores';
import {
  catalogoSemilla,
  CUELLO_REDONDO,
  ESCALA_BASE,
  ESCALA_MAYOR,
  ESPALDA,
  FRENTE,
  lineasCasoObligatorio,
  MANGA,
  POLO,
} from '../../helpers/fabricas';

describe('Calculadora de cotización (RF-01)', () => {
  describe('RN-01 precio unitario = precio base + recargos de zonas', () => {
    it('cuello redondo con frente y espalda cuesta $8,00', () => {
      expect(calcularPrecioUnitario(CUELLO_REDONDO, [FRENTE, ESPALDA]).toFixed(2)).toBe('8.00');
    });

    it('polo con las tres zonas cuesta $11,70', () => {
      expect(calcularPrecioUnitario(POLO, [FRENTE, ESPALDA, MANGA]).toFixed(2)).toBe('11.70');
    });

    it('solo frente no tiene recargo', () => {
      expect(calcularPrecioUnitario(CUELLO_REDONDO, [FRENTE]).toFixed(2)).toBe('6.50');
    });
  });

  describe('RN-02 subtotal = Σ precio unitario × cantidad', () => {
    it('suma las líneas de varias prendas', () => {
      const r = calcularCotizacion(
        [
          { idPrenda: 2, color: 'Negro', talla: 'S', cantidad: 3, zonas: [1] }, // 7,80 × 3 = 23,40
          { idPrenda: 3, color: 'Azul', talla: 'XL', cantidad: 2, zonas: [1, 3] }, // 10,20 × 2 = 20,40
        ],
        catalogoSemilla(),
      );
      expect(r.lineas.map((l) => l.subtotalLinea.toFixed(2))).toEqual(['23.40', '20.40']);
      expect(r.subtotal.toFixed(2)).toBe('43.80');
      expect(r.cantidadTotal).toBe(5);
    });
  });

  describe('RN-03 descuento por escala según cantidad total', () => {
    it.each([
      [1, '0'],
      [19, '0'],
      [20, '5'],
      [9999, '5'],
    ])('%i prendas → %s %%', (cantidad, esperado) => {
      expect(porcentajeDescuento(cantidad, [ESCALA_BASE, ESCALA_MAYOR]).toString()).toBe(esperado);
    });

    it('sin escala aplicable el descuento es 0', () => {
      expect(porcentajeDescuento(10000, [ESCALA_BASE, ESCALA_MAYOR]).toString()).toBe('0');
    });

    it('ignora escalas desactivadas', () => {
      expect(porcentajeDescuento(25, [{ ...ESCALA_MAYOR, estado: false }]).toString()).toBe('0');
    });

    it('19 prendas no tienen descuento y 20 sí (frontera)', () => {
      const base = { idPrenda: 1, color: 'Blanco', talla: 'M', zonas: [1] };
      expect(calcularCotizacion([{ ...base, cantidad: 19 }], catalogoSemilla()).descuento.toFixed(2)).toBe('0.00');
      expect(calcularCotizacion([{ ...base, cantidad: 20 }], catalogoSemilla()).descuento.toFixed(2)).toBe('6.50');
    });
  });

  describe('RN-04 IVA 15 % sobre (subtotal − descuento) y redondeo a 2 decimales', () => {
    it('CASO OBLIGATORIO: 25 cuello redondo frente+espalda → $218,50', () => {
      const r = calcularCotizacion(lineasCasoObligatorio(), catalogoSemilla());
      expect(r.cantidadTotal).toBe(25);
      expect(r.lineas.every((l) => l.precioUnitario.toFixed(2) === '8.00')).toBe(true);
      expect(r.subtotal.toFixed(2)).toBe('200.00');
      expect(r.porcentajeDescuento.toString()).toBe('5');
      expect(r.descuento.toFixed(2)).toBe('10.00');
      expect(r.baseImponible.toFixed(2)).toBe('190.00');
      expect(r.iva.toFixed(2)).toBe('28.50');
      expect(r.total.toFixed(2)).toBe('218.50');
      expect(r.anticipoMinimo.toFixed(2)).toBe('109.25');
    });

    it('redondea HALF_UP sin errores de coma flotante', () => {
      // 0,1 + 0,2 en float daría 0,30000000000000004
      const t = calcularTotales(dinero('0.1').plus('0.2'), dinero('0'));
      expect(t.subtotal.toFixed(2)).toBe('0.30');
      // 33,33 × 0,15 = 4,9995 → 5,00
      expect(calcularTotales(dinero('33.33'), dinero('0')).iva.toFixed(2)).toBe('5.00');
      // anticipo de 0,05 → 0,025 → 0,03
      expect(calcularTotales(dinero('0.05'), dinero('0')).total.toFixed(2)).toBe('0.06');
    });

    it('total = subtotal − descuento + IVA', () => {
      const t = calcularTotales(dinero('123.45'), dinero('5'));
      expect(t.total.toFixed(2)).toBe(t.subtotal.minus(t.descuento).plus(t.iva).toFixed(2));
    });
  });

  describe('RN-05 el cliente solo envía prenda, color, zonas, tallas y cantidades', () => {
    it('PRECIOS ALTERADOS: ignora precios y totales enviados por el cliente', () => {
      const alteradas = lineasCasoObligatorio().map((l) => ({
        ...l,
        precio_unitario: 0.01,
        precioUnitario: 0.01,
        subtotal: 1,
        total: 1,
      }));
      const r = calcularCotizacion(alteradas, catalogoSemilla());
      expect(r.total.toFixed(2)).toBe('218.50');
      expect(r.lineas[0].precioUnitario.toFixed(2)).toBe('8.00');
    });

    it.each([0, -3, 2.5, NaN, '5' as unknown as number, null as unknown as number])(
      'CANTIDAD INVÁLIDA %p → ValidacionError (400)',
      (cantidad) => {
        expect(() =>
          calcularCotizacion([{ idPrenda: 1, color: 'Blanco', talla: 'M', cantidad, zonas: [1] }], catalogoSemilla()),
        ).toThrow(ValidacionError);
      },
    );

    it('rechaza cantidades por encima del máximo', () => {
      expect(() => validarCantidad(10001)).toThrow(ValidacionError);
    });

    it('exige al menos una línea', () => {
      expect(() => calcularCotizacion([], catalogoSemilla())).toThrow(ValidacionError);
    });

    it('exige al menos una zona', () => {
      expect(() =>
        calcularCotizacion([{ idPrenda: 1, color: 'Blanco', talla: 'M', cantidad: 1, zonas: [] }], catalogoSemilla()),
      ).toThrow(ValidacionError);
    });

    it('exige color y talla', () => {
      expect(() =>
        calcularCotizacion([{ idPrenda: 1, color: ' ', talla: 'M', cantidad: 1, zonas: [1] }], catalogoSemilla()),
      ).toThrow(ValidacionError);
      expect(() =>
        calcularCotizacion(
          [{ idPrenda: 1, color: 'Rojo', talla: 'XXXXXX', cantidad: 1, zonas: [1] }],
          catalogoSemilla(),
        ),
      ).toThrow(ValidacionError);
    });

    it('no cobra dos veces una zona repetida', () => {
      const r = calcularCotizacion(
        [{ idPrenda: 1, color: 'Blanco', talla: 'm', cantidad: 1, zonas: [2, 2] }],
        catalogoSemilla(),
      );
      expect(r.lineas[0].precioUnitario.toFixed(2)).toBe('8.00');
      expect(r.lineas[0].talla).toBe('M');
    });

    it('rechaza prendas inexistentes o desactivadas', () => {
      const cat = catalogoSemilla();
      cat.prendas[0] = { ...cat.prendas[0], estado: false };
      expect(() =>
        calcularCotizacion([{ idPrenda: 1, color: 'Blanco', talla: 'M', cantidad: 1, zonas: [1] }], cat),
      ).toThrow(ReglaNegocioError);
      expect(() =>
        calcularCotizacion([{ idPrenda: 99, color: 'Blanco', talla: 'M', cantidad: 1, zonas: [1] }], cat),
      ).toThrow(ReglaNegocioError);
    });

    it('rechaza zonas inexistentes o desactivadas', () => {
      const cat = catalogoSemilla();
      cat.zonas[2] = { ...cat.zonas[2], estado: false };
      expect(() =>
        calcularCotizacion([{ idPrenda: 1, color: 'Blanco', talla: 'M', cantidad: 1, zonas: [3] }], cat),
      ).toThrow(ReglaNegocioError);
    });
  });
});
