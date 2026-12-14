"""Validación local del JWT RS256 emitido por MS2 usando su JWKS (con caché)."""

from dataclasses import dataclass, field
from functools import lru_cache
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import get_settings

esquema_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class Usuario:
    id: str
    email: str
    roles: list[str] = field(default_factory=list)
    token: str = ""

    def tiene_rol(self, *roles: str) -> bool:
        return any(r in self.roles for r in roles)


@lru_cache
def cliente_jwks() -> jwt.PyJWKClient:
    # Las claves se guardan en caché; solo se vuelve a consultar MS2 si aparece un kid nuevo.
    return jwt.PyJWKClient(get_settings().jwks_url, cache_keys=True, lifespan=600)


def decodificar(token: str) -> Usuario:
    clave = cliente_jwks().get_signing_key_from_jwt(token)
    claims = jwt.decode(
        token,
        clave.key,
        algorithms=["RS256"],
        issuer=get_settings().jwt_issuer,
        options={"require": ["sub", "exp", "iss"]},
    )
    roles = claims.get("roles") or []
    if not isinstance(roles, list) or not roles:
        raise jwt.InvalidTokenError("Token sin roles")
    return Usuario(id=claims["sub"], email=claims.get("email", ""), roles=roles, token=token)


def get_usuario(
    credenciales: Annotated[HTTPAuthorizationCredentials | None, Depends(esquema_bearer)],
) -> Usuario:
    if credenciales is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Falta el token de acceso")
    try:
        return decodificar(credenciales.credentials)
    except (jwt.PyJWTError, jwt.PyJWKClientError) as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token inválido o expirado") from e


UsuarioDep = Annotated[Usuario, Depends(get_usuario)]


def get_cliente(usuario: UsuarioDep) -> Usuario:
    if not usuario.tiene_rol("CLIENTE"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Solo el cliente puede realizar esta acción")
    return usuario


ClienteDep = Annotated[Usuario, Depends(get_cliente)]
