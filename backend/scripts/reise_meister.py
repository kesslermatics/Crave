"""Generate the pictures of the Kochschule (Reise, Meisterkurse): the portraits of the new masters, one gear item per
master and the school building for the street. Saved as static files in the frontend; the app never generates them at
runtime.

The masters live in backend/app/meister.py (MASTERS) and are read from there as a literal, so they are described in
one place only:

- portraits: every master with a `look` (the country masters go to reise/visitors, because they also visit stations
  as keepers of their cuisine; the craftsmen to reise/meister), with the flag of their country on the chest. Like the
  other visitors they get the male chef template as style reference.
- gear: reise/meister/gear/<master>.webp, with the gear template as style reference (like the equipment).
- house: reise/meister/kochschule.webp, the building in the street, in the style of the restaurant storefronts.

    OPENROUTER_API_KEY=... python backend/scripts/reise_meister.py                         # everything
    OPENROUTER_API_KEY=... python backend/scripts/reise_meister.py --only portraits house
    OPENROUTER_API_KEY=... python backend/scripts/reise_meister.py --items mexiko barista  # redo single masters
    python backend/scripts/reise_cutouts.py                                                # then the cut-outs

Prints what the calls cost (OpenRouter's usage accounting). Needs `openai` and `Pillow` and the templates in
reise_avatar_templates/.
"""

import argparse
import ast
import asyncio
import io
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI
from PIL import Image

import reise_gear
from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, cost_summary, generate, save

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend" / "public" / "reise"
SOURCE = ROOT / "backend" / "app" / "meister.py"
HOUSE_SIDE = 768
# Same style words as REISE_STYLE in backend/app/reise.py, which paints the restaurant storefronts.
HOUSE_STYLE = ("stylised 3D render with soft clay-like materials, rounded friendly shapes, warm saffron-gold, caramel and espresso-brown palette, "
               "gentle rim light, playful premium game UI look")


def masters() -> list[dict]:
    """MASTERS from meister.py, read as a literal (no app import, no settings)."""
    tree = ast.parse(SOURCE.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == "MASTERS" and node.value is not None:
            return ast.literal_eval(node.value)
    raise RuntimeError("MASTERS not found in meister.py")


def portrait_prompt(master: dict) -> str:
    flag = (f" A small rectangular fabric patch with the flag of {master['flag']} is sewn on the chest of the outfit, clearly visible and correctly drawn."
            if master.get("flag") else "")
    return (
        "Use the attached picture as the style reference: the same rendering style, materials, toy-like proportions and simple face "
        "(small dark dot eyes), framing, lighting and background, but a different character as described. "
        f"Game character icon for a cooking-learning adventure game, a master chef who teaches a cooking class: {master['look']}.{flag} "
        "A distinct, memorable person with their own face, hair and outfit. "
        "Head and upper body, centred, facing the viewer, filling most of the frame and instantly recognisable at small size. "
        f"Style: {STYLE}. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. "
        + ("Absolutely no text, letters, numbers, name tags or logos (the flag patch is the only emblem)." if master.get("flag")
           else "Absolutely no text, letters, numbers, name tags, flags, patches, badges or logos.")
    )


def gear_prompt(master: dict) -> str:
    return (
        "Use the attached picture as the style reference: the same rendering style, materials, colours, lighting, framing and background, "
        f"but a different object as described. Game item icon for a cooking-learning adventure game: {master['gear']['look']}. "
        "One single object, centred, large, filling most of the frame and instantly recognisable at small size. "
        f"Style: {STYLE}. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the object. "
        "Absolutely no text, letters, numbers or logos."
    )


def house_prompt() -> str:
    return (
        "An isometric clay diorama of a charming two-storey cooking school on a street corner: a big arched window on the ground floor "
        "showing a bright teaching kitchen with a few tiny clay students at their stoves, smaller windows above with warm light, a tall "
        "chef's toque as a pictogram on a blank hanging sign, a little bell over the door and a potted herb garden by the steps. "
        f"Evening mood: warm glowing windows and a soft street lamp. Style: {HOUSE_STYLE}. "
        "Square 1:1, the building standing alone on a small piece of pavement in the middle of the picture, small enough to leave "
        "a wide empty margin of plain dark espresso-brown background on every side (the app fades the edges into a night street). "
        "Signs and boards stay blank or show a simple pictogram only: absolutely no readable text, letters, words, numbers or logos anywhere."
    )


def save_house(raw: bytes, path: Path) -> None:
    with Image.open(io.BytesIO(raw)) as source:
        image = source.convert("RGB")
    image.thumbnail((HOUSE_SIDE, HOUSE_SIDE), Image.Resampling.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="WEBP", quality=84, method=6)


async def main() -> None:
    people = masters()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", choices=["portraits", "gear", "house"], nargs="*", help="only these kinds (default: all)")
    parser.add_argument("--items", choices=[master["key"] for master in people], nargs="*", help="only these masters (default: all)")
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    kinds = args.only or ["portraits", "gear", "house"]
    chosen = [master for master in people if not args.items or master["key"] in args.items]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    chef, gear = as_data_url(TEMPLATES / "m.webp"), as_data_url(TEMPLATES / "gear.webp")
    limit = asyncio.Semaphore(4)
    jobs: list[tuple[str, object]] = []

    async def portrait(master: dict) -> None:
        async with limit:
            print("portrait", master["key"])
            save(await generate(client, args.model, portrait_prompt(master), chef), PUBLIC / f"{master['picture']}.webp")

    async def item(master: dict) -> None:
        async with limit:
            print("gear", master["key"])
            reise_gear.save(await generate(client, args.model, gear_prompt(master), gear), PUBLIC / "meister" / "gear" / f"{master['key']}.webp")

    async def house() -> None:
        async with limit:
            print("house")
            save_house(await generate(client, args.model, house_prompt(), None), PUBLIC / "meister" / "kochschule.webp")

    if "portraits" in kinds:
        jobs += [(f"portrait {master['key']}", portrait(master)) for master in chosen if master.get("look")]
    if "gear" in kinds:
        jobs += [(f"gear {master['key']}", item(master)) for master in chosen]
    if "house" in kinds and not args.items:
        jobs.append(("house", house()))
    results = await asyncio.gather(*(job for _, job in jobs), return_exceptions=True)
    failed = [f"{name}: {result}" for (name, _), result in zip(jobs, results) if isinstance(result, Exception)]
    print(cost_summary())
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print("done")


if __name__ == "__main__":
    asyncio.run(main())
