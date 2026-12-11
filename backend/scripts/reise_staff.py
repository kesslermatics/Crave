"""Generate the 30 staff portraits of the street (Reise, phase 9 → Dein Restaurant): ten cooks, ten service people and
ten dishwashers, each a named person who exists only once. Saved as static files in frontend/public/reise/staff/<key>.webp;
the app never generates staff pictures at runtime.

The people and their looks live in backend/app/restaurant.py (STAFF) and are read from there, so they are described in
one place only. Like the visitors they get the male chef template as style reference, so everyone looks like a figure
from the same board game.

    OPENROUTER_API_KEY=... python backend/scripts/reise_staff.py                    # all 30
    OPENROUTER_API_KEY=... python backend/scripts/reise_staff.py --items luca rudi  # redo single ones
    python backend/scripts/reise_cutouts.py                                         # then the cut-outs (staff/cut/)

Needs `openai` and `Pillow` (both in backend/requirements.txt) and the templates in reise_avatar_templates/.
"""

import argparse
import ast
import asyncio
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI

from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, generate, save

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "staff"
SOURCE = ROOT / "backend" / "app" / "restaurant.py"
ROLE_SCENES = {
    "koch": "a cook in a small restaurant kitchen",
    "service": "a waiter or waitress in a small restaurant",
    "spueler": "a dishwasher in a small restaurant kitchen",
}


def staff() -> list[dict]:
    """STAFF from restaurant.py, read as a literal (no app import, no database, no settings)."""
    tree = ast.parse(SOURCE.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == "STAFF" and node.value is not None:
            return ast.literal_eval(node.value)
    raise RuntimeError("STAFF not found in restaurant.py")


def person_prompt(person: dict) -> str:
    return (
        "Use the attached picture as the style reference: the same rendering style, materials, toy-like proportions and simple face "
        "(small dark dot eyes), framing, lighting and background, but a different character as described. "
        f"Game character portrait for a restaurant-management mini game, {ROLE_SCENES[person['role']]}: {person['look']}. "
        "A distinct, memorable person with their own face, hair and outfit. "
        "Head and upper body, centred, facing the viewer, filling most of the frame and instantly recognisable at small size. "
        f"Style: {STYLE}. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. "
        "Absolutely no text, letters, numbers, name tags or logos."
    )


async def main() -> None:
    people = staff()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--items", choices=[person["key"] for person in people], nargs="*", help="only these people (default: all)")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    chosen = [person for person in people if not args.items or person["key"] in args.items]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    chef = as_data_url(TEMPLATES / "m.webp")
    limit = asyncio.Semaphore(4)

    async def one(person: dict) -> None:
        async with limit:
            print(person["key"])
            save(await generate(client, args.model, person_prompt(person), chef), args.out / f"{person['key']}.webp")

    results = await asyncio.gather(*(one(person) for person in chosen), return_exceptions=True)
    failed = [f"{person['key']}: {result}" for person, result in zip(chosen, results) if isinstance(result, Exception)]
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {args.out}")


if __name__ == "__main__":
    asyncio.run(main())
