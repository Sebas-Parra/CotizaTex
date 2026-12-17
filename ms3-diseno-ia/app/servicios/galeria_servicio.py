import logging
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import almacen
from app.config import Settings
from app.esquemas import DisenoOut, ImagenGaleriaOut, UsarImagenGaleriaIn, imagen_galeria_out
from app.imagenes import ErrorImagen, quitar_fondo, validar_imagen
from app.models import DisenoPrenda, GeneracionIA, ImagenPedido
from app.ms1_cliente import ClienteMS1, pedido_propio_editable, validar_detalle
from app.seguridad import Usuario
from app.servicios.disenos_servicio import a_salida, registrar_diseno

log = logging.getLogger(__name__)

MAX_IMAGENES_PEDIDO = 10
ARCHIVO_NO_ENCONTRADO = "Archivo no encontrado"


def _sincronizar_generaciones(db: Session, s: Settings, id_pedido: uuid.UUID) -> None:
    existentes_urls = set(
        db.scalars(select(ImagenPedido.url_archivo).where(ImagenPedido.id_pedido == id_pedido)).all()
    )
    generaciones = db.scalars(
        select(GeneracionIA).where(
            GeneracionIA.id_pedido == id_pedido,
            GeneracionIA.estado_api == "COMPLETADA",
            GeneracionIA.url_resultado.is_not(None),
        )
    ).all()
    agregadas = False
    for g in generaciones:
        if not g.url_resultado or g.url_resultado in existentes_urls:
            continue
        try:
            datos = almacen.leer(g.url_resultado)
            info = validar_imagen(datos, s.max_bytes_archivo)
        except (FileNotFoundError, ErrorImagen):
            continue
        db.add(
            ImagenPedido(
                id_pedido=id_pedido,
                origen="IA",
                etiqueta=g.prompt_texto[:200],
                url_archivo=g.url_resultado,
                ancho_px=info.ancho_px,
                alto_px=info.alto_px,
                fondo_removido=False,
                fecha_carga=g.fecha_generacion,
            )
        )
        existentes_urls.add(g.url_resultado)
        agregadas = True
    if agregadas:
        db.commit()


def _cargar_imagen(db: Session, id_imagen: uuid.UUID) -> ImagenPedido:
    img = db.get(ImagenPedido, id_imagen)
    if img is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Imagen no encontrada")
    return img


def listar_galeria_servicio(
    db: Session, ms1: ClienteMS1, s: Settings, usuario: Usuario, id_pedido: uuid.UUID
) -> list[ImagenGaleriaOut]:
    ms1.obtener_pedido(usuario, str(id_pedido))
    _sincronizar_generaciones(db, s, id_pedido)
    imagenes = db.scalars(
        select(ImagenPedido).where(ImagenPedido.id_pedido == id_pedido).order_by(ImagenPedido.fecha_carga.desc())
    ).all()
    return [imagen_galeria_out(img) for img in imagenes]


def subir_galeria_servicio(
    db: Session,
    ms1: ClienteMS1,
    s: Settings,
    usuario: Usuario,
    *,
    datos: bytes,
    id_pedido: uuid.UUID,
    nombre_archivo: str,
) -> ImagenGaleriaOut:
    pedido_propio_editable(ms1, usuario, str(id_pedido))
    _sincronizar_generaciones(db, s, id_pedido)
    total = (
        db.scalar(select(func.count()).select_from(ImagenPedido).where(ImagenPedido.id_pedido == id_pedido)) or 0
    )
    if total >= MAX_IMAGENES_PEDIDO:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Ya alcanzaste el máximo de {MAX_IMAGENES_PEDIDO} imágenes guardadas en este pedido. Elimina una para subir otra.",
        )
    try:
        info = validar_imagen(datos, s.max_bytes_archivo)
    except ErrorImagen as e:
        raise HTTPException(e.status_code, str(e)) from e

    etiqueta = (nombre_archivo or "Imagen subida").strip()[:200] or "Imagen subida"
    img = ImagenPedido(
        id_pedido=id_pedido,
        origen="SUBIDO",
        etiqueta=etiqueta,
        url_archivo=almacen.guardar(id_pedido, datos, info.extension),
        ancho_px=info.ancho_px,
        alto_px=info.alto_px,
        fondo_removido=False,
    )
    db.add(img)
    db.commit()
    db.refresh(img)
    return imagen_galeria_out(img)


def obtener_archivo_galeria_servicio(
    db: Session, ms1: ClienteMS1, usuario: Usuario, id_imagen: uuid.UUID
) -> tuple[bytes, str, str]:
    img = _cargar_imagen(db, id_imagen)
    ms1.obtener_pedido(usuario, str(img.id_pedido))
    tipo = "image/png" if img.url_archivo.endswith(".png") else "image/jpeg"
    extension = img.url_archivo.rsplit(".", 1)[-1]
    try:
        contenido = almacen.leer(img.url_archivo)
    except FileNotFoundError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ARCHIVO_NO_ENCONTRADO) from e
    return contenido, tipo, extension


def quitar_fondo_galeria_servicio(
    db: Session, ms1: ClienteMS1, s: Settings, usuario: Usuario, id_imagen: uuid.UUID
) -> ImagenGaleriaOut:
    img = _cargar_imagen(db, id_imagen)
    pedido_propio_editable(ms1, usuario, str(img.id_pedido))
    try:
        png = quitar_fondo(almacen.leer(img.url_archivo))
        info = validar_imagen(png, s.max_bytes_archivo)
    except FileNotFoundError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ARCHIVO_NO_ENCONTRADO) from e
    except ErrorImagen as e:
        raise HTTPException(e.status_code, str(e)) from e

    anterior = img.url_archivo
    img.url_archivo = almacen.guardar(img.id_pedido, png, "png")
    img.ancho_px = info.ancho_px
    img.alto_px = info.alto_px
    img.fondo_removido = True
    db.commit()
    db.refresh(img)

    en_uso = (
        db.scalar(select(func.count()).select_from(DisenoPrenda).where(DisenoPrenda.url_archivo == anterior)) or 0
    ) + (
        db.scalar(select(func.count()).select_from(GeneracionIA).where(GeneracionIA.url_resultado == anterior)) or 0
    )
    if en_uso == 0:
        almacen.eliminar(anterior)
    return imagen_galeria_out(img)


def usar_imagen_galeria_servicio(
    db: Session,
    ms1: ClienteMS1,
    s: Settings,
    usuario: Usuario,
    id_imagen: uuid.UUID,
    entrada: UsarImagenGaleriaIn,
) -> DisenoOut:
    img = _cargar_imagen(db, id_imagen)
    pedido = pedido_propio_editable(ms1, usuario, str(img.id_pedido))
    validar_detalle(pedido, str(entrada.id_detalle), entrada.id_zona)
    try:
        datos = almacen.leer(img.url_archivo)
    except FileNotFoundError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, ARCHIVO_NO_ENCONTRADO) from e
    diseno = registrar_diseno(
        db,
        s,
        datos=datos,
        id_pedido=img.id_pedido,
        id_detalle=entrada.id_detalle,
        id_zona=entrada.id_zona,
        ancho_cm=entrada.ancho_impresion_cm,
        origen=img.origen,
        permitir_baja=entrada.forzar,
        fondo_removido=img.fondo_removido,
    )
    return a_salida(diseno, s)


def eliminar_imagen_galeria_servicio(
    db: Session, ms1: ClienteMS1, usuario: Usuario, id_imagen: uuid.UUID
) -> None:
    img = _cargar_imagen(db, id_imagen)
    pedido_propio_editable(ms1, usuario, str(img.id_pedido))
    ruta = img.url_archivo
    db.delete(img)
    db.commit()

    en_uso = (
        db.scalar(select(func.count()).select_from(DisenoPrenda).where(DisenoPrenda.url_archivo == ruta)) or 0
    ) + (
        db.scalar(select(func.count()).select_from(GeneracionIA).where(GeneracionIA.url_resultado == ruta)) or 0
    )
    if en_uso == 0:
        almacen.eliminar(ruta)
    log.info("AUDIT IMAGEN_GALERIA_ELIMINADA id_imagen=%s id_pedido=%s usuario=%s", id_imagen, img.id_pedido, usuario.id)
