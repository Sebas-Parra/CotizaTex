import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of, throwError } from 'rxjs';
import { Bitacora } from '../../../src/application/ports';
import { Auditar, AuditoriaInterceptor, resumir } from '../../../src/interfaces/http/auditoria.interceptor';

describe('AuditoriaInterceptor', () => {
  class Controlador {
    @Auditar('PAGO_REGISTRADO', 'pedido')
    pagar(): void {}
    sinAuditar(): void {}
  }

  const bitacora: jest.Mocked<Bitacora> = {
    registrar: jest.fn().mockResolvedValue(undefined),
    registrarLote: jest.fn().mockResolvedValue(undefined),
    listar: jest.fn(),
  };
  const interceptor = new AuditoriaInterceptor(new Reflector(), bitacora);
  const req = {
    usuario: { id: 'u-1', email: 'a@b.c', roles: ['ADMIN'] },
    params: { id: 'p-ruta' },
    body: { monto: '10.00', medio: 'EFECTIVO' },
  };
  const ctx = (metodo: 'pagar' | 'sinAuditar') =>
    ({
      getHandler: () => Controlador.prototype[metodo],
      switchToHttp: () => ({ getRequest: () => req }),
    }) as unknown as ExecutionContext;
  const responde = (valor: unknown): CallHandler => ({ handle: () => of(valor) });

  beforeEach(() => jest.clearAllMocks());

  it('AUD-01 · registra usuario, rol, recurso (id de la respuesta) y datos enviados', async () => {
    const r = await lastValueFrom(interceptor.intercept(ctx('pagar'), responde({ idPedido: 'p-1' })));
    expect(r).toEqual({ idPedido: 'p-1' });
    expect(bitacora.registrar).toHaveBeenCalledWith({
      accion: 'PAGO_REGISTRADO',
      recurso: 'pedido',
      idUsuario: 'u-1',
      rol: 'ADMIN',
      idRecurso: 'p-1',
      detalle: { monto: '10.00', medio: 'EFECTIVO' },
    });
  });

  it('AUD-02 · sin id en la respuesta usa el :id de la ruta', async () => {
    await lastValueFrom(interceptor.intercept(ctx('pagar'), responde({ revisados: 0 })));
    expect(bitacora.registrar).toHaveBeenCalledWith(expect.objectContaining({ idRecurso: 'p-ruta' }));
  });

  it('AUD-03 · no registra endpoints sin @Auditar', async () => {
    await lastValueFrom(interceptor.intercept(ctx('sinAuditar'), responde({})));
    expect(bitacora.registrar).not.toHaveBeenCalled();
  });

  it('AUD-04 · si la acción falla no registra y propaga el error', async () => {
    const falla: CallHandler = { handle: () => throwError(() => new Error('409')) };
    await expect(lastValueFrom(interceptor.intercept(ctx('pagar'), falla))).rejects.toThrow('409');
    expect(bitacora.registrar).not.toHaveBeenCalled();
  });

  it('AUD-05 · un fallo de la bitácora no cambia la respuesta al usuario', async () => {
    bitacora.registrar.mockRejectedValueOnce(new Error('BD caída'));
    const r = await lastValueFrom(interceptor.intercept(ctx('pagar'), responde({ idPedido: 'p-1' })));
    expect(r).toEqual({ idPedido: 'p-1' });
  });

  it('AUD-06 · resumir: vacío → null y cuerpos grandes se recortan', () => {
    expect(resumir(undefined)).toBeNull();
    expect(resumir({})).toBeNull();
    const grande = resumir({ texto: 'x'.repeat(5000) });
    expect(grande).toMatchObject({ recortado: true });
    expect((grande?.contenido as string).length).toBe(2000);
  });
});
