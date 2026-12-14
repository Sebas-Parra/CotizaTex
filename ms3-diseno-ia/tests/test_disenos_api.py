"""Carga de diseños, rechazo < 150 ppp, configuración y quitar fondo (RF-03, RF-04)."""

import io

from PIL import Image

from tests.conftest import OTRO, PRODUCCION, imagen


def subir(c, pedido, datos, ancho_cm=10, nombre="logo.png", zona=1):
    return c.post(
        "/api/diseno/disenos",
        files={"archivo": (nombre, datos, "image/png")},
        data={
            "id_pedido": pedido["idPedido"],
            "id_detalle": pedido["detalles"][0]["idDetalle"],
            "id_zona": str(zona),
            "ancho_impresion_cm": str(ancho_cm),
        },
    )


def test_health(cliente_http) -> None:
    assert cliente_http.get("/api/diseno/health").json()["db"] == "ok"


def test_sube_diseno_optimo(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    r = subir(cliente_http, pedido, imagen(1200, 1200), ancho_cm=10)
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["calidad"] == "OPTIMA" and d["resolucion_dpi"] == 305 and d["advertencia"] is None
    assert d["origen_diseno"] == "SUBIDO"
    archivo = cliente_http.get(d["url"])
    assert archivo.status_code == 200 and archivo.headers["content-type"] == "image/png"


def test_menos_de_150_ppp_se_rechaza_con_422(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    r = subir(cliente_http, pedido, imagen(500, 500), ancho_cm=10)  # 127 ppp
    assert r.status_code == 422
    assert "Resolución insuficiente" in r.json()["mensaje"]


def test_entre_150_y_299_acepta_con_advertencia(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    r = subir(cliente_http, pedido, imagen(1000, 800), ancho_cm=10)  # 254 ppp
    assert r.status_code == 201
    assert r.json()["calidad"] == "ADVERTENCIA" and "300 ppp" in r.json()["advertencia"]


def test_archivo_que_no_es_imagen_aunque_diga_png(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    r = subir(cliente_http, pedido, b"<script>alert(1)</script>", nombre="logo.png")
    assert r.status_code == 415


def test_tamano_fuera_de_rango_400(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    assert subir(cliente_http, pedido, imagen(4000, 4000), ancho_cm=35).status_code == 400


def test_configuracion_recalcula_ppp_y_rechaza_si_baja_de_150(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    d = subir(cliente_http, pedido, imagen(1200, 1200), ancho_cm=10).json()
    url = f"/api/diseno/disenos/{d['id_diseno']}/configuracion"
    ok = cliente_http.patch(url, json={"coordenada_x": 30, "coordenada_y": 25.5, "ancho_impresion_cm": 20, "id_zona": 2})
    assert ok.status_code == 200
    assert ok.json()["resolucion_dpi"] == 152 and ok.json()["id_zona"] == 2 and ok.json()["coordenada_y"] == 25.5
    assert cliente_http.patch(url, json={"coordenada_x": 30, "coordenada_y": 25, "ancho_impresion_cm": 25}).status_code == 422
    assert cliente_http.patch(url, json={"coordenada_x": 130, "coordenada_y": 25, "ancho_impresion_cm": 12}).status_code == 400


def test_quitar_fondo_uniforme(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    d = subir(cliente_http, pedido, imagen(1200, 1200, "JPEG"), ancho_cm=10).json()
    r = cliente_http.post(f"/api/diseno/disenos/{d['id_diseno']}/quitar-fondo")
    assert r.status_code == 200 and r.json()["fondo_removido"] is True
    png = Image.open(io.BytesIO(cliente_http.get(r.json()["url"]).content))
    assert png.mode == "RGBA"
    assert png.getpixel((0, 0))[3] == 0  # fondo transparente
    assert png.getpixel((600, 600))[3] == 255  # el logo se conserva
    # Repetir sobre un fondo ya transparente → 409
    assert cliente_http.post(f"/api/diseno/disenos/{d['id_diseno']}/quitar-fondo").status_code == 409


def test_quitar_fondo_no_uniforme_422(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    img = Image.new("RGB", (1200, 1200), (255, 255, 255))
    img.putpixel((1199, 1199), (0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    d = subir(cliente_http, pedido, buf.getvalue()).json()
    assert cliente_http.post(f"/api/diseno/disenos/{d['id_diseno']}/quitar-fondo").status_code == 422


def test_acceso_y_estado_del_pedido(cliente_http, ms1, estado_usuario) -> None:
    pedido = ms1.crear_pedido()
    d = subir(cliente_http, pedido, imagen(1200, 1200)).json()
    # Otro cliente no puede ver ni subir
    estado_usuario["usuario"] = OTRO
    assert cliente_http.get(f"/api/diseno/disenos?id_pedido={pedido['idPedido']}").status_code == 403
    assert subir(cliente_http, pedido, imagen(1200, 1200)).status_code == 403
    # Producción puede ver y descargar, pero no modificar
    estado_usuario["usuario"] = PRODUCCION
    assert len(cliente_http.get(f"/api/diseno/disenos?id_pedido={pedido['idPedido']}").json()) == 1
    assert cliente_http.get(d["url"]).status_code == 200
    assert cliente_http.delete(f"/api/diseno/disenos/{d['id_diseno']}").status_code == 403


def test_no_se_modifica_un_pedido_aprobado(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido(estado="Aprobado")
    assert subir(cliente_http, pedido, imagen(1200, 1200)).status_code == 409


def test_zona_o_detalle_ajenos_422(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    assert subir(cliente_http, pedido, imagen(1200, 1200), zona=3).status_code == 422


def test_nuevo_diseno_reemplaza_al_anterior(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    subir(cliente_http, pedido, imagen(1200, 1200))
    subir(cliente_http, pedido, imagen(1300, 1300))
    lista = cliente_http.get(f"/api/diseno/disenos?id_pedido={pedido['idPedido']}").json()
    assert len(lista) == 1 and lista[0]["ancho_px"] == 1300
    assert cliente_http.delete(f"/api/diseno/disenos/{lista[0]['id_diseno']}").status_code == 204
