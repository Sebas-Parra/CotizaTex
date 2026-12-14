"""Cálculo de ppp y validación de imágenes (RF-04)."""

import pytest

from app.imagenes import CalidadPpp, ErrorImagen, ancho_maximo_cm, calcular_ppp, clasificar_ppp, validar_imagen
from tests.conftest import imagen

MB = 1024 * 1024


@pytest.mark.parametrize(
    ("ancho_px", "ancho_cm", "esperado"),
    [
        (1181, 10, 299.97),  # casi 300 ppp a 10 cm
        (3543, 30, 299.98),
        (591, 10, 150.11),
        (1024, 30, 86.70),
        (2362, 20, 299.97),
    ],
)
def test_formula_ppp(ancho_px: int, ancho_cm: float, esperado: float) -> None:
    # ppp = ancho_px ÷ (ancho_impresion_cm ÷ 2,54)
    assert calcular_ppp(ancho_px, ancho_cm) == pytest.approx(esperado, abs=0.01)


@pytest.mark.parametrize(
    ("ppp", "calidad"),
    [
        (149.99, CalidadPpp.RECHAZADA),
        (150, CalidadPpp.ADVERTENCIA),
        (299.99, CalidadPpp.ADVERTENCIA),
        (300, CalidadPpp.OPTIMA),
        (600, CalidadPpp.OPTIMA),
    ],
)
def test_clasificacion_ppp(ppp: float, calidad: CalidadPpp) -> None:
    assert clasificar_ppp(ppp) == calidad


def test_ancho_maximo_para_150_ppp() -> None:
    assert ancho_maximo_cm(1024) == pytest.approx(17.34, abs=0.01)


def test_ancho_invalido() -> None:
    with pytest.raises(ValueError):
        calcular_ppp(1000, 0)


def test_acepta_png_y_jpg_por_contenido() -> None:
    assert validar_imagen(imagen(100, 50, "PNG"), 10 * MB).formato == "PNG"
    info = validar_imagen(imagen(100, 50, "JPEG"), 10 * MB)
    assert (info.formato, info.ancho_px, info.alto_px, info.extension) == ("JPEG", 100, 50, "jpg")


@pytest.mark.parametrize(
    "datos",
    [
        b"esto no es una imagen, aunque se llame logo.png",
        b"GIF89a" + b"\x00" * 50,
        b"\x89PNG\r\n\x1a\n" + b"basura",  # firma PNG pero contenido dañado
    ],
)
def test_rechaza_por_magic_bytes_o_contenido(datos: bytes) -> None:
    with pytest.raises(ErrorImagen) as e:
        validar_imagen(datos, 10 * MB)
    assert e.value.status_code == 415


def test_rechaza_vacio_y_mayor_a_10_mb() -> None:
    with pytest.raises(ErrorImagen):
        validar_imagen(b"", 10 * MB)
    with pytest.raises(ErrorImagen) as e:
        validar_imagen(b"\x89PNG\r\n\x1a\n" + b"0" * (10 * MB), 10 * MB)
    assert e.value.status_code == 413
