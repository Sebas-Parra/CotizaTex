import { PedidoRepositorio } from '../../../src/application/ports';
import { ConsultarPedidos } from '../../../src/application/use-cases/consultar-pedidos.use-case';
import {
  ActualizarPedido,
  CalcularCotizacion,
  CrearPedido,
} from '../../../src/application/use-cases/cotizar.use-cases';
import {
  CambiarEstadoProduccion,
  ConfirmarCotizacion,
  ConsultarPagoQr,
  EnviarCotizacion,
  ObtenerPdfCotizacion,
  RechazarPago,
  RegistrarPago,
  RegistrarTransferenciaQr,
  ResponderCotizacion,
  SolicitarRevision,
  VerificarPago,
} from '../../../src/application/use-cases/flujo-pedido.use-cases';
import { GestionarConfiguracionPago } from '../../../src/application/use-cases/gestionar-configuracion-pago.use-case';
import { GenerarReporteVentas } from '../../../src/application/use-cases/reporte-ventas.use-case';
import { VencerCotizaciones } from '../../../src/application/use-cases/vencer-cotizaciones.use-case';
import { dinero } from '../../../src/domain/dinero';
import {
  AccesoDenegadoError,
  ConflictoEstadoError,
  NoEncontradoError,
  ReglaNegocioError,
  ServicioNoDisponibleError,
  ValidacionError,
} from '../../../src/domain/errores';
import { EstadoPedido as E } from '../../../src/domain/estado-pedido';
import {
  ADMIN,
  CatalogoRepositorioEnMemoria,
  CLIENTE,
  ConfiguracionPagoRepositorioEnMemoria,
  notificadorSimulado,
  OTRO_CLIENTE,
  PedidoRepositorioEnMemoria,
  pdfSimulado,
  PRODUCCION,
  RelojFijo,
} from '../../helpers/dobles';
import { diasDespues, FECHA_BASE, lineasCasoObligatorio } from '../../helpers/fabricas';

function montar() {
  const pedidos = new PedidoRepositorioEnMemoria();
  const catalogo = new CatalogoRepositorioEnMemoria();
  const configPago = new ConfiguracionPagoRepositorioEnMemoria();
  const reloj = new RelojFijo(FECHA_BASE);
  const notificador = notificadorSimulado();
  const pdf = pdfSimulado();
  const disenos = { tieneDisenos: jest.fn().mockResolvedValue(true) };
  const calcular = new CalcularCotizacion(catalogo);
  return {
    pedidos,
    catalogo,
    reloj,
    notificador,
    pdf,
    calcular,
    crear: new CrearPedido(calcular, pedidos, reloj),
    actualizar: new ActualizarPedido(calcular, pedidos),
    consultar: new ConsultarPedidos(pedidos),
    disenos,
    revision: new SolicitarRevision(pedidos, disenos),
    confirmar: new ConfirmarCotizacion(pedidos, disenos, pdf, notificador, reloj),
    enviar: new EnviarCotizacion(pedidos, pdf, notificador, reloj),
    responder: new ResponderCotizacion(pedidos, reloj),
    pagar: new RegistrarPago(pedidos, reloj),
    verificarPago: new VerificarPago(pedidos, reloj),
    rechazarPago: new RechazarPago(pedidos),
    transferenciaQr: new RegistrarTransferenciaQr(pedidos, reloj),
    consultaQr: new ConsultarPagoQr(pedidos, configPago, reloj),
    gestionarCuenta: new GestionarConfiguracionPago(configPago),
    produccion: new CambiarEstadoProduccion(pedidos, notificador),
    vencer: new VencerCotizaciones(pedidos, notificador, reloj),
    reporte: new GenerarReporteVentas(pedidos),
    obtenerPdf: new ObtenerPdfCotizacion(pedidos, pdf),
  };
}

type Sistema = ReturnType<typeof montar>;

async function pedidoEnviado(s: Sistema): Promise<string> {
  const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
  const id = p.idPedido as string;
  await s.revision.ejecutar(CLIENTE, id);
  await s.enviar.ejecutar(id);
  return id;
}

describe('Casos de uso de cotización (application)', () => {
  it('CalcularCotizacion usa solo el catálogo activo y devuelve $218,50', async () => {
    const s = montar();
    const r = await s.calcular.ejecutar(lineasCasoObligatorio());
    expect(r.total.toFixed(2)).toBe('218.50');
    await s.catalogo.actualizarPrenda(1, { estado: false });
    await expect(s.calcular.ejecutar(lineasCasoObligatorio())).rejects.toThrow(ReglaNegocioError);
  });

  it('CrearPedido guarda en Borrador con precios del servidor aunque el cliente los altere', async () => {
    const s = montar();
    const alteradas = lineasCasoObligatorio().map((l) => ({ ...l, precioUnitario: 1, total: 1 }));
    const p = await s.crear.ejecutar(CLIENTE, alteradas);
    expect(p.idPedido).toBeDefined();
    expect(p.estado).toBe(E.BORRADOR);
    expect(p.idCliente).toBe(CLIENTE.id);
    expect(p.total.toFixed(2)).toBe('218.50');
    expect(p.fechaCreacion).toEqual(FECHA_BASE);
  });

  it('CrearPedido con cantidad inválida lanza ValidacionError y no guarda nada', async () => {
    const s = montar();
    await expect(
      s.crear.ejecutar(CLIENTE, [{ idPrenda: 1, color: 'Blanco', talla: 'M', cantidad: 0, zonas: [1] }]),
    ).rejects.toThrow(ValidacionError);
    expect(s.pedidos.datos.size).toBe(0);
  });

  it('ActualizarPedido recalcula, solo el dueño y solo en Borrador', async () => {
    const s = montar();
    const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    const id = p.idPedido as string;
    const nuevas = [{ idPrenda: 2, color: 'Negro', talla: 'S', cantidad: 2, zonas: [1] }];
    await expect(s.actualizar.ejecutar(OTRO_CLIENTE, id, nuevas)).rejects.toThrow(AccesoDenegadoError);
    const act = await s.actualizar.ejecutar(CLIENTE, id, nuevas);
    expect(act.subtotal.toFixed(2)).toBe('15.60');
    await s.revision.ejecutar(CLIENTE, id);
    await expect(s.actualizar.ejecutar(CLIENTE, id, nuevas)).rejects.toThrow(ConflictoEstadoError);
  });

  it('ConsultarPedidos: el cliente ve sus borradores; el personal ve pedidos enviados a revisión o posteriores', async () => {
    const s = montar();
    const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    await s.crear.ejecutar(OTRO_CLIENTE, lineasCasoObligatorio());
    const id = p.idPedido as string;

    expect(await s.consultar.listarMios(CLIENTE)).toHaveLength(1);
    expect((await s.consultar.obtener(CLIENTE, id)).idPedido).toBe(id);
    await expect(s.consultar.obtener(ADMIN, id)).rejects.toThrow(AccesoDenegadoError);
    await expect(s.consultar.obtener(PRODUCCION, id)).rejects.toThrow(AccesoDenegadoError);
    await expect(s.consultar.obtener(OTRO_CLIENTE, id)).rejects.toThrow(AccesoDenegadoError);
    await expect(s.consultar.obtener(CLIENTE, 'no-existe')).rejects.toThrow(NoEncontradoError);
    expect(() => s.consultar.listar([E.BORRADOR])).toThrow(ValidacionError);
    expect(await s.consultar.listar()).toHaveLength(0);

    await s.revision.ejecutar(CLIENTE, id);
    expect((await s.consultar.obtener(ADMIN, id)).idPedido).toBe(id);
    expect((await s.consultar.obtener(PRODUCCION, id)).idPedido).toBe(id);
    expect(await s.consultar.listar()).toHaveLength(1);
    expect(() => s.consultar.listar(['Pagado'])).toThrow(ValidacionError);
  });

  it('EnviarCotizacion genera el PDF y notifica al cliente (RF-06, RF-10)', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    const p = await s.consultar.obtener(ADMIN, id);
    expect(p.estado).toBe(E.ENVIADA);
    expect(p.fechaVencimiento).toEqual(diasDespues(FECHA_BASE, 15));
    expect(s.pdf.cotizacion).toHaveBeenCalledTimes(1);
    expect(s.notificador.cotizacionEnviada).toHaveBeenCalledWith(expect.anything(), expect.any(Buffer));
  });

  it('EnviarCotizacion de un borrador es transición inválida y no notifica', async () => {
    const s = montar();
    const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    await expect(s.enviar.ejecutar(p.idPedido as string)).rejects.toThrow(ConflictoEstadoError);
    expect(s.notificador.cotizacionEnviada).not.toHaveBeenCalled();
  });

  it('flujo completo: aceptar → anticipo → producción → listo → saldo → entregado', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    await expect(s.responder.aceptar(OTRO_CLIENTE, id)).rejects.toThrow(AccesoDenegadoError);
    expect((await s.responder.aceptar(CLIENTE, id)).estado).toBe(E.ACEPTADA);

    s.reloj.actual = diasDespues(FECHA_BASE, 2);
    const aprobado = await s.pagar.ejecutar(id, { tipo: 'ANTICIPO', monto: dinero('109.25'), medio: 'TRANSFERENCIA' });
    expect(aprobado.estado).toBe(E.APROBADO);

    await s.produccion.ejecutar(id, E.EN_PRODUCCION);
    const listo = await s.produccion.ejecutar(id, E.LISTO);
    expect(s.notificador.pedidoListo).toHaveBeenCalledWith(listo);

    await expect(s.produccion.ejecutar(id, E.ENTREGADO)).rejects.toThrow(ReglaNegocioError);
    await s.pagar.ejecutar(id, { tipo: 'SALDO', monto: dinero('109.25'), medio: 'EFECTIVO' });
    const entregado = await s.produccion.ejecutar(id, E.ENTREGADO);
    expect(entregado.estado).toBe(E.ENTREGADO);
    expect(entregado.saldoPendiente.toFixed(2)).toBe('0.00');
    expect(entregado.pagos).toHaveLength(2);
  });

  it('anticipo menor al 50 % no aprueba', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    await s.responder.aceptar(CLIENTE, id);
    const p = await s.pagar.ejecutar(id, { tipo: 'ANTICIPO', monto: dinero('100'), medio: 'EFECTIVO' });
    expect(p.estado).toBe(E.ACEPTADA);
    await expect(s.produccion.ejecutar(id, E.EN_PRODUCCION)).rejects.toThrow(ConflictoEstadoError);
  });

  it('rechazo: solo el dueño, queda «Rechazada» y no acepta pagos', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    await expect(s.responder.rechazar(OTRO_CLIENTE, id)).rejects.toThrow(AccesoDenegadoError);
    expect((await s.responder.rechazar(CLIENTE, id)).estado).toBe(E.RECHAZADA);
    await expect(s.pagar.ejecutar(id, { tipo: 'ANTICIPO', monto: dinero('150'), medio: 'EFECTIVO' })).rejects.toThrow(
      ConflictoEstadoError,
    );
  });

  it('solicitar revisión: solo el dueño', async () => {
    const s = montar();
    const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    await expect(s.revision.ejecutar(OTRO_CLIENTE, p.idPedido as string)).rejects.toThrow(AccesoDenegadoError);
    await expect(s.revision.ejecutar(CLIENTE, 'x')).rejects.toThrow(NoEncontradoError);
  });

  it('solicitar revisión exige al menos un diseño validado en MS3 y reenvía el token del usuario', async () => {
    const s = montar();
    const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    const id = p.idPedido as string;
    s.disenos.tieneDisenos.mockResolvedValueOnce(false);
    await expect(s.revision.ejecutar({ ...CLIENTE, token: 'jwt-cliente' }, id)).rejects.toThrow(ReglaNegocioError);
    expect(s.disenos.tieneDisenos).toHaveBeenCalledWith(id, 'jwt-cliente');
    expect((await s.pedidos.obtenerPorId(id))?.estado).toBe(E.BORRADOR);
    expect((await s.revision.ejecutar(CLIENTE, id)).estado).toBe(E.POR_REVISAR);
  });

  it('si MS3 no responde, la revisión falla con 503 y el pedido sigue en Borrador', async () => {
    const s = montar();
    const p = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    s.disenos.tieneDisenos.mockRejectedValueOnce(new ServicioNoDisponibleError('MS3 caído'));
    await expect(s.revision.ejecutar(CLIENTE, p.idPedido as string)).rejects.toThrow(ServicioNoDisponibleError);
    expect((await s.pedidos.obtenerPorId(p.idPedido as string))?.estado).toBe(E.BORRADOR);
  });

  it('no consulta a MS3 si la transición es inválida', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    s.disenos.tieneDisenos.mockClear();
    await expect(s.revision.ejecutar(CLIENTE, id)).rejects.toThrow(ConflictoEstadoError);
    expect(s.disenos.tieneDisenos).not.toHaveBeenCalled();
  });

  it('VencerCotizaciones marca «Vencida» y notifica solo las expiradas (RF-14)', async () => {
    const s = montar();
    const vieja = await pedidoEnviado(s);
    const aceptadaSinAnticipo = await pedidoEnviado(s);
    await s.responder.aceptar(CLIENTE, aceptadaSinAnticipo);
    const aprobada = await pedidoEnviado(s);
    await s.responder.aceptar(CLIENTE, aprobada);
    await s.pagar.ejecutar(aprobada, { tipo: 'ANTICIPO', monto: dinero('109.25'), medio: 'EFECTIVO' });

    s.reloj.actual = diasDespues(FECHA_BASE, 10);
    expect((await s.vencer.ejecutar()).vencidos).toEqual([]);

    s.reloj.actual = diasDespues(FECHA_BASE, 16);
    const r = await s.vencer.ejecutar();
    expect(r.revisados).toBe(2);
    expect(r.vencidos.sort()).toEqual([vieja, aceptadaSinAnticipo].sort());
    expect((await s.consultar.obtener(ADMIN, vieja)).estado).toBe(E.VENCIDA);
    expect((await s.consultar.obtener(ADMIN, aprobada)).estado).toBe(E.APROBADO);
    expect(s.notificador.cotizacionVencida).toHaveBeenCalledTimes(2);
  });

  it('aceptar después del vencimiento lanza conflicto', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    s.reloj.actual = diasDespues(FECHA_BASE, 20);
    await expect(s.responder.aceptar(CLIENTE, id)).rejects.toThrow(ConflictoEstadoError);
  });

  it('GenerarReporteVentas valida fechas y agrega ventas', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    await s.responder.aceptar(CLIENTE, id);
    await s.pagar.ejecutar(id, { tipo: 'ANTICIPO', monto: dinero('150'), medio: 'EFECTIVO' });
    const r = await s.reporte.ejecutar(diasDespues(FECHA_BASE, -1), diasDespues(FECHA_BASE, 1));
    expect(r.cantidadPedidos).toBe(1);
    expect(r.totalCobrado.toFixed(2)).toBe('150.00');
    await expect(s.reporte.ejecutar(new Date('x'), FECHA_BASE)).rejects.toThrow(ValidacionError);
    await expect(s.reporte.ejecutar(FECHA_BASE, diasDespues(FECHA_BASE, -1))).rejects.toThrow(ValidacionError);
    await expect(s.reporte.ejecutar('2026-02-31', '2026-03-01')).rejects.toThrow(ValidacionError);
    const rIso = await s.reporte.ejecutar('2026-12-01', '2026-12-02');
    expect(rIso.cantidadPedidos).toBe(1);
  });

  it('ObtenerPdfCotizacion respeta el acceso', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    expect(await s.obtenerPdf.ejecutar(CLIENTE, id)).toBeInstanceOf(Buffer);
    await expect(s.obtenerPdf.ejecutar(OTRO_CLIENTE, id)).rejects.toThrow(AccesoDenegadoError);
  });

  it('usa el repositorio a través del puerto (mock de jest)', async () => {
    const repo: jest.Mocked<PedidoRepositorio> = {
      crear: jest.fn(),
      guardar: jest.fn(),
      obtenerPorId: jest.fn().mockResolvedValue(null),
      listar: jest.fn(),
    };
    await expect(new SolicitarRevision(repo, { tieneDisenos: jest.fn() }).ejecutar(CLIENTE, 'x')).rejects.toThrow(
      NoEncontradoError,
    );
    expect(repo.obtenerPorId).toHaveBeenCalledWith('x');
    expect(repo.guardar).not.toHaveBeenCalled();
  });

  it('Flujo QR Deuna: transferencia pendiente bloquea duplicados, Admin verifica y aprueba, y permite configurar cuenta', async () => {
    const s = montar();
    const id = await pedidoEnviado(s);
    await s.responder.aceptar(CLIENTE, id);

    await s.gestionarCuenta.actualizar({
      banco: 'Deuna · Banco Pichincha',
      titular: 'Taller CotizaTex',
      numeroCuenta: '0987654321',
      tipoCuenta: 'Cuenta Deuna',
      urlBaseQr: 'http://192.168.1.20:3002/',
    });

    const previa = await s.consultaQr.ejecutar(id);
    expect(previa.puedePagar).toBe(true);
    expect(previa.montoSugerido).toBe(109.25);
    expect(previa.cuenta.urlBaseQr).toBe('http://192.168.1.20:3002');

    const tx = await s.transferenciaQr.ejecutar(id, dinero('109.25'));
    expect(tx.pago.estado).toBe('PENDIENTE');
    expect(tx.pedido.estado).toBe(E.ACEPTADA);

    const trasTransferencia = await s.consultaQr.ejecutar(id);
    expect(trasTransferencia.puedePagar).toBe(false);
    expect(trasTransferencia.montoEnVerificacion).toBe(109.25);

    const verificado = await s.verificarPago.ejecutar(id, tx.pago.idPago as string);
    expect(verificado.estado).toBe(E.APROBADO);
    expect(verificado.anticipoPagado.toFixed(2)).toBe('109.25');

    const enAprobado = await s.consultaQr.ejecutar(id);
    expect(enAprobado.puedePagar).toBe(false);
    await expect(s.transferenciaQr.ejecutar(id, dinero('10'))).rejects.toThrow(ConflictoEstadoError);
    await expect(s.pagar.ejecutar(id, { tipo: 'SALDO', monto: dinero('109.25'), medio: 'EFECTIVO' })).rejects.toThrow(
      ConflictoEstadoError,
    );

    await s.produccion.ejecutar(id, E.EN_PRODUCCION);
    const enProd = await s.consultaQr.ejecutar(id);
    expect(enProd.puedePagar).toBe(false);
    await expect(s.transferenciaQr.ejecutar(id, dinero('10'))).rejects.toThrow(ConflictoEstadoError);
    await expect(s.pagar.ejecutar(id, { tipo: 'SALDO', monto: dinero('109.25'), medio: 'EFECTIVO' })).rejects.toThrow(
      ConflictoEstadoError,
    );

    await s.produccion.ejecutar(id, E.LISTO);
    const enListo = await s.consultaQr.ejecutar(id);
    expect(enListo.puedePagar).toBe(true);
    expect(enListo.tipoPagoPermitido).toBe('SALDO');
    expect(enListo.montoMaximoPermitido).toBe(109.25);

    const conSaldoPagado = await s.pagar.ejecutar(id, { tipo: 'SALDO', monto: dinero('109.25'), medio: 'EFECTIVO' });
    expect(conSaldoPagado.saldoPendiente.toFixed(2)).toBe('0.00');
    const yaPagado = await s.consultaQr.ejecutar(id);
    expect(yaPagado.puedePagar).toBe(false);
    expect(yaPagado.motivoBloqueo).toContain('deshabilitado');

    await s.produccion.ejecutar(id, E.ENTREGADO);
    const entregado = await s.consultaQr.ejecutar(id);
    expect(entregado.puedePagar).toBe(false);
    expect(entregado.motivoBloqueo).toContain('deshabilitado');
  });

  it('ConfirmarCotizacion, RechazarPago y GestionarConfiguracionPago validan reglas y estados', async () => {
    const s = montar();
    const borrador = await s.crear.ejecutar(CLIENTE, lineasCasoObligatorio());
    const idB = borrador.idPedido as string;

    const qrBorrador = await s.consultaQr.ejecutar(idB);
    expect(qrBorrador.puedePagar).toBe(false);
    await expect(s.transferenciaQr.ejecutar(idB, dinero('10'), 'REF-MANUAL')).rejects.toThrow(ConflictoEstadoError);

    s.disenos.tieneDisenos.mockResolvedValueOnce(false);
    await expect(s.confirmar.ejecutar(CLIENTE, idB)).rejects.toThrow(ReglaNegocioError);

    const confirmada = await s.confirmar.ejecutar(CLIENTE, idB);
    expect(confirmada.estado).toBe(E.ACEPTADA);
    expect(s.notificador.cotizacionEnviada).toHaveBeenCalledTimes(1);

    const tx = await s.transferenciaQr.ejecutar(idB, dinero('50'), 'DEUNA-MANUAL');
    expect(tx.pago.referencia).toBe('DEUNA-MANUAL');
    const trasRechazo = await s.rechazarPago.ejecutar(idB, tx.pago.idPago as string);
    expect(trasRechazo.pagos[0].estado).toBe('RECHAZADO');

    const cuentaActual = await s.gestionarCuenta.obtener();
    expect(cuentaActual.banco).toContain('Deuna');
    const sinUrl = await s.gestionarCuenta.actualizar({
      banco: 'Banco Guayaquil',
      titular: 'CotizaTex',
      numeroCuenta: '123456',
      tipoCuenta: 'Corriente',
      urlBaseQr: '   ',
    });
    expect(sinUrl.urlBaseQr).toBeNull();
    await expect(
      s.gestionarCuenta.actualizar({
        banco: ' ',
        titular: 'CotizaTex',
        numeroCuenta: '123',
        tipoCuenta: 'Ahorros',
      }),
    ).rejects.toThrow(ValidacionError);
    await expect(
      s.gestionarCuenta.actualizar({
        banco: 'Banco',
        titular: 'x'.repeat(121),
        numeroCuenta: '123',
        tipoCuenta: 'Ahorros',
      }),
    ).rejects.toThrow(ValidacionError);
    await expect(
      s.gestionarCuenta.actualizar({
        banco: 'Banco',
        titular: 'CotizaTex',
        numeroCuenta: '123',
        tipoCuenta: 'Ahorros',
        urlBaseQr: 'ftp://invalida',
      }),
    ).rejects.toThrow(ValidacionError);
  });
});
