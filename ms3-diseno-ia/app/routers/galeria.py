import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.esquemas import DisenoOut, ImagenGaleriaOut, UsarImagenGaleriaIn
from app.ms1_cliente import ClienteMS1Dep
from app.seguridad import ClienteDep, UsuarioDep
from app.servicios import galeria_servicio

router = APIRouter(prefix="/galeria", tags=["Galería de imágenes"])

DbDep = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


@router.get("", summary="Lista imágenes guardadas del pedido (máximo 10)")
def listar_galeria(
    usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_pedido: Annotated[uuid.UUID, Query()]
) -> list[ImagenGaleriaOut]:
    return galeria_servicio.listar_galeria_servicio(db, ms1, s, usuario, id_pedido)


@router.post("", status_code=status.HTTP_201_CREATED, summary="Guarda una imagen PNG/JPG en la galería del pedido")
def subir_galeria(
    usuario: ClienteDep,
    ms1: ClienteMS1Dep,
    db: DbDep,
    s: SettingsDep,
    archivo: Annotated[UploadFile, File(description="PNG o JPG, máximo 10 MB")],
    id_pedido: Annotated[uuid.UUID, Form()],
) -> ImagenGaleriaOut:
    datos = archivo.file.read(s.max_bytes_archivo + 1)
    return galeria_servicio.subir_galeria_servicio(
        db,
        ms1,
        s,
        usuario,
        datos=datos,
        id_pedido=id_pedido,
        nombre_archivo=archivo.filename or "Imagen subida",
    )


@router.get("/{id_imagen}/archivo", summary="Descarga autenticada de imagen de galería")
def descargar_imagen_galeria(
    usuario: UsuarioDep, ms1: ClienteMS1Dep, db: DbDep, id_imagen: uuid.UUID
) -> Response:
    contenido, tipo, extension = galeria_servicio.obtener_archivo_galeria_servicio(db, ms1, usuario, id_imagen)
    return Response(
        content=contenido,
        media_type=tipo,
        headers={
            "Content-Disposition": f'inline; filename="galeria-{str(id_imagen)[:8]}.{extension}"',
            "Cache-Control": "private, max-age=60",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/{id_imagen}/quitar-fondo", summary="Elimina el fondo uniforme de una imagen guardada")
def quitar_fondo_galeria(
    usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, s: SettingsDep, id_imagen: uuid.UUID
) -> ImagenGaleriaOut:
    return galeria_servicio.quitar_fondo_galeria_servicio(db, ms1, s, usuario, id_imagen)


@router.post("/{id_imagen}/usar", status_code=status.HTTP_201_CREATED, summary="Asigna una imagen de galería a una zona")
def usar_imagen_galeria(
    usuario: ClienteDep,
    ms1: ClienteMS1Dep,
    db: DbDep,
    s: SettingsDep,
    id_imagen: uuid.UUID,
    entrada: UsarImagenGaleriaIn,
) -> DisenoOut:
    return galeria_servicio.usar_imagen_galeria_servicio(db, ms1, s, usuario, id_imagen, entrada)


@router.delete("/{id_imagen}", status_code=status.HTTP_204_NO_CONTENT, summary="Elimina una imagen de la galería")
def eliminar_imagen_galeria(
    usuario: ClienteDep, ms1: ClienteMS1Dep, db: DbDep, id_imagen: uuid.UUID
) -> None:
    galeria_servicio.eliminar_imagen_galeria_servicio(db, ms1, usuario, id_imagen)
