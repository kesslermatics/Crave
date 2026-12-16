"""Nutrition of a recipe, calculated by Forge (16.12.2026).

The model that writes a recipe only guesses its energy and macros. Forge has a food database (BLS and Open Food Facts)
and weighs every ingredient; its sums replace the guess, and the breakdown per ingredient is kept as ``recipe.nutrition``.
Without Forge, or when it fails, the recipe keeps the model's numbers and has no breakdown.
"""

import hashlib
import json
import logging

import httpx

from app.forge import TITLE_LENGTH, forge_configured, post_to_forge
from app.recipe_schemas import NutritionItem, RecipeCreate, RecipeNutrition

logger = logging.getLogger(__name__)

# Usually 6-9 seconds (one call for the weights, then all ingredients in parallel).
TIMEOUT = httpx.Timeout(30.0, connect=4.0)
MAX_INGREDIENTS = 60  # Forge's limit
VALUE_FIELDS = {"calories": "kcal", "protein_g": "protein", "carbs_g": "carbs", "fat_g": "fat"}


def nutrition_basis(recipe: RecipeCreate) -> str:
    """Fingerprint of what the numbers were calculated from: a change here makes them outdated."""
    rows = [[item.name.strip(), round(float(item.amount), 3), item.unit.strip()] for item in recipe.ingredients]
    return hashlib.sha256(json.dumps([recipe.servings, rows], ensure_ascii=False).encode()).hexdigest()[:16]


def has_values_of(recipe: RecipeCreate, nutrition: RecipeNutrition) -> bool:
    """Whether the recipe shows the calculated numbers; otherwise someone typed their own."""
    return all(abs(float(getattr(recipe, field)) - getattr(nutrition, source)) < 0.06 for field, source in VALUE_FIELDS.items())


async def calculate_nutrition(recipe: RecipeCreate) -> RecipeNutrition | None:
    if not forge_configured() or len(recipe.ingredients) > MAX_INGREDIENTS:
        return None
    body = {
        "title": recipe.title[:TITLE_LENGTH],
        "ingredients": [{"name": item.name, "amount": item.amount, "unit": item.unit[:30]} for item in recipe.ingredients],
        "steps": recipe.instructions,
    }
    try:
        response = await post_to_forge("/api/integrations/crave/nutrition", body, TIMEOUT)
        if response.status_code != 200:
            logger.warning("Forge did not calculate a recipe: %s %s", response.status_code, response.text[:300])
            return None
        result = response.json()
        totals = result["totals"]

        def portion(field: str, digits: int = 1) -> float | None:
            return None if totals[field] is None else round(totals[field] / recipe.servings, digits)

        return RecipeNutrition(
            basis=nutrition_basis(recipe), kcal=round(totals["kcal"] / recipe.servings),
            protein=portion("protein"), carbs=portion("carbs"), fat=portion("fat"),
            sugar=portion("sugar"), fiber=portion("fiber"), saturated=portion("saturated"), salt=portion("salt", 2),
            items=[NutritionItem.model_validate(item) for item in result["items"]],
        )
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        logger.warning("Calculating a recipe's nutrition with Forge failed", exc_info=True)
        return None


def apply_nutrition(recipe: RecipeCreate, nutrition: RecipeNutrition | None) -> RecipeCreate:
    if nutrition is None:
        return recipe.model_copy(update={"nutrition": None})
    return recipe.model_copy(update={"nutrition": nutrition, **{field: getattr(nutrition, source) for field, source in VALUE_FIELDS.items()}})


async def with_nutrition(recipe: RecipeCreate, previous: RecipeNutrition | None = None) -> RecipeCreate:
    """The recipe with calculated numbers. ``previous`` is reused when ingredients and servings are the same."""
    if previous is not None and previous.basis == nutrition_basis(recipe):
        return apply_nutrition(recipe, previous)
    return apply_nutrition(recipe, await calculate_nutrition(recipe))


async def settle_nutrition(recipe: RecipeCreate, stored: RecipeNutrition | None = None) -> RecipeCreate:
    """Before saving: numbers someone typed win and drop the breakdown; calculated ones follow changed ingredients.
    ``stored``: the breakdown of the saved recipe, because the editor does not send it along."""
    known = recipe.nutrition or stored
    if known is None or not has_values_of(recipe, known):
        return recipe.model_copy(update={"nutrition": None})
    return await with_nutrition(recipe, known)
