"""Almacenamiento de archivos fuera de carpetas públicas (volumen de uploads)."""

import uuid
from pathlib import Path

from app.config import get_settings


def _raiz() -> Path:
    raiz = Path(get_settings().upload_dir).resolve()
    raiz.mkdir(parents=True, exist_ok=True)
    return raiz


def guardar(id_pedido: uuid.UUID, datos: bytes, extension: str) -> str:
    """Guarda el archivo y devuelve su ruta relativa (nombre generado, nunca el del cliente)."""
    relativa = Path(str(id_pedido)) / f"{uuid.uuid4().hex}.{extension}"
    destino = _raiz() / relativa
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(datos)
    return relativa.as_posix()


def ruta_absoluta(relativa: str) -> Path:
    raiz = _raiz()
    ruta = (raiz / relativa).resolve()
    if not ruta.is_relative_to(raiz):  # evita path traversal
        raise ValueError("Ruta fuera del almacenamiento")
    return ruta


def leer(relativa: str) -> bytes:
    return ruta_absoluta(relativa).read_bytes()


def eliminar(relativa: str) -> None:
    ruta_absoluta(relativa).unlink(missing_ok=True)
