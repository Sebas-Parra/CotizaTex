import io
import os
import tempfile
import uuid
from collections.abc import Iterator
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="ms3-test-"))
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP / 'test.db'}"
os.environ["UPLOAD_DIR"] = str(_TMP / "uploads")
os.environ["CF_ACCOUNT_ID"] = ""
os.environ["CF_API_TOKEN"] = ""

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.db import Base, engine
from app.ia.proveedor import ProveedorIAMock, get_proveedor
from app.main import app
from app.ms1_cliente import get_cliente_ms1
from app.seguridad import Usuario, get_usuario

CLIENTE = Usuario(id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email="cliente@cotizatex.local", roles=["CLIENTE"], token="t")
OTRO = Usuario(id="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", email="otro@correo.com", roles=["CLIENTE"], token="t")
PRODUCCION = Usuario(id="cccccccc-cccc-4ccc-8ccc-cccccccccccc", email="p@cotizatex.local", roles=["PRODUCCION"], token="t")

class MS1Falso:

    def __init__(self) -> None:
        self.pedidos: dict[str, dict] = {}

    def crear_pedido(self, estado: str = "Borrador", id_cliente: str = CLIENTE.id) -> dict:
        id_pedido = str(uuid.uuid4())
        pedido = {
            "idPedido": id_pedido,
            "idCliente": id_cliente,
            "estado": estado,
            "detalles": [{"idDetalle": str(uuid.uuid4()), "zonas": [{"idZona": 1}, {"idZona": 2}]}],
        }
        self.pedidos[id_pedido] = pedido
        return pedido

    def obtener_pedido(self, usuario: Usuario, id_pedido: str) -> dict:
        from fastapi import HTTPException

        pedido = self.pedidos.get(id_pedido)
        if pedido is None:
            raise HTTPException(404, "Pedido no encontrado")
        if pedido["idCliente"] != usuario.id and not usuario.tiene_rol("ADMIN", "PRODUCCION"):
            raise HTTPException(403, "No tienes acceso a este pedido")
        return pedido

class ProveedorControlable:

    nombre = "prueba"

    def __init__(self) -> None:
        self.modo = "ok"
        self.llamadas = 0

    def generar(self, prompt: str, timeout: float) -> bytes:
        import time

        from app.ia.proveedor import ErrorProveedorIA

        self.llamadas += 1
        if self.modo == "error":
            raise ErrorProveedorIA("HTTP 500 simulado")
        if self.modo == "lento":
            time.sleep(timeout + 0.5)
        return ProveedorIAMock().generar(prompt, timeout)

@pytest.fixture(autouse=True)
def bd() -> Iterator[None]:
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield

@pytest.fixture
def ms1() -> MS1Falso:
    return MS1Falso()

@pytest.fixture
def proveedor() -> ProveedorControlable:
    return ProveedorControlable()

@pytest.fixture
def estado_usuario() -> dict:
    return {"usuario": CLIENTE}

@pytest.fixture
def cliente_http(ms1: MS1Falso, proveedor: ProveedorControlable, estado_usuario: dict) -> Iterator[TestClient]:
    app.dependency_overrides[get_cliente_ms1] = lambda: ms1
    app.dependency_overrides[get_proveedor] = lambda: proveedor
    app.dependency_overrides[get_usuario] = lambda: estado_usuario["usuario"]
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()

def imagen(ancho: int, alto: int, formato: str = "PNG", color: tuple = (255, 255, 255)) -> bytes:
    img = Image.new("RGB", (ancho, alto), color)
    from PIL import ImageDraw

    ImageDraw.Draw(img).rectangle((ancho // 3, alto // 3, 2 * ancho // 3, 2 * alto // 3), fill=(157, 121, 95))
    salida = io.BytesIO()
    img.save(salida, format=formato)
    return salida.getvalue()
