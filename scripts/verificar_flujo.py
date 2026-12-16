#!/usr/bin/env python3
"""
Verificación de punta a punta de CotizaTex A TRAVÉS DEL FRONTEND (gateway → Next.js → BFF → microservicios),
tal como lo usa el navegador: sesión en cookie httpOnly y llamadas a /bff/...

Uso:  python3 scripts/verificar_flujo.py [--base http://localhost:8080] [--mailpit http://localhost:8025]
Solo usa la biblioteca estándar de Python 3.10+.
"""

import argparse
import http.cookiejar
import io
import json
import random
import re
import struct
import sys
import time
import urllib.error
import urllib.request
import uuid
import zlib

CLAVE = "Cotizatex2026!"
resultados: list[tuple[bool, str]] = []


def comprobar(condicion: bool, descripcion: str) -> None:
    resultados.append((condicion, descripcion))
    print(f"  {'✓' if condicion else '✗'} {descripcion}")
    if not condicion:
        raise SystemExit(1)


class Navegador:
    """Cliente HTTP con cookies propias (equivale a un navegador con sesión)."""

    def __init__(self, base: str) -> None:
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar), SinRedireccion())

    def pedir(self, metodo: str, ruta: str, cuerpo=None, tipo: str | None = None):
        datos, cabeceras = None, {}
        if isinstance(cuerpo, (dict, list)):
            datos, cabeceras["Content-Type"] = json.dumps(cuerpo).encode(), "application/json"
        elif isinstance(cuerpo, bytes):
            datos, cabeceras["Content-Type"] = cuerpo, tipo or "application/octet-stream"
        req = urllib.request.Request(self.base + ruta, data=datos, method=metodo, headers=cabeceras)
        try:
            with self.opener.open(req, timeout=60) as r:
                return r.status, r.headers, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read()

    def json(self, metodo: str, ruta: str, cuerpo=None, tipo=None):
        status, _, datos = self.pedir(metodo, ruta, cuerpo, tipo)
        try:
            return status, json.loads(datos or b"null")
        except json.JSONDecodeError:
            return status, None

    def login(self, correo: str, clave: str = CLAVE) -> dict:
        status, r = self.json("POST", "/bff/sesion", {"correo": correo, "contrasena": clave})
        comprobar(status == 200, f"login {correo} → {r.get('inicio') if r else status}")
        return r


class SinRedireccion(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):  # noqa: ANN002, ANN003
        return None


def cedula_valida() -> str:
    base = f"17{random.randint(0, 5)}{random.randint(0, 999999):06d}"
    suma = 0
    for i, d in enumerate(base):
        p = int(d) * (2 if i % 2 == 0 else 1)
        suma += p - 9 if p >= 10 else p
    return base + str((10 - suma % 10) % 10)


def png(ancho: int, alto: int) -> bytes:
    """PNG RGB con fondo blanco y un cuadro café al centro (sin dependencias)."""
    filas = bytearray()
    for y in range(alto):
        filas.append(0)
        for x in range(ancho):
            centro = ancho // 3 <= x < 2 * ancho // 3 and alto // 3 <= y < 2 * alto // 3
            filas += bytes((157, 121, 95) if centro else (255, 255, 255))

    def bloque(tipo: bytes, datos: bytes) -> bytes:
        return struct.pack(">I", len(datos)) + tipo + datos + struct.pack(">I", zlib.crc32(tipo + datos))

    return (
        b"\x89PNG\r\n\x1a\n"
        + bloque(b"IHDR", struct.pack(">IIBBBBB", ancho, alto, 8, 2, 0, 0, 0))
        + bloque(b"IDAT", zlib.compress(bytes(filas), 6))
        + bloque(b"IEND", b"")
    )


def multipart(campos: dict[str, str], archivo: tuple[str, bytes, str]) -> tuple[bytes, str]:
    limite = uuid.uuid4().hex
    cuerpo = io.BytesIO()
    for k, v in campos.items():
        cuerpo.write(f'--{limite}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    nombre, datos, tipo = archivo
    cuerpo.write(f'--{limite}\r\nContent-Disposition: form-data; name="archivo"; filename="{nombre}"\r\nContent-Type: {tipo}\r\n\r\n'.encode())
    cuerpo.write(datos + f"\r\n--{limite}--\r\n".encode())
    return cuerpo.getvalue(), f"multipart/form-data; boundary={limite}"


def correo_de(mailpit: str, destinatario: str, asunto_contiene: str) -> dict:
    for _ in range(20):
        with urllib.request.urlopen(f"{mailpit}/api/v1/search?query=to:{destinatario}", timeout=10) as r:
            for m in json.load(r).get("messages", []):
                if asunto_contiene in m["Subject"]:
                    with urllib.request.urlopen(f"{mailpit}/api/v1/message/{m['ID']}", timeout=10) as d:
                        return json.load(d)
        time.sleep(0.5)
    raise AssertionError(f"No llegó el correo «{asunto_contiene}» a {destinatario}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://localhost:8080")
    ap.add_argument("--mailpit", default="http://localhost:8025")
    args = ap.parse_args()

    print(f"\n1) Páginas públicas y protección de rutas ({args.base})")
    anonimo = Navegador(args.base)
    for ruta in ["/", "/login", "/registro", "/verificar?token=x"]:
        status, _, _ = anonimo.pedir("GET", ruta)
        comprobar(status == 200, f"GET {ruta} → 200")
    status, cab, _ = anonimo.pedir("GET", "/cliente/pedidos")
    comprobar(status in (302, 307) and "/login" in cab.get("Location", ""), "ruta protegida sin sesión redirige a /login")
    status, _ = anonimo.json("GET", "/bff/cotizacion/pedidos/mios")
    comprobar(status == 401, "BFF sin sesión → 401")

    print("\n2) Registro, correo de verificación (Mailpit) y login de un cliente nuevo")
    sufijo = int(time.time())
    correo = f"e2e{sufijo}@correo.com"
    cliente = Navegador(args.base)
    status, r = cliente.json("POST", "/bff/auth/registro", {
        "nombres": "Prueba", "apellidos": "E2E", "cedulaIdentidad": cedula_valida(), "nombreUsuario": f"e2e{sufijo}",
        "correo": correo, "contrasena": "Segura123"})
    comprobar(status == 201, "registro de cliente → 201")
    status, r = cliente.json("POST", "/bff/sesion", {"correo": correo, "contrasena": "Segura123"})
    comprobar(status == 403, "login sin verificar → 403")
    mensaje = correo_de(args.mailpit, correo, "Verifica")
    token = re.search(r"token=([\w-]+)", mensaje["Text"]).group(1)
    comprobar("/verificar?token=" in mensaje["Text"], "correo de verificación con enlace al frontend")
    status, _ = cliente.json("GET", f"/bff/auth/verificar?token={token}")
    comprobar(status == 200, "enlace de verificación → 200")
    status, _ = cliente.json("GET", f"/bff/auth/verificar?token={token}")
    comprobar(status == 410, "el enlace es de un solo uso → 410")
    sesion = cliente.login(correo, "Segura123")
    comprobar(sesion["inicio"] == "/cliente/pedidos", "el cliente entra a «Mis pedidos»")
    status, _, html = cliente.pedir("GET", "/cliente/pedido/nuevo")
    comprobar(status == 200 and b"CotizaTex" in html, "pantalla «Arma tu pedido» → 200")
    status, cab, _ = cliente.pedir("GET", "/admin/cotizaciones")
    comprobar(status in (302, 307), "un cliente no entra a pantallas de administrador")

    print("\n3) Arma tu pedido: total en vivo calculado por el servidor")
    lineas = [
        {"idPrenda": 1, "color": "Blanco", "talla": "M", "cantidad": 15, "zonas": [1, 2], "precioUnitario": 0.01},
        {"idPrenda": 1, "color": "Blanco", "talla": "L", "cantidad": 10, "zonas": [1, 2]},
    ]
    status, c = cliente.json("POST", "/bff/cotizacion/calcular", {"detalles": lineas, "total": 1})
    comprobar(status == 200 and (c["subtotal"], c["descuento"], c["iva"], c["total"], c["anticipoMinimo"]) == (200, 10, 28.5, 218.5, 109.25),
              "25 cuello redondo frente+espalda → $200 − $10 + $28,50 = $218,50 (anticipo $109,25)")
    status, pedido = cliente.json("POST", "/bff/cotizacion/pedidos", {"detalles": lineas})
    comprobar(status == 201 and pedido["estado"] == "Borrador", "pedido creado en «Borrador»")
    idp, idd = pedido["idPedido"], pedido["detalles"][0]["idDetalle"]
    status, r = cliente.json("POST", f"/bff/cotizacion/pedidos/{idp}/solicitar-revision")
    comprobar(status == 422 and "diseño" in r.get("mensaje", ""), "solicitar cotización sin diseño → 422 (MS1 consulta a MS3)")

    print("\n4) Crea tu diseño: subir imagen, ppp, quitar fondo, IA y vista previa")
    cuerpo, tipo = multipart({"id_pedido": idp, "id_detalle": idd, "id_zona": "2", "ancho_impresion_cm": "10"}, ("baja.png", png(400, 400), "image/png"))
    status, r = cliente.json("POST", "/bff/diseno/disenos", cuerpo, tipo)
    comprobar(status == 422, "imagen de 400 px a 10 cm (102 ppp) → 422")
    cuerpo, tipo = multipart({"id_pedido": idp, "id_detalle": idd, "id_zona": "2", "ancho_impresion_cm": "10"}, ("logo.png", b"no soy imagen", "image/png"))
    status, r = cliente.json("POST", "/bff/diseno/disenos", cuerpo, tipo)
    comprobar(status == 415, "archivo .png falso (magic bytes) → 415")
    cuerpo, tipo = multipart({"id_pedido": idp, "id_detalle": idd, "id_zona": "2", "ancho_impresion_cm": "10"}, ("logo.png", png(1000, 1000), "image/png"))
    status, d = cliente.json("POST", "/bff/diseno/disenos", cuerpo, tipo)
    comprobar(status == 201 and d["calidad"] == "ADVERTENCIA", f"imagen de 1000 px a 10 cm → {d.get('resolucion_dpi')} ppp con advertencia")
    status, d = cliente.json("POST", f"/bff/diseno/disenos/{d['id_diseno']}/quitar-fondo")
    comprobar(status == 200 and d["fondo_removido"], "quitar fondo uniforme → PNG transparente")
    status, cupo = cliente.json("GET", f"/bff/diseno/ia/pedidos/{idp}/cupo")
    comprobar(status == 200 and cupo["restantes"] == 5, "contador IA: te quedan 5 de 5")
    status, g = cliente.json("POST", "/bff/diseno/ia/generaciones", {"id_pedido": idp, "prompt": "Un colibrí geométrico café"})
    comprobar(status == 201 and g["estado_api"] == "COMPLETADA", "generación con IA completada")
    status, _, img = cliente.pedir("GET", g["url_resultado"].replace("/api/", "/bff/", 1))
    comprobar(status == 200 and (img.startswith(b"\x89PNG") or img.startswith(b"\xff\xd8\xff")), "imagen generada accesible por el BFF")
    status, cupo = cliente.json("GET", f"/bff/diseno/ia/pedidos/{idp}/cupo")
    comprobar(cupo["restantes"] == 4, "contador IA: te quedan 4 de 5")
    status, frente = cliente.json("POST", f"/bff/diseno/ia/generaciones/{g['id_generacion']}/usar", {"id_detalle": idd, "id_zona": 1, "ancho_impresion_cm": 10})
    comprobar(status == 201 and frente["origen_diseno"] == "IA", "diseño IA colocado en el frente")
    status, conf = cliente.json("PATCH", f"/bff/diseno/disenos/{frente['id_diseno']}/configuracion", {"coordenada_x": 45, "coordenada_y": 30, "ancho_impresion_cm": 15})
    comprobar(status == 200 and conf["ancho_impresion_cm"] == 15, "vista previa: posición y tamaño de 15 cm guardados")
    status, _ = cliente.json("PATCH", f"/bff/diseno/disenos/{frente['id_diseno']}/configuracion", {"coordenada_x": 45, "coordenada_y": 30, "ancho_impresion_cm": 25})
    comprobar(status == 422, "vista previa: 25 cm bajaría de 150 ppp → 422")
    for ruta in [f"/cliente/pedidos/{idp}/diseno", f"/cliente/pedidos/{idp}/vista-previa", f"/cliente/pedidos/{idp}"]:
        status, _, _ = cliente.pedir("GET", ruta)
        comprobar(status == 200, f"pantalla {ruta.split(idp)[-1] or '/pedido'} → 200")

    print("\n5) Revisión y envío de la cotización por el administrador (PDF por correo)")
    status, r = cliente.json("POST", f"/bff/cotizacion/pedidos/{idp}/solicitar-revision")
    comprobar(status == 200 and r["estado"] == "Por revisar", "cliente envía a revisión")
    admin = Navegador(args.base)
    comprobar(admin.login("admin@cotizatex.local")["inicio"] == "/admin/cotizaciones", "el administrador entra a «Cotizaciones»")
    for ruta in ["/admin/cotizaciones", "/admin/pedidos", f"/admin/pedidos/{idp}", "/admin/catalogo", "/admin/encargados", "/admin/reportes"]:
        status, _, _ = admin.pedir("GET", ruta)
        comprobar(status == 200, f"pantalla {ruta} → 200")
    status, r = admin.json("POST", f"/bff/cotizacion/pedidos/{idp}/enviar")
    comprobar(status == 200 and r["estado"] == "Enviada", "cotización enviada")
    mensaje = correo_de(args.mailpit, correo, "cotización")
    comprobar(any(a["ContentType"] == "application/pdf" for a in mensaje["Attachments"]), "correo «cotización lista» con PDF adjunto")
    status, cab, pdf = cliente.pedir("GET", f"/bff/cotizacion/pedidos/{idp}/pdf")
    comprobar(status == 200 and pdf.startswith(b"%PDF-"), "el cliente descarga el PDF")
    status, _ = cliente.json("POST", f"/bff/diseno/disenos/{frente['id_diseno']}/quitar-fondo")
    comprobar(status == 409, "el diseño ya no se modifica con la cotización enviada → 409")

    print("\n6) Aceptación, anticipo, producción, saldo y entrega")
    status, r = cliente.json("POST", f"/bff/cotizacion/pedidos/{idp}/aceptar")
    comprobar(status == 200 and r["estado"] == "Aceptada", "cliente acepta la cotización")
    status, r = admin.json("POST", f"/bff/cotizacion/pedidos/{idp}/pagos", {"tipo": "ANTICIPO", "monto": "100.00", "medio": "TRANSFERENCIA"})
    comprobar(status == 201 and r["estado"] == "Aceptada", "anticipo de $100 (< 50 %) no aprueba")
    status, r = admin.json("POST", f"/bff/cotizacion/pedidos/{idp}/pagos", {"tipo": "ANTICIPO", "monto": "9.25", "medio": "EFECTIVO"})
    comprobar(status == 201 and r["estado"] == "Aprobado", "anticipo acumulado de $109,25 → «Aprobado»")
    prod = Navegador(args.base)
    comprobar(prod.login("produccion@cotizatex.local")["inicio"] == "/produccion", "el encargado entra al tablero")
    status, _, _ = prod.pedir("GET", "/produccion")
    comprobar(status == 200, "tablero de producción → 200")
    status, lista = prod.json("GET", "/bff/cotizacion/pedidos?estado=Aprobado")
    comprobar(any(p["idPedido"] == idp for p in lista), "el pedido aparece en el tablero como «Aprobado»")
    status, disenos = prod.json("GET", f"/bff/diseno/disenos?id_pedido={idp}")
    status_d, _, archivo = prod.pedir("GET", disenos[0]["url"].replace("/api/", "/bff/", 1))
    comprobar(status_d == 200 and len(archivo) > 0, "producción descarga el diseño")
    for estado in ["En producción", "Listo"]:
        status, r = prod.json("PATCH", f"/bff/cotizacion/pedidos/{idp}/estado", {"estado": estado})
        comprobar(status == 200 and r["estado"] == estado, f"producción → «{estado}»")
    correo_de(args.mailpit, correo, "está listo")
    comprobar(True, "correo «pedido listo» recibido")
    status, _ = prod.json("PATCH", f"/bff/cotizacion/pedidos/{idp}/estado", {"estado": "Entregado"})
    comprobar(status == 422, "no se entrega con saldo pendiente → 422")
    status, r = admin.json("POST", f"/bff/cotizacion/pedidos/{idp}/pagos", {"tipo": "SALDO", "monto": "109.25", "medio": "EFECTIVO"})
    comprobar(status == 201 and r["saldoPendiente"] == 0, "saldo registrado → $0,00 pendiente")
    status, r = prod.json("PATCH", f"/bff/cotizacion/pedidos/{idp}/estado", {"estado": "Entregado"})
    comprobar(status == 200 and r["estado"] == "Entregado", "pedido «Entregado»")
    status, mios = cliente.json("GET", "/bff/cotizacion/pedidos/mios")
    comprobar(any(p["idPedido"] == idp and p["estado"] == "Entregado" for p in mios), "«Mis pedidos» muestra el estado final")

    print("\n7) Rechazo, vencimiento, reportes y cuentas de encargado")
    status, p2 = cliente.json("POST", "/bff/cotizacion/pedidos", {"detalles": [{"idPrenda": 3, "color": "Negro", "talla": "S", "cantidad": 2, "zonas": [1]}]})
    cuerpo, tipo = multipart({"id_pedido": p2["idPedido"], "id_detalle": p2["detalles"][0]["idDetalle"], "id_zona": "1", "ancho_impresion_cm": "10"},
                             ("logo2.png", png(1200, 1200), "image/png"))
    cliente.json("POST", "/bff/diseno/disenos", cuerpo, tipo)
    cliente.json("POST", f"/bff/cotizacion/pedidos/{p2['idPedido']}/solicitar-revision")
    admin.json("POST", f"/bff/cotizacion/pedidos/{p2['idPedido']}/enviar")
    status, r = cliente.json("POST", f"/bff/cotizacion/pedidos/{p2['idPedido']}/rechazar")
    comprobar(status == 200 and r["estado"] == "Rechazada", "cliente rechaza otra cotización → «Rechazada»")
    status, r = prod.json("PATCH", f"/bff/cotizacion/pedidos/{p2['idPedido']}/estado", {"estado": "En producción"})
    comprobar(status == 409, "un pedido rechazado no pasa a producción → 409")
    status, r = admin.json("POST", "/bff/cotizacion/tareas/vencer-cotizaciones")
    comprobar(status == 200 and "revisados" in r, f"tarea de vencimiento ejecutada ({r['revisados']} revisadas)")
    hoy = time.strftime("%Y-%m-%d")
    status, rep = admin.json("GET", f"/bff/cotizacion/reportes/ventas?desde={hoy}&hasta={hoy}")
    comprobar(status == 200 and rep["cantidadPedidos"] >= 1, f"reporte de ventas de hoy: {rep['cantidadPedidos']} pedido(s), ${rep['totalVendido']}")
    correo_enc = f"enc{sufijo}@cotizatex.local"
    status, enc = admin.json("POST", "/bff/auth/encargados", {"nombres": "Luis", "apellidos": "E2E", "cedulaIdentidad": cedula_valida(), "nombreUsuario": f"enc{sufijo}", "correo": correo_enc})
    comprobar(status == 201 and not enc["estadoActivo"], "encargado creado inactivo")
    token = re.search(r"token=([\w-]+)", correo_de(args.mailpit, correo_enc, "Activa")["Text"]).group(1)
    status, _ = anonimo.json("POST", "/bff/auth/activar-encargado", {"token": token, "contrasena": "Produccion1"})
    comprobar(status == 200, "el encargado activa su cuenta con el enlace")
    Navegador(args.base).login(correo_enc, "Produccion1")
    status, _ = admin.json("PATCH", f"/bff/auth/encargados/{enc['idUsuario']}/desactivar")
    status_l, _ = Navegador(args.base).json("POST", "/bff/sesion", {"correo": correo_enc, "contrasena": "Produccion1"})
    comprobar(status == 200 and status_l == 403, "cuenta desactivada no puede iniciar sesión")
    status, _ = admin.json("PATCH", f"/bff/auth/encargados/{enc['idUsuario']}/reactivar")
    comprobar(status == 200, "cuenta reactivada")
    status, _ = cliente.json("DELETE", "/bff/sesion")
    status, _ = cliente.json("GET", "/bff/cotizacion/pedidos/mios")
    comprobar(status == 401, "cerrar sesión elimina la cookie")

    print(f"\nRESULTADO: {sum(ok for ok, _ in resultados)}/{len(resultados)} comprobaciones correctas ✔")


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        print(f"\nRESULTADO: falló una comprobación ({sum(ok for ok, _ in resultados)} correctas antes del fallo)")
        sys.exit(1)
