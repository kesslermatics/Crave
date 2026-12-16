"""Hidden preview (/reise/vorschau): reveal of a dish and introduction of its new ingredients, with the real pipeline.

Recipe → match the ingredients with the catalogue (small model) → in parallel: ingredient texts, what they do in this dish,
the dish photo and the missing ingredient pictures. The pictures land in ``ingredient_images``, the library of the events;
everything else lives in memory and is gone after a restart. Nothing here touches the Reise itself.
"""

import asyncio
import json
import logging
import time
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from openai import OpenAIError
from pydantic import BaseModel, Field, ValidationError

from app.ai import RECIPE_DETAILS_GUIDANCE, STEP_AMOUNT_GUIDANCE, GeneratedRecipe, complete_json
from app.auth import get_current_user
from app.db import get_session_factory
from app.events import generate_image_data, ingredient_image_prompt, ingredient_key, recipe_image_prompt
from app.models import IngredientImage, User
from app.nutrition import with_nutrition
from app.reise import ask_json, data, format_amount

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/reise/vorschau", tags=["reise-vorschau"])

MATCH_MODEL = "google/gemini-3.5-flash-lite"  # 1–2 seconds and about 0.003 $ per recipe
MAX_NEW = 3  # the preview introduces three ingredients at most
MAX_RUNS = 25  # per process: the page is hidden, but every run costs money
DISH_SIDE = 900
INGREDIENT_SIDE = 640

# dish key → (scene of the reveal, recipe type, what the cook is asked for)
DISHES: dict[str, tuple[str, str, str]] = {
    "wok": ("wok", "meal", "Hähnchen-Gemüse-Pfanne aus dem Wok mit Erdnusssauce, scharf in Rapsöl angebraten, dazu Reis"),
    "ofen": ("oven", "baking", "Zimtschnecken mit Kardamom aus weichem Hefeteig"),
    "topf": ("pot", "meal", "Rote-Linsen-Suppe mit Kokosmilch und Kreuzkümmel"),
    "glocke": ("cloche", "meal", "Gebratenes Lachsfilet mit Fenchelsalat und Dijonsenf-Dressing"),
    "shaker": ("shaker", "drink", "Alkoholfreier Ingwer-Limetten-Drink mit frischer Minze, im Shaker gemacht"),
}

# What the person of the preview already knows; in the Reise this list starts empty.
BASICS = [
    "Salz", "Pfeffer", "Wasser", "Zwiebel", "Knoblauch", "Möhre", "Paprika", "Olivenöl", "Butter", "Ei", "Milch", "Weizenmehl", "Zucker",
    "Tomate", "Kartoffel", "Zitrone", "Reis", "Hähnchenbrust", "Petersilie", "Frühlingszwiebel", "Sahne", "Honig", "Hefe", "Zimt", "Eiswürfel",
]

RUNS: dict[str, dict[str, Any]] = {}
ALIASES: dict[str, str] = {}  # spelling → catalogue name: every spelling is asked once
TEXTS: dict[str, dict[str, str]] = {}  # ingredient key → texts: every ingredient is described once
started_runs = 0


class RunRequest(BaseModel):
    dish: str = Field(max_length=20)
    # Ingredients introduced in earlier runs (the page remembers them).
    known: list[str] = Field(default_factory=list, max_length=60)


class Match(BaseModel):
    index: int = Field(ge=0)
    product: str = Field(min_length=1, max_length=120)
    same_as: str | None = Field(default=None, max_length=120)


class MatchOut(BaseModel):
    ingredients: list[Match]


class IngredientText(BaseModel):
    index: int = Field(ge=0)
    description: str = Field(min_length=1, max_length=500)
    why: str = Field(min_length=1, max_length=500)
    fact: str = Field(min_length=1, max_length=500)


class TextsOut(BaseModel):
    items: list[IngredientText]


class Role(BaseModel):
    index: int = Field(ge=0)
    role: str = Field(min_length=1, max_length=500)


class RolesOut(BaseModel):
    items: list[Role]


def recipe_prompt(recipe_type: str, wish: str) -> str:
    return f"""Du bist der Koch der „Reise“ in der deutschen Koch-App Crave, einem Lernspiel fürs Kochen.
Erstelle genau ein vollständiges, realistisches und gut nachkochbares Rezept als JSON-Objekt mit dem Schlüssel "recipe".
Das Gericht: {data(wish)}. Niveau: erste Schritte, 8 bis 12 Zutaten.
Der Titel hat höchstens 45 Zeichen, die Beschreibung 1–2 kurze, appetitliche Sätze.
Portionen: 1, außer das Gericht lässt sich nur in größerer Menge sinnvoll zubereiten. Nährwerte immer pro Portion.
Verwende recipe_type "{recipe_type}" und appliance "none".
{RECIPE_DETAILS_GUIDANCE}
{STEP_AMOUNT_GUIDANCE}
Das recipe-Objekt entspricht diesem JSON-Schema: {json.dumps(GeneratedRecipe.model_json_schema(), ensure_ascii=False, separators=(",", ":"))}
Setze image_data auf null und is_ai_generated auf true. Alles auf Deutsch, keine Markdown-Formatierung."""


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
Fachlich richtig, konkret, in der Du-Form, kurze Sätze, natürliches Deutsch. Keine Werbesprache, keine Floskeln, kein Markdown. Höchstens 130 Zeichen für description, 170 für why, 110 für fact. Die Texte gelten allgemein, nicht nur für ein bestimmtes Rezept.

Zutaten (Daten): {data([{"index": index, "name": name} for index, name in enumerate(names)])}

Antworte nur mit JSON: {{"items":[{{"index":0,"description":"…","why":"…","fact":"…"}}]}}"""


def roles_prompt(recipe: dict[str, Any], names: list[str]) -> str:
    dish = {"titel": recipe["title"], "schritte": recipe["instructions"],
            "zutaten": [f"{format_amount(item['amount'], item['unit'])} {item['name']}" for item in recipe["ingredients"]]}
    return f"""Du erklärst jemandem, der kochen lernt, was einzelne Zutaten in genau diesem Gericht tun.
Pro Zutat role: 1–2 Sätze in der Du-Form, höchstens 130 Zeichen: was sie hier bewirkt (Geschmack, Konsistenz, Farbe oder Garen) und was ohne sie fehlen würde. Beziehe dich auf die Schritte und die anderen Zutaten. Natürliches Deutsch, keine Floskeln, kein Markdown.

Gericht (Daten): {data(dish)}
Zutaten (Daten): {data([{"index": index, "name": name} for index, name in enumerate(names)])}

Antworte nur mit JSON: {{"items":[{{"index":0,"role":"…"}}]}}"""


def begin(run: dict[str, Any], key: str) -> None:
    run["steps"][key].update(state="active", started=time.monotonic())


def finish(run: dict[str, Any], key: str, detail: str = "") -> None:
    step = run["steps"][key]
    step.update(state="done", seconds=round(time.monotonic() - step["started"], 1), detail=detail)


async def cook(recipe_type: str, wish: str) -> dict[str, Any]:
    last_error: Exception | None = None
    for _ in range(2):
        try:
            payload = await complete_json(recipe_prompt(recipe_type, wish), max_tokens=8_000)
            raw = dict(payload.get("recipe", payload))
            raw.update(recipe_type=recipe_type, appliance="none", image_data=None, is_ai_generated=True)
            return (await with_nutrition(GeneratedRecipe.model_validate(raw).to_recipe_create())).model_dump(mode="json")
        except (ValidationError, ValueError, OpenAIError, AttributeError, TypeError) as error:
            last_error = error
            logger.warning("Preview recipe attempt failed: %s", error)
    raise RuntimeError("Rezept konnte nicht erstellt werden") from last_error


async def match_ingredients(names: list[str], known: list[str]) -> tuple[list[str], int]:
    """The catalogue name of every ingredient, and how many had to be asked."""
    catalogue: dict[str, str] = {}
    for name in [*BASICS, *known, *(entry["name"] for entry in TEXTS.values())]:
        catalogue.setdefault(ingredient_key(name), name)
    spelling = {name: name.strip().lower() for name in names}
    for name in names:  # the very same word as in the catalogue needs no question
        if (found := catalogue.get(spelling[name])) is not None:
            ALIASES.setdefault(spelling[name], found)
    asked = list(dict.fromkeys(name for name in names if spelling[name] not in ALIASES))
    if asked:
        try:
            answer = MatchOut.model_validate(await complete_json(match_prompt(list(catalogue.values()), asked), model=MATCH_MODEL, max_tokens=6_000))
            for match in answer.ingredients:
                if match.index < len(asked):
                    # An entry the model made up is not in the catalogue: then the product itself counts.
                    product = match.product.strip()
                    found = catalogue.get(ingredient_key(match.same_as or "")) or catalogue.get(ingredient_key(product))
                    ALIASES[spelling[asked[match.index]]] = found or product[:1].upper() + product[1:]
        except (ValidationError, ValueError, OpenAIError, AttributeError, TypeError) as error:
            logger.warning("Preview ingredient matching failed: %s", error)
    return [ALIASES.get(spelling[name], name) for name in names], len(asked)


async def write_texts(run: dict[str, Any], recipe: dict[str, Any]) -> None:
    new = run["new"]
    begin(run, "texts")
    missing = [item for item in new if item["key"] not in TEXTS]

    async def texts() -> None:
        if not missing:
            return
        answer = await ask_json(texts_prompt([item["name"] for item in missing]), TextsOut, max_tokens=8_000)
        for entry in answer.items:
            if entry.index < len(missing):
                item = missing[entry.index]
                TEXTS[item["key"]] = {"name": item["name"], "description": entry.description.strip(), "why": entry.why.strip(), "fact": entry.fact.strip()}

    async def roles() -> None:
        if not new:
            return
        answer = await ask_json(roles_prompt(recipe, [item["name"] for item in new]), RolesOut, max_tokens=6_000)
        for entry in answer.items:
            if entry.index < len(new):
                new[entry.index]["role"] = entry.role.strip()

    await asyncio.gather(texts(), roles())
    for item in new:
        item.update({field: text for field, text in TEXTS.get(item["key"], {}).items() if field != "name"})
    finish(run, "texts", f"{len(missing)} neu geschrieben, {len(new) - len(missing)} aus dem Katalog")


async def paint_dish(run: dict[str, Any], recipe: dict[str, Any]) -> None:
    begin(run, "photo")
    run["recipe"]["image"] = await generate_image_data(recipe_image_prompt(recipe), DISH_SIDE)
    finish(run, "photo", "" if run["recipe"]["image"] else "Das Foto hat nicht geklappt")


async def paint_ingredients(run: dict[str, Any]) -> None:
    """Every ingredient is painted once for everybody (the picture library of the events)."""
    begin(run, "pictures")
    factory = get_session_factory()
    painted = 0

    async def paint(item: dict[str, Any]) -> None:
        nonlocal painted
        try:
            async with factory() as session:
                found = await session.get(IngredientImage, item["key"])
            if found is not None:
                item["image"] = found.image_data
                return
            image = await generate_image_data(ingredient_image_prompt(item["name"]), INGREDIENT_SIDE)
            if image is None:
                return
            item["image"] = image
            painted += 1
            async with factory() as session:
                if await session.get(IngredientImage, item["key"]) is None:
                    session.add(IngredientImage(key=item["key"], image_data=image))
                    await session.commit()
        except Exception:  # a missing picture never blocks the introduction
            logger.exception("Preview ingredient picture failed")
        finally:
            item["painting"] = False

    await asyncio.gather(*(paint(item) for item in run["new"]))
    finish(run, "pictures", f"{painted} neu gemalt, {sum(1 for item in run['new'] if item['image']) - painted} aus der Bibliothek")


async def generate(run: dict[str, Any], known: list[str]) -> None:
    try:
        _, recipe_type, wish = DISHES[run["dish"]]
        begin(run, "recipe")
        recipe = await cook(recipe_type, wish)
        finish(run, "recipe")

        begin(run, "match")
        names = [item["name"] for item in recipe["ingredients"]]
        matched, asked = await match_ingredients(names, known)
        familiar = {ingredient_key(name) for name in [*BASICS, *known]}
        fresh = list({ingredient_key(name): name for name in matched if ingredient_key(name) not in familiar}.items())
        shown = {key for key, _ in fresh[:MAX_NEW]}
        run["new"] = [{"key": key, "name": name, "description": "", "why": "", "fact": "", "role": "", "image": None, "painting": True} for key, name in fresh[:MAX_NEW]]
        run["recipe"] = {
            "title": recipe["title"], "description": recipe["description"], "minutes": recipe["total_time_minutes"], "servings": recipe["servings"],
            "kcal": recipe["calories"], "image": None,
            "ingredients": [{"name": item["name"], "amount": format_amount(item["amount"], item["unit"]), "match": match,
                             "state": "known" if (key := ingredient_key(match)) in familiar else "new" if key in shown else "later"}
                            for item, match in zip(recipe["ingredients"], matched)],
        }
        finish(run, "match", f"{asked} von {len(names)} Namen gefragt, {len(fresh)} Zutaten neu")

        pictures = asyncio.create_task(paint_ingredients(run))
        await asyncio.gather(write_texts(run, recipe), paint_dish(run, recipe))
        run["phase"] = "ready"  # the ingredient pictures may still be on their way
        await pictures
        run["complete"] = True
    except Exception:
        logger.exception("Preview run failed")
        run.update(phase="failed", complete=True)


def run_view(run: dict[str, Any]) -> dict[str, Any]:
    """The dish stays a secret until everything for the reveal is there."""
    now = time.monotonic()
    ready = run["phase"] == "ready"
    return {
        "id": run["id"], "dish": run["dish"], "scene": run["scene"], "phase": run["phase"], "complete": run["complete"],
        "steps": [{"key": key, "state": step["state"], "detail": step["detail"],
                   "seconds": round(now - step["started"], 1) if step["state"] == "active" else step["seconds"]} for key, step in run["steps"].items()],
        "recipe": run["recipe"] if ready else None, "new": run["new"] if ready else [],
    }


@router.post("")
async def start_run(request: RunRequest, background: BackgroundTasks, user: User = Depends(get_current_user)) -> dict[str, Any]:
    global started_runs
    if request.dish not in DISHES:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dieses Gericht gibt es in der Vorschau nicht.")
    current = RUNS.get(user.id)
    if current is not None and not current["complete"]:
        return run_view(current)
    if started_runs >= MAX_RUNS:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Die Vorschau hat ihr Limit erreicht.")
    started_runs += 1
    run: dict[str, Any] = {
        "id": uuid4().hex, "dish": request.dish, "scene": DISHES[request.dish][0], "phase": "generating", "complete": False, "recipe": None, "new": [],
        "steps": {key: {"state": "waiting", "started": 0.0, "seconds": 0.0, "detail": ""} for key in ("recipe", "match", "texts", "photo", "pictures")},
    }
    RUNS[user.id] = run
    background.add_task(generate, run, [name.strip()[:120] for name in request.known if name.strip()])
    return run_view(run)


@router.get("")
async def read_run(user: User = Depends(get_current_user)) -> dict[str, Any] | None:
    run = RUNS.get(user.id)
    return run_view(run) if run else None
