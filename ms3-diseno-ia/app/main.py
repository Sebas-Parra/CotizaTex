import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import inspect, text

from app.db import Base, engine
from app.esquemas import API
from app.models import ImagenPedido
from app.routers import disenos, galeria, ia

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger(__name__)


def _asegurar_esquema() -> None:
    insp = inspect(engine)
    if not insp.has_table("imagen_pedido"):
        Base.metadata.create_all(bind=engine, tables=[ImagenPedido.__table__])
    if insp.has_table("diseno_prenda"):
        columnas = {c["name"] for c in insp.get_columns("diseno_prenda")}
        if "rotacion_grados" not in columnas:
            with engine.begin() as con:
                con.execute(text("ALTER TABLE diseno_prenda ADD COLUMN rotacion_grados INTEGER NOT NULL DEFAULT 0"))


@asynccontextmanager
async def _lifespan(_: FastAPI) -> AsyncIterator[None]:
    _asegurar_esquema()
    yield


app = FastAPI(
    title="CotizaTex · MS3 Diseño e IA",
    version="1.0.0",
    description="Carga y validación de diseños, quitar fondo, vista previa 2D y generación con IA (máx. 5 por pedido).",
    docs_url=f"{API}/docs",
    openapi_url=f"{API}/openapi.json",
    redoc_url=None,
    lifespan=_lifespan,
)

@app.exception_handler(HTTPException)
def http_error(_: Request, e: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=e.status_code, content={"statusCode": e.status_code, "mensaje": e.detail}, headers=e.headers)

@app.exception_handler(RequestValidationError)
def validacion_error(_: Request, e: RequestValidationError) -> JSONResponse:
    detalles = [{"campo": ".".join(str(p) for p in err["loc"][1:]), "mensaje": err["msg"]} for err in e.errors()]
    return JSONResponse(status_code=400, content={"statusCode": 400, "mensaje": "Datos inválidos", "detalles": detalles})

@app.exception_handler(Exception)
def error_inesperado(_: Request, e: Exception) -> JSONResponse:
    log.exception("Error no controlado en ms3-diseno-ia: %r", e)
    return JSONResponse(status_code=500, content={"statusCode": 500, "mensaje": "Error interno del servidor"})

api = APIRouter(prefix=API)

@api.get("/health", tags=["Salud"], summary="Estado del servicio y de la base de datos")
def health() -> JSONResponse:
    try:
        with engine.connect() as con:
            con.execute(text("SELECT 1"))
        return JSONResponse({"status": "ok", "servicio": "ms3-diseno-ia", "db": "ok"})
    except Exception as e:
        log.warning("Error de conectividad en health check: %r", e)
        return JSONResponse({"status": "error", "servicio": "ms3-diseno-ia", "db": "caida"}, status_code=503)

api.include_router(disenos.router)
api.include_router(galeria.router)
api.include_router(ia.router)
app.include_router(api)
