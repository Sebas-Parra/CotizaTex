import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.esquemas import ConfiguracionIn, DisenoOut
from app.ms1_cliente import ClienteMS1Dep
from app.seguridad import ClienteDep, UsuarioDep
from app.servicios import disenos_servicio

router = APIRouter(prefix="/disenos", tags=["Diseños (RF-03, RF-04)"])

DbDep = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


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
    forzar: Annotated[bool, Form()] = False,
) -> DisenoOut:
    datos = archivo.file.read(s.max_bytes_archivo + 1)
    return disenos_servicio.subir_diseno_servicio(
        db,
        ms1,
        s,
        usuario,
        datos=datos,
        id_pedido=id_pedido,
        id_detalle=id_detalle,
        id_zona=id_zona,
        ancho_impresion_cm=ancho_impresion_cm,
        forzar=forzar,
    )


@router.get("", summary="Diseños de un pedido (dueño, ADMIN o PRODUCCION)")
def listar_disenos(
    usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_pedido: Annotated[uuid.UUID, Query()]
) -> list[DisenoOut]:
    return disenos_servicio.listar_disenos_servicio(db, ms1, s, usuario, id_pedido)


@router.get("/{id_diseno}", summary="Detalle de un diseño")
def obtener_diseno(
    usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_diseno: uuid.UUID
) -> DisenoOut:
    return disenos_servicio.obtener_diseno_servicio(db, ms1, s, usuario, id_diseno)


@router.get("/{id_diseno}/archivo", summary="Descarga autenticada del archivo (no hay carpeta pública)")
def descargar_archivo(usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, id_diseno: uuid.UUID) -> Response:
    contenido, tipo, extension = disenos_servicio.obtener_archivo_diseno(db, ms1, usuario, id_diseno)
    return Response(
        content=contenido,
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
    return disenos_servicio.actualizar_configuracion_servicio(db, ms1, s, usuario, id_diseno, cambios)


@router.post("/{id_diseno}/quitar-fondo", summary="RF-04: elimina el fondo uniforme (PNG con transparencia)")
def quitar_fondo_diseno(
    usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_diseno: uuid.UUID
) -> DisenoOut:
    return disenos_servicio.quitar_fondo_servicio(db, ms1, s, usuario, id_diseno)


@router.delete("/{id_diseno}", status_code=status.HTTP_204_NO_CONTENT, summary="Elimina el diseño")
def eliminar_diseno(usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, id_diseno: uuid.UUID) -> None:
    disenos_servicio.eliminar_diseno_servicio(db, ms1, usuario, id_diseno)
