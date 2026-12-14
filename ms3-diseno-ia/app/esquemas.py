import uuid
from datetime import datetime
from typing import Annotated

from pydantic import BaseModel, Field

from app.imagenes import CalidadPpp
from app.models import DisenoPrenda, GeneracionIA

API = "/api/diseno"


class DisenoOut(BaseModel):
    id_diseno: uuid.UUID
    id_pedido: uuid.UUID
    id_detalle: uuid.UUID
    id_zona: int
    origen_diseno: str
    url: str
    resolucion_dpi: int
    ancho_px: int
    alto_px: int
    coordenada_x: float | None
    coordenada_y: float | None
    ancho_impresion_cm: float
    ancho_max_cm: float
    fondo_removido: bool
    calidad: CalidadPpp
    advertencia: str | None = None
    fecha_carga: datetime


class ConfiguracionIn(BaseModel):
    """RF-03: posición (en % del área de impresión) y tamaño (10–30 cm)."""

    id_zona: int | None = None
    coordenada_x: Annotated[float, Field(ge=0, le=100)]
    coordenada_y: Annotated[float, Field(ge=0, le=100)]
    ancho_impresion_cm: Annotated[float, Field(ge=10, le=30)]


class GeneracionIn(BaseModel):
    id_pedido: uuid.UUID
    prompt: Annotated[str, Field(min_length=3, max_length=500)]


class GeneracionOut(BaseModel):
    id_generacion: uuid.UUID
    id_pedido: uuid.UUID
    prompt_texto: str
    estado_api: str
    fecha_generacion: datetime
    url_resultado: str | None


class CupoOut(BaseModel):
    id_pedido: uuid.UUID
    limite: int
    usados: int
    restantes: int
    generaciones: list[GeneracionOut]


class UsarGeneracionIn(BaseModel):
    id_detalle: uuid.UUID
    id_zona: int
    ancho_impresion_cm: Annotated[float, Field(ge=10, le=30)] = 10


def generacion_out(g: GeneracionIA) -> GeneracionOut:
    return GeneracionOut(
        id_generacion=g.id_generacion,
        id_pedido=g.id_pedido,
        prompt_texto=g.prompt_texto,
        estado_api=g.estado_api,
        fecha_generacion=g.fecha_generacion,
        url_resultado=f"{API}/ia/generaciones/{g.id_generacion}/imagen" if g.url_resultado else None,
    )


def diseno_out(d: DisenoPrenda, calidad: CalidadPpp, ancho_max: float) -> DisenoOut:
    advertencia = None
    if calidad == CalidadPpp.ADVERTENCIA:
        advertencia = (
            f"Resolución aceptable ({d.resolucion_dpi} ppp) pero inferior a 300 ppp: "
            "la impresión puede verse ligeramente borrosa."
        )
    return DisenoOut(
        id_diseno=d.id_diseno,
        id_pedido=d.id_pedido,
        id_detalle=d.id_detalle,
        id_zona=d.id_zona,
        origen_diseno=d.origen_diseno,
        url=f"{API}/disenos/{d.id_diseno}/archivo",
        resolucion_dpi=d.resolucion_dpi,
        ancho_px=d.ancho_px,
        alto_px=d.alto_px,
        coordenada_x=float(d.coordenada_x) if d.coordenada_x is not None else None,
        coordenada_y=float(d.coordenada_y) if d.coordenada_y is not None else None,
        ancho_impresion_cm=float(d.ancho_impresion_cm),
        ancho_max_cm=round(min(ancho_max, 30.0), 2),
        fondo_removido=d.fondo_removido,
        calidad=calidad,
        advertencia=advertencia,
        fecha_carga=d.fecha_carga,
    )
