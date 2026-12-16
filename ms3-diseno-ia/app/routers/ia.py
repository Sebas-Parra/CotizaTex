"""RF-08: diseño con IA, máximo 5 generaciones por pedido (contador atómico)."""

import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import almacen
from app.config import Settings, get_settings
from app.db import get_db
from app.esquemas import CupoOut, DisenoOut, GeneracionIn, GeneracionOut, UsarGeneracionIn, generacion_out
from app.ia.proveedor import ErrorProveedorIA, ProveedorDep
from app.imagenes import ErrorImagen, validar_imagen
from app.models import GeneracionIA
from app.ms1_cliente import ClienteMS1Dep, pedido_propio_editable, validar_detalle
from app.routers.disenos import a_salida, registrar_diseno
from app.seguridad import ClienteDep, UsuarioDep
from app.servicios import cupo_ia
from app.servicios.ejecucion import TiempoAgotado, con_timeout

log = logging.getLogger(__name__)
router = APIRouter(prefix="/ia", tags=["Diseño con IA (RF-08)"])

DbDep = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]

MENSAJE_FALLO = (
    "El servicio de IA no está disponible en este momento. No se descontó tu intento; "
    "inténtalo más tarde o usa «Subir diseño»."
)


@router.post("/generaciones", status_code=status.HTTP_201_CREATED, summary="Genera un diseño con IA (máx. 5 por pedido)")
def generar(
    usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, proveedor: ProveedorDep, entrada: GeneracionIn
) -> GeneracionOut:
    pedido_propio_editable(ms1, usuario, str(entrada.id_pedido))

    try:
        cupo_ia.reservar(db, entrada.id_pedido, s.max_generaciones_por_pedido)
    except cupo_ia.CupoAgotado as e:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Alcanzaste el máximo de {s.max_generaciones_por_pedido} generaciones con IA para este pedido. Usa «Subir diseño».",
        ) from e
    except cupo_ia.GeneracionEnCurso as e:
        raise HTTPException(status.HTTP_409_CONFLICT, "Ya hay una generación en curso para este pedido; espera a que termine") from e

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

    generacion = GeneracionIA(id_pedido=entrada.id_pedido, prompt_texto=entrada.prompt.strip(), estado_api="PENDIENTE")
    db.add(generacion)
    db.commit()

    try:
        imagen = con_timeout(lambda: proveedor.generar(generacion.prompt_texto, s.ia_timeout_segundos), s.ia_timeout_segundos)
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

    generacion.url_resultado = almacen.guardar(entrada.id_pedido, imagen, info.extension)
    generacion.estado_api = "COMPLETADA"
    db.commit()
    cupo_ia.liberar(db, entrada.id_pedido, devolver_intento=False)
    return generacion_out(generacion)


@router.get("/pedidos/{id_pedido}/cupo", summary="Intentos usados y restantes («te quedan N de 5»)")
def cupo(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_pedido: uuid.UUID) -> CupoOut:
    ms1.obtener_pedido(usuario, str(id_pedido))
    usados = cupo_ia.usados(db, id_pedido)
    generaciones = db.scalars(
        select(GeneracionIA).where(GeneracionIA.id_pedido == id_pedido).order_by(GeneracionIA.fecha_generacion.desc())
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


@router.get("/generaciones/{id_generacion}/imagen", summary="Imagen generada")
def imagen(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, id_generacion: uuid.UUID) -> Response:
    g = _generacion_completada(db, id_generacion)
    ms1.obtener_pedido(usuario, str(g.id_pedido))
    tipo = "image/png" if g.url_resultado and g.url_resultado.endswith(".png") else "image/jpeg"
    return Response(content=almacen.leer(g.url_resultado or ""), media_type=tipo, headers={"Cache-Control": "private, max-age=300"})


@router.post(
    "/generaciones/{id_generacion}/usar",
    status_code=status.HTTP_201_CREATED,
    summary="Convierte la imagen generada en el diseño (origen IA) de un detalle y zona",
)
def usar(
    usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_generacion: uuid.UUID, entrada: UsarGeneracionIn
) -> DisenoOut:
    g = _generacion_completada(db, id_generacion)
    pedido = pedido_propio_editable(ms1, usuario, str(g.id_pedido))
    validar_detalle(pedido, str(entrada.id_detalle), entrada.id_zona)
    diseno = registrar_diseno(
        db, s, datos=almacen.leer(g.url_resultado or ""), id_pedido=g.id_pedido, id_detalle=entrada.id_detalle,
        id_zona=entrada.id_zona, ancho_cm=entrada.ancho_impresion_cm, origen="IA",
    )
    return a_salida(diseno, s)
