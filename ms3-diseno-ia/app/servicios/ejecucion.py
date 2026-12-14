"""Ejecuta una llamada bloqueante con un límite de tiempo."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FuturoTimeout
from typing import TypeVar

T = TypeVar("T")

_ejecutor = ThreadPoolExecutor(max_workers=8, thread_name_prefix="ia")


class TiempoAgotado(Exception):
    pass


def con_timeout(funcion: Callable[[], T], segundos: float) -> T:
    futuro = _ejecutor.submit(funcion)
    try:
        return futuro.result(timeout=segundos)
    except FuturoTimeout as e:
        futuro.cancel()
        raise TiempoAgotado() from e
