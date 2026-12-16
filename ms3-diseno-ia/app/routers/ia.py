import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.esquemas import CupoOut, DisenoOut, GeneracionIn, GeneracionOut, UsarGeneracionIn
from app.ia.proveedor import ProveedorDep
from app.ms1_cliente import ClienteMS1Dep
from app.seguridad import ClienteDep, UsuarioDep
from app.servicios import ia_servicio

router = APIRouter(prefix="/ia", tags=["Diseño con IA (RF-08)"])

DbDep = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


@router.post("/generaciones", status_code=status.HTTP_201_CREATED, summary="Genera un diseño con IA (máx. 5 por pedido)")
def generar(
    usuario: ClienteDep,
    ms1: ClienteMS1Dep,
    db: DbDep,
    s: SettingsDep,
    proveedor: ProveedorDep,
    entrada: GeneracionIn,
) -> GeneracionOut:
    return ia_servicio.generar_imagen_servicio(db, ms1, s, proveedor, usuario, entrada)


@router.get("/pedidos/{id_pedido}/cupo", summary="Intentos usados y restantes («te quedan N de 5»)")
def cupo(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_pedido: uuid.UUID) -> CupoOut:
    return ia_servicio.consultar_cupo_servicio(db, ms1, s, usuario, id_pedido)


@router.get("/generaciones/{id_generacion}/imagen", summary="Imagen generada")
def imagen(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, id_generacion: uuid.UUID) -> Response:
    contenido, tipo = ia_servicio.obtener_imagen_generacion_servicio(db, ms1, usuario, id_generacion)
    return Response(
        content=contenido,
        media_type=tipo,
        headers={"Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff"},
    )


@router.post(
    "/generaciones/{id_generacion}/usar",
    status_code=status.HTTP_201_CREATED,
    summary="Convierte la imagen generada en el diseño (origen IA) de un detalle y zona",
)
def usar(
    usuario: ClienteDep,
    ms1: ClienteMS1Dep,
    db: DbDep,
    s: SettingsDep,
    id_generacion: uuid.UUID,
    entrada: UsarGeneracionIn,
) -> DisenoOut:
    return ia_servicio.usar_generacion_servicio(db, ms1, s, usuario, id_generacion, entrada)
