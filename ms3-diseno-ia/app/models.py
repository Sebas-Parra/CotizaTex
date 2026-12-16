"""Esquema diseno del Microservicio 3. Nombres según el diagrama E-R del proyecto."""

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
    id_detalle: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)  # detalle de MS1 (sin FK física)
    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)  # (nuevo) para listar y validar pertenencia
    id_zona: Mapped[int] = mapped_column(Integer)  # (nuevo) zona de MS1 donde va el diseño
    origen_diseno: Mapped[str] = mapped_column(String(10))  # SUBIDO | IA
    url_archivo: Mapped[str] = mapped_column(String(300))  # ruta interna en el volumen de uploads
    resolucion_dpi: Mapped[int] = mapped_column(Integer)  # ppp efectivos al tamaño de impresión
    ancho_px: Mapped[int] = mapped_column(Integer)
    alto_px: Mapped[int] = mapped_column(Integer)
    coordenada_x: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)  # % del área
    coordenada_y: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    ancho_impresion_cm: Mapped[Decimal] = mapped_column(Numeric(5, 2))  # (nuevo)
    fondo_removido: Mapped[bool] = mapped_column(Boolean, default=False)  # (nuevo)
    fecha_carga: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=ahora)  # (nuevo)


class GeneracionIA(Base):
    __tablename__ = "generacion_ia"

    id_generacion: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, index=True)
    prompt_texto: Mapped[str] = mapped_column(Text)
    estado_api: Mapped[str] = mapped_column(String(12))  # PENDIENTE | COMPLETADA | FALLIDA
    fecha_generacion: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=ahora)
    url_resultado: Mapped[str | None] = mapped_column(String(300), nullable=True)


class CupoIAPedido(Base):
    """(nuevo) Contador atómico de generaciones por pedido y bloqueo de una generación a la vez."""

    __tablename__ = "cupo_ia_pedido"

    id_pedido: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True)
    usados: Mapped[int] = mapped_column(Integer, default=0)
    en_curso: Mapped[bool] = mapped_column(Boolean, default=False)
    bloqueado_en: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CupoIADiario(Base):
    """(nuevo) RNF-08: contador atómico de generaciones con IA por día (hora de Ecuador) para todo el sistema."""

    __tablename__ = "cupo_ia_diario"

    fecha: Mapped[date] = mapped_column(Date, primary_key=True)
    usados: Mapped[int] = mapped_column(Integer, default=0)
