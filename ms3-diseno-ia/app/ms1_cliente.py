"""Cliente HTTP hacia MS1: valida que el pedido exista y pertenezca al usuario del token."""

from typing import Annotated, Any, Protocol

import httpx
from fastapi import Depends, HTTPException, status

from app.config import get_settings
from app.seguridad import Usuario

ESTADOS_EDITABLES = {"Borrador", "Por revisar"}


class ClienteMS1(Protocol):
    def obtener_pedido(self, usuario: Usuario, id_pedido: str) -> dict[str, Any]: ...


class ClienteMS1Http:
    def obtener_pedido(self, usuario: Usuario, id_pedido: str) -> dict[str, Any]:
        url = f"{get_settings().ms1_url}/pedidos/{id_pedido}"
        try:
            resp = httpx.get(url, headers={"Authorization": f"Bearer {usuario.token}"}, timeout=5.0)
        except httpx.HTTPError as e:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "No se pudo consultar el pedido en MS1") from e
        if resp.status_code == 404:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Pedido no encontrado")
        if resp.status_code in (401, 403):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No tienes acceso a este pedido")
        if resp.status_code == 400:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Identificador de pedido inválido")
        if resp.status_code != 200:
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Respuesta inesperada de MS1")
        return resp.json()


def get_cliente_ms1() -> ClienteMS1:
    return ClienteMS1Http()


ClienteMS1Dep = Annotated[ClienteMS1, Depends(get_cliente_ms1)]


def pedido_propio_editable(ms1: ClienteMS1, usuario: Usuario, id_pedido: str) -> dict[str, Any]:
    """El pedido debe ser del cliente y seguir en Borrador o Por revisar para cambiar su diseño."""
    pedido = ms1.obtener_pedido(usuario, id_pedido)
    if pedido.get("idCliente") != usuario.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "El pedido no te pertenece")
    if pedido.get("estado") not in ESTADOS_EDITABLES:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"El diseño ya no puede modificarse: el pedido está «{pedido.get('estado')}»"
        )
    return pedido


def validar_detalle(pedido: dict[str, Any], id_detalle: str, id_zona: int) -> None:
    detalle = next((d for d in pedido.get("detalles", []) if d.get("idDetalle") == id_detalle), None)
    if detalle is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "El detalle no pertenece al pedido")
    if id_zona not in [z.get("idZona") for z in detalle.get("zonas", [])]:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "La zona no fue elegida en ese detalle del pedido")
