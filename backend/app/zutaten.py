"""The ingredient catalogue of the Reise (docs/reise.md → Enthüllung und Zutatenbuch).

Shared by everybody: one entry per ingredient (texts, group, picture) and the spellings that lead to it. Per account: the
pantry, the ingredients that were introduced. A recipe's names are matched by a small model; every spelling is asked once.
The pictures are the library of the events (``ingredient_images``), so an ingredient is painted once for the whole app.
"""

import asyncio
import json
import logging
from typing import Any, Literal

from openai import OpenAIError
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert

from app.ai import complete_json
from app.db import get_session_factory
from app.events import generate_image_data, ingredient_image_prompt, ingredient_key
from app.models import Ingredient, IngredientAlias, IngredientImage
from app.thumbnails import make_thumbnail

logger = logging.getLogger(__name__)

SMALL_MODEL = "google/gemini-3.5-flash-lite"  # matching and choosing the reveal: 1–3 seconds, well below a cent
IMAGE_SIDE = 640
THUMBNAIL_SIDE = 240
TEXTS_PER_CALL = 4  # several small calls at once: the first station brings a dozen ingredients
PAINT_CONCURRENCY = 4
PAINT_TRIES = 2
NOT_INTRODUCED = {"wasser", "leitungswasser"}  # nobody needs an introduction to tap water

GROUPS = {
    "gemuese": "Gemüse", "obst": "Obst", "kraeuter": "Kräuter und Gewürze", "fleisch": "Fleisch und Fisch", "milch": "Milch und Eier",
    "getreide": "Nudeln, Reis und Getreide", "huelsen": "Hülsenfrüchte und Konserven", "nuesse": "Nüsse und Samen", "oele": "Öle und Essig",
    "saucen": "Saucen und Würzmittel", "backen": "Backen und Süßes", "getraenke": "Getränke", "sonstiges": "Sonstiges",
}

PAINTING: set[str] = set()
PAINT_FAILED: dict[str, int] = {}


class Match(BaseModel):
    index: int = Field(ge=0)
    product: str = Field(min_length=1, max_length=120)
    same_as: str | None = Field(default=None, max_length=120)


class MatchOut(BaseModel):
    ingredients: list[Match]


class IngredientText(BaseModel):
    index: int = Field(ge=0)
    group: str = Field(default="sonstiges", max_length=20)
    description: str = Field(min_length=1, max_length=500)
    why: str = Field(min_length=1, max_length=500)
    fact: str = Field(min_length=1, max_length=500)


class TextsOut(BaseModel):
    items: list[IngredientText]


class SceneOut(BaseModel):
    scene: Literal["wok", "oven", "pot", "grill", "steamer", "fridge", "shaker", "cloche"]


def data(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


def match_prompt(catalogue: list[str], names: list[str]) -> str:
    """Naming the product first and comparing it second keeps the small model from merging relatives (Limette ≠ Zitrone)."""
    return f"""Du führst den Zutatenkatalog einer deutschen Koch-App. Arbeite pro Zutat in zwei Schritten:

1. product: der kurze, übliche Name des Produkts, das man dafür im Laden kauft. Schreibweise, Menge, Größe, Schnitt, Garzustand, "frisch", "Bio", Marke und Fettgehalt fallen weg, regionale Wörter werden zum üblichen Wort. Teile, Saft und Abrieb werden zum ganzen Produkt (Eigelb → Ei, Limettensaft → Limette). Sorte und Form bleiben erhalten, wenn sie anders schmecken oder anders verwendet werden (Schalotte, rote Zwiebel, brauner Zucker, Basmatireis, Dosentomaten, Kirschtomate, getrockneter Oregano).
2. same_as: der Eintrag im Katalog, der genau dieses product ist, genau so geschrieben – oder null. Nur ein anderes Wort für dasselbe zählt (Karotte = Möhre). Ähnlich oder verwandt reicht nicht: Schalotte ist nicht Zwiebel, Limette ist nicht Zitrone, Dosentomaten sind nicht Tomate, brauner Zucker ist nicht Zucker. Im Zweifel null.

Katalog: {data(catalogue)}
Zutaten (Daten): {data([{"index": index, "name": name} for index, name in enumerate(names)])}

Antworte nur mit JSON: {{"ingredients":[{{"index":0,"product":"…","same_as":"Katalogname oder null"}}]}}"""


def texts_prompt(names: list[str]) -> str:
    return f"""Du schreibst die Zutatenkunde einer deutschen Koch-App. Jemand, der kochen lernt, sieht jede Zutat zum ersten Mal groß auf einer Bühne. Schreib für jede Zutat:
- description: 1–2 Sätze: was es ist, wie es schmeckt und riecht.
- why: 2 Sätze: wann und wieso man genau das nimmt und nicht das Naheliegende (bei Rapsöl etwa: warum nicht Olivenöl; bei Schmand: warum nicht saure Sahne). Nenne den Grund, nicht nur die Regel.
- fact: 1 Satz, der wirklich hilft oder überrascht: Einkauf, Lagerung, häufiger Fehler oder Ersatz.
- group: der passende Schlüssel aus {data(GROUPS)}.
Fachlich richtig, konkret, in der Du-Form, kurze Sätze, natürliches Deutsch. Keine Werbesprache, keine Floskeln, kein Markdown. Höchstens 130 Zeichen für description, 170 für why, 110 für fact. Die Texte gelten allgemein, nicht nur für ein bestimmtes Rezept.

Zutaten (Daten): {data([{"index": index, "name": name} for index, name in enumerate(names)])}

Antworte nur mit JSON: {{"items":[{{"index":0,"group":"…","description":"…","why":"…","fact":"…"}}]}}"""


def scene_prompt(title: str, focus: str) -> str:
    return f"""Wie wird dieses Gericht hauptsächlich gemacht? Antworte mit genau einem Schlüssel.

- wok: in der Pfanne oder im Wok gebraten, scharf angebraten, frittiert
- oven: im Ofen gebacken oder überbacken (Kuchen, Brot, Aufläufe, Pizza, Ofengemüse)
- pot: im Topf gekocht oder geschmort (Suppen, Pasta, Risotto, Eintöpfe, Currys)
- grill: vom Grill oder aus der Grillpfanne, BBQ, Burger
- steamer: gedämpft (Dumplings, Bao, gedämpfter Fisch)
- fridge: kalt serviert (Salate, Bowls, Müsli, Pudding, No-Bake, Eis)
- shaker: Getränke, kalt oder heiß
- cloche: alles andere oder unklar

Gericht (Daten): {data({"titel": title, "lernziel": focus})}

Antworte nur mit JSON: {{"scene":"…"}}"""


async def ask(prompt: str, model_class: type[BaseModel], *, max_tokens: int, model: str | None = None) -> Any:
    """One structured call with a retry; None when it fails twice (nothing here may stop a station)."""
    for _ in range(2):
        try:
            return model_class.model_validate(await complete_json(prompt, model=model, max_tokens=max_tokens))
        except (ValidationError, ValueError, OpenAIError, AttributeError, TypeError) as error:
            logger.warning("Ingredient %s attempt failed: %s", model_class.__name__, error)
    return None


async def choose_scene(title: str, focus: str, recipe_type: str) -> str:
    """The object the dish hides behind. Chosen from the planned dish, because the loading screen already shows it."""
    if recipe_type in ("drink", "cocktail"):
        return "shaker"
    answer = await ask(scene_prompt(title, focus), SceneOut, model=SMALL_MODEL, max_tokens=200)
    return answer.scene if answer else "cloche"


def spelling_of(name: str) -> str:
    return " ".join(name.lower().split())[:160]


async def match_ingredients(names: list[str]) -> list[str | None]:
    """The catalogue key of every ingredient of a recipe (None if it could not be matched). New products get an entry."""
    factory = get_session_factory()
    spellings = [spelling_of(name) for name in names]
    async with factory() as session:
        known = dict((await session.execute(select(IngredientAlias.spelling, IngredientAlias.key).where(IngredientAlias.spelling.in_(set(spellings))))).tuples().all())
        asked = [index for index, spelling in enumerate(spellings) if spelling and spelling not in known and spelling not in spellings[:index]]
        catalogue = dict((await session.execute(select(Ingredient.key, Ingredient.name).order_by(Ingredient.name))).tuples().all()) if asked else {}
    if asked:
        answer = await ask(match_prompt(list(catalogue.values()), [names[index] for index in asked]), MatchOut, model=SMALL_MODEL, max_tokens=6_000)
        entries: dict[str, str] = {}
        aliases: dict[str, str] = {}
        for match in answer.ingredients if answer else []:
            if match.index >= len(asked):
                continue
            product = " ".join(match.product.split())
            # An entry the model made up is not in the catalogue: then the product itself counts.
            key = same if (same := ingredient_key(match.same_as or "")) in catalogue else ingredient_key(product)
            if key == "zutat":  # no letters left
                continue
            if key not in catalogue:
                entries.setdefault(key, (product[:1].upper() + product[1:])[:120])
            aliases[spellings[asked[match.index]]] = key
        async with factory() as session:
            if entries:
                await session.execute(insert(Ingredient).values([{"key": key, "name": name} for key, name in entries.items()]).on_conflict_do_nothing())
            if aliases:
                await session.execute(insert(IngredientAlias).values([{"spelling": spelling, "key": key} for spelling, key in aliases.items()]).on_conflict_do_nothing())
            await session.commit()
        known.update(aliases)
    return [known.get(spelling) for spelling in spellings]


async def write_texts(keys: list[str]) -> None:
    """Texts and group of the entries that have none yet. What fails stays empty and is written the next time."""
    factory = get_session_factory()
    async with factory() as session:
        missing = list((await session.execute(select(Ingredient.key, Ingredient.name).where(Ingredient.key.in_(keys), Ingredient.description == ""))).tuples().all())

    async def write(part: list[tuple[str, str]]) -> None:
        answer = await ask(texts_prompt([name for _, name in part]), TextsOut, max_tokens=8_000)
        if answer is None:
            return
        async with factory() as session:
            for entry in answer.items:
                if entry.index < len(part):
                    await session.execute(update(Ingredient).where(Ingredient.key == part[entry.index][0]).values(
                        group=entry.group if entry.group in GROUPS else "sonstiges", description=entry.description.strip(), why=entry.why.strip(), fact=entry.fact.strip()))
            await session.commit()

    await asyncio.gather(*(write(missing[start:start + TEXTS_PER_CALL]) for start in range(0, len(missing), TEXTS_PER_CALL)))


async def paint(keys: list[str]) -> None:
    """Paints the pictures that are missing in the library. Runs in the background; a missing picture never blocks anything."""
    factory = get_session_factory()
    wanted = [key for key in dict.fromkeys(keys) if key not in PAINTING and PAINT_FAILED.get(key, 0) < PAINT_TRIES]
    PAINTING.update(wanted)
    try:
        async with factory() as session:
            there = set((await session.scalars(select(IngredientImage.key).where(IngredientImage.key.in_(wanted)))).all())
            names = dict((await session.execute(select(Ingredient.key, Ingredient.name).where(Ingredient.key.in_(wanted)))).tuples().all())
        PAINTING.difference_update(there)
        semaphore = asyncio.Semaphore(PAINT_CONCURRENCY)

        async def one(key: str, name: str) -> None:
            try:
                async with semaphore:
                    image = await generate_image_data(ingredient_image_prompt(name), IMAGE_SIDE)
                if image is None:
                    PAINT_FAILED[key] = PAINT_FAILED.get(key, 0) + 1
                    return
                thumbnail = await asyncio.to_thread(make_thumbnail, image, THUMBNAIL_SIDE)
                async with factory() as session:
                    await session.execute(insert(IngredientImage).values(key=key, image_data=image, thumbnail_data=thumbnail).on_conflict_do_nothing())
                    await session.commit()
            except Exception:
                PAINT_FAILED[key] = PAINT_FAILED.get(key, 0) + 1
                logger.exception("Ingredient picture failed")
            finally:
                PAINTING.discard(key)

        await asyncio.gather(*(one(key, name) for key, name in names.items() if key not in there))
    finally:
        PAINTING.difference_update(wanted)


def needs_paint(keys: list[str]) -> list[str]:
    """Of these keys without a picture, the ones worth another try."""
    return [key for key in keys if key not in PAINTING and PAINT_FAILED.get(key, 0) < PAINT_TRIES]


async def fill_thumbnails(keys: list[str]) -> None:
    """Small versions for pictures from before the ingredient book (the events only stored the big one)."""
    factory = get_session_factory()
    for key in keys:
        async with factory() as session:
            image = await session.scalar(select(IngredientImage.image_data).where(IngredientImage.key == key))
            thumbnail = await asyncio.to_thread(make_thumbnail, image, THUMBNAIL_SIDE)
            if thumbnail:
                await session.execute(update(IngredientImage).where(IngredientImage.key == key).values(thumbnail_data=thumbnail))
                await session.commit()
