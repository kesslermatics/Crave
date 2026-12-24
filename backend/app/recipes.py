"""Recipe persistence and filter endpoints."""

import asyncio
import json
from difflib import SequenceMatcher
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import load_only, selectinload

from app.auth import get_current_user
from app.cooked_weight import settle_values
from app.db import get_session
from app.models import Recipe, Tag, User
from app.nutrition import apply_nutrition, calculate_nutrition
from app.recipe_enums import Appliance, RecipeType
from app.recipe_schemas import CookedWeight, RecipeChat, RecipeCreate, RecipeListItem, RecipeNutrition, RecipeRead
from app.thumbnails import make_thumbnail

router = APIRouter(prefix="/recipes", tags=["recipes"])


def stored_nutrition(recipe: Recipe) -> RecipeNutrition | None:
    return RecipeNutrition.model_validate(recipe.nutrition) if recipe.nutrition else None


def nutrition_json(payload: RecipeCreate) -> dict[str, object] | None:
    return payload.nutrition.model_dump(mode="json") if payload.nutrition else None


def stored_weight(recipe: Recipe) -> CookedWeight | None:
    return CookedWeight.model_validate(recipe.cooked_weight) if recipe.cooked_weight else None


def weight_json(payload: RecipeCreate) -> dict[str, object] | None:
    return payload.cooked_weight.model_dump(mode="json") if payload.cooked_weight else None


def serialise_recipe(recipe: Recipe) -> RecipeRead:
    return RecipeRead(
        id=recipe.id,
        title=recipe.title,
        description=recipe.description,
        recipe_type=recipe.recipe_type,
        image_data=recipe.image_data,
        servings=recipe.servings,
        total_time_minutes=recipe.total_time_minutes,
        difficulty=recipe.difficulty,
        calories=recipe.calories,
        protein_g=recipe.protein_g,
        carbs_g=recipe.carbs_g,
        fat_g=recipe.fat_g,
        nutrition=stored_nutrition(recipe),
        cooked_weight=stored_weight(recipe),
        ingredients=recipe.ingredients,
        instructions=recipe.instructions,
        details=recipe.details,
        is_ai_generated=recipe.is_ai_generated,
        tags=[tag.name for tag in recipe.tags],
        appliance=recipe.appliance if recipe.appliance in Appliance._value2member_map_ else Appliance.NONE,
        created_at=recipe.created_at,
    )


def fuzzy_matches(recipe: Recipe, search: str) -> bool:
    """Find partial and typo-tolerant matches across all user-facing recipe data."""
    haystack = " ".join(
        [
            recipe.title,
            recipe.description,
            " ".join(tag.name for tag in recipe.tags),
            json.dumps(recipe.ingredients, ensure_ascii=False),
            json.dumps(recipe.instructions, ensure_ascii=False),
            json.dumps(recipe.details, ensure_ascii=False),
        ]
    ).lower()
    words = haystack.split()
    for term in search.lower().split():
        if term in haystack:
            continue
        # A score of 0.72 catches small typos without returning unrelated recipes.
        if not any(SequenceMatcher(None, term, word).ratio() >= 0.72 for word in words):
            return False
    return True


async def resolve_tags(session: AsyncSession, names: list[str]) -> list[Tag]:
    if not names:
        return []
    existing = (await session.scalars(select(Tag).where(Tag.name.in_(names)))).all()
    by_name = {tag.name: tag for tag in existing}
    tags = list(existing)
    for name in names:
        if name not in by_name:
            tag = Tag(name=name)
            session.add(tag)
            tags.append(tag)
    return tags


async def get_owned_recipe(session: AsyncSession, recipe_id: UUID, user: User) -> Recipe:
    """Load a recipe of the current user; other users' recipes are reported as not found."""
    recipe = await session.scalar(
        select(Recipe).options(selectinload(Recipe.tags)).where(Recipe.id == recipe_id, Recipe.owner_id == user.id)
    )
    if recipe is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rezept nicht gefunden")
    return recipe


@router.post("", response_model=RecipeRead, status_code=status.HTTP_201_CREATED)
async def create_recipe(
    payload: RecipeCreate,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> RecipeRead:
    """Persist a fully validated recipe and its normalized tags for the current user."""
    payload = await settle_values(payload)
    recipe = Recipe(
        owner_id=user.id,
        title=payload.title,
        description=payload.description,
        recipe_type=payload.recipe_type,
        image_data=payload.image_data,
        thumbnail_data=await asyncio.to_thread(make_thumbnail, payload.image_data),
        servings=payload.servings,
        total_time_minutes=payload.total_time_minutes,
        difficulty=payload.difficulty,
        calories=payload.calories,
        protein_g=payload.protein_g,
        carbs_g=payload.carbs_g,
        fat_g=payload.fat_g,
        nutrition=nutrition_json(payload),
        cooked_weight=weight_json(payload),
        ingredients=[ingredient.model_dump(mode="json") for ingredient in payload.ingredients],
        instructions=payload.instructions,
        details=payload.details,
        is_ai_generated=payload.is_ai_generated,
        appliance=payload.appliance.value,
        tags=await resolve_tags(session, payload.tags),
    )
    session.add(recipe)
    await session.commit()
    await session.refresh(recipe, attribute_names=["tags"])
    return serialise_recipe(recipe)


@router.get("", response_model=list[RecipeListItem])
async def list_recipes(
    recipe_type: RecipeType | None = None,
    max_time_minutes: Annotated[int | None, Query(ge=0, le=10_080)] = None,
    min_protein_g: Annotated[float | None, Query(ge=0, le=10_000)] = None,
    tag: str | None = Query(default=None, min_length=1, max_length=80),
    search: str | None = Query(default=None, min_length=1, max_length=100),
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> list[RecipeListItem]:
    """List the current user's matching recipes, alphabetically by title, using type, time, macro, and tag filters."""
    # Only load what the list shows; the heavy columns (full image, ingredients, steps) are skipped.
    # Searching needs the recipe body, so those columns are loaded only then.
    # Details are small and drive list badges such as „über Nacht“.
    columns = [Recipe.title, Recipe.description, Recipe.recipe_type, Recipe.thumbnail_data, Recipe.total_time_minutes,
               Recipe.difficulty, Recipe.calories, Recipe.protein_g, Recipe.carbs_g, Recipe.fat_g, Recipe.appliance, Recipe.details]
    if search is not None:
        columns += [Recipe.ingredients, Recipe.instructions]
    statement = (
        select(Recipe)
        .options(load_only(*columns), selectinload(Recipe.tags))
        .where(Recipe.owner_id == user.id)
        .order_by(func.lower(Recipe.title), Recipe.created_at.desc())
    )
    if recipe_type is not None:
        statement = statement.where(Recipe.recipe_type == recipe_type)
    if max_time_minutes is not None:
        statement = statement.where(Recipe.total_time_minutes <= max_time_minutes)
    if min_protein_g is not None:
        statement = statement.where(Recipe.protein_g >= min_protein_g)
    if tag is not None:
        statement = statement.join(Recipe.tags).where(Tag.name == tag.strip().lower())

    recipes = (await session.scalars(statement)).unique().all()
    if search is not None:
        recipes = [recipe for recipe in recipes if fuzzy_matches(recipe, search)]
    return [
        RecipeListItem(
            id=recipe.id,
            title=recipe.title,
            description=recipe.description,
            recipe_type=recipe.recipe_type,
            thumbnail_data=recipe.thumbnail_data,
            total_time_minutes=recipe.total_time_minutes,
            difficulty=recipe.difficulty,
            calories=recipe.calories,
            protein_g=recipe.protein_g,
            carbs_g=recipe.carbs_g,
            fat_g=recipe.fat_g,
            tags=[tag.name for tag in recipe.tags],
            appliance=recipe.appliance if recipe.appliance in Appliance._value2member_map_ else Appliance.NONE,
            details=recipe.details or {},
        )
        for recipe in recipes
    ]


@router.get("/{recipe_id}", response_model=RecipeRead)
async def get_recipe(
    recipe_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> RecipeRead:
    return serialise_recipe(await get_owned_recipe(session, recipe_id, user))


@router.put("/{recipe_id}", response_model=RecipeRead)
async def update_recipe(
    recipe_id: UUID,
    payload: RecipeCreate,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> RecipeRead:
    """Replace one of the current user's recipes with a fully validated edited draft."""
    recipe = await get_owned_recipe(session, recipe_id, user)
    payload = await settle_values(payload, stored_nutrition(recipe), stored_weight(recipe))
    recipe.title = payload.title
    recipe.description = payload.description
    recipe.recipe_type = payload.recipe_type
    recipe.image_data = payload.image_data
    recipe.thumbnail_data = await asyncio.to_thread(make_thumbnail, payload.image_data)
    recipe.servings = payload.servings
    recipe.total_time_minutes = payload.total_time_minutes
    recipe.difficulty = payload.difficulty
    recipe.calories = payload.calories
    recipe.protein_g = payload.protein_g
    recipe.carbs_g = payload.carbs_g
    recipe.fat_g = payload.fat_g
    recipe.nutrition = nutrition_json(payload)
    recipe.cooked_weight = weight_json(payload)
    recipe.ingredients = [ingredient.model_dump(mode="json") for ingredient in payload.ingredients]
    recipe.instructions = payload.instructions
    recipe.details = payload.details
    recipe.is_ai_generated = payload.is_ai_generated
    recipe.appliance = payload.appliance.value
    recipe.tags = await resolve_tags(session, payload.tags)
    await session.commit()
    await session.refresh(recipe, attribute_names=["tags"])
    return serialise_recipe(recipe)


@router.post("/{recipe_id}/nutrition", response_model=RecipeRead)
async def recalculate_nutrition(
    recipe_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> RecipeRead:
    """Calculate a saved recipe whose numbers were guessed or typed; replaces them."""
    recipe = await get_owned_recipe(session, recipe_id, user)
    current = RecipeCreate.model_validate(serialise_recipe(recipe).model_dump(mode="json", exclude={"image_data"}))
    nutrition = await calculate_nutrition(current)
    if nutrition is None:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Die Nährwerte konnten gerade nicht berechnet werden.")
    calculated = apply_nutrition(current, nutrition)
    recipe.calories, recipe.protein_g, recipe.carbs_g, recipe.fat_g = calculated.calories, calculated.protein_g, calculated.carbs_g, calculated.fat_g
    recipe.nutrition = nutrition_json(calculated)
    await session.commit()
    await session.refresh(recipe, attribute_names=["tags"])
    return serialise_recipe(recipe)


# Older lines fall away so a long-lived chat stays a reasonable size.
CHAT_KEEP = 120


@router.get("/{recipe_id}/chat", response_model=RecipeChat)
async def get_recipe_chat(
    recipe_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> RecipeChat:
    """The recipe's chat with Crave, so it is still there when the recipe is opened again."""
    row = (await session.execute(select(Recipe.chat).where(Recipe.id == recipe_id, Recipe.owner_id == user.id))).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rezept nicht gefunden")
    return RecipeChat.model_validate({"messages": row.chat or []})


@router.put("/{recipe_id}/chat", response_model=RecipeChat)
async def save_recipe_chat(
    recipe_id: UUID,
    payload: RecipeChat,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> RecipeChat:
    """Replace the recipe's chat; the client sends the whole conversation after every change."""
    messages = payload.messages[-CHAT_KEEP:]
    stored = await session.scalar(
        update(Recipe)
        .where(Recipe.id == recipe_id, Recipe.owner_id == user.id)
        .values(chat=[line.model_dump() for line in messages] or None)
        .returning(Recipe.id)
    )
    if stored is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rezept nicht gefunden")
    await session.commit()
    return RecipeChat(messages=messages)


@router.delete("/{recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recipe(
    recipe_id: UUID,
    session: AsyncSession = Depends(get_session),
    user: User = Depends(get_current_user),
) -> None:
    """Permanently remove one of the current user's saved recipes."""
    recipe = await get_owned_recipe(session, recipe_id, user)
    await session.delete(recipe)
    await session.commit()