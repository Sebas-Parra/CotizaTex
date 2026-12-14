"""Reglas de imagen de MS3: formato real, tamaño, ppp y eliminación de fondo."""

import io
from dataclasses import dataclass
from enum import StrEnum

from PIL import Image, ImageDraw, UnidentifiedImageError

Image.MAX_IMAGE_PIXELS = 60_000_000  # evita "bombas" de descompresión

FIRMAS = {b"\x89PNG\r\n\x1a\n": "PNG", b"\xff\xd8\xff": "JPEG"}


class ErrorImagen(ValueError):
    """Imagen rechazada; el mensaje se muestra al cliente."""

    def __init__(self, mensaje: str, status_code: int = 422) -> None:
        super().__init__(mensaje)
        self.status_code = status_code


class CalidadPpp(StrEnum):
    RECHAZADA = "RECHAZADA"
    ADVERTENCIA = "ADVERTENCIA"
    OPTIMA = "OPTIMA"


@dataclass(frozen=True)
class InfoImagen:
    formato: str  # PNG | JPEG
    ancho_px: int
    alto_px: int

    @property
    def extension(self) -> str:
        return "png" if self.formato == "PNG" else "jpg"


def validar_imagen(datos: bytes, max_bytes: int) -> InfoImagen:
    """Acepta solo PNG/JPG ≤ max_bytes, comprobando los magic bytes y decodificando con Pillow."""
    if len(datos) == 0:
        raise ErrorImagen("El archivo está vacío", 400)
    if len(datos) > max_bytes:
        raise ErrorImagen(f"El archivo supera el máximo de {max_bytes // (1024 * 1024)} MB", 413)
    formato_firma = next((f for firma, f in FIRMAS.items() if datos.startswith(firma)), None)
    if formato_firma is None:
        raise ErrorImagen("Solo se aceptan imágenes PNG o JPG", 415)
    try:
        with Image.open(io.BytesIO(datos)) as img:
            img.verify()
        with Image.open(io.BytesIO(datos)) as img:
            img.load()
            formato, ancho, alto = img.format, img.width, img.height
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as e:
        raise ErrorImagen("El archivo no es una imagen válida o está dañado", 415) from e
    if formato != formato_firma:
        raise ErrorImagen("El contenido del archivo no coincide con un PNG o JPG", 415)
    return InfoImagen(formato=formato, ancho_px=ancho, alto_px=alto)


def calcular_ppp(ancho_px: int, ancho_impresion_cm: float) -> float:
    """ppp = ancho_px ÷ (ancho_impresion_cm ÷ 2,54)."""
    if ancho_impresion_cm <= 0:
        raise ValueError("El ancho de impresión debe ser positivo")
    return ancho_px / (ancho_impresion_cm / 2.54)


def clasificar_ppp(ppp: float, minimo: float = 150, recomendado: float = 300) -> CalidadPpp:
    """< 150 → rechazar; 150–299 → aceptar con advertencia; ≥ 300 → óptima."""
    if ppp < minimo:
        return CalidadPpp.RECHAZADA
    if ppp < recomendado:
        return CalidadPpp.ADVERTENCIA
    return CalidadPpp.OPTIMA


def ancho_maximo_cm(ancho_px: int, ppp_minimo: float = 150) -> float:
    """Mayor ancho de impresión que mantiene el ppp mínimo."""
    return ancho_px / ppp_minimo * 2.54


def _distancia(a: tuple[int, ...], b: tuple[int, ...]) -> int:
    return max(abs(x - y) for x, y in zip(a[:3], b[:3], strict=True))


def quitar_fondo(datos: bytes, tolerancia: int = 32) -> bytes:
    """
    Devuelve un PNG con fondo transparente.

    Usa rembg si está instalado. Si no, aplica una eliminación simple con Pillow: toma el color
    de las esquinas y, si es uniforme, rellena (flood fill) desde cada esquina con transparencia.
    """
    try:  # pragma: no cover - rembg es opcional y no se instala en la imagen por su tamaño
        from rembg import remove  # type: ignore[import-not-found]

        return remove(datos)
    except ImportError:
        pass

    with Image.open(io.BytesIO(datos)) as original:
        img = original.convert("RGBA")
    w, h = img.size
    esquinas = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    colores = [img.getpixel(p) for p in esquinas]
    if all(c[3] == 0 for c in colores):  # type: ignore[index]
        raise ErrorImagen("La imagen ya tiene el fondo transparente", 409)
    referencia = colores[0]
    if any(_distancia(c, referencia) > tolerancia for c in colores):  # type: ignore[arg-type]
        raise ErrorImagen(
            "El fondo no es uniforme y no se puede quitar automáticamente; sube un PNG con fondo transparente"
        )
    for punto in esquinas:
        if img.getpixel(punto)[3] != 0:  # type: ignore[index]
            ImageDraw.floodfill(img, punto, (0, 0, 0, 0), thresh=tolerancia)
    salida = io.BytesIO()
    img.save(salida, format="PNG", optimize=True)
    return salida.getvalue()
