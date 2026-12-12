"""Cut out the Reise figures (transparent background) for the fullscreen scenes: visitor entrances, the jury and the
chef on a rank-up. Reads the square pictures and writes a transparent WEBP of the same size next to them in cut/:

    frontend/public/reise/visitors/<key>.webp  →  frontend/public/reise/visitors/cut/<key>.webp
    frontend/public/reise/jury/<key>.webp      →  frontend/public/reise/jury/cut/<key>.webp
    frontend/public/reise/rival/<look>.webp    →  frontend/public/reise/rival/cut/<look>.webp
    frontend/public/reise/staff/<key>.webp     →  frontend/public/reise/staff/cut/<key>.webp
    frontend/public/reise/meister/<key>.webp   →  frontend/public/reise/meister/cut/<key>.webp (the craftsmen of the Kochschule)
    frontend/public/reise/muskat/<pose>.webp   →  frontend/public/reise/muskat/cut/<pose>.webp (the kitchen cat, reise_muskat.py)
    frontend/public/reise/avatars/m/rank-3.webp →  frontend/public/reise/avatars/m/cut/rank-3.webp

Runs locally with no API calls (the background-removal model is downloaded once, about 180 MB):

    pip install "rembg[cpu]"
    python backend/scripts/reise_cutouts.py                       # everything
    python backend/scripts/reise_cutouts.py visitors/ramsay       # single pictures (path below public/reise, no extension)

Run it again whenever reise_visitors.py, reise_muskat.py or reise_avatars.py redraws a picture.
"""

import sys
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "reise"
FOLDERS = ["visitors", "jury", "rival", "staff", "interior", "meister", "muskat", "avatars/m", "avatars/f"]
# Pictures that are never shown cut out (the Kochschule building stands in the street with its own fade).
SKIP = {"meister/kochschule"}
MODEL = "isnet-general-use"
# Pictures where the default model cuts away parts of the figure (light, round shapes in a group): u2net keeps them.
MODEL_FOR = {"visitors/dinner": "u2net", "rival/2": "u2net"}


def sources(only: list[str]) -> list[Path]:
    if only:
        return [ROOT / f"{name}.webp" for name in only]
    return [path for folder in FOLDERS for path in sorted((ROOT / folder).glob("*.webp")) if f"{folder}/{path.stem}" not in SKIP]


def main() -> None:
    sessions = {}
    for source in sources(sys.argv[1:]):
        target = source.parent / "cut" / source.name
        model = MODEL_FOR.get(source.relative_to(ROOT).with_suffix("").as_posix(), MODEL)
        session = sessions.get(model) or sessions.setdefault(model, new_session(model))
        with Image.open(source) as image:
            cut = remove(image.convert("RGB"), session=session, post_process_mask=True)
        target.parent.mkdir(parents=True, exist_ok=True)
        cut.save(target, format="WEBP", quality=86, alpha_quality=90, method=6)
        print(target.relative_to(ROOT))


if __name__ == "__main__":
    main()
