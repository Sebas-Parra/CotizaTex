import logging
import uuid
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import almacen
from app.config import Settings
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
from app.ms1_cliente import ClienteMS1, pedido_propio_editable, validar_detalle
from app.seguridad import Usuario

log = logging.getLogger(__name__)


def evaluar_ppp(ancho_px: int, ancho_cm: float, s: Settings, permitir_baja: bool = False) -> tuple[int, CalidadPpp]:
    ppp = calcular_ppp(ancho_px, ancho_cm)
    calidad = clasificar_ppp(ppp, s.ppp_minimo, s.ppp_recomendado)
    if calidad == CalidadPpp.RECHAZADA and not permitir_baja:
        maximo = ancho_maximo_cm(ancho_px, s.ppp_minimo)
        sugerencia = (
            f" Se recomienda reducir el ancho a {maximo:.1f} cm o menos." if maximo >= s.ancho_min_cm else " Sube una imagen más grande."
        )
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            f"Esta imagen tiene baja nitidez para imprimirse a {ancho_cm:g} cm y podría verse borrosa.{sugerencia}",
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
    permitir_baja: bool = False,
    fondo_removido: bool = False,
) -> DisenoPrenda:
    try:
        info = validar_imagen(datos, s.max_bytes_archivo)
    except ErrorImagen as e:
        raise HTTPException(e.status_code, str(e)) from e
    ppp, _ = evaluar_ppp(info.ancho_px, ancho_cm, s, permitir_baja=permitir_baja)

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
        fondo_removido=fondo_removido,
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


def diseno_editable(db: Session, ms1: ClienteMS1, usuario: Usuario, id_diseno: uuid.UUID) -> tuple[DisenoPrenda, dict]:
    diseno = cargar_diseno(db, id_diseno)
    pedido = pedido_propio_editable(ms1, usuario, str(diseno.id_pedido))
    return diseno, pedido


def subir_diseno_servicio(
    db: Session,
    ms1: ClienteMS1,
    s: Settings,
    usuario: Usuario,
    *,
    datos: bytes,
    id_pedido: uuid.UUID,
    id_detalle: uuid.UUID,
    id_zona: int,
    ancho_impresion_cm: float,
    forzar: bool = False,
) -> DisenoOut:
    pedido = pedido_propio_editable(ms1, usuario, str(id_pedido))
    validar_detalle(pedido, str(id_detalle), id_zona)
    diseno = registrar_diseno(
        db,
        s,
        datos=datos,
        id_pedido=id_pedido,
        id_detalle=id_detalle,
        id_zona=id_zona,
        ancho_cm=ancho_impresion_cm,
        origen="SUBIDO",
        permitir_baja=forzar,
    )
    return a_salida(diseno, s)


def listar_disenos_servicio(
    db: Session, ms1: ClienteMS1, s: Settings, usuario: Usuario, id_pedido: uuid.UUID
) -> list[DisenoOut]:
    ms1.obtener_pedido(usuario, str(id_pedido))
    disenos = db.scalars(
        select(DisenoPrenda).where(DisenoPrenda.id_pedido == id_pedido).order_by(DisenoPrenda.fecha_carga)
    ).all()
    return [a_salida(d, s) for d in disenos]


def obtener_diseno_servicio(
    db: Session, ms1: ClienteMS1, s: Settings, usuario: Usuario, id_diseno: uuid.UUID
) -> DisenoOut:
    diseno = cargar_diseno(db, id_diseno)
    ms1.obtener_pedido(usuario, str(diseno.id_pedido))
    return a_salida(diseno, s)


def obtener_archivo_diseno(
    db: Session, ms1: ClienteMS1, usuario: Usuario, id_diseno: uuid.UUID
) -> tuple[bytes, str, str]:
    diseno = cargar_diseno(db, id_diseno)
    ms1.obtener_pedido(usuario, str(diseno.id_pedido))
    tipo = "image/png" if diseno.url_archivo.endswith(".png") else "image/jpeg"
    extension = diseno.url_archivo.rsplit(".", 1)[-1]
    try:
        contenido = almacen.leer(diseno.url_archivo)
    except FileNotFoundError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Archivo no encontrado") from e
    return contenido, tipo, extension


def actualizar_configuracion_servicio(
    db: Session,
    ms1: ClienteMS1,
    s: Settings,
    usuario: Usuario,
    id_diseno: uuid.UUID,
    cambios: ConfiguracionIn,
) -> DisenoOut:
    diseno, pedido = diseno_editable(db, ms1, usuario, id_diseno)
    ppp, _ = evaluar_ppp(diseno.ancho_px, cambios.ancho_impresion_cm, s, permitir_baja=cambios.forzar)
    if cambios.id_zona is not None:
        validar_detalle(pedido, str(diseno.id_detalle), cambios.id_zona)
        diseno.id_zona = cambios.id_zona
    diseno.coordenada_x = Decimal(str(round(cambios.coordenada_x, 2)))
    diseno.coordenada_y = Decimal(str(round(cambios.coordenada_y, 2)))
    diseno.ancho_impresion_cm = Decimal(str(round(cambios.ancho_impresion_cm, 2)))
    diseno.rotacion_grados = cambios.rotacion_grados
    diseno.resolucion_dpi = ppp
    db.commit()
    return a_salida(diseno, s)


def quitar_fondo_servicio(
    db: Session, ms1: ClienteMS1, s: Settings, usuario: Usuario, id_diseno: uuid.UUID
) -> DisenoOut:
    diseno, _ = diseno_editable(db, ms1, usuario, id_diseno)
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


def eliminar_diseno_servicio(db: Session, ms1: ClienteMS1, usuario: Usuario, id_diseno: uuid.UUID) -> None:
    diseno, pedido = diseno_editable(db, ms1, usuario, id_diseno)
    if pedido.get("estado") == "Por revisar":
        total = db.scalar(
            select(func.count()).select_from(DisenoPrenda).where(DisenoPrenda.id_pedido == diseno.id_pedido)
        ) or 0
        if total <= 1:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "No puedes eliminar el último diseño de un pedido en revisión",
            )
    almacen.eliminar(diseno.url_archivo)
    db.delete(diseno)
    db.commit()
    log.info("AUDIT DISENO_ELIMINADO id_diseno=%s id_pedido=%s usuario=%s", id_diseno, diseno.id_pedido, usuario.id)
