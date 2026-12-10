"""Generate the equipment pictures of the Reise (Ausrüstung): one clay icon per item, saved as static files in the frontend.

The items are fixed (GEAR in backend/app/reise.py and frontend/src/lib/reise.ts, same keys). The first item is drawn
from the prompt alone and kept uncropped in reise_avatar_templates/gear.webp; every other item gets it as style
reference, so the set looks like one family and like the chef avatars. Run it once and commit the pictures.

    OPENROUTER_API_KEY=... python backend/scripts/reise_gear.py                  # all items
    OPENROUTER_API_KEY=... python backend/scripts/reise_gear.py --items pfanne    # redo single items

Needs `openai` and `Pillow` (both in backend/requirements.txt).
"""

import argparse
import asyncio
import io
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI
from PIL import Image

from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, generate, save_template

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "gear"
SIDE = 256
CROP = 0.9

# Same keys and order as GEAR in backend/app/reise.py.
ITEMS = {
    "schuerze": "a neatly folded cream-coloured chef's apron with a saffron hem, a small wooden spoon tucked into its front pocket",
    "messer": "a classic chef's knife with a warm wooden handle and a gleaming steel blade, lying diagonally",
    "schneebesen": "a shiny golden balloon whisk standing upright on its own, nothing behind it, with a tiny sparkle on the wires",
    "kelle": "a golden soup ladle standing upright with a soft golden shine and a tiny sparkle",
    "pfanne": "a polished copper frying pan with a brass handle, seen slightly from above",
    "koffer": "a small vintage brown leather travel suitcase with brass corners and a few round stickers showing tiny food pictograms (no writing)",
    "rezeptbuch": "a thick leather-bound recipe notebook with a saffron ribbon bookmark and a few loose recipe cards sticking out (no writing)",
    "damast": "a premium Damascus steel chef's knife with a wavy pattern on the blade and a dark wooden handle, resting on a small dark-red velvet cushion",
}


def prompt(key: str, styled: bool) -> str:
    lead = ("Use the attached picture as the style reference: the same rendering style, materials, colours, lighting, framing and background, "
            "but a different object as described. ") if styled else ""
    return (
        f"{lead}Game item icon for a cooking-learning adventure game: {ITEMS[key]}. One single object, centred, large, filling most of the frame "
        f"and instantly recognisable at small size. Style: {STYLE}. "
        "Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the object. Absolutely no text, letters, numbers or logos."
    )


def save(raw: bytes, path: Path) -> None:
    """Cropped a little tighter, so the object fills the round frame of the app."""
    with Image.open(io.BytesIO(raw)) as source:
        image = source.convert("RGB")
    side = round(min(image.size) * CROP)
    left, top = (image.width - side) // 2, (image.height - side) // 2
    image = image.crop((left, top, left + side, top + side)).resize((SIDE, SIDE), Image.Resampling.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="WEBP", quality=84, method=6)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--items", choices=sorted(ITEMS), nargs="*", help="only these items (default: all)")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    keys = [key for key in ITEMS if not args.items or key in args.items]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")

    first = next(iter(ITEMS))
    template = TEMPLATES / "gear.webp"
    if first in keys or not template.exists():
        print(f"{first} (template)")
        raw = await generate(client, args.model, prompt(first, False), None)
        save_template(raw, template)
        save(raw, args.out / f"{first}.webp")
    reference = as_data_url(template)
    limit = asyncio.Semaphore(4)

    async def one(key: str) -> None:
        async with limit:
            print(key)
            save(await generate(client, args.model, prompt(key, True), reference), args.out / f"{key}.webp")

    results = await asyncio.gather(*(one(key) for key in keys if key != first), return_exceptions=True)
    failed = [f"{key}: {result}" for key, result in zip([key for key in keys if key != first], results) if isinstance(result, Exception)]
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {args.out}")


if __name__ == "__main__":
    asyncio.run(main())
