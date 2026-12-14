"""CotizaTex · MS3 Diseño e IA (FastAPI)."""

import logging

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.db import engine
from app.esquemas import API
from app.routers import disenos, ia

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(
    title="CotizaTex · MS3 Diseño e IA",
    version="1.0.0",
    description="Carga y validación de diseños (ppp), quitar fondo, vista previa 2D y generación con IA (máx. 5 por pedido).",
    docs_url=f"{API}/docs",
    openapi_url=f"{API}/openapi.json",
    redoc_url=None,
)


@app.exception_handler(HTTPException)
def http_error(_: Request, e: HTTPException) -> JSONResponse:
    return JSONResponse(status_code=e.status_code, content={"statusCode": e.status_code, "mensaje": e.detail}, headers=e.headers)


@app.exception_handler(RequestValidationError)
def validacion_error(_: Request, e: RequestValidationError) -> JSONResponse:
    detalles = [{"campo": ".".join(str(p) for p in err["loc"][1:]), "mensaje": err["msg"]} for err in e.errors()]
    return JSONResponse(status_code=400, content={"statusCode": 400, "mensaje": "Datos inválidos", "detalles": detalles})


api = APIRouter(prefix=API)


@api.get("/health", tags=["Salud"], summary="Estado del servicio y de la base de datos")
def health() -> JSONResponse:
    try:
        with engine.connect() as con:
            con.execute(text("SELECT 1"))
        return JSONResponse({"status": "ok", "servicio": "ms3-diseno-ia", "db": "ok"})
    except Exception:  # noqa: BLE001
        return JSONResponse({"status": "error", "servicio": "ms3-diseno-ia", "db": "caida"}, status_code=503)


api.include_router(disenos.router)
api.include_router(ia.router)
app.include_router(api)
