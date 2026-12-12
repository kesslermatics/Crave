"""Generate the pictures of the empire (Reise, phase 11): one clay diorama per district, the Zentrale, the food truck in
three sizes, the great projects and Günther's palace. Static files in frontend/public/reise/stadt/; the app never
generates them at runtime. The districts and projects (with their `look`) are read from backend/app/stadt.py as literals.

    OPENROUTER_API_KEY=... python backend/scripts/reise_stadt.py                     # everything
    OPENROUTER_API_KEY=... python backend/scripts/reise_stadt.py --items hafen truck-2 # redo single pictures

Prints what the calls cost. Needs `openai` and `Pillow`.
"""

import argparse
import ast
import asyncio
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI

from reise_avatars import MODEL, cost_summary, generate
from reise_meister import HOUSE_STYLE, save_house

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "stadt"
SOURCE = ROOT / "backend" / "app" / "stadt.py"

EXTRA = {
    "zentrale": "a stately corner office building of a restaurant group with a clock above the entrance, warm lit windows, a flag pole with a blank banner and a delivery bike outside",
    "truck-1": "a small cute food truck with a serving hatch, a striped awning, a chalkboard without writing and two stools in front",
    "truck-2": "a bigger food truck with a smoking grill on the side, a wide serving hatch with an awning, string lights and a few crates",
    "truck-3": "a large deluxe food truck with a built-in bar counter, a pop-up roof terrace, string lights, a smoking grill and a small queue of clay customers",
    "guenther": "a gaudy, over-the-top restaurant palace with too much gold, purple neon outlines, a giant golden chef's hat on the roof and red carpet, a bit tacky",
}


def literal(name: str) -> list[dict]:
    tree = ast.parse(SOURCE.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == name and node.value is not None:
            return ast.literal_eval(node.value)
    raise RuntimeError(f"{name} not found in stadt.py")


def prompt(look: str) -> str:
    return (
        f"An isometric clay diorama of {look}. Evening mood: warm glowing windows and soft street lamps. Style: {HOUSE_STYLE}. "
        "Square 1:1, the scene standing alone on a small piece of ground in the middle of the picture, small enough to leave a wide empty "
        "margin of plain dark espresso-brown background on every side (the app fades the edges into the night). "
        "Signs, boards and banners stay blank or show a simple pictogram only: absolutely no readable text, letters, words, numbers or logos anywhere."
    )


async def main() -> None:
    looks = {**{district["key"]: district["look"] for district in literal("DISTRICTS")},
             **{project["key"]: project["look"] for project in literal("PROJECTS")}, **EXTRA}
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--items", choices=sorted(looks), nargs="*", help="only these pictures (default: all)")
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    keys = [key for key in looks if not args.items or key in args.items]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    limit = asyncio.Semaphore(4)

    async def one(key: str) -> None:
        async with limit:
            print(key)
            save_house(await generate(client, args.model, prompt(looks[key]), None), OUT / f"{key}.webp")

    results = await asyncio.gather(*(one(key) for key in keys), return_exceptions=True)
    failed = [f"{key}: {result}" for key, result in zip(keys, results) if isinstance(result, Exception)]
    print(cost_summary())
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {OUT}")


if __name__ == "__main__":
    asyncio.run(main())
