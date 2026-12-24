"""FastAPI entry point for the Crave culinary engine."""

import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.auth import router as auth_router
from app.ai import router as ai_router
from app.config import get_settings
from app.cooked_weight import keep_weights
from app.db import get_engine, initialize_database
from app.handicaps import router as handicaps_router
from app.handicap_icons import fill_missing_icons, router as handicap_icons_router
from app.events import admin_router as events_admin_router, fail_stale_generations, router as events_router
from app.forge import router as forge_router
from app.recipes import router as recipes_router
from app.reise import fail_stale_reise, router as reise_router
from app.imperium import router as imperium_router
from app.kochschule import router as kochschule_router
from app.restaurant import router as restaurant_router
from app.shopping import router as shopping_router

settings = get_settings()
cors_origins = list(dict.fromkeys(settings.cors_origin_list))
trusted_hosts = list(dict.fromkeys(settings.allowed_host_list))


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Prepare Postgres schema and release the connection pool on shutdown."""
    if settings.database_url is None:
        if settings.is_production:
            raise RuntimeError("DATABASE_URL must be set in production")
    else:
        await initialize_database()
        await fail_stale_generations()
        await fail_stale_reise()
        # Fill in missing handicap icons in the approved style without delaying startup.
        icon_task = asyncio.create_task(fill_missing_icons())
        # Dishes without a cooked weight (older ones, or the estimate failed) get it later.
        weight_task = asyncio.create_task(keep_weights())
    yield
    if settings.database_url is not None:
        await get_engine().dispose()


app = FastAPI(
    title="Crave API",
    version="0.1.0",
    description="AI-powered recipe generation from ingredients, nutrition goals, and mood.",
    # Do not expose the API schema or interactive docs publicly in production.
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    # Exact origins come from CORS_ORIGINS (set to the public frontend URL in Dokploy).
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)
app.add_middleware(
    TrustedHostMiddleware,
    # Public backend domain(s) come from ALLOWED_HOSTS; localhost is always allowed
    # so the container's own HEALTHCHECK works.
    allowed_hosts=trusted_hosts,
)
app.include_router(auth_router)
app.include_router(ai_router)
app.include_router(recipes_router)
app.include_router(shopping_router)
app.include_router(events_router)
app.include_router(events_admin_router)
app.include_router(handicap_icons_router)
app.include_router(handicaps_router)
app.include_router(reise_router)
app.include_router(restaurant_router)
app.include_router(kochschule_router)
app.include_router(imperium_router)
app.include_router(forge_router)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    return response


class RecipeRequest(BaseModel):
    """The intent collected by the Crave mobile client."""

    ingredients: list[str] = Field(default_factory=list, max_length=50, examples=[["chicken", "rice", "broccoli"]])
    mood: str | None = Field(default=None, max_length=50, examples=["comforting"])
    target_protein_grams: int | None = Field(default=None, ge=0, le=300, examples=[40])


class RecipePreview(BaseModel):
    title: str
    cooking_time_minutes: int
    calories: int
    protein_grams: int


@app.get("/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "crave-api"}


@app.get("/health/db")
async def database_health() -> dict[str, str]:
    """Verify Postgres connectivity without leaking connection details."""
    try:
        async with get_engine().connect() as connection:
            await connection.execute(text("SELECT 1"))
    except Exception:
        raise HTTPException(status_code=503, detail="database unavailable") from None
    return {"status": "ok"}


@app.post("/recipes/generate", response_model=RecipePreview)
async def generate_recipe(request: RecipeRequest) -> RecipePreview:
    """Return a placeholder recipe until AI generation is connected."""
    return RecipePreview(title="Golden chicken bowl" if request.ingredients else "Your next favorite bowl", cooking_time_minutes=18, calories=542, protein_grams=request.target_protein_grams or 46)