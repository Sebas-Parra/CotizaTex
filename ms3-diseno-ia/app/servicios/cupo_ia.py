"""
RF-08: máximo 5 generaciones por pedido y una a la vez.
RNF-08: además, un máximo diario global para todo el sistema.

La reserva se hace con un único UPDATE condicional (atómico en PostgreSQL): solo incrementa
si quedan intentos y no hay otra generación en curso. Si el proveedor falla, se devuelve el intento.
"""

import uuid
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import CupoIADiario, CupoIAPedido

# Si un proceso muere a mitad de una generación, el bloqueo se libera solo pasado este tiempo.
BLOQUEO_MAXIMO = timedelta(minutes=2)


class CupoAgotado(Exception):
    pass


class GeneracionEnCurso(Exception):
    pass


class CupoDiarioAgotado(Exception):
    pass


ZONA_ECUADOR = ZoneInfo("America/Guayaquil")


def _asegurar_fila(db: Session, id_pedido: uuid.UUID) -> None:
    if db.get(CupoIAPedido, id_pedido) is not None:
        return
    try:
        db.add(CupoIAPedido(id_pedido=id_pedido, usados=0, en_curso=False))
        db.commit()
    except IntegrityError:  # otra petición la creó al mismo tiempo
        db.rollback()


def reservar(db: Session, id_pedido: uuid.UUID, limite: int) -> int:
    """Reserva un intento y bloquea el pedido. Devuelve el número de intentos usados."""
    _asegurar_fila(db, id_pedido)
    ahora = datetime.now(timezone.utc)
    resultado = db.execute(
        update(CupoIAPedido)
        .where(
            CupoIAPedido.id_pedido == id_pedido,
            CupoIAPedido.usados < limite,
            (CupoIAPedido.en_curso.is_(False)) | (CupoIAPedido.bloqueado_en < ahora - BLOQUEO_MAXIMO),
        )
        .values(usados=CupoIAPedido.usados + 1, en_curso=True, bloqueado_en=ahora)
        .returning(CupoIAPedido.usados)
    ).first()
    db.commit()
    if resultado is not None:
        return int(resultado[0])
    actual = db.get(CupoIAPedido, id_pedido, populate_existing=True)
    if actual is not None and actual.usados >= limite:
        raise CupoAgotado()
    raise GeneracionEnCurso()


def liberar(db: Session, id_pedido: uuid.UUID, devolver_intento: bool) -> None:
    """Quita el bloqueo; si la generación falló, no se descuenta el intento."""
    valores: dict[str, object] = {"en_curso": False, "bloqueado_en": None}
    if devolver_intento:
        valores["usados"] = CupoIAPedido.usados - 1
    db.execute(update(CupoIAPedido).where(CupoIAPedido.id_pedido == id_pedido).values(**valores))
    db.commit()


def usados(db: Session, id_pedido: uuid.UUID) -> int:
    cupo = db.get(CupoIAPedido, id_pedido, populate_existing=True)
    return cupo.usados if cupo else 0


def hoy() -> date:
    return datetime.now(ZONA_ECUADOR).date()


def reservar_diario(db: Session, limite: int, dia: date | None = None) -> int:
    """Reserva una generación del cupo global del día con un UPDATE condicional (atómico)."""
    dia = dia or hoy()
    if db.get(CupoIADiario, dia) is None:
        try:
            db.add(CupoIADiario(fecha=dia, usados=0))
            db.commit()
        except IntegrityError:
            db.rollback()
    resultado = db.execute(
        update(CupoIADiario)
        .where(CupoIADiario.fecha == dia, CupoIADiario.usados < limite)
        .values(usados=CupoIADiario.usados + 1)
        .returning(CupoIADiario.usados)
    ).first()
    db.commit()
    if resultado is None:
        raise CupoDiarioAgotado()
    return int(resultado[0])


def devolver_diario(db: Session, dia: date) -> None:
    db.execute(update(CupoIADiario).where(CupoIADiario.fecha == dia, CupoIADiario.usados > 0).values(usados=CupoIADiario.usados - 1))
    db.commit()
