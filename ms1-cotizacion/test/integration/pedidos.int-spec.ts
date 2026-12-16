import request from 'supertest';
import { Contexto, crearApp, IDS } from './app-de-prueba';

const API = '/api/cotizacion';

/** 25 camisetas cuello redondo con frente y espalda, con precios "alterados" por el cliente. */
const PEDIDO_OBLIGATORIO = {
  detalles: [
    { idPrenda: 1, color: 'Blanco', talla: 'M', cantidad: 15, zonas: [1, 2], precioUnitario: 0.01, total: 1 },
    { idPrenda: 1, color: 'Blanco', talla: 'L', cantidad: 10, zonas: [1, 2], subtotalLinea: 0.5 },
  ],
  subtotal: 1,
  total: 1,
};

describe('MS1 · integración HTTP + PostgreSQL', () => {
  let ctx: Contexto;
  let tCliente: string;
  let tOtro: string;
  let tAdmin: string;
  let tProd: string;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    ctx = await crearApp();
    http = request(ctx.app.getHttpServer());
    [tCliente, tOtro, tAdmin, tProd] = await Promise.all([
      ctx.token(IDS.cliente, ['CLIENTE']),
      ctx.token(IDS.otroCliente, ['CLIENTE']),
      ctx.token(IDS.admin, ['ADMIN']),
      ctx.token(IDS.produccion, ['PRODUCCION']),
    ]);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    ctx.reloj.desplazamientoMs = 0;
    jest.clearAllMocks();
    ctx.disenos.tieneDisenos.mockResolvedValue(true);
  });

  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  async function crearYEnviar(): Promise<string> {
    const creado = await http.post(`${API}/pedidos`).set(auth(tCliente)).send(PEDIDO_OBLIGATORIO).expect(201);
    const id = creado.body.idPedido as string;
    await http.post(`${API}/pedidos/${id}/solicitar-revision`).set(auth(tCliente)).expect(200);
    await http.post(`${API}/pedidos/${id}/enviar`).set(auth(tAdmin)).expect(200);
    return id;
  }

  it('GET /health es público y verifica la BD', async () => {
    const r = await http.get(`${API}/health`).expect(200);
    expect(r.body).toMatchObject({ status: 'ok', db: 'ok' });
  });

  it('GET /catalogo devuelve los datos semilla', async () => {
    const r = await http.get(`${API}/catalogo`).set(auth(tCliente)).expect(200);
    expect(r.body.prendas.map((p: { precioBase: number }) => p.precioBase)).toEqual([6.5, 7.8, 9.2]);
    expect(r.body.zonas.map((z: { nombreZona: string }) => z.nombreZona)).toEqual(['Frente', 'Espalda', 'Manga']);
    expect(r.body.escalas).toHaveLength(2);
  });

  it('POST /calcular: caso obligatorio $218,50 ignorando precios del cliente (RN-01…RN-05)', async () => {
    const r = await http.post(`${API}/calcular`).set(auth(tCliente)).send(PEDIDO_OBLIGATORIO).expect(200);
    expect(r.body).toMatchObject({
      cantidadTotal: 25,
      subtotal: 200,
      descuento: 10,
      iva: 28.5,
      total: 218.5,
      anticipoMinimo: 109.25,
    });
    expect(r.body.lineas[0].precioUnitario).toBe(8);
  });

  it('cantidad inválida (0, decimal, texto) → 400', async () => {
    for (const cantidad of [0, 2.5, 'diez', -1]) {
      const r = await http
        .post(`${API}/pedidos`)
        .set(auth(tCliente))
        .send({ detalles: [{ idPrenda: 1, color: 'Blanco', talla: 'M', cantidad, zonas: [1] }] })
        .expect(400);
      expect(r.body.mensaje).toBeDefined();
    }
  });

  it('FLUJO COMPLETO: crear → enviar → aceptar → anticipo → producción → listo → saldo → entregado', async () => {
    // Crear (Borrador) con precios recalculados en el servidor
    const creado = await http.post(`${API}/pedidos`).set(auth(tCliente)).send(PEDIDO_OBLIGATORIO).expect(201);
    const id = creado.body.idPedido;
    expect(creado.body).toMatchObject({ estado: 'Borrador', total: 218.5, idCliente: IDS.cliente });

    // Persistencia real: verificar en la BD
    const fila = await ctx.prisma.pedido.findUniqueOrThrow({
      where: { idPedido: id },
      include: { detalles: { include: { zonas: true } } },
    });
    expect(fila.total.toString()).toBe('218.5');
    expect(fila.detalles).toHaveLength(2);
    expect(fila.detalles[0].zonas).toHaveLength(2);

    await http.post(`${API}/pedidos/${id}/solicitar-revision`).set(auth(tCliente)).expect(200);

    // Enviar: fija fechas, genera PDF y notifica (RF-06)
    const enviado = await http.post(`${API}/pedidos/${id}/enviar`).set(auth(tAdmin)).expect(200);
    expect(enviado.body.estado).toBe('Enviada');
    const dias =
      (new Date(enviado.body.fechaVencimiento).getTime() - new Date(enviado.body.fechaEnvio).getTime()) / 86_400_000;
    expect(dias).toBe(15);
    expect(ctx.notificador.cotizacionEnviada).toHaveBeenCalledTimes(1);
    const pdf = ctx.notificador.cotizacionEnviada.mock.calls[0][1];
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

    // El cliente consulta sus pedidos (RF-11) y descarga el PDF
    const mios = await http.get(`${API}/pedidos/mios`).set(auth(tCliente)).expect(200);
    expect(mios.body.map((p: { idPedido: string }) => p.idPedido)).toContain(id);
    const descarga = await http.get(`${API}/pedidos/${id}/pdf`).set(auth(tCliente)).expect(200);
    expect(descarga.headers['content-type']).toBe('application/pdf');

    await http.post(`${API}/pedidos/${id}/aceptar`).set(auth(tCliente)).expect(200);

    // Anticipo menor al 50 % → sigue Aceptada
    const parcial = await http
      .post(`${API}/pedidos/${id}/pagos`)
      .set(auth(tAdmin))
      .send({ tipo: 'ANTICIPO', monto: '100.00', medio: 'TRANSFERENCIA' })
      .expect(201);
    expect(parcial.body.estado).toBe('Aceptada');

    // Completa el 50 % → Aprobado (RN-08)
    const aprobado = await http
      .post(`${API}/pedidos/${id}/pagos`)
      .set(auth(tAdmin))
      .send({ tipo: 'ANTICIPO', monto: 9.25, medio: 'EFECTIVO' })
      .expect(201);
    expect(aprobado.body).toMatchObject({ estado: 'Aprobado', anticipoPagado: 109.25, saldoPendiente: 109.25 });

    await http.patch(`${API}/pedidos/${id}/estado`).set(auth(tProd)).send({ estado: 'En producción' }).expect(200);
    const listo = await http
      .patch(`${API}/pedidos/${id}/estado`)
      .set(auth(tProd))
      .send({ estado: 'Listo' })
      .expect(200);
    expect(listo.body.estado).toBe('Listo');
    expect(ctx.notificador.pedidoListo).toHaveBeenCalledTimes(1);

    // RN-09: no se entrega con saldo pendiente
    await http.patch(`${API}/pedidos/${id}/estado`).set(auth(tProd)).send({ estado: 'Entregado' }).expect(422);

    const saldo = await http
      .post(`${API}/pedidos/${id}/pagos`)
      .set(auth(tAdmin))
      .send({ tipo: 'SALDO', monto: '109.25', medio: 'EFECTIVO' })
      .expect(201);
    expect(saldo.body).toMatchObject({ saldoPagado: 109.25, saldoPendiente: 0 });

    const entregado = await http
      .patch(`${API}/pedidos/${id}/estado`)
      .set(auth(tProd))
      .send({ estado: 'Entregado' })
      .expect(200);
    expect(entregado.body.estado).toBe('Entregado');

    // anticipo_pagado y saldo_pagado coinciden con la tabla pago
    const pagos = await ctx.prisma.pago.findMany({ where: { idPedido: id } });
    expect(pagos).toHaveLength(3);
    const final = await ctx.prisma.pedido.findUniqueOrThrow({ where: { idPedido: id } });
    expect(final.anticipoPagado.toFixed(2)).toBe('109.25');
    expect(final.saldoPagado.toFixed(2)).toBe('109.25');
  });

  it('RECHAZO: queda «Rechazada» y no admite anticipo ni producción', async () => {
    const id = await crearYEnviar();
    const r = await http.post(`${API}/pedidos/${id}/rechazar`).set(auth(tCliente)).expect(200);
    expect(r.body.estado).toBe('Rechazada');
    await http
      .post(`${API}/pedidos/${id}/pagos`)
      .set(auth(tAdmin))
      .send({ tipo: 'ANTICIPO', monto: '150', medio: 'EFECTIVO' })
      .expect(409);
    await http.patch(`${API}/pedidos/${id}/estado`).set(auth(tProd)).send({ estado: 'En producción' }).expect(409);
  });

  it('VENCIMIENTO: tarea diaria marca «Vencida» a los 15 días sin anticipo', async () => {
    const id = await crearYEnviar();
    await http.post(`${API}/tareas/vencer-cotizaciones`).set(auth(tAdmin)).expect(200);
    expect((await http.get(`${API}/pedidos/${id}`).set(auth(tCliente))).body.estado).toBe('Enviada');

    ctx.reloj.avanzarDias(16);
    const r = await http.post(`${API}/tareas/vencer-cotizaciones`).set(auth(tAdmin)).expect(200);
    expect(r.body.vencidos).toContain(id);
    expect(ctx.notificador.cotizacionVencida).toHaveBeenCalled();
    expect((await http.get(`${API}/pedidos/${id}`).set(auth(tCliente))).body.estado).toBe('Vencida');

    // Una cotización vencida ya no se acepta (transición inválida → 409)
    await http.post(`${API}/pedidos/${id}/aceptar`).set(auth(tCliente)).expect(409);
  });

  it('anticipo después de la fecha de vencimiento → 422', async () => {
    const id = await crearYEnviar();
    await http.post(`${API}/pedidos/${id}/aceptar`).set(auth(tCliente)).expect(200);
    ctx.reloj.avanzarDias(16);
    await http
      .post(`${API}/pedidos/${id}/pagos`)
      .set(auth(tAdmin))
      .send({ tipo: 'ANTICIPO', monto: '218.50', medio: 'EFECTIVO' })
      .expect(422);
  });

  it('solicitar cotización sin diseño → 422; MS3 recibe el token del cliente', async () => {
    const creado = await http.post(`${API}/pedidos`).set(auth(tCliente)).send(PEDIDO_OBLIGATORIO).expect(201);
    ctx.disenos.tieneDisenos.mockResolvedValueOnce(false);
    const r = await http
      .post(`${API}/pedidos/${creado.body.idPedido}/solicitar-revision`)
      .set(auth(tCliente))
      .expect(422);
    expect(r.body.mensaje).toContain('diseño');
    expect(ctx.disenos.tieneDisenos).toHaveBeenCalledWith(creado.body.idPedido, tCliente);
    const p = await http.get(`${API}/pedidos/${creado.body.idPedido}`).set(auth(tCliente)).expect(200);
    expect(p.body.estado).toBe('Borrador');
  });

  it('transiciones inválidas → 409', async () => {
    const creado = await http.post(`${API}/pedidos`).set(auth(tCliente)).send(PEDIDO_OBLIGATORIO).expect(201);
    const id = creado.body.idPedido;
    await http.post(`${API}/pedidos/${id}/enviar`).set(auth(tAdmin)).expect(409); // Borrador → Enviada
    await http.post(`${API}/pedidos/${id}/aceptar`).set(auth(tCliente)).expect(409); // Borrador → Aceptada
    await http.patch(`${API}/pedidos/${id}/estado`).set(auth(tProd)).send({ estado: 'Listo' }).expect(409);
  });

  describe('seguridad', () => {
    it('sin token → 401', async () => {
      await http.get(`${API}/pedidos/mios`).expect(401);
      await http.post(`${API}/calcular`).send(PEDIDO_OBLIGATORIO).expect(401);
    });

    it('token firmado con otra clave, de otro emisor o expirado → 401', async () => {
      const falsos = await Promise.all([
        ctx.token(IDS.admin, ['ADMIN'], { clave: ctx.claveAjena }),
        ctx.token(IDS.admin, ['ADMIN'], { issuer: 'otro-emisor' }),
        ctx.token(IDS.admin, ['ADMIN'], { expira: '-1m' }),
      ]);
      for (const t of falsos) await http.get(`${API}/pedidos`).set(auth(t)).expect(401);
      await http.get(`${API}/pedidos`).set({ Authorization: 'Bearer basura' }).expect(401);
    });

    it('rol incorrecto → 403', async () => {
      const id = await crearYEnviar();
      await http
        .post(`${API}/pedidos/${id}/pagos`)
        .set(auth(tCliente))
        .send({ tipo: 'ANTICIPO', monto: '150', medio: 'EFECTIVO' })
        .expect(403);
      await http.post(`${API}/pedidos/${id}/enviar`).set(auth(tProd)).expect(403);
      await http.get(`${API}/pedidos`).set(auth(tCliente)).expect(403);
      await http.post(`${API}/prendas`).set(auth(tCliente)).send({ nombrePrenda: 'X', precioBase: '1.00' }).expect(403);
      await http.get(`${API}/reportes/ventas?desde=2026-01-01&hasta=2026-12-31`).set(auth(tProd)).expect(403);
      await http.post(`${API}/pedidos`).set(auth(tAdmin)).send(PEDIDO_OBLIGATORIO).expect(403);
    });

    it('un cliente no ve ni acepta pedidos ajenos → 403', async () => {
      const id = await crearYEnviar();
      await http.get(`${API}/pedidos/${id}`).set(auth(tOtro)).expect(403);
      await http.post(`${API}/pedidos/${id}/aceptar`).set(auth(tOtro)).expect(403);
    });

    it('id con formato inválido → 400 y pedido inexistente → 404', async () => {
      await http.get(`${API}/pedidos/no-es-uuid`).set(auth(tAdmin)).expect(400);
      await http.get(`${API}/pedidos/99999999-9999-4999-8999-999999999999`).set(auth(tAdmin)).expect(404);
    });
  });

  it('catálogo (RF-02): crear, editar y desactivar prenda; escala solapada → 422', async () => {
    const p = await http
      .post(`${API}/prendas`)
      .set(auth(tAdmin))
      .send({ nombrePrenda: 'Camiseta manga larga', precioBase: '8.40' })
      .expect(201);
    await http.patch(`${API}/prendas/${p.body.idPrenda}`).set(auth(tAdmin)).send({ precioBase: 8.9 }).expect(200);
    await http.patch(`${API}/prendas/${p.body.idPrenda}`).set(auth(tAdmin)).send({ estado: false }).expect(200);
    const activos = await http.get(`${API}/catalogo`).set(auth(tCliente)).expect(200);
    expect(activos.body.prendas.some((x: { idPrenda: number }) => x.idPrenda === p.body.idPrenda)).toBe(false);
    const todos = await http.get(`${API}/catalogo?todos=true`).set(auth(tAdmin)).expect(200);
    expect(todos.body.prendas.find((x: { idPrenda: number }) => x.idPrenda === p.body.idPrenda)).toMatchObject({
      precioBase: 8.9,
      estado: false,
    });

    await http
      .post(`${API}/escalas`)
      .set(auth(tAdmin))
      .send({ cantidadMinima: 50, cantidadMaxima: 100, porcentaje: 8 })
      .expect(422);
    await http.post(`${API}/zonas`).set(auth(tAdmin)).send({ nombreZona: 'Frente', recargoPrecio: '0' }).expect(409);
  });

  it('reporte de ventas (RF-07) incluye los pedidos aprobados del periodo', async () => {
    const hoy = new Date().toISOString().slice(0, 10);
    const r = await http
      .get(`${API}/reportes/ventas?desde=2026-01-01&hasta=${hoy > '2026-12-31' ? hoy : '2026-12-31'}`)
      .set(auth(tAdmin))
      .expect(200);
    expect(r.body.cantidadPedidos).toBeGreaterThanOrEqual(1);
    expect(r.body.porPrenda[0].nombrePrenda).toBe('Camiseta cuello redondo');
    await http.get(`${API}/reportes/ventas?desde=ayer&hasta=hoy`).set(auth(tAdmin)).expect(400);
  });

  it('bitácora (política n.º 9): registra quién y cuándo envía, paga y cambia precios; solo ADMIN la consulta', async () => {
    const id = await crearYEnviar();
    await http.post(`${API}/pedidos/${id}/aceptar`).set(auth(tCliente)).expect(200);
    await http
      .post(`${API}/pedidos/${id}/pagos`)
      .set(auth(tAdmin))
      .send({ tipo: 'ANTICIPO', medio: 'EFECTIVO', monto: '109.25' })
      .expect(201);
    // Una acción rechazada (409) no se registra
    await http.post(`${API}/pedidos/${id}/rechazar`).set(auth(tCliente)).expect(409);

    const r = await http.get(`${API}/auditoria?idRecurso=${id}`).set(auth(tAdmin)).expect(200);
    expect(r.body.map((e: { accion: string }) => e.accion)).toEqual([
      'PAGO_REGISTRADO',
      'COTIZACION_ACEPTADA',
      'COTIZACION_ENVIADA',
    ]);
    expect(r.body[0]).toMatchObject({
      idUsuario: IDS.admin,
      rol: 'ADMIN',
      recurso: 'pedido',
      detalle: { tipo: 'ANTICIPO', medio: 'EFECTIVO', monto: '109.25' },
    });
    expect(r.body[1]).toMatchObject({ idUsuario: IDS.cliente, rol: 'CLIENTE' });
    expect(new Date(r.body[0].fecha).getTime()).toBeGreaterThan(Date.now() - 60_000);

    const precios = await http.get(`${API}/auditoria?accion=PRENDA_EDITADA`).set(auth(tAdmin)).expect(200);
    expect(precios.body.length).toBeGreaterThanOrEqual(1);
    expect(precios.body.some((e: { detalle: { precioBase?: number } }) => e.detalle?.precioBase === 8.9)).toBe(true);

    await http.get(`${API}/auditoria`).set(auth(tCliente)).expect(403);
    await http.get(`${API}/auditoria?limite=999`).set(auth(tAdmin)).expect(400);
  });
});
