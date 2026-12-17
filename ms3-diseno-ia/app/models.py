import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, Integer, Numeric, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base

def ahora() -> datetime:
    return datetime.now(timezone.utc)

class DisenoPrenda(Base):
    __tablename__ = "diseno_prenda"

    id_diseno: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    id_detalle: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    id_zona: Mapped[int] = mapped_column(Integer)
    origen_diseno: Mapped[str] = mapped_column(String(10))
    url_archivo: Mapped[str] = mapped_column(String(300))
    resolucion_dpi: Mapped[int] = mapped_column(Integer)
    ancho_px: Mapped[int] = mapped_column(Integer)
    alto_px: Mapped[int] = mapped_column(Integer)
    coordenada_x: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    coordenada_y: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    ancho_impresion_cm: Mapped[Decimal] = mapped_column(Numeric(5, 2))
    rotacion_grados: Mapped[int] = mapped_column(Integer, default=0)
    fondo_removido: Mapped[bool] = mapped_column(Boolean, default=False)
    fecha_carga: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=ahora)

class GeneracionIA(Base):
    __tablename__ = "generacion_ia"

    id_generacion: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    prompt_texto: Mapped[str] = mapped_column(Text)
    estado_api: Mapped[str] = mapped_column(String(12))
    fecha_generacion: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=ahora)
    url_resultado: Mapped[str | None] = mapped_column(String(300), nullable=True)

class CupoIAPedido(Base):

    __tablename__ = "cupo_ia_pedido"

    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    usados: Mapped[int] = mapped_column(Integer, default=0)
    en_curso: Mapped[bool] = mapped_column(Boolean, default=False)
    bloqueado_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

class CupoIADiario(Base):

    __tablename__ = "cupo_ia_diario"

    fecha: Mapped[date] = mapped_column(Date, primary_key=True)
    usados: Mapped[int] = mapped_column(Integer, default=0)


class ImagenPedido(Base):
    __tablename__ = "imagen_pedido"

    id_imagen: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    origen: Mapped[str] = mapped_column(String(10))
    etiqueta: Mapped[str] = mapped_column(String(200))
    url_archivo: Mapped[str] = mapped_column(String(300))
    ancho_px: Mapped[int] = mapped_column(Integer)
    alto_px: Mapped[int] = mapped_column(Integer)
    fondo_removido: Mapped[bool] = mapped_column(Boolean, default=False)
    fecha_carga: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=ahora)
