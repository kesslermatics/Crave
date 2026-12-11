"""Generate the furnishing pictures of the restaurants (Reise, phase 9d → Dein Restaurant): one clay object per item a
restaurant can buy (table, stove, dishwasher, cash system, cooling counter, bar, break room, decoration), saved as static
files in frontend/public/reise/interior/<key>.webp; the app places them in the room. Never generated at runtime.

    OPENROUTER_API_KEY=... python backend/scripts/reise_interior.py                  # all
    OPENROUTER_API_KEY=... python backend/scripts/reise_interior.py --items tisch    # redo single ones
    python backend/scripts/reise_cutouts.py                                         # then the cut-outs (interior/cut/)

The keys match EQUIPMENT in backend/app/restaurant.py. Like the gear, each uses the gear template as style reference.
"""

import argparse
import asyncio
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI

import reise_gear
from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, generate

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "interior"
ITEMS = {
    "tisch": "a small round wooden bistro table with two matching chairs, a tiny candle on the table",
    "herd": "a professional stainless-steel restaurant stove with six burners, small blue flames and a big pot on top",
    "spuelmaschine": "a stainless-steel commercial dishwasher with its hood half open, a rack of clean shiny plates and a little steam",
    "kasse": "a modern restaurant cash register with a small touch screen and a receipt printer, a receipt curling out (blank paper)",
    "kuehltheke": "a glass dessert cooling counter with soft inner light, a cake, small tarts and a tiramisu inside",
    "bar": "a small wooden bar counter with a shiny espresso machine, two coffee cups and a few bottles on a shelf behind",
    "pausenraum": "a cosy break room corner: a small sofa, a coffee mug on a tiny side table and a plant",
    "pflanzen": "a lush green potted plant (monstera) in a terracotta pot",
    "blumen": "a small glass vase with fresh colourful flowers",
    "lampen": "a warm glowing pendant lamp hanging from a short cord, brass shade",
    "bilder": "a framed painting of a still life with vegetables and a bottle, in an ornate wooden frame",
    "musik": "a small vintage record player with a vinyl record and two little speakers, a few music notes in the air",
}


def prompt(key: str) -> str:
    return (
        "Use the attached picture as the style reference: the same rendering style, materials, colours, lighting, framing and background, "
        "but a different object as described, standing on its own with nothing behind it. "
        f"Game item icon for a restaurant-management mini game: {ITEMS[key]}. One single object or a tiny group, centred, large, filling most of the "
        f"frame and instantly recognisable at small size. Style: {STYLE}. "
        "Square 1:1, plain dark espresso-brown background with a soft saffron glow behind it. Absolutely no text, letters, numbers or logos."
    )


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--items", choices=sorted(ITEMS), nargs="*", help="only these items (default: all)")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    keys = [key for key in ITEMS if not args.items or key in args.items]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    gear = as_data_url(TEMPLATES / "gear.webp")
    limit = asyncio.Semaphore(4)

    async def one(key: str) -> None:
        async with limit:
            print(key)
            reise_gear.save(await generate(client, args.model, prompt(key), gear), args.out / f"{key}.webp")

    results = await asyncio.gather(*(one(key) for key in keys), return_exceptions=True)
    failed = [f"{key}: {result}" for key, result in zip(keys, results) if isinstance(result, Exception)]
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {args.out}")


if __name__ == "__main__":
    asyncio.run(main())
