"""Proveedores de IA para generar diseños a partir de texto."""

import base64
import hashlib
import io
import logging
import textwrap
from typing import Annotated, Protocol

import httpx
from fastapi import Depends
from PIL import Image, ImageDraw, ImageFont

from app.config import Settings, get_settings

log = logging.getLogger(__name__)


class ErrorProveedorIA(RuntimeError):
    """El proveedor falló o no respondió a tiempo."""


class ProveedorIA(Protocol):
    nombre: str

    def generar(self, prompt: str, timeout: float) -> bytes:
        """Devuelve los bytes de una imagen PNG o JPG."""
        ...


class CloudflareWorkersAI:
    """Cloudflare Workers AI con el modelo FLUX (flux-1-schnell)."""

    nombre = "cloudflare-flux"

    def __init__(self, account_id: str, api_token: str, modelo: str) -> None:
        self.url = f"https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{modelo}"
        self.api_token = api_token

    def generar(self, prompt: str, timeout: float) -> bytes:
        try:
            resp = httpx.post(
                self.url,
                headers={"Authorization": f"Bearer {self.api_token}"},
                json={"prompt": prompt, "steps": 4},
                timeout=timeout,
            )
            resp.raise_for_status()
            imagen_b64 = resp.json()["result"]["image"]
            return base64.b64decode(imagen_b64)
        except (httpx.HTTPError, KeyError, ValueError, TypeError) as e:
            log.warning("Cloudflare Workers AI falló: %s", e)
            raise ErrorProveedorIA(str(e)) from e


PALETA = ["#271A16", "#9D795F", "#DEBB96", "#E8CEB7", "#C9B5AC", "#EEE6E3"]


FUENTES = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf",
)


def _fuente(tamano: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    """DejaVu (con tildes y eñes) si está instalada; si no, la fuente por defecto de Pillow."""
    for ruta in FUENTES:
        try:
            return ImageFont.truetype(ruta, tamano)
        except OSError:
            continue
    return ImageFont.load_default(size=tamano)


class ProveedorIAMock:
    """Genera sin internet un PNG simple y determinista a partir del texto (Pillow)."""

    nombre = "mock-pillow"
    lado = 1024

    def generar(self, prompt: str, timeout: float) -> bytes:
        semilla = hashlib.sha256(prompt.encode()).digest()
        img = Image.new("RGBA", (self.lado, self.lado), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        # Formas de colores según el hash del texto
        for i in range(6):
            b = semilla[i * 4 : i * 4 + 4]
            # Formas dentro del lienzo, alrededor del centro
            x, y = 220 + b[0] * 584 // 255, 220 + b[1] * 584 // 255
            r = 160 + b[2]
            color = PALETA[b[3] % len(PALETA)]
            if i % 2 == 0:
                d.ellipse((x - r // 2, y - r // 2, x + r // 2, y + r // 2), fill=color)
            else:
                d.rounded_rectangle((x - r // 2, y - r // 3, x + r // 2, y + r // 3), radius=40, fill=color)
        fuente = _fuente(64)
        lineas = textwrap.wrap(prompt.strip()[:120], width=22) or ["CotizaTex"]
        alto_total = len(lineas) * 80
        y = (self.lado - alto_total) // 2
        ancho_max = max(d.textlength(linea, font=fuente) for linea in lineas)
        d.rounded_rectangle(
            ((self.lado - ancho_max) / 2 - 40, y - 30, (self.lado + ancho_max) / 2 + 40, y + alto_total + 20),
            radius=36,
            fill=(238, 230, 227, 235),
        )
        for linea in lineas:
            ancho = d.textlength(linea, font=fuente)
            x = (self.lado - ancho) / 2
            d.text((x + 3, y + 3), linea, font=fuente, fill="#EEE6E3")
            d.text((x, y), linea, font=fuente, fill="#271A16")
            y += 80
        salida = io.BytesIO()
        img.save(salida, format="PNG", optimize=True)
        return salida.getvalue()


def crear_proveedor(settings: Settings) -> ProveedorIA:
    """Usa Cloudflare si hay credenciales; si no, el mock para que todo funcione sin internet."""
    if settings.cf_account_id and settings.cf_api_token:
        return CloudflareWorkersAI(settings.cf_account_id, settings.cf_api_token, settings.cf_modelo)
    return ProveedorIAMock()


def get_proveedor() -> ProveedorIA:
    return crear_proveedor(get_settings())


ProveedorDep = Annotated[ProveedorIA, Depends(get_proveedor)]
