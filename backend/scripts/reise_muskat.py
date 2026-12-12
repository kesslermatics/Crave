"""Generate Muskat, the kitchen cat who explains the Reise (tutorials, celebrations, a comforting word, kitchen tips):
one full-body picture per pose, saved as static files in frontend/public/reise/muskat/<pose>.webp. Afterwards cut them
out with reise_cutouts.py (folder muskat); the app only shows the cut-out versions.

The first pose (hallo) takes the male chef template as style reference, so Muskat looks like a figure from the same
board game as the chef; it is kept uncropped in reise_avatar_templates/muskat.webp, and every other pose gets it as
reference, so she stays the same cat and only pose and expression change. Run it once and commit the pictures; the
app never generates her at runtime.

    OPENROUTER_API_KEY=... python backend/scripts/reise_muskat.py                    # all poses
    OPENROUTER_API_KEY=... python backend/scripts/reise_muskat.py --poses jubelt zeigt  # redo single poses (keeps hallo as reference)

Prints what the calls cost. Needs `openai` and `Pillow` (both in backend/requirements.txt).
"""

import argparse
import asyncio
import io
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI
from PIL import Image

from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, cost_summary, generate, save_template

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "muskat"
TEMPLATE = TEMPLATES / "muskat.webp"
STYLE_REFERENCE = TEMPLATES / "m.webp"
SIDE = 640

CAT = ("Muskat, a cute, chubby ginger tabby cat mascot with a cream-coloured belly, muzzle and paws, soft orange stripes, a big round "
       "head, two small dark dot eyes, a tiny pink nose, a small friendly smile and soft rosy cheeks, a small white chef's toque sitting "
       "slightly tilted between the ears and a saffron-yellow neckerchief; she stands upright on her hind legs like a toy figure, with a "
       "long striped tail ending in a soft curl")

# Must stay in step with MuskatPose in frontend/src/lib/muskat.ts.
POSES = {
    "hallo": "waving hello with one raised paw, a big warm smile, the other paw resting on her belly",
    "zeigt": "pointing with one outstretched front paw to the right side of the picture (the viewer's right), her head and eyes turned the same way, "
             "an inviting smile as if saying 'look over there'",
    "oben": "pointing straight up with one front paw above her head, looking up at it with an excited smile",
    "unten": "leaning forward a little with one front paw stretched far out and down, the paw clearly pointing at the floor in front of her "
             "and a little to the side, looking down at that spot with an encouraging smile, the other paw on her hip",
    "erklaert": "explaining like a friendly teacher: holding a wooden cooking spoon raised like a pointer in one paw, the other paw on her hip, "
                "a confident little smile",
    "staunt": "amazed and delighted: both front paws pressed to her cheeks, mouth open in a small round 'oh', eyes a little bigger, ears perked up",
    "jubelt": "cheering with joy: both front paws thrown high in the air, eyes squeezed shut happily like two little arcs, a wide open smile, "
              "hopping off the ground, the tail swishing",
    "denkt": "thinking: one paw on her chin, looking up to the side with a curious expression, the tail curled into a question mark",
    "misstrauisch": "suspicious and on guard: eyes narrowed into a squint, front paws crossed over her chest, ears turned slightly back, "
                    "the tail puffed up big and fluffy",
    "troestet": "comforting and warm: holding out a steaming mug of cocoa with both front paws towards the viewer, head tilted with a gentle, "
                "sympathetic smile",
    "schlaeft": "fast asleep, curled up into a round loaf on the floor with the tail wrapped around her, eyes closed as two little arcs, "
                "the chef's toque slipped sideways, utterly peaceful",
    "liest": "sitting on the floor reading a small open cookbook held in both front paws, tiny round reading glasses on her nose, "
             "absorbed and content",
}


def prompt(pose: str, reference: str) -> str:
    lead = {
        "style": "Use the attached picture as the style reference: the same rendering style, materials, colours, toy-like proportions and simple "
                 "face (small dark dot eyes), lighting and background, but a different character as described, shown full body. ",
        "template": "Use the attached picture as the template: the very same cat with the same head, face, fur colours and stripes, toque, "
                    "neckerchief, proportions, size in the frame, lighting and background; only pose and expression change as described. ",
    }[reference]
    return (
        f"{lead}Game mascot for a cooking-learning adventure game, the kitchen cat who explains everything: {CAT}. Pose: {POSES[pose]}. "
        "Full body, centred, facing the viewer, with a wide empty margin on every side so nothing is cut off, instantly readable at small size. "
        f"Style: {STYLE}. Square 1:1, plain flat dark espresso-brown background, no floor, no cast shadow, no other objects than described. "
        "Absolutely no text, letters, numbers or logos."
    )


def save(raw: bytes, path: Path) -> None:
    """The app's picture: the full square, only scaled, so every pose keeps the same size and baseline."""
    with Image.open(io.BytesIO(raw)) as source:
        image = source.convert("RGB")
    side = min(image.size)
    left, top = (image.width - side) // 2, (image.height - side) // 2
    image = image.crop((left, top, left + side, top + side)).resize((SIDE, SIDE), Image.Resampling.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="WEBP", quality=86, method=6)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--poses", choices=sorted(POSES), nargs="*", help="only these poses (default: all)")
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    poses = [pose for pose in POSES if not args.poses or pose in args.poses]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    if "hallo" in poses or not TEMPLATE.exists():
        print("hallo (template, chef as style reference)")
        raw = await generate(client, args.model, prompt("hallo", "style"), as_data_url(STYLE_REFERENCE))
        save_template(raw, TEMPLATE)
        save(raw, OUT / "hallo.webp")
    reference = as_data_url(TEMPLATE)
    limit = asyncio.Semaphore(4)

    async def one(pose: str) -> None:
        async with limit:
            print(pose)
            save(await generate(client, args.model, prompt(pose, "template"), reference), OUT / f"{pose}.webp")

    rest = [pose for pose in poses if pose != "hallo"]
    results = await asyncio.gather(*(one(pose) for pose in rest), return_exceptions=True)
    failed = [f"{pose}: {result}" for pose, result in zip(rest, results) if isinstance(result, Exception)]
    print(cost_summary())
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {OUT}")


if __name__ == "__main__":
    asyncio.run(main())
