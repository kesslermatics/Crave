"""Generate the visitor and jury pictures of the Reise (Besuche, phase 5): one clay icon per visitor, event or jury
figure, saved as static files in the frontend (reise/visitors and reise/jury).

People (and the cat) get the male chef template as style reference, so they look like figures from the same board
game as the chef; events without a person (power cut, rush, mystery crate …) get the gear template, like the
equipment. Run it once and commit the pictures; the app never generates visitor pictures at runtime.

    OPENROUTER_API_KEY=... python backend/scripts/reise_visitors.py                    # all visitors
    OPENROUTER_API_KEY=... python backend/scripts/reise_visitors.py --items ramsay     # redo single ones

Needs `openai` and `Pillow` (both in backend/requirements.txt) and the templates in reise_avatar_templates/.
"""

import argparse
import asyncio
import os
import sys
from pathlib import Path

from openai import AsyncOpenAI

import reise_gear
from reise_avatars import MODEL, STYLE, TEMPLATES, as_data_url, cost_summary, generate, save

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "frontend" / "public" / "reise" / "visitors"
JURY_OUT = ROOT / "frontend" / "public" / "reise" / "jury"

# person: a character, head and upper body (chef template as style reference)
PEOPLE = {
    # surprise at the tasting
    "inspektor": "a mysterious restaurant inspector in a long beige trench coat and a dark fedora hat, peeking over a small black leather notebook, "
                 "one eyebrow raised, a tiny magnifying glass in the other hand",
    "ramsay": "a caricature of the famous British TV chef Gordon Ramsay as a toy-like figure: spiky blond hair, deep forehead wrinkles, "
              "a red furious face, mouth wide open shouting, white chef jacket, pointing a finger straight at the viewer",
    "kritiker": "a sophisticated restaurant critic with round glasses, a burgundy scarf and a folded newspaper under one arm, "
                "a fountain pen in the other hand, a sceptical look",
    "influencerin": "a trendy young food influencer woman holding up a smartphone on a short selfie stick, a small ring light behind her, "
                    "a big bright smile and a colourful outfit",
    "oma": "a sweet grandmother with grey hair in a bun, small round glasses, a flowered apron and a wooden spoon, a warm loving smile",
    "ernaehrung": "a friendly nutritionist woman in a light green blouse with a clipboard and a shiny green apple",
    "nonna": "a very old, fiery Italian grandmother (about 85) with wrinkles, white-grey hair under a dark headscarf and a black dress, "
             "holding a wooden rolling pin, a small plate of fresh pasta beside her, strictly raised eyebrows. A small rectangular fabric patch with "
             "the flag of Italy (green, white and red vertical stripes) is sewn on her dress at the chest, clearly visible",
    "sushi": "a calm, stern elderly sushi master in a white chef's coat and a white headband, holding a long thin sushi knife. A small rectangular "
             "fabric patch with the flag of Japan (white with a red circle) is sewn on the chest of the coat, clearly visible",
    "saucier": "a proud French saucier with a thin curled moustache, a tall toque and a red neckerchief, holding a small copper saucepan and a ladle. "
               "A small rectangular fabric patch with the flag of France (blue, white and red vertical stripes) is sewn on the chest of the jacket, clearly visible",
    "thai": "a cheerful Thai street-food cook woman in a colourful apron, tossing a wok with small flames rising from it. A small rectangular fabric "
            "patch with the flag of Thailand (red, white, wide blue, white and red horizontal stripes) is sewn on the apron at the chest, clearly visible",
    "neffe": "a little child of about five, clearly a small kid and not an adult: a big round head with chubby cheeks, messy hair and no hat, "
             "a bib with a food stain, a fork clenched in his small fist and a sceptical, frowning face",
    "fitness": "a muscular fitness coach with a sweatband and a tank top, a protein shaker in one hand and a small dumbbell in the other",
    "wissenschaftler": "a nerdy food scientist in a white lab coat with safety goggles pushed up on the forehead, holding a bubbling test tube",
    "tellerwaescher": "a tired dishwasher in yellow rubber gloves and a wet apron, holding a towering, wobbly stack of dirty plates and a sponge",
    "sommelier": "an elegant sommelier in a black waistcoat with a small silver tasting cup on a chain, swirling a glass of red wine",
    "katze": "a mischievous ginger house cat (an animal, not a person), upper body, sneakily holding a stolen piece of roast in its mouth, "
             "with a guilty sideways look; no counter, no kitchen, nothing behind it",
    "dinner": "four small toy-like dinner guests standing close together side by side, upper bodies, each holding up a blank round "
              "voting paddle on a stick at chest height, different hair colours and outfits; no table, nothing in front of them",
    # announced before cooking
    "lebensmittelkontrolle": "a strict food safety inspector from the health authority in a white coat and a hairnet, with a clipboard "
                             "and a probe thermometer",
    "stammgast": "a loyal regular guest, a round, friendly gentleman with a flat cap, leaning on a counter and raising one finger with a special request",
    "bauer": "a friendly farmer in dungarees and a straw hat, carrying a wooden crate of fresh seasonal vegetables",
    "schueler": "an eager young cooking student in a small paper chef's hat, holding a notebook and a pencil and raising one hand to ask a question",
}
# the jury of the tasting (same style as the visitors, saved to reise/jury)
JURY = {
    "ausbilder": "a warm, encouraging cooking instructor in his fifties with a short grey beard, a white chef jacket with rolled-up sleeves, "
                 "a small toque and a tasting spoon in one hand, an approving smile",
    "kuechenchef": "a strict head chef in his sixties with a tall toque, a black chef jacket and a neat grey moustache, arms crossed, "
                   "one eyebrow raised, demanding but fair",
    "ausschuss": "an examination board of three toy-like examiners standing close together side by side, upper bodies, all in dark suits: "
                 "an older man with glasses in the middle holding a big wax-seal stamp, two women left and right holding folders; "
                 "no table, nothing in front of them",
}
# object: an event without a person (gear template as style reference)
EVENTS = {
    "ansturm": "a ringing brass kitchen timer in front of a rail full of fluttering order tickets (blank paper), a little puff of steam, a feeling of rush",
    "frueher": "an old instant photo with a blank white border leaning against a small hourglass filled with saffron-coloured sand",
    "mystery": "a closed wooden mystery crate with warm golden light glowing out of the gap under its lid and a few sparkles around it",
    "stromausfall": "a single burning candle next to a cast-iron frying pan, a dark, unlit light bulb hanging above them",
    "kuehlschrank": "a small open retro fridge with a few leftovers inside (half a lemon, an egg, a wedge of cheese, a small bowl), cold light spilling out",
}


def person_prompt(key: str) -> str:
    text = PEOPLE.get(key) or JURY[key]
    return (
        "Use the attached picture as the style reference: the same rendering style, materials, toy-like proportions and simple face "
        "(small dark dot eyes), framing, lighting and background, but a different character as described. "
        f"Game character icon for a cooking-learning adventure game, a visitor who comes to judge the dish: {text}. "
        "Head and upper body, centred, facing the viewer, filling most of the frame and instantly recognisable at small size. "
        f"Style: {STYLE}. Square 1:1, plain dark espresso-brown background with a soft saffron glow behind the head. "
        "Absolutely no text, letters, numbers or logos."
    )


def event_prompt(key: str) -> str:
    return (
        "Use the attached picture as the style reference: the same rendering style, materials, colours, lighting, framing and background, "
        "but a different object as described, standing on its own with nothing behind it. "
        f"Game event icon for a cooking-learning adventure game: {EVENTS[key]}. One single object or a tiny scene, centred, large, "
        f"filling most of the frame and instantly recognisable at small size. Style: {STYLE}. "
        "Square 1:1, plain dark espresso-brown background with a soft saffron glow behind it. Absolutely no text, letters, numbers or logos."
    )


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--items", choices=sorted(PEOPLE | EVENTS | JURY), nargs="*", help="only these visitors (default: all)")
    parser.add_argument("--out", type=Path, default=OUT)
    parser.add_argument("--model", default=os.environ.get("IMAGE_MODEL", MODEL))
    args = parser.parse_args()
    keys = [key for key in PEOPLE | EVENTS | JURY if not args.items or key in args.items]
    client = AsyncOpenAI(api_key=os.environ["OPENROUTER_API_KEY"], base_url="https://openrouter.ai/api/v1")
    chef, gear = as_data_url(TEMPLATES / "m.webp"), as_data_url(TEMPLATES / "gear.webp")
    limit = asyncio.Semaphore(4)

    async def one(key: str) -> None:
        async with limit:
            print(key)
            path = (JURY_OUT if key in JURY else args.out) / f"{key}.webp"
            if key in PEOPLE or key in JURY:
                save(await generate(client, args.model, person_prompt(key), chef), path)
            else:
                reise_gear.save(await generate(client, args.model, event_prompt(key), gear), path)

    results = await asyncio.gather(*(one(key) for key in keys), return_exceptions=True)
    failed = [f"{key}: {result}" for key, result in zip(keys, results) if isinstance(result, Exception)]
    print(cost_summary())
    if failed:
        sys.exit("failed: " + "; ".join(failed))
    print(f"done → {args.out}")


if __name__ == "__main__":
    asyncio.run(main())
