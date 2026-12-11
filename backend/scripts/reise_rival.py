"""Generate the rival of the Reise (phase 8): Günther, in three looks that grow with the person – apprentice, cook (from
the Gesellenprüfung) and master (from the Meisterprüfung). Saved as static files in frontend/public/reise/rival
(1.webp, 2.webp, 3.webp); afterwards cut them out with reise_cutouts.py (rival/1 rival/2 rival/3).

The first look takes the male chef template as style reference, so Günther looks like a figure from the same board game
as the chef; the other two keep his face and only change the outfit. Run it once and commit the pictures; the app
never generates the figure at runtime (his plate is generated per station).

    OPENROUTER_API_KEY=... python backend/scripts/reise_rival.py              # all three
    OPENROUTER_API_KEY=... python backend/scripts/reise_rival.py --looks 3    # redo one (keeps 1 as reference)

Needs `openai` and `Pillow` (both in backend/requirements.txt) and the templates in reise_avatar_templates/.
"""

import argparse
import asyncio
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI

from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, generate, save, save_template

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "rival"
TEMPLATE = TEMPLATES / "rival.webp"

FIGURE = ("a cocky young rival cook: spiky dark red hair, a confident smirk with one eyebrow raised, arms crossed in front of the chest, "
          "looking straight at the viewer as if saying 'I can do it better'")
LOOKS = {
    1: "as an apprentice: a black apron over a plain grey t-shirt, a red bandana around the neck and a wooden spoon tucked behind one ear",
    2: "as a cook: a black chef jacket with red piping and a small red neckerchief, a chef's knife held casually over one shoulder",
    3: "as a master chef: a sleek black double-breasted chef jacket with gold buttons, a tall black toque and a small golden star pin, "
       "holding a shiny copper pan",
}


def prompt(look: int, first: bool) -> str:
    lead = ("Use the attached picture as the style reference: the same rendering style, materials, toy-like proportions and simple face "
            "(small dark dot eyes), framing, lighting and background, but a different character as described. " if first else
            "Use the attached picture as the template: the very same character with the same head, face, hair, colours, pose, framing, "
            "lighting and background, only the outfit changes as described. ")
    return (
        f"{lead}Game character for a cooking-learning adventure game, the player's rival who shows up to cook the same dish: {FIGURE}, "
        f"{LOOKS[look]}. Head and upper body, centred, facing the viewer, filling most of the frame and instantly recognisable at small size. "
        f"Style: {STYLE}. Square 1:1, plain dark espresso-brown background with a soft red-orange glow behind the head. "
        "Absolutely no text, letters, numbers or logos."
    )


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--looks", type=int, choices=sorted(LOOKS), nargs="*", help="only these looks (default: all)")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    looks = sorted(set(args.looks or LOOKS))
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    if 1 in looks or not TEMPLATE.exists():
        print("look 1 (chef template as style reference)")
        raw = await generate(client, args.model, prompt(1, True), as_data_url(TEMPLATES / "m.webp"))
        save_template(raw, TEMPLATE)
        save(raw, args.out / "1.webp")
    reference = as_data_url(TEMPLATE)

    async def one(look: int) -> None:
        print(f"look {look}")
        save(await generate(client, args.model, prompt(look, False), reference), args.out / f"{look}.webp")

    rest = [look for look in looks if look != 1]
    results = await asyncio.gather(*(one(look) for look in rest), return_exceptions=True)
    failed = [f"{look}: {result}" for look, result in zip(rest, results) if isinstance(result, Exception)]
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {args.out}")


if __name__ == "__main__":
    asyncio.run(main())
