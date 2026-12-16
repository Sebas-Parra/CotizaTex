"""RF-08: generación con IA, límite de 5 por pedido y fallo del proveedor."""

import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import date

import pytest

from app.config import get_settings
from app.db import SessionLocal
from app.ia.proveedor import CloudflareWorkersAI, ProveedorIAMock, crear_proveedor
from app.imagenes import validar_imagen
from app.main import app
from app.models import CupoIADiario, GeneracionIA
from app.servicios import cupo_ia

URL = "/api/diseno/ia/generaciones"


def generar(c, pedido, prompt="Un león geométrico café"):
    return c.post(URL, json={"id_pedido": pedido["idPedido"], "prompt": prompt})


def cupo(c, pedido):
    return c.get(f"/api/diseno/ia/pedidos/{pedido['idPedido']}/cupo").json()


def test_mock_genera_png_valido_sin_internet() -> None:
    info = validar_imagen(ProveedorIAMock().generar("Camiseta con montañas", 30), 10 * 1024 * 1024)
    assert (info.formato, info.ancho_px, info.alto_px) == ("PNG", 1024, 1024)


def test_selecciona_mock_sin_credenciales_y_cloudflare_con_credenciales() -> None:
    s = get_settings()
    assert isinstance(crear_proveedor(s), ProveedorIAMock)
    con = s.model_copy(update={"cf_account_id": "cuenta", "cf_api_token": "token"})
    proveedor = crear_proveedor(con)
    assert isinstance(proveedor, CloudflareWorkersAI)
    assert proveedor.url.endswith("/accounts/cuenta/ai/run/@cf/black-forest-labs/flux-1-schnell")


def test_limite_de_5_generaciones_por_pedido(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    for i in range(5):
        r = generar(cliente_http, pedido, f"Diseño número {i}")
        assert r.status_code == 201, r.text
        assert r.json()["estado_api"] == "COMPLETADA"
        assert cupo(cliente_http, pedido)["restantes"] == 4 - i
    sexta = generar(cliente_http, pedido)
    assert sexta.status_code == 429
    assert "máximo de 5" in sexta.json()["mensaje"]
    c = cupo(cliente_http, pedido)
    assert (c["usados"], c["restantes"], len(c["generaciones"])) == (5, 0, 5)


def test_el_limite_es_por_pedido(cliente_http, ms1) -> None:
    a, b = ms1.crear_pedido(), ms1.crear_pedido()
    for _ in range(5):
        generar(cliente_http, a)
    assert generar(cliente_http, b).status_code == 201


def test_fallo_del_proveedor_marca_fallida_no_descuenta_y_devuelve_503(cliente_http, ms1, proveedor) -> None:
    pedido = ms1.crear_pedido()
    proveedor.modo = "error"
    r = generar(cliente_http, pedido)
    assert r.status_code == 503
    assert "Subir diseño" in r.json()["mensaje"]
    c = cupo(cliente_http, pedido)
    assert c["usados"] == 0 and c["restantes"] == 5
    assert c["generaciones"][0]["estado_api"] == "FALLIDA"
    # Tras recuperarse el proveedor se puede seguir generando
    proveedor.modo = "ok"
    assert generar(cliente_http, pedido).status_code == 201
    assert cupo(cliente_http, pedido)["usados"] == 1


def test_proveedor_que_tarda_mas_del_limite_da_503(cliente_http, ms1, proveedor, monkeypatch) -> None:
    monkeypatch.setattr(get_settings(), "ia_timeout_segundos", 0.3)
    pedido = ms1.crear_pedido()
    proveedor.modo = "lento"
    r = generar(cliente_http, pedido)
    assert r.status_code == 503
    assert cupo(cliente_http, pedido)["usados"] == 0


def test_una_generacion_a_la_vez_por_pedido() -> None:
    id_pedido = uuid.uuid4()
    with SessionLocal() as db:
        assert cupo_ia.reservar(db, id_pedido, 5) == 1
        try:
            cupo_ia.reservar(db, id_pedido, 5)
            raise AssertionError("debía rechazar la segunda reserva")
        except cupo_ia.GeneracionEnCurso:
            pass
        cupo_ia.liberar(db, id_pedido, devolver_intento=False)
        assert cupo_ia.reservar(db, id_pedido, 5) == 2


def test_reservas_concurrentes_no_superan_el_limite() -> None:
    """Varios hilos intentan reservar a la vez: el UPDATE condicional nunca deja pasar más de 5."""
    id_pedido = uuid.uuid4()
    with SessionLocal() as db:
        cupo_ia.reservar(db, id_pedido, 5)
        cupo_ia.liberar(db, id_pedido, devolver_intento=False)

    def intentar(_: int) -> bool:
        with SessionLocal() as db:
            try:
                cupo_ia.reservar(db, id_pedido, 5)
                cupo_ia.liberar(db, id_pedido, devolver_intento=False)
                return True
            except (cupo_ia.CupoAgotado, cupo_ia.GeneracionEnCurso):
                return False
            except Exception:  # noqa: BLE001 - SQLite puede bloquear la escritura concurrente
                return False

    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(intentar, range(40)))
    with SessionLocal() as db:
        assert cupo_ia.usados(db, id_pedido) <= 5


def test_usar_generacion_crea_diseno_ia_y_valida_ppp(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    g = generar(cliente_http, pedido).json()
    assert cliente_http.get(g["url_resultado"]).status_code == 200
    body = {"id_detalle": pedido["detalles"][0]["idDetalle"], "id_zona": 1, "ancho_impresion_cm": 12}
    r = cliente_http.post(f"{URL}/{g['id_generacion']}/usar", json=body)
    assert r.status_code == 201
    assert r.json()["origen_diseno"] == "IA" and r.json()["ancho_max_cm"] == 17.34
    # 1024 px a 25 cm = 104 ppp → rechazado
    body["ancho_impresion_cm"] = 25
    assert cliente_http.post(f"{URL}/{g['id_generacion']}/usar", json=body).status_code == 422


def test_otro_cliente_no_puede_generar(cliente_http, ms1, estado_usuario) -> None:
    from tests.conftest import OTRO

    pedido = ms1.crear_pedido()
    estado_usuario["usuario"] = OTRO
    assert generar(cliente_http, pedido).status_code == 403
    with SessionLocal() as db:
        assert db.query(GeneracionIA).count() == 0


# ---- RNF-08: cupo global diario ----


def test_cupo_diario_bloquea_al_llegar_al_maximo() -> None:
    dia = date(2026, 12, 16)
    with SessionLocal() as db:
        assert cupo_ia.reservar_diario(db, 2, dia) == 1
        assert cupo_ia.reservar_diario(db, 2, dia) == 2
        with pytest.raises(cupo_ia.CupoDiarioAgotado):
            cupo_ia.reservar_diario(db, 2, dia)
        # Otro día tiene su propio cupo
        assert cupo_ia.reservar_diario(db, 2, date(2026, 12, 17)) == 1
        # Devolver libera un cupo y nunca baja de 0
        cupo_ia.devolver_diario(db, dia)
        assert cupo_ia.reservar_diario(db, 2, dia) == 2
        for _ in range(5):
            cupo_ia.devolver_diario(db, date(2026, 12, 17))
        assert cupo_ia.reservar_diario(db, 2, date(2026, 12, 17)) == 1


def test_generacion_con_cupo_diario_agotado_da_429_y_no_descuenta_intento(cliente_http, ms1) -> None:
    pedido = ms1.crear_pedido()
    app.dependency_overrides[get_settings] = lambda: get_settings().model_copy(update={"ia_max_diario": 0})
    try:
        r = generar(cliente_http, pedido)
    finally:
        app.dependency_overrides.pop(get_settings, None)
    assert r.status_code == 429
    assert "límite diario" in r.json()["mensaje"]
    assert cupo(cliente_http, pedido)["usados"] == 0


def test_fallo_del_proveedor_devuelve_el_cupo_diario(cliente_http, ms1, proveedor) -> None:
    pedido = ms1.crear_pedido()
    with SessionLocal() as db:
        antes = db.get(CupoIADiario, cupo_ia.hoy())
        usados_antes = antes.usados if antes else 0
    proveedor.modo = "error"
    r = generar(cliente_http, pedido)
    assert r.status_code == 503
    with SessionLocal() as db:
        despues = db.get(CupoIADiario, cupo_ia.hoy())
        assert (despues.usados if despues else 0) == usados_antes
