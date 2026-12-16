import { Transporter } from 'nodemailer';
import { Bitacora } from '../../../src/application/ports';
import { config } from '../../../src/infrastructure/config';
import { CorreoNotificador } from '../../../src/infrastructure/correo/correo.notificador';
import { DirectorioUsuariosClient } from '../../../src/infrastructure/http/directorio-usuarios.client';
import { dinero } from '../../../src/domain/dinero';
import { Pedido } from '../../../src/domain/pedido';

/** Servicio de notificaciones (diagrama de componentes): reintenta 3 veces y registra los fallos. */
describe('CorreoNotificador', () => {
  const pedido = {
    idPedido: 'aaaaaaaa-0000-4000-8000-000000000000',
    idCliente: 'cliente-1',
    total: dinero('218.50'),
    anticipoMinimo: dinero('109.25'),
    saldoPendiente: dinero('0'),
    fechaVencimiento: new Date('2026-12-31T12:00:00Z'),
  } as unknown as Pedido;
  const contacto = { correo: 'ana@correo.com', nombres: 'Ana', apellidos: 'Pérez' };

  let directorio: jest.Mocked<Pick<DirectorioUsuariosClient, 'contacto'>>;
  let bitacora: jest.Mocked<Bitacora>;
  let sendMail: jest.Mock;
  let notificador: CorreoNotificador;

  beforeAll(() => {
    config.correoEsperaMs = 0;
  });

  beforeEach(() => {
    directorio = { contacto: jest.fn().mockResolvedValue(contacto) };
    bitacora = { registrar: jest.fn().mockResolvedValue(undefined), listar: jest.fn() };
    sendMail = jest.fn().mockResolvedValue({});
    notificador = new CorreoNotificador(directorio as unknown as DirectorioUsuariosClient, bitacora, {
      sendMail,
    } as unknown as Transporter);
  });

  it('COR-01 · envía al primer intento con el correo obtenido de MS2', async () => {
    await notificador.pedidoListo(pedido);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0][0]).toMatchObject({ to: 'ana@correo.com' });
    expect(bitacora.registrar).not.toHaveBeenCalled();
  });

  it('COR-02 · reintenta y se recupera si el SMTP falla una vez', async () => {
    sendMail.mockRejectedValueOnce(new Error('SMTP caído'));
    await notificador.pedidoListo(pedido);
    expect(sendMail).toHaveBeenCalledTimes(2);
    expect(bitacora.registrar).not.toHaveBeenCalled();
  });

  it('COR-03 · tras 3 fallos registra CORREO_FALLIDO sin datos personales y no lanza error', async () => {
    sendMail.mockRejectedValue(new Error('SMTP caído'));
    await expect(notificador.cotizacionEnviada(pedido, Buffer.from('pdf'))).resolves.toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(3);
    expect(bitacora.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ accion: 'CORREO_FALLIDO', idRecurso: pedido.idPedido, rol: 'SISTEMA' }),
    );
    expect(JSON.stringify(bitacora.registrar.mock.calls[0][0])).not.toContain('ana@correo.com');
  });

  it('COR-04 · si MS2 no devuelve el contacto también reintenta y registra el fallo', async () => {
    directorio.contacto.mockResolvedValue(null);
    await notificador.cotizacionVencida(pedido);
    expect(directorio.contacto).toHaveBeenCalledTimes(3);
    expect(sendMail).not.toHaveBeenCalled();
    expect(bitacora.registrar).toHaveBeenCalledTimes(1);
  });
});
