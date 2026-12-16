from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuración de MS3 leída de variables de entorno (ver .env.example)."""

    model_config = SettingsConfigDict(env_file=None, extra="ignore")

    database_url: str = "postgresql+psycopg://ms_diseno:ms3@localhost:5432/cotizatex"
    jwks_url: str = "http://localhost:8081/api/auth/.well-known/jwks.json"
    jwt_issuer: str = "cotizatex-auth"
    ms1_url: str = "http://localhost:3001/api/cotizacion"
    upload_dir: str = "./uploads"
    cf_account_id: str = ""
    cf_api_token: str = ""
    cf_modelo: str = "@cf/black-forest-labs/flux-1-schnell"
    ia_timeout_segundos: float = 30.0

    # Reglas de negocio
    max_generaciones_por_pedido: int = 5
    # RNF-08: tope global diario para no superar el plan gratuito del proveedor (variable IA_MAX_DIARIO)
    ia_max_diario: int = 100
    max_bytes_archivo: int = 10 * 1024 * 1024
    ppp_minimo: float = 150.0
    ppp_recomendado: float = 300.0
    ancho_min_cm: float = 10.0
    ancho_max_cm: float = 30.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
