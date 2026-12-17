import logging
import uuid

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import almacen
from app.config import Settings
from app.esquemas import CupoOut, DisenoOut, GeneracionIn, GeneracionOut, UsarGeneracionIn, generacion_out
from app.ia.proveedor import ErrorProveedorIA, ProveedorIA
from app.imagenes import ErrorImagen, validar_imagen
from app.models import GeneracionIA, ImagenPedido
from app.ms1_cliente import ClienteMS1, pedido_propio_editable, validar_detalle
from app.seguridad import Usuario
from app.servicios import cupo_ia
from app.servicios.disenos_servicio import a_salida, registrar_diseno
from app.servicios.ejecucion import TiempoAgotado, con_timeout
from app.servicios.galeria_servicio import MAX_IMAGENES_PEDIDO, _sincronizar_generaciones

log = logging.getLogger(__name__)

MENSAJE_FALLO = (
    "El servicio de IA no está disponible en este momento. No se descontó tu intento; "
    "inténtalo más tarde o usa «Subir diseño»."
)


def generar_imagen_servicio(
    db: Session,
    ms1: ClienteMS1,
    s: Settings,
    proveedor: ProveedorIA,
    usuario: Usuario,
    entrada: GeneracionIn,
) -> GeneracionOut:
    pedido_propio_editable(ms1, usuario, str(entrada.id_pedido))
    _sincronizar_generaciones(db, s, entrada.id_pedido)
    total_galeria = (
        db.scalar(select(func.count()).select_from(ImagenPedido).where(ImagenPedido.id_pedido == entrada.id_pedido)) or 0
    )
    if total_galeria >= MAX_IMAGENES_PEDIDO:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Ya alcanzaste el máximo de {MAX_IMAGENES_PEDIDO} imágenes guardadas en este pedido. Elimina una para generar otra.",
        )

    try:
        cupo_ia.reservar(db, entrada.id_pedido, s.max_generaciones_por_pedido)
    except cupo_ia.CupoAgotado as e:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Alcanzaste el máximo de {s.max_generaciones_por_pedido} generaciones con IA para este pedido. Usa «Subir diseño».",
        ) from e
    except cupo_ia.GeneracionEnCurso as e:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Ya hay una generación en curso para este pedido; espera a que termine",
        ) from e

    dia = cupo_ia.hoy()
    try:
        cupo_ia.reservar_diario(db, s.ia_max_diario, dia)
    except cupo_ia.CupoDiarioAgotado as e:
        cupo_ia.liberar(db, entrada.id_pedido, devolver_intento=True)
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Se alcanzó el límite diario de generaciones con IA del sistema. No se descontó tu intento; "
            "vuelve mañana o usa «Subir diseño».",
        ) from e

    generacion = GeneracionIA(
        id_pedido=entrada.id_pedido,
        prompt_texto=entrada.prompt.strip(),
        estado_api="PENDIENTE",
    )
    db.add(generacion)
    db.commit()

    try:
        imagen = con_timeout(
            lambda: proveedor.generar(generacion.prompt_texto, s.ia_timeout_segundos),
            s.ia_timeout_segundos,
        )
        info = validar_imagen(imagen, s.max_bytes_archivo)
    except (ErrorProveedorIA, TiempoAgotado, ErrorImagen) as e:
        log.warning("Generación %s FALLIDA con %s: %r", generacion.id_generacion, proveedor.nombre, e)
        generacion.estado_api = "FALLIDA"
        db.commit()
        cupo_ia.liberar(db, entrada.id_pedido, devolver_intento=True)
        cupo_ia.devolver_diario(db, dia)
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, MENSAJE_FALLO) from e
    except Exception:
        generacion.estado_api = "FALLIDA"
        db.commit()
        cupo_ia.liberar(db, entrada.id_pedido, devolver_intento=True)
        cupo_ia.devolver_diario(db, dia)
        raise

    ruta = almacen.guardar(entrada.id_pedido, imagen, info.extension)
    generacion.url_resultado = ruta
    generacion.estado_api = "COMPLETADA"
    db.add(
        ImagenPedido(
            id_pedido=entrada.id_pedido,
            origen="IA",
            etiqueta=generacion.prompt_texto[:200],
            url_archivo=ruta,
            ancho_px=info.ancho_px,
            alto_px=info.alto_px,
            fondo_removido=False,
        )
    )
    db.commit()
    cupo_ia.liberar(db, entrada.id_pedido, devolver_intento=False)
    return generacion_out(generacion)


def consultar_cupo_servicio(
    db: Session, ms1: ClienteMS1, s: Settings, usuario: Usuario, id_pedido: uuid.UUID
) -> CupoOut:
    ms1.obtener_pedido(usuario, str(id_pedido))
    usados = cupo_ia.usados(db, id_pedido)
    generaciones = db.scalars(
        select(GeneracionIA)
        .where(GeneracionIA.id_pedido == id_pedido)
        .order_by(GeneracionIA.fecha_generacion.desc())
    ).all()
    return CupoOut(
        id_pedido=id_pedido,
        limite=s.max_generaciones_por_pedido,
        usados=usados,
        restantes=max(s.max_generaciones_por_pedido - usados, 0),
        generaciones=[generacion_out(g) for g in generaciones],
    )


def _generacion_completada(db: Session, id_generacion: uuid.UUID) -> GeneracionIA:
    g = db.get(GeneracionIA, id_generacion)
    if g is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Generación no encontrada")
    if g.estado_api != "COMPLETADA" or not g.url_resultado:
        raise HTTPException(status.HTTP_409_CONFLICT, "La generación no tiene imagen")
    return g


def obtener_imagen_generacion_servicio(
    db: Session, ms1: ClienteMS1, usuario: Usuario, id_generacion: uuid.UUID
) -> tuple[bytes, str]:
    g = _generacion_completada(db, id_generacion)
    ms1.obtener_pedido(usuario, str(g.id_pedido))
    tipo = "image/png" if g.url_resultado and g.url_resultado.endswith(".png") else "image/jpeg"
    try:
        contenido = almacen.leer(g.url_resultado or "")
    except FileNotFoundError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Archivo no encontrado") from e
    return contenido, tipo


def usar_generacion_servicio(
    db: Session,
    ms1: ClienteMS1,
    s: Settings,
    usuario: Usuario,
    id_generacion: uuid.UUID,
    entrada: UsarGeneracionIn,
) -> DisenoOut:
    g = _generacion_completada(db, id_generacion)
    pedido = pedido_propio_editable(ms1, usuario, str(g.id_pedido))
    validar_detalle(pedido, str(entrada.id_detalle), entrada.id_zona)
    try:
        datos = almacen.leer(g.url_resultado or "")
    except FileNotFoundError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Archivo no encontrado") from e
    diseno = registrar_diseno(
        db,
        s,
        datos=datos,
        id_pedido=g.id_pedido,
        id_detalle=entrada.id_detalle,
        id_zona=entrada.id_zona,
        ancho_cm=entrada.ancho_impresion_cm,
        origen="IA",
        permitir_baja=entrada.forzar,
    )
    return a_salida(diseno, s)
