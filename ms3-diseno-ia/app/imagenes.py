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

def quitar_fondo(datos: bytes, tolerancia: int = 38) -> bytes:
    try:
        from rembg import remove

        return remove(datos)
    except ImportError:
        pass

    with Image.open(io.BytesIO(datos)) as original:
        img = original.convert("RGBA")
    w, h = img.size
    esquinas = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]
    if all(img.getpixel(p)[3] == 0 for p in esquinas):
        raise ErrorImagen("La imagen ya tiene el fondo transparente", 409)

    max_lado = 360
    escala = min(1.0, max_lado / max(w, h))
    mw = max(1, round(w * escala))
    mh = max(1, round(h * escala))
    trabajo = img.resize((mw, mh), Image.Resampling.LANCZOS) if escala < 1.0 else img
    px = trabajo.load()

    visitado = bytearray(mw * mh)
    cola: deque[tuple[int, int, tuple[int, int, int]]] = deque()
    borde: list[tuple[int, int]] = (
        [(x, 0) for x in range(mw)]
        + [(mw - 1, y) for y in range(1, mh)]
        + [(x, mh - 1) for x in range(mw - 2, -1, -1)]
        + [(0, y) for y in range(mh - 2, 0, -1)]
    )

    paso_max = max(18, tolerancia // 2)
    rango_seed = max(72, tolerancia * 2)

    for i, (bx, by) in enumerate(borde):
        idx = by * mw + bx
        if visitado[idx]:
            continue
        r, g, b, a = px[bx, by]
        if a < 10:
            visitado[idx] = 1
            cola.append((bx, by, (r, g, b)))
            continue
        nx, ny = borde[(i + 1) % len(borde)]
        nr, ng, nb, na = px[nx, ny]
        if na >= 10 and max(abs(r - nr), abs(g - ng), abs(b - nb)) <= paso_max:
            visitado[idx] = 1
            cola.append((bx, by, (r, g, b)))

    while cola:
        cx, cy, seed = cola.popleft()
        cr, cg, cb, _ = px[cx, cy]
        for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
            if nx < 0 or nx >= mw or ny < 0 or ny >= mh:
                continue
            nidx = ny * mw + nx
            if visitado[nidx]:
                continue
            nr, ng, nb, na = px[nx, ny]
            if na < 10 or (
                max(abs(nr - cr), abs(ng - cg), abs(nb - cb)) <= paso_max
                and max(abs(nr - seed[0]), abs(ng - seed[1]), abs(nb - seed[2])) <= rango_seed
            ):
                visitado[nidx] = 1
                cola.append((nx, ny, seed))

    ratio = sum(visitado) / (mw * mh)
    if ratio < 0.02 or ratio > 0.96:
        raise ErrorImagen(
            "No se pudo separar automáticamente el fondo de esta imagen; prueba con una imagen de fondo más limpio o PNG transparente.",
            422,
        )

    mascara = Image.new("L", (mw, mh), 255)
    mpx = mascara.load()
    for y in range(mh):
        fila = y * mw
        for x in range(mw):
            if visitado[fila + x]:
                mpx[x, y] = 0

    mascara = mascara.filter(ImageFilter.GaussianBlur(radius=0.8))
    if (mw, mh) != (w, h):
        mascara = mascara.resize((w, h), Image.Resampling.BILINEAR)

    resultado = img.copy()
    resultado.putalpha(mascara)
    salida = io.BytesIO()
    resultado.save(salida, format="PNG", optimize=True)
    return salida.getvalue()
