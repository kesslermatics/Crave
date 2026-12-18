"""Send a recipe's ingredients to Forge (14.12.2026); read what is still open of today's targets (18.12.2026).

Forge is the user's training and nutrition app on its own backend and accounts. Crave's backend calls it with a shared
secret and the user's e-mail; Forge puts the recipe into the inbox of the Forge account with that e-mail (its username,
or an e-mail linked in the Forge profile). There Forge shows it in a banner and turns it into a list to track.
"""

import logging
import time
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_current_user
from app.config import get_settings
from app.db import get_session
from app.models import Recipe, User
from app.thumbnails import make_thumbnail

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/forge", tags=["forge"])

TIMEOUT = httpx.Timeout(8.0, connect=4.0)
TITLE_LENGTH = 200  # Forge's limit
STATUS_TTL = 600.0  # seconds; whether an account exists rarely changes
PICTURE_SIDE = 160  # the banner shows it at 56 CSS px
_status_cache: dict[str, tuple[float, bool]] = {}


class ForgeIngredient(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    amount: float | None = Field(default=None, ge=0, le=100_000)
    unit: str = Field(default="", max_length=30)

    @field_validator("name", "unit")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class ForgeRecipe(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    servings: float = Field(gt=0, le=100)
    portions: float = Field(gt=0, le=100)
    ingredients: list[ForgeIngredient] = Field(min_length=1, max_length=60)
    # A saved recipe of this user: its picture goes along, small.
    recipe_id: UUID | None = None


def _configured() -> tuple[str, str] | None:
    settings = get_settings()
    secret = settings.forge_shared_secret.get_secret_value() if settings.forge_shared_secret else ""
    url = settings.forge_api_url.strip().rstrip("/")
    return (url, secret) if url and secret else None


def forge_configured() -> bool:
    return _configured() is not None


async def post_to_forge(path: str, payload: dict, timeout: httpx.Timeout = TIMEOUT) -> httpx.Response:
    target = _configured()
    if target is None:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Forge ist nicht verbunden.")
    url, secret = target
    async with httpx.AsyncClient(timeout=timeout) as client:
        return await client.post(f"{url}{path}", json=payload, headers={"X-Crave-Secret": secret})


@router.get("/status")
async def forge_status(user: User = Depends(get_current_user)) -> dict:
    """Whether this user has a Forge account to send to (cached; a failure simply hides the button)."""
    if _configured() is None:
        return {"available": False}
    email = user.email.strip().lower()
    cached = _status_cache.get(email)
    if cached and time.monotonic() - cached[0] < STATUS_TTL:
        return {"available": cached[1]}
    try:
        response = await post_to_forge("/api/integrations/crave/account", {"email": email})
        available = response.status_code == 200 and response.json().get("exists") is True
    except (httpx.HTTPError, ValueError):
        logger.warning("Forge account lookup failed", exc_info=True)
        return {"available": False}
    _status_cache[email] = (time.monotonic(), available)
    return {"available": available}


@router.post("/recipes")
async def send_recipe(payload: ForgeRecipe, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)) -> dict:
    image = None
    if payload.recipe_id is not None:
        recipe = await session.scalar(select(Recipe).where(Recipe.id == payload.recipe_id, Recipe.owner_id == user.id))
        if recipe is not None:
            image = make_thumbnail(recipe.thumbnail_data or recipe.image_data, max_side=PICTURE_SIDE)
    body = {
        "email": user.email.strip().lower(), "title": payload.title.strip(), "servings": payload.servings, "portions": payload.portions,
        "ingredients": [ingredient.model_dump() for ingredient in payload.ingredients if ingredient.name], "image": image,
    }
    try:
        response = await post_to_forge("/api/integrations/crave/inbox", body)
    except httpx.HTTPError:
        logger.warning("Sending a recipe to Forge failed", exc_info=True)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Forge ist gerade nicht erreichbar.") from None
    if response.status_code == 404:
        _status_cache.pop(body["email"], None)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Zu deiner E-Mail gibt es kein Forge-Konto.")
    if response.status_code != 201:
        logger.warning("Forge refused a recipe: %s %s", response.status_code, response.text[:300])
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Forge hat das Rezept nicht angenommen.")
    return {"ok": True}


async def remaining_today(user: User) -> dict:
    """Today's targets minus what is tracked in Forge, and which meals are tracked already.

    ``remaining`` is null while no targets are set in Forge. Errors are German messages for the user."""
    email = user.email.strip().lower()
    try:
        response = await post_to_forge("/api/integrations/crave/remaining", {"email": email})
    except httpx.HTTPError:
        logger.warning("Reading the open nutrition from Forge failed", exc_info=True)
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Forge ist gerade nicht erreichbar.") from None
    if response.status_code == 404:
        _status_cache.pop(email, None)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Zu deiner E-Mail gibt es kein Forge-Konto.")
    try:
        if response.status_code != 200:
            raise ValueError(response.status_code)
        data = response.json()
        return {
            "date": str(data["date"]), "time": str(data["time"]),
            "remaining": {key: int(data["remaining"][key]) for key in ("kcal", "protein", "carbs", "fat")} if data.get("remaining") else None,
            "meals": [{"name": str(meal["name"]), "tracked": bool(meal["tracked"])} for meal in data.get("meals", [])][:12],
        }
    except (ValueError, KeyError, TypeError):
        logger.warning("Forge answered the open nutrition with %s %s", response.status_code, response.text[:300])
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Forge hat keine offenen Nährwerte geliefert.") from None


@router.get("/remaining")
async def read_remaining(user: User = Depends(get_current_user)) -> dict:
    """For the checkbox on the start page: the numbers a suggestion would be fitted to."""
    return await remaining_today(user)
