import io
from collections import deque
from dataclasses import dataclass
from enum import StrEnum

from PIL import Image, ImageFilter, UnidentifiedImageError

Image.MAX_IMAGE_PIXELS = 60_000_000

FIRMAS = {b"\x89PNG\r\n\x1a\n": "PNG", b"\xff\xd8\xff": "JPEG"}

class ErrorImagen(ValueError):

    def __init__(self, mensaje: str, status_code: int = 422) -> None:
        super().__init__(mensaje)
        self.status_code = status_code

class CalidadPpp(StrEnum):
    RECHAZADA = "RECHAZADA"
    ADVERTENCIA = "ADVERTENCIA"
    OPTIMA = "OPTIMA"

@dataclass(frozen=True)
class InfoImagen:
    formato: str
    ancho_px: int
    alto_px: int

    @property
    def extension(self) -> str:
        return "png" if self.formato == "PNG" else "jpg"

def validar_imagen(datos: bytes, max_bytes: int) -> InfoImagen:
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
    if ancho_impresion_cm <= 0:
        raise ValueError("El ancho de impresión debe ser positivo")
    return ancho_px / (ancho_impresion_cm / 2.54)

def clasificar_ppp(ppp: float, minimo: float = 150, recomendado: float = 300) -> CalidadPpp:
    if ppp < minimo:
        return CalidadPpp.RECHAZADA
    if ppp < recomendado:
        return CalidadPpp.ADVERTENCIA
    return CalidadPpp.OPTIMA

def ancho_maximo_cm(ancho_px: int, ppp_minimo: float = 150) -> float:
    return ancho_px / ppp_minimo * 2.54

def _distancia(a: tuple[int, ...], b: tuple[int, ...]) -> int:
    return max(abs(x - y) for x, y in zip(a[:3], b[:3], strict=True))

ALFA_TRANSPARENTE = 10
LADO_TRABAJO = 360
Cola = deque[tuple[int, int, tuple[int, int, int]]]


def _con_rembg(datos: bytes) -> bytes | None:
    try:
        from rembg import remove
    except ImportError:
        return None
    return remove(datos)


def _cargar_rgba(datos: bytes) -> Image.Image:
    with Image.open(io.BytesIO(datos)) as original:
        img = original.convert("RGBA")
    w, h = img.size
    esquinas = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    if all(img.getpixel(p)[3] == 0 for p in esquinas):
        raise ErrorImagen("La imagen ya tiene el fondo transparente", 409)
    return img


def _imagen_de_trabajo(img: Image.Image) -> Image.Image:
    """Reduce la imagen a ~360 px de lado para que el relleno sea rápido."""
    w, h = img.size
    escala = min(1.0, LADO_TRABAJO / max(w, h))
    if escala >= 1.0:
        return img
    return img.resize((max(1, round(w * escala)), max(1, round(h * escala))), Image.Resampling.LANCZOS)


def _perimetro(mw: int, mh: int) -> list[tuple[int, int]]:
    return (
        [(x, 0) for x in range(mw)]
        + [(mw - 1, y) for y in range(1, mh)]
        + [(x, mh - 1) for x in range(mw - 2, -1, -1)]
        + [(0, y) for y in range(mh - 2, 0, -1)]
    )


def _sembrar_borde(px, mw: int, mh: int, paso_max: int, visitado: bytearray, cola: Cola) -> None:
    """Toma como fondo los píxeles del borde transparentes o parecidos a su vecino del borde."""
    borde = _perimetro(mw, mh)
    for i, (bx, by) in enumerate(borde):
        idx = by * mw + bx
        if visitado[idx]:
            continue
        r, g, b, a = px[bx, by]
        nx, ny = borde[(i + 1) % len(borde)]
        vecino = px[nx, ny]
        if a < ALFA_TRANSPARENTE or (vecino[3] >= ALFA_TRANSPARENTE and _distancia((r, g, b), vecino) <= paso_max):
            visitado[idx] = 1
            cola.append((bx, by, (r, g, b)))


def _es_fondo(pixel, actual, semilla, paso_max: int, rango_semilla: int) -> bool:
    if pixel[3] < ALFA_TRANSPARENTE:
        return True
    return _distancia(pixel, actual) <= paso_max and _distancia(pixel, semilla) <= rango_semilla


def _rellenar(px, mw: int, mh: int, umbrales: tuple[int, int], visitado: bytearray, cola: Cola) -> None:
    """Relleno por inundación (4 vecinos) desde las semillas del borde."""
    paso_max, rango_semilla = umbrales
    while cola:
        cx, cy, semilla = cola.popleft()
        actual = px[cx, cy]
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if not (0 <= nx < mw and 0 <= ny < mh):
                continue
            nidx = ny * mw + nx
            if not visitado[nidx] and _es_fondo(px[nx, ny], actual, semilla, paso_max, rango_semilla):
                visitado[nidx] = 1
                cola.append((nx, ny, semilla))


def _mascara(visitado: bytearray, mw: int, mh: int, tamano_final: tuple[int, int]) -> Image.Image:
    mascara = Image.new("L", (mw, mh), 255)
    mpx = mascara.load()
    for y in range(mh):
        fila = y * mw
        for x in range(mw):
            if visitado[fila + x]:
                mpx[x, y] = 0
    mascara = mascara.filter(ImageFilter.GaussianBlur(radius=0.8))
    if (mw, mh) != tamano_final:
        mascara = mascara.resize(tamano_final, Image.Resampling.BILINEAR)
    return mascara


def quitar_fondo(datos: bytes, tolerancia: int = 38) -> bytes:
    con_rembg = _con_rembg(datos)
    if con_rembg is not None:
        return con_rembg

    img = _cargar_rgba(datos)
    trabajo = _imagen_de_trabajo(img)
    mw, mh = trabajo.size
    px = trabajo.load()
    paso_max = max(18, tolerancia // 2)
    rango_semilla = max(72, tolerancia * 2)

    visitado = bytearray(mw * mh)
    cola: Cola = deque()
    _sembrar_borde(px, mw, mh, paso_max, visitado, cola)
    _rellenar(px, mw, mh, (paso_max, rango_semilla), visitado, cola)

    ratio = sum(visitado) / (mw * mh)
    if ratio < 0.02 or ratio > 0.96:
        raise ErrorImagen(
            "No se pudo separar automáticamente el fondo de esta imagen; prueba con una imagen de fondo más limpio o PNG transparente.",
            422,
        )

    resultado = img.copy()
    resultado.putalpha(_mascara(visitado, mw, mh, img.size))
    salida = io.BytesIO()
    resultado.save(salida, format="PNG", optimize=True)
    return salida.getvalue()
