"""
Atomicidad del límite de IA contra PostgreSQL real (servicio postgres-test del compose).
Se ejecuta si existe TEST_PG_URL, p. ej.:
TEST_PG_URL=postgresql+psycopg://test:test@localhost:5433/cotizatex_test pytest tests/test_cupo_postgres.py
"""

import os
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

from app.models import CupoIAPedido
from app.servicios import cupo_ia

URL = os.environ.get("TEST_PG_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_PG_URL no definido (requiere postgres-test)")


@pytest.fixture(scope="module")
def sesiones():
    engine = create_engine(URL or "", pool_size=20)
    with engine.begin() as con:
        con.execute(text("CREATE SCHEMA IF NOT EXISTS diseno_test"))
    engine = create_engine(URL or "", pool_size=20, connect_args={"options": "-csearch_path=diseno_test"})
    CupoIAPedido.__table__.create(engine, checkfirst=True)
    yield sessionmaker(bind=engine, expire_on_commit=False)
    CupoIAPedido.__table__.drop(engine)


def test_40_hilos_simultaneos_solo_5_reservas_exitosas(sesiones) -> None:
    id_pedido = uuid.uuid4()
    barrera = threading.Barrier(40)
    exitos: list[int] = []

    def intentar(_: int) -> None:
        with sesiones() as db:
            barrera.wait()  # todos disparan el UPDATE al mismo tiempo
            try:
                exitos.append(cupo_ia.reservar(db, id_pedido, 5))
            except (cupo_ia.CupoAgotado, cupo_ia.GeneracionEnCurso):
                pass

    with ThreadPoolExecutor(max_workers=40) as ex:
        list(ex.map(intentar, range(40)))

    # Una generación a la vez: solo una reserva gana mientras el pedido está bloqueado
    assert exitos == [1]
    with sesiones() as db:
        assert cupo_ia.usados(db, id_pedido) == 1


def test_reservas_secuenciales_concurrentes_nunca_superan_5(sesiones) -> None:
    id_pedido = uuid.uuid4()

    def intentar(_: int) -> bool:
        with sesiones() as db:
            try:
                cupo_ia.reservar(db, id_pedido, 5)
            except (cupo_ia.CupoAgotado, cupo_ia.GeneracionEnCurso):
                return False
            cupo_ia.liberar(db, id_pedido, devolver_intento=False)
            return True

    with ThreadPoolExecutor(max_workers=20) as ex:
        resultados = list(ex.map(intentar, range(200)))
    assert sum(resultados) == 5
    with sesiones() as db:
        assert cupo_ia.usados(db, id_pedido) == 5
