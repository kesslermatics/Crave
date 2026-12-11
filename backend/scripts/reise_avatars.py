"""Generate the fixed chef series of the Reise: one picture per rank and figure, saved as static files in the frontend.

The chef is a generic, toy-like mascot icon (not a portrait), in a male (m) and a female (f) version; the person
picks one in the kitchen profile. Per figure the first picture (Küchenhilfe) is the template: it is kept uncropped
in reise_avatar_templates/ and every other rank gets it as reference, so it stays the same figure and only the
outfit grows with the rank. The female template is drawn with the male one as style reference. Run it once and
commit the pictures; the app never generates avatars at runtime.

    OPENROUTER_API_KEY=... python backend/scripts/reise_avatars.py                    # both figures, all ranks
    OPENROUTER_API_KEY=... python backend/scripts/reise_avatars.py --chef f --ranks 3 7  # redo single ranks

Rank 0 is only redrawn when asked for (or when its template is missing). Needs `openai` and `Pillow`
(both in backend/requirements.txt).
"""

import argparse
import asyncio
import base64
import io
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI, OpenAIError
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "avatars"
TEMPLATES = Path(__file__).resolve().parent / "reise_avatar_templates"
MODEL = "google/gemini-3.1-flash-lite-image"
SIDE = 512
CROP = 0.87

# Must stay in step with RANKS in frontend/src/lib/reise.ts (same order, same count).
RANK_LOOKS = [
    "a simple white cotton kitchen cap and a plain beige apron over a t-shirt",
    "a small white chef's toque and a white chef jacket with exactly one wide saffron stripe around the upper sleeve",
    "a small white chef's toque and a white chef jacket with exactly two wide saffron stripes around the upper sleeve, clearly separated",
    "a small white chef's toque and a white chef jacket with exactly three wide saffron stripes around the upper sleeve, clearly separated",
    "a medium white chef's toque, a crisp white double-breasted chef jacket and a saffron neckerchief",
    "a medium white chef's toque, a white double-breasted chef jacket, a saffron neckerchief and a small copper ladle pin",
    "a medium white chef's toque, a white double-breasted chef jacket and a caramel-brown bib apron",
    "a tall white chef's toque and a white double-breasted jacket with espresso-brown piping",
    "a tall pleated white chef's toque and an elegant white jacket with golden buttons",
    "a very tall pleated chef's toque, a white jacket with golden buttons and a golden medal on a ribbon",
    "a very tall pleated chef's toque, an elegant white jacket with golden buttons and golden collar trim, and exactly one large shiny golden star badge on the chest, clearly visible",
    "a very tall pleated chef's toque, an elegant white jacket with golden buttons and golden collar trim, and exactly two large shiny golden star badges side by side on the chest, clearly visible",
    "a very tall pleated chef's toque with a thin golden band, an elegant white jacket with golden buttons and golden collar trim, and exactly three large shiny golden star badges in a row on the chest, clearly visible",
]
FIGURES = {
    "m": "a simple toy-like young man, like a game piece on a board game map, not a realistic portrait. Very simple face: a round head, "
         "two small dark dot eyes, a small friendly smile and soft rosy cheeks, short dark-brown hair mostly hidden under the headwear",
    "f": "a simple toy-like young woman, like a game piece on a board game map, not a realistic portrait. Very simple face: a round head, "
         "two small dark dot eyes with tiny lashes, a small friendly smile and soft rosy cheeks, dark-brown hair in a short ponytail peeking out under the headwear",
}
STYLE = (
    "stylised 3D render with soft clay-like materials, rounded friendly shapes, warm saffron-gold, caramel and espresso-brown palette, "
    "gentle rim light, playful premium game UI look, as simple and iconic as an app icon"
)


def prompt(rank: int, chef: str, reference: str | None) -> str:
    """reference: None (from the prompt alone), "template" (same figure, new outfit) or "style" (same look, other figure)."""
    lead = {
        None: "",
        "template": "Use the attached picture as the template: the very same figure with the same head, face, colours, pose, framing, "
                    "lighting and background, only the outfit changes. ",
        "style": "Use the attached picture as the style reference: the same rendering style, materials, colours, proportions, pose, framing, "
                 "lighting and background, but a different figure as described. ",
    }[reference]
    return (
        f"{lead}Game avatar icon of a cute, generic chef mascot: {FIGURES[chef]}. "
        "Head and upper body, centred, facing the viewer, filling most of the frame. "
        f"Outfit: {RANK_LOOKS[rank]}. Style: {STYLE}. "
        "Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. Absolutely no text, letters, numbers or logos."
    )


# What every picture call cost in US dollars (OpenRouter's usage accounting), failed attempts included.
COSTS: list[float] = []


def cost_summary() -> str:
    if not COSTS:
        return "cost: unknown (no usage reported)"
    return f"cost: ${sum(COSTS):.4f} for {len(COSTS)} calls, ${sum(COSTS) / len(COSTS):.4f} per call"


async def generate(client: AsyncOpenAI, model: str, text: str, reference: str | None) -> bytes:
    content: list[dict] = [{"type": "text", "text": text}]
    if reference:
        content.append({"type": "image_url", "image_url": {"url": reference}})
    for attempt in range(3):
        try:
            response = await client.chat.completions.create(
                model=model, messages=[{"role": "user", "content": content}], extra_body={"modalities": ["image", "text"], "usage": {"include": True}},
            )
        except OpenAIError as error:
            print(f"  attempt {attempt + 1} failed: {error}", file=sys.stderr)
            continue
        # With an own provider key (BYOK) OpenRouter bills only its fee as "cost"; Google's part is the upstream cost.
        extra = (getattr(getattr(response, "usage", None), "model_extra", None) or {})
        upstream = (extra.get("cost_details") or {}).get("upstream_inference_cost") if isinstance(extra.get("cost_details"), dict) else None
        parts = [value for value in (extra.get("cost"), upstream) if isinstance(value, (int, float))]
        if parts:
            COSTS.append(float(sum(parts)))
        message = response.choices[0].message if response.choices else None
        images = (message.model_extra or {}).get("images") if message is not None else None
        url = (images[0].get("image_url") or {}).get("url") if isinstance(images, list) and images and isinstance(images[0], dict) else None
        if isinstance(url, str) and url.startswith("data:image/"):
            return base64.b64decode(url.split(",", 1)[1])
        print(f"  attempt {attempt + 1} returned no picture", file=sys.stderr)
    raise RuntimeError("no picture after 3 attempts")


def save(raw: bytes, path: Path) -> None:
    """The app's picture: cropped a little tighter, so the figure fills the round frame. The window sits a little
    high, so tall toques keep their tip and only the shoulders are cut."""
    with Image.open(io.BytesIO(raw)) as source:
        image = source.convert("RGB")
    side = round(min(image.size) * CROP)
    left, top = (image.width - side) // 2, round((image.height - side) * 0.3)
    image = image.crop((left, top, left + side, top + side)).resize((SIDE, SIDE), Image.Resampling.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="WEBP", quality=84, method=6)


def save_template(raw: bytes, path: Path) -> None:
    """Uncropped, so later ranks are drawn with the original framing."""
    with Image.open(io.BytesIO(raw)) as source:
        image = source.convert("RGB")
    image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, format="WEBP", quality=92, method=6)


def as_data_url(path: Path) -> str:
    with Image.open(path) as source:
        buffer = io.BytesIO()
        source.convert("RGB").save(buffer, format="PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")


async def series(client: AsyncOpenAI, model: str, chef: str, ranks: list[int], out: Path) -> list[str]:
    template = TEMPLATES / f"{chef}.webp"
    if 0 in ranks or not template.exists():
        style = TEMPLATES / "m.webp" if chef != "m" and (TEMPLATES / "m.webp").exists() else None
        print(f"{chef} rank 0 (template{', male figure as style reference' if style else ''})")
        raw = await generate(client, model, prompt(0, chef, "style" if style else None), as_data_url(style) if style else None)
        save_template(raw, template)
        save(raw, out / chef / "rank-0.webp")
    reference = as_data_url(template)
    limit = asyncio.Semaphore(4)

    async def one(rank: int) -> None:
        async with limit:
            print(f"{chef} rank {rank}")
            save(await generate(client, model, prompt(rank, chef, "template"), reference), out / chef / f"rank-{rank}.webp")

    results = await asyncio.gather(*(one(rank) for rank in ranks if rank != 0), return_exceptions=True)
    return [f"{chef}: {result}" for result in results if isinstance(result, Exception)]


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--chef", choices=sorted(FIGURES), nargs="*", help="only this figure (default: both, the male one first)")
    parser.add_argument("--ranks", type=int, nargs="*", help="only these ranks (default: all)")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    chefs = args.chef or ["m", "f"]
    ranks = sorted(set(args.ranks if args.ranks else range(len(RANK_LOOKS))))
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    failed: list[str] = []
    for chef in chefs:  # one after the other: the female template takes the male one as style reference
        failed += await series(client, args.model, chef, ranks, args.out)
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {args.out}")


if __name__ == "__main__":
    asyncio.run(main())
