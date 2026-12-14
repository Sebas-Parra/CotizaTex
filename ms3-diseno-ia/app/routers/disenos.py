"""RF-03 y RF-04: carga de diseños, validación de ppp, quitar fondo y configuración de la vista previa."""

import uuid
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import almacen
from app.config import Settings, get_settings
from app.db import get_db
from app.esquemas import ConfiguracionIn, DisenoOut, diseno_out
from app.imagenes import (
    CalidadPpp,
    ErrorImagen,
    ancho_maximo_cm,
    calcular_ppp,
    clasificar_ppp,
    quitar_fondo,
    validar_imagen,
)
from app.models import DisenoPrenda
from app.ms1_cliente import ClienteMS1Dep, pedido_propio_editable, validar_detalle
from app.seguridad import ClienteDep, Usuario, UsuarioDep

router = APIRouter(prefix="/disenos", tags=["Diseños (RF-03, RF-04)"])

DbDep = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


def evaluar_ppp(ancho_px: int, ancho_cm: float, s: Settings) -> tuple[int, CalidadPpp]:
    """Calcula los ppp al tamaño de impresión y rechaza (422) si son menores al mínimo."""
    ppp = calcular_ppp(ancho_px, ancho_cm)
    calidad = clasificar_ppp(ppp, s.ppp_minimo, s.ppp_recomendado)
    if calidad == CalidadPpp.RECHAZADA:
        maximo = ancho_maximo_cm(ancho_px, s.ppp_minimo)
        sugerencia = (
            f" Reduce el ancho a {maximo:.1f} cm o menos." if maximo >= s.ancho_min_cm else " Sube una imagen más grande."
        )
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Resolución insuficiente: {ppp:.0f} ppp a {ancho_cm:g} cm (mínimo {s.ppp_minimo:.0f} ppp).{sugerencia}",
        )
    return round(ppp), calidad


def a_salida(d: DisenoPrenda, s: Settings) -> DisenoOut:
    calidad = clasificar_ppp(d.resolucion_dpi, s.ppp_minimo, s.ppp_recomendado)
    return diseno_out(d, calidad, ancho_maximo_cm(d.ancho_px, s.ppp_minimo))


def registrar_diseno(
    db: Session,
    s: Settings,
    *,
    datos: bytes,
    id_pedido: uuid.UUID,
    id_detalle: uuid.UUID,
    id_zona: int,
    ancho_cm: float,
    origen: str,
) -> DisenoPrenda:
    """Valida la imagen, guarda el archivo y reemplaza el diseño previo de ese detalle y zona."""
    try:
        info = validar_imagen(datos, s.max_bytes_archivo)
    except ErrorImagen as e:
        raise HTTPException(e.status_code, str(e)) from e
    ppp, _ = evaluar_ppp(info.ancho_px, ancho_cm, s)

    previos = db.scalars(
        select(DisenoPrenda).where(DisenoPrenda.id_detalle == id_detalle, DisenoPrenda.id_zona == id_zona)
    ).all()
    for previo in previos:
        almacen.eliminar(previo.url_archivo)
        db.delete(previo)

    diseno = DisenoPrenda(
        id_pedido=id_pedido,
        id_detalle=id_detalle,
        id_zona=id_zona,
        origen_diseno=origen,
        url_archivo=almacen.guardar(id_pedido, datos, info.extension),
        resolucion_dpi=ppp,
        ancho_px=info.ancho_px,
        alto_px=info.alto_px,
        coordenada_x=Decimal("50"),
        coordenada_y=Decimal("40"),
        ancho_impresion_cm=Decimal(str(ancho_cm)),
        fondo_removido=False,
    )
    db.add(diseno)
    db.commit()
    db.refresh(diseno)
    return diseno


def cargar_diseno(db: Session, id_diseno: uuid.UUID) -> DisenoPrenda:
    diseno = db.get(DisenoPrenda, id_diseno)
    if diseno is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Diseño no encontrado")
    return diseno


def diseno_editable(db: Session, ms1: ClienteMS1Dep, usuario: Usuario, id_diseno: uuid.UUID) -> DisenoPrenda:
    diseno = cargar_diseno(db, id_diseno)
    pedido_propio_editable(ms1, usuario, str(diseno.id_pedido))
    return diseno


@router.post("", status_code=status.HTTP_201_CREATED, summary="Sube un diseño PNG/JPG ≤ 10 MB (rechaza < 150 ppp)")
def subir_diseno(
    usuario: ClienteDep,
    ms1: ClienteMS1Dep,
    db: DbDep,
    s: SettingsDep,
    archivo: Annotated[UploadFile, File(description="PNG o JPG, máximo 10 MB")],
    id_pedido: Annotated[uuid.UUID, Form()],
    id_detalle: Annotated[uuid.UUID, Form()],
    id_zona: Annotated[int, Form()],
    ancho_impresion_cm: Annotated[float, Form(ge=10, le=30)] = 10,
) -> DisenoOut:
    pedido = pedido_propio_editable(ms1, usuario, str(id_pedido))
    validar_detalle(pedido, str(id_detalle), id_zona)
    datos = archivo.file.read(s.max_bytes_archivo + 1)
    diseno = registrar_diseno(
        db, s, datos=datos, id_pedido=id_pedido, id_detalle=id_detalle, id_zona=id_zona,
        ancho_cm=ancho_impresion_cm, origen="SUBIDO",
    )
    return a_salida(diseno, s)


@router.get("", summary="Diseños de un pedido (dueño, ADMIN o PRODUCCION)")
def listar_disenos(
    usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_pedido: Annotated[uuid.UUID, Query()]
) -> list[DisenoOut]:
    ms1.obtener_pedido(usuario, str(id_pedido))  # MS1 decide si el usuario puede ver el pedido
    disenos = db.scalars(
        select(DisenoPrenda).where(DisenoPrenda.id_pedido == id_pedido).order_by(DisenoPrenda.fecha_carga)
    ).all()
    return [a_salida(d, s) for d in disenos]


@router.get("/{id_diseno}", summary="Detalle de un diseño")
def obtener_diseno(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_diseno: uuid.UUID) -> DisenoOut:
    diseno = cargar_diseno(db, id_diseno)
    ms1.obtener_pedido(usuario, str(diseno.id_pedido))
    return a_salida(diseno, s)


@router.get("/{id_diseno}/archivo", summary="Descarga autenticada del archivo (no hay carpeta pública)")
def descargar_archivo(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, id_diseno: uuid.UUID) -> Response:
    diseno = cargar_diseno(db, id_diseno)
    ms1.obtener_pedido(usuario, str(diseno.id_pedido))
    tipo = "image/png" if diseno.url_archivo.endswith(".png") else "image/jpeg"
    extension = diseno.url_archivo.rsplit(".", 1)[-1]
    return Response(
        content=almacen.leer(diseno.url_archivo),
        media_type=tipo,
        headers={
            "Content-Disposition": f'inline; filename="diseno-{str(id_diseno)[:8]}.{extension}"',
            "Cache-Control": "private, max-age=60",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.patch("/{id_diseno}/configuracion", summary="RF-03: guarda posición y tamaño (10–30 cm); recalcula ppp")
def configurar(
    usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_diseno: uuid.UUID, cambios: ConfiguracionIn
) -> DisenoOut:
    diseno = diseno_editable(db, ms1, usuario, id_diseno)
    ppp, _ = evaluar_ppp(diseno.ancho_px, cambios.ancho_impresion_cm, s)
    if cambios.id_zona is not None:
        diseno.id_zona = cambios.id_zona
    diseno.coordenada_x = Decimal(str(round(cambios.coordenada_x, 2)))
    diseno.coordenada_y = Decimal(str(round(cambios.coordenada_y, 2)))
    diseno.ancho_impresion_cm = Decimal(str(round(cambios.ancho_impresion_cm, 2)))
    diseno.resolucion_dpi = ppp
    db.commit()
    return a_salida(diseno, s)


@router.post("/{id_diseno}/quitar-fondo", summary="RF-04: elimina el fondo uniforme (PNG con transparencia)")
def quitar_fondo_diseno(usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_diseno: uuid.UUID) -> DisenoOut:
    diseno = diseno_editable(db, ms1, usuario, id_diseno)
    try:
        png = quitar_fondo(almacen.leer(diseno.url_archivo))
    except ErrorImagen as e:
        raise HTTPException(e.status_code, str(e)) from e
    anterior = diseno.url_archivo
    diseno.url_archivo = almacen.guardar(diseno.id_pedido, png, "png")
    diseno.fondo_removido = True
    db.commit()
    almacen.eliminar(anterior)
    return a_salida(diseno, s)


@router.delete("/{id_diseno}", status_code=status.HTTP_204_NO_CONTENT, summary="Elimina el diseño")
def eliminar_diseno(usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, id_diseno: uuid.UUID) -> None:
    diseno = diseno_editable(db, ms1, usuario, id_diseno)
    almacen.eliminar(diseno.url_archivo)
    db.delete(diseno)
    db.commit()
