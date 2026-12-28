"""Phase 9, „Deine Straße“: restaurants born from three-star stations (docs/reise.md → Dein Restaurant).

Each restaurant sells only its dish. Its economy runs by the hour – guests are the smallest of demand, seats, kitchen,
service and washing-up; revenue minus ingredients minus wages goes into its register, which fills for at most eight
hours – and is settled lazily: every read or change first books the hours since `computed_at`. The quality comes from
the person's real cooking: their best score, slowly drifting down unless they cook the dish again (Probekochen).
"""

import logging
import math
import random
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import reise, stadt
from app.auth import get_current_user
from app.config import get_settings
from app.db import get_session, get_session_factory
from app.models import LearnAttempt, LearnProfile, LearnRegion, LearnRestaurant, LearnStage, LearnWorld, User

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/reise/restaurants", tags=["reise"])
BERLIN = ZoneInfo("Europe/Berlin")

OPEN_PRICES = (300, 500, 800, 1_200, 1_600)  # Safran to open a restaurant on the first, second … lot of the Altstadt
START_CAPITAL = 300         # euro with the first restaurant
THREE_STARS = reise.STAR_THRESHOLDS[-1]
CAP_HOURS = 8               # the register fills for at most this long
TURNOVER = 1.5              # guests per seat and hour
TIPS = 0.05
REPUTATION_HOURS = 72       # how slowly the reputation follows what it deserves
GRACE_DAYS = 21             # the team holds the standard this long after opening or a Probekochen
DECAY_DAYS = 3              # then one point every three days …
FLOOR = 0.85                # … never below 85 % of the best score
BOOST_HOURS = 24            # "Der Chef ist da" after a Probekochen
BOOST = 1.2
STEP_LIMIT = 48             # at most this many hourly steps per settlement (the register is full long before)
STOREFRONT_SIDE = 640
STOREFRONT_THUMBNAIL = 256
REVIEWS_PER_DAY = 3
REVIEWS_KEEP = 30
# A Zeitungskritik of the restaurant's dish hangs on its wall: from this rating (0–10) on, guests × factor for so many
# days and the reputation moves by so much. A bad one costs guests.
PRESS_EFFECTS = [(9.0, 1.3, 5, 0.3), (7.0, 1.15, 3, 0.15), (5.0, 1.0, 0, 0.0), (0.0, 0.85, 3, -0.3)]
# Street slots by rank index: one from the Gesellenprüfung (Jungkoch), then Chef de Partie, Küchenchef, Meister, stars.
SLOTS_BY_RANK = [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 5, 5, 5]
# Euro ever collected → Safran, once each.
MILESTONES = [(1_000, 30), (10_000, 60), (100_000, 100), *stadt.EXTRA_MILESTONES]

LEVELS: list[dict[str, Any]] = [
    {"name": "Imbiss", "seats": 4, "base": 6, "price": 8, "cost": 0, "hours": 0, "slots": {"koch": 1, "service": 1, "spueler": 1},
     "look": "a tiny street food stand with a small counter, a little awning and two stools"},
    {"name": "Bistro", "seats": 12, "base": 16, "price": 12, "cost": 800, "hours": 2, "slots": {"koch": 2, "service": 2, "spueler": 1},
     "look": "a cosy little bistro with a striped awning, warm windows and a few tables outside"},
    {"name": "Restaurant", "seats": 24, "base": 32, "price": 18, "cost": 3_000, "hours": 6, "slots": {"koch": 3, "service": 3, "spueler": 2},
     "look": "a proper restaurant on a street corner with big glowing windows, a terrace and potted plants"},
    {"name": "Gourmet", "seats": 40, "base": 55, "price": 30, "cost": 10_000, "hours": 12, "slots": {"koch": 4, "service": 4, "spueler": 2},
     "look": "an elegant fine-dining restaurant with tall arched windows, warm golden light, a canopy over the entrance and a lantern by the door"},
]
PRICE_TIERS = [
    {"name": "günstig", "factor": 0.75, "demand": 1.25},
    {"name": "fair", "factor": 1.0, "demand": 1.0},
    {"name": "gehoben", "factor": 1.4, "demand": 0.7},
]
ROLES: dict[str, dict[str, Any]] = {
    "koch": {"name": "Koch", "plural": "Köche", "wage": 6, "base": 5, "per_level": 2, "what": "Teller pro Stunde"},
    "service": {"name": "Service", "plural": "Service", "wage": 4, "base": 8, "per_level": 3, "what": "Gäste pro Stunde"},
    "spueler": {"name": "Spüler", "plural": "Spülküche", "wage": 3, "base": 10, "per_level": 5, "what": "Teller pro Stunde in der Spülküche"},
}
# Without a dishwasher the team washes up on the side, and without service the kitchen carries the plates out itself:
# that much per hour, so a fresh Imbiss with its free cook already earns a little.
WASH_ON_THE_SIDE = 6
SERVE_ON_THE_SIDE = 4
# Experience: a level more after this many hours on the team (an Naturtalent learns twice as fast).
LEVEL_HOURS = [48, 168, 504, 1_080]

TRAITS: dict[str, dict[str, Any]] = {
    "flink": {"label": "Flink", "text": "20 % schneller", "speed": 1.2},
    "sorgfaeltig": {"label": "Sorgfältig", "text": "+3 Punkte Qualität", "quality": 3},
    "charmant": {"label": "Charmant", "text": "+10 % Trinkgeld", "tips": 0.1},
    "sparsam": {"label": "Sparsam", "text": "15 % weniger Wareneinsatz", "ingredients": 0.85},
    "schludrig": {"label": "Schnell, aber schludrig", "text": "30 % schneller, −3 Punkte Qualität", "speed": 1.3, "quality": -3},
    "ruhig": {"label": "Die Ruhe selbst", "text": "10 % schneller, auch im Trubel", "speed": 1.1},
    "bescheiden": {"label": "Bescheiden", "text": "25 % weniger Lohn", "wage": 0.75},
    "talent": {"label": "Naturtalent", "text": "lernt doppelt so schnell", "learn": 2},
}

# The 30 people of the street, ten per role, each once. Their portraits are static clay figures
# (frontend/public/reise/staff/<key>.webp, backend/scripts/reise_staff.py); `look` is the picture's description.
STAFF: list[dict[str, Any]] = [
    # Köche
    {"key": "luca", "name": "Luca Ferri", "role": "koch", "trait": "flink", "level": 2, "bio": "Kommt aus einer Pizzeria in Neapel und kocht, als wäre jeden Abend Samstag.", "look": "a young Italian cook with curly black hair, a white chef jacket and a red neckerchief, cheerful grin"},
    {"key": "hanna", "name": "Hanna Brückner", "role": "koch", "trait": "sorgfaeltig", "level": 2, "bio": "Wiegt jedes Gramm ab und probiert jede Sauce zweimal.", "look": "a focused woman in her thirties with a blonde braid, round glasses and a white chef jacket, holding a tasting spoon"},
    {"key": "kenji", "name": "Kenji Mori", "role": "koch", "trait": "ruhig", "level": 3, "bio": "Hat zehn Jahre in Osaka gearbeitet. Nichts bringt ihn aus der Ruhe.", "look": "a calm Japanese cook in his forties with short grey-black hair, a dark headband and a dark blue chef jacket"},
    {"key": "fatma", "name": "Fatma Aydın", "role": "koch", "trait": "sparsam", "level": 2, "bio": "Verwertet alles – aus Resten macht sie das beste Tagesgericht.", "look": "a warm Turkish woman in her fifties with a patterned headscarf and a white apron, rolling up her sleeves"},
    {"key": "jonas", "name": "Jonas Albrecht", "role": "koch", "trait": "schludrig", "level": 1, "bio": "Der Schnellste am Herd. Und manchmal auch der mit dem meisten Chaos.", "look": "a lanky young cook with a messy brown mop of hair, a stained white jacket and a confident grin"},
    {"key": "amara", "name": "Amara Diallo", "role": "koch", "trait": "talent", "level": 1, "bio": "Gerade fertig mit der Ausbildung – und lernt schneller als alle anderen.", "look": "a young Senegalese woman with deep dark-brown skin, short black natural hair, small gold hoop earrings and a crisp white chef jacket, eager smile"},
    {"key": "piet", "name": "Piet van Dijk", "role": "koch", "trait": "bescheiden", "level": 1, "bio": "Will einfach kochen. Über Geld redet er nicht gern.", "look": "a shy tall Dutch man with a red beard, a beanie and a plain grey apron"},
    {"key": "sofia", "name": "Sofia Marín", "role": "koch", "trait": "flink", "level": 3, "bio": "Hat in Barcelona Tapas für hundert Gäste am Abend gemacht.", "look": "a Spanish woman in her thirties with a high dark ponytail, a black chef jacket and hoop earrings, energetic pose"},
    {"key": "theo", "name": "Theo Brandt", "role": "koch", "trait": "sorgfaeltig", "level": 3, "bio": "Alter Hase aus der Hotelküche. Sein Fond ist legendär.", "look": "an older German chef in his sixties with a white moustache, a tall toque and a spotless white jacket"},
    {"key": "mira", "name": "Mira Novak", "role": "koch", "trait": "sparsam", "level": 1, "bio": "Plant den Einkauf auf den Cent genau.", "look": "a young Croatian woman with a pixie cut, freckles and a green apron, holding a notepad"},
    # Service
    {"key": "lotte", "name": "Lotte Sommer", "role": "service", "trait": "charmant", "level": 2, "bio": "Merkt sich jeden Stammgast – und dessen Lieblingswein.", "look": "a friendly young woman with a strawberry-blonde bob, a black waistcoat and a notepad, bright smile"},
    {"key": "emil", "name": "Emil Haas", "role": "service", "trait": "flink", "level": 2, "bio": "Trägt fünf Teller auf einmal und verliert nie einen.", "look": "a slim young man with slicked-back hair, a white shirt and a black apron, balancing three plates"},
    {"key": "yara", "name": "Yara Haddad", "role": "service", "trait": "ruhig", "level": 3, "bio": "Bleibt freundlich, auch wenn der halbe Laden gleichzeitig bestellt.", "look": "a poised Lebanese woman in her thirties with long dark wavy hair, a burgundy waistcoat and a calm smile"},
    {"key": "ben", "name": "Ben Okafor", "role": "service", "trait": "charmant", "level": 1, "bio": "Bringt jeden Tisch zum Lachen. Das Trinkgeld folgt.", "look": "a tall Nigerian-German man in his twenties with a short fade, a denim shirt and a brown leather apron, big laugh"},
    {"key": "greta", "name": "Greta Lind", "role": "service", "trait": "bescheiden", "level": 1, "bio": "Studiert nebenbei und ist froh über jede Schicht.", "look": "a young Swedish student with a long blonde braid, a striped shirt and a small black apron"},
    {"key": "malik", "name": "Malik Rahimi", "role": "service", "trait": "flink", "level": 1, "bio": "Kennt die kürzesten Wege zwischen allen Tischen.", "look": "a young Afghan-German man with a neat beard, a white shirt and a black bow tie, quick on his feet"},
    {"key": "carla", "name": "Carla Rossi", "role": "service", "trait": "talent", "level": 1, "bio": "Neu im Service, aber nach einer Woche schon unersetzlich.", "look": "a young Italian woman with a dark bob and red lipstick, a black waistcoat, confident stance"},
    {"key": "finn", "name": "Finn Petersen", "role": "service", "trait": "ruhig", "level": 2, "bio": "Norddeutsch gelassen. Ein Lächeln, ein Nicken, alles erledigt.", "look": "a laid-back North German man with sandy hair, a navy knit sweater and a long white apron"},
    {"key": "ines", "name": "Ines Duarte", "role": "service", "trait": "charmant", "level": 3, "bio": "War Sommelière in Lissabon und empfiehlt immer genau das Richtige.", "look": "an elegant Portuguese woman in her forties with grey-streaked dark hair in a bun, a black dress and a small silver tasting cup"},
    {"key": "oskar", "name": "Oskar Wendt", "role": "service", "trait": "sparsam", "level": 2, "bio": "Achtet darauf, dass nichts zurückgeht und nichts verschwendet wird.", "look": "a precise middle-aged man with a grey side parting, rimless glasses and a burgundy waistcoat"},
    # Spüler
    {"key": "rudi", "name": "Rudi Kowalski", "role": "spueler", "trait": "flink", "level": 2, "bio": "Die Spülmaschine und er sind seit Jahren ein eingespieltes Team.", "look": "a stocky friendly man in his fifties with a bald head, rolled-up sleeves and yellow rubber gloves"},
    {"key": "anni", "name": "Anni Schulz", "role": "spueler", "trait": "ruhig", "level": 2, "bio": "Singt beim Abwasch. Der Stapel wird trotzdem nie zu hoch.", "look": "a cheerful older woman with grey curls, a headscarf and a blue apron, humming"},
    {"key": "tarek", "name": "Tarek Nasser", "role": "spueler", "trait": "talent", "level": 1, "bio": "Spült, um in die Küche zu kommen – und schaut den Köchen genau zu.", "look": "a young Syrian man with curly dark hair, a grey t-shirt and a wet apron, curious eyes"},
    {"key": "paula", "name": "Paula Jung", "role": "spueler", "trait": "bescheiden", "level": 1, "bio": "Schülerin mit Ferienjob. Pünktlich, fleißig, günstig.", "look": "a teenage girl with a high ponytail, a hoodie under a big white apron and yellow gloves"},
    {"key": "dragan", "name": "Dragan Petrović", "role": "spueler", "trait": "flink", "level": 3, "bio": "Hat in einer Kantine für tausend Leute gespült. Hier ist Urlaub.", "look": "a big strong Serbian man in his forties with a black moustache, forearm tattoos and a rubber apron"},
    {"key": "lena", "name": "Lena Vogt", "role": "spueler", "trait": "sparsam", "level": 2, "bio": "Spart Wasser, Strom und Spülmittel – und erzählt gern davon.", "look": "a young woman with short dyed teal hair, a nose ring and a green apron, holding a scrub brush"},
    {"key": "kwame", "name": "Kwame Mensah", "role": "spueler", "trait": "charmant", "level": 1, "bio": "Bringt die schmutzigen Teller vom Tisch und dabei alle zum Lachen.", "look": "a young Ghanaian man with short dreadlocks, a bright yellow t-shirt and a white apron, big smile"},
    {"key": "rosi", "name": "Rosi Huber", "role": "spueler", "trait": "ruhig", "level": 3, "bio": "Seit vierzig Jahren in Großküchen. Hat schon alles gesehen.", "look": "a tough little old Bavarian woman with white hair in a bun, a dirndl blouse and long rubber gloves"},
    {"key": "viktor", "name": "Viktor Lehmann", "role": "spueler", "trait": "schludrig", "level": 1, "bio": "Schnell wie der Blitz. Glänzen tut nicht alles.", "look": "a wiry young man with a buzz cut, a black t-shirt and an apron splashed with foam, rushing"},
    {"key": "nina", "name": "Nina Sato", "role": "spueler", "trait": "sorgfaeltig", "level": 2, "bio": "Bei ihr glänzt jedes Glas. Das merken auch die Gäste.", "look": "a neat young Japanese-German woman with a short black bob, a white headscarf and a light blue apron, polishing a glass"},
]
STAFF_BY_KEY = {person["key"]: person for person in STAFF}
# Phase 11: with many restaurants the 30 people of the street are soon all hired. Then Aushilfen apply – people without a
# picture (the app shows their initials), made from their key "hilfe-<role>-<n>", always the same person for the same key.
AUSHILFEN = {
    "koch": ["Maja", "Tobias", "Selin", "Arne", "Lucia", "Kemal", "Ida", "Mateo", "Frieda", "Noah", "Zeynep", "Jannik"],
    "service": ["Lea", "Can", "Romy", "Elias", "Nora", "Bilal", "Clara", "Luis", "Ronja", "Milan", "Aylin", "Fiete"],
    "spueler": ["Jule", "Hakan", "Pia", "Bruno", "Leni", "Dario", "Merle", "Samir", "Ella", "Oskar", "Lina", "Jaro"],
}


def person_of(key: str) -> dict[str, Any] | None:
    """A person of the team by key: one of the 30, or an Aushilfe (Phase 11)."""
    if key in STAFF_BY_KEY:
        return STAFF_BY_KEY[key]
    parts = key.split("-")
    if len(parts) != 3 or parts[0] != "hilfe" or parts[1] not in AUSHILFEN or not parts[2].isdigit():
        return None
    role, number = parts[1], int(parts[2])
    names = AUSHILFEN[role]
    name = f"{names[number % len(names)]} {chr(65 + (number * 7 + len(role)) % 26)}."
    trait = list(TRAITS)[(number * 5 + len(role)) % len(TRAITS)]
    return {"key": key, "name": name, "role": role, "trait": trait, "level": 1 + number % 2, "aushilfe": True,
            "bio": "Kam über die Zeitarbeit, als dein Team zu klein wurde – und will bleiben.", "look": ""}


# ---------------------------------------------------------------- the economy


def now_utc() -> datetime:
    return datetime.now(UTC)


def today_key(moment: datetime | None = None) -> str:
    return (moment or now_utc()).astimezone(BERLIN).date().isoformat()


def slots_for(profile: LearnProfile) -> int:
    rank = reise.rank_index(profile.xp, profile.cleared_ranks)
    return SLOTS_BY_RANK[min(rank, len(SLOTS_BY_RANK) - 1)]


def open_price(taken: int) -> int:
    """Safran for the next restaurant in the Altstadt, by how many of its lots are taken."""
    return OPEN_PRICES[min(taken, len(OPEN_PRICES) - 1)]


def altstadt_count(restaurants: list[LearnRestaurant]) -> int:
    return sum(1 for restaurant in restaurants if (restaurant.district or stadt.ALTSTADT) == stadt.ALTSTADT)


def next_slot_rank(profile: LearnProfile) -> int | None:
    """The rank index that opens the next street slot (None when all are open)."""
    current = slots_for(profile)
    return next((rank for rank, slots in enumerate(SLOTS_BY_RANK) if slots > current), None)


def staff_level(entry: dict[str, Any], moment: datetime) -> int:
    person = person_of(entry["key"]) or STAFF[0]
    hours = max(0.0, (moment - datetime.fromisoformat(entry["hired_at"])).total_seconds() / 3600)
    hours *= TRAITS[person["trait"]].get("learn", 1)
    # The Akademie (phase 11): people hired after it stands start a level higher.
    return min(5, person["level"] + int(entry.get("academy", 0)) + sum(1 for threshold in LEVEL_HOURS if hours >= threshold))


def wage(person: dict[str, Any], level: int, raises: int = 0) -> float:
    return ROLES[person["role"]]["wage"] * (1 + 0.25 * (level - 1)) * TRAITS[person["trait"]].get("wage", 1) * (1 + 0.1 * raises)


def hire_fee(person: dict[str, Any]) -> int:
    return round(wage(person, person["level"]) * 10)


def team(restaurant: LearnRestaurant, moment: datetime) -> list[tuple[dict[str, Any], int]]:
    return [(person, staff_level(entry, moment)) for entry in restaurant.staff or [] if (person := person_of(str(entry.get("key"))))]


def crew(restaurant: LearnRestaurant, moment: datetime) -> list[tuple[dict[str, Any], int, dict[str, Any]]]:
    """The team with each one's entry (mood, raises, day off)."""
    return [(person, staff_level(entry, moment), entry) for entry in restaurant.staff or [] if (person := person_of(str(entry.get("key"))))]


def on_duty(entry: dict[str, Any], moment: datetime) -> bool:
    return not entry.get("off_until") or moment >= datetime.fromisoformat(entry["off_until"])


def standard_at(restaurant: LearnRestaurant, moment: datetime) -> float:
    """The standard the team keeps: the score of the last Probekochen, after the grace period one point less every
    three days, never below 85 % of the best score."""
    days = max(0.0, (moment - restaurant.standard_at).total_seconds() / 86_400)
    drift = math.floor(max(0.0, days - GRACE_DAYS) / DECAY_DAYS)
    return max(restaurant.standard - drift, restaurant.best * FLOOR)


def active_effects(restaurant: LearnRestaurant, moment: datetime) -> list[dict[str, Any]]:
    """Passing effects of events and Günther: {key, kind (demand | quality | kueche | service), value, until, label}."""
    return [effect for effect in restaurant.effects or [] if not effect.get("until") or moment < datetime.fromisoformat(effect["until"])]


def effect_factor(restaurant: LearnRestaurant, moment: datetime, kind: str) -> float:
    return math.prod(float(effect["value"]) for effect in active_effects(restaurant, moment) if effect["kind"] == kind)


def quality_at(restaurant: LearnRestaurant, members: list[tuple[dict[str, Any], int]], moment: datetime) -> float:
    """What lands on the plate: the standard times the kitchen's skill (a level-1 kitchen cooks at 86 %)."""
    cooks = [(person, level) for person, level in members if person["role"] == "koch"]
    if not cooks:
        return 0.0
    skill = 0.86 + 0.035 * (sum(level for _, level in cooks) / len(cooks) - 1)
    traits = sum(TRAITS[person["trait"]].get("quality", 0) for person, _ in members)
    events = sum(float(effect["value"]) for effect in active_effects(restaurant, moment) if effect["kind"] == "quality")
    supplier = SUPPLIERS[restaurant.supplier]["quality"]
    return max(0.0, min(100.0, menu_standard(restaurant, moment) * min(1.0, skill) + traits + events + supplier))


# ---------------------------------------------------------------- what a guest experiences
# One model for both: the reputation drifts towards what an average guest would give, and each day's reviewers are
# single visits drawn from the same model (their cook, their server, their wait).

NO_SERVICE_MOOD = -0.25     # without service the kitchen carries the plates out itself – a little hectic
WAIT_KIND = {"nachfrage": "bis zum Essen", "plaetze": "auf einen Platz", "kueche": "aufs Essen", "service": "auf die Bestellung", "spuelen": "auf sauberes Geschirr"}


def plate_stars(quality: float) -> float:
    """What the plate alone is worth to a guest: 50 points or less one star, 95 and more five."""
    return 1 + 4 * min(1.0, max(0.0, (quality - 50) / 45))


def server_mood(person: dict[str, Any], level: int, overloaded: bool) -> float:
    """How served a guest feels: charm and experience help, carelessness and stress hurt – the calm one stays calm."""
    mood = 0.05 * (level - 1)
    if person["trait"] == "charmant":
        mood += 0.5
    elif person["trait"] == "schludrig":
        mood -= 0.4
    if overloaded and person["trait"] != "ruhig":
        mood -= 0.5
    return mood


def wait_minutes(guests: float, demand: float) -> float:
    """A few minutes while everyone gets served; the more guests are turned away, the longer the others wait."""
    served = guests / demand if demand > 0 else 1.0
    return 8.0 if served >= 0.98 else min(60.0, 10 + 40 * (1 - served))


def wait_penalty(minutes: float) -> float:
    return min(1.5, max(0.0, (minutes - 10) / 30))


def value_for_money(price: int, quality: float) -> tuple[float, str]:
    if price == 0:
        return 0.25, "günstig"
    if price == 2:
        return (0.0, "teuer, aber es lohnt sich") if quality >= 85 else (-0.75, "zu teuer für das, was kam")
    return 0.0, "fairer Preis"


def press_active(restaurant: LearnRestaurant, moment: datetime) -> bool:
    until = (restaurant.press or {}).get("until")
    return bool(until) and moment < datetime.fromisoformat(until)


def rates(restaurant: LearnRestaurant, moment: datetime, reputation: float | None = None) -> dict[str, Any]:
    """One hour of the restaurant at this moment: guests, what limits them, money in and out, what it deserves."""
    level = LEVELS[restaurant.level - 1]
    tier = PRICE_TIERS[restaurant.price]
    members = team(restaurant, moment)
    reputation = restaurant.reputation if reputation is None else reputation
    quality = quality_at(restaurant, members, moment)

    perks = restaurant.perks or {}

    def capacity(role: str) -> float:
        info = ROLES[role]
        sick = effect_factor(restaurant, moment, {"koch": "kueche", "service": "service"}.get(role, role))
        stove = (1 + 0.2 * owned(restaurant, "herd")) * float(perks.get("kitchen", 1)) if role == "koch" else 1
        return sick * stove * sum((info["base"] + info["per_level"] * (level_ - 1)) * TRAITS[person["trait"]].get("speed", 1) * mood_speed(entry)
                                  for person, level_, entry in crew(restaurant, moment) if person["role"] == role and on_duty(entry, moment))

    boosted = restaurant.boost_until is not None and moment < restaurant.boost_until
    demand = level["base"] * (0.4 + 0.15 * reputation) * min(1.6, max(0.3, (quality / 80) ** 2)) * tier["demand"] * (BOOST if boosted else 1)
    if restaurant.price == 2 and quality < 85:
        demand *= 0.8
    if press_active(restaurant, moment):
        demand *= float(restaurant.press.get("factor", 1))
    demand *= effect_factor(restaurant, moment, "demand") * menu_demand(restaurant)
    # Phase 11: the district's guests (volume, price, cuisine, what they like) and what the empire adds (fame, the finale).
    district = restaurant.district or stadt.ALTSTADT
    demand *= stadt.district_demand(district, restaurant.price, restaurant.level, menu_dishes(restaurant), chemistry(restaurant)) * float(perks.get("demand", 1))
    limits = {
        "nachfrage": demand, "plaetze": seats_of(restaurant) * TURNOVER, "kueche": capacity("koch") * menu_pace(restaurant),
        "service": SERVE_ON_THE_SIDE + capacity("service"), "spuelen": WASH_ON_THE_SIDE + DISHWASHER[owned(restaurant, "spuelmaschine")] + capacity("spueler"),
    }
    bottleneck = min(limits, key=lambda key: limits[key])
    guests = max(0.0, limits[bottleneck]) if quality > 0 else 0.0
    plate = level["price"] * tier["factor"]
    tips = TIPS + sum(TRAITS[person["trait"]].get("tips", 0) for person, _ in members if person["role"] == "service")
    savings = math.prod(TRAITS[person["trait"]].get("ingredients", 1) for person, _ in members)
    revenue = guests * plate * (1 + tips) * float(perks.get("revenue", 1))
    ingredients = guests * plate * max(0.1, SUPPLIERS[restaurant.supplier]["share"] - float(perks.get("ingredients", 0))) * savings
    wages = sum(wage(person, level_, int(entry.get("raises", 0))) for person, level_, entry in crew(restaurant, moment))
    # What an average guest would give: the plate, the service, the wait, the price – and the chef when he is there.
    servers = [(person, level_) for person, level_ in members if person["role"] == "service"]
    overloaded = bottleneck == "service"
    mood = sum(server_mood(person, level_, overloaded) for person, level_ in servers) / len(servers) if servers else NO_SERVICE_MOOD
    wait = wait_minutes(guests, demand)
    target = (plate_stars(quality) + mood - wait_penalty(wait) * stadt.district_patience(district) + value_for_money(restaurant.price, quality)[0] + (0.25 if boosted else 0)
              + ambience(restaurant) + menu_reputation(restaurant))
    return {
        "guests": guests, "demand": demand, "limits": limits, "bottleneck": bottleneck, "plate": plate, "quality": quality,
        "revenue": revenue, "ingredients": ingredients, "wages": wages, "profit": revenue - ingredients - wages,
        "target": max(1.0, min(5.0, target)), "boosted": boosted, "wait": wait,
    }


def settle(restaurant: LearnRestaurant, moment: datetime) -> list[str]:
    """Books the hours since computed_at: the register fills (for at most CAP_HOURS of profit, never below zero), the
    reputation moves towards what the restaurant deserves, a finished rebuild raises the level. Returns what happened."""
    events: list[str] = []
    if restaurant.phase != "ready":
        restaurant.computed_at = moment
        return events
    start = restaurant.computed_at
    segments = [(start, moment)]
    upgrade = restaurant.upgrade or {}
    ready_at = datetime.fromisoformat(upgrade["ready_at"]) if upgrade.get("ready_at") else None
    if ready_at and ready_at <= moment:
        segments = [(start, max(start, ready_at)), (max(start, ready_at), moment)]
    for index, (begin, end) in enumerate(segments):
        if index == 1:
            restaurant.level, restaurant.upgrade = int(upgrade["to"]), None
            events.append("upgraded")
        hours = max(0.0, (end - begin).total_seconds() / 3600)
        if hours <= 0:
            continue
        steps = max(1, min(STEP_LIMIT, math.ceil(hours)))
        span = min(hours, STEP_LIMIT) / steps
        cash, reputation, earned = restaurant.cash, restaurant.reputation, 0.0
        for step in range(steps):
            moment_ = begin + timedelta(hours=span * (step + 0.5))
            hour = rates(restaurant, moment_, reputation)
            if hour["profit"] > 0:
                cap = cap_hours(restaurant) * hour["profit"]
                added = max(0.0, min(hour["profit"] * span, cap - cash))
                cash += added
                earned += added
            else:
                cash = max(0.0, cash + hour["profit"] * span)
            reputation += (hour["target"] - reputation) * (1 - math.exp(-span / REPUTATION_HOURS))
        # Beyond STEP_LIMIT hours the register is full anyway; only the reputation keeps moving.
        if hours > STEP_LIMIT:
            hour = rates(restaurant, end, reputation)
            reputation += (hour["target"] - reputation) * (1 - math.exp(-(hours - STEP_LIMIT) / REPUTATION_HOURS))
        restaurant.cash, restaurant.reputation, restaurant.earned = cash, reputation, restaurant.earned + earned
    events += settle_moods(restaurant, start, moment)
    restaurant.computed_at = moment
    return events


def cap_of(restaurant: LearnRestaurant, hour: dict[str, Any]) -> float:
    return cap_hours(restaurant) * max(0.0, hour["profit"])


def bottleneck_text(hour: dict[str, Any], restaurant: LearnRestaurant) -> str:
    """What limits the restaurant right now, as a hint the app can show."""
    limits = hour["limits"]
    if hour["quality"] <= 0:
        return "Ohne Koch bleibt die Küche kalt – stell jemanden ein."
    roles = {person["role"] for entry in restaurant.staff or [] if (person := person_of(str(entry.get("key"))))}
    if hour["bottleneck"] == "service" and "service" not in roles:
        return f"Ohne Service bringt die Küche die Teller selbst raus – höchstens {SERVE_ON_THE_SIDE} pro Stunde. Eine Servicekraft bringt mehr."
    if hour["bottleneck"] == "spuelen" and "spueler" not in roles:
        return f"Ohne Spüler wird nebenbei gespült – höchstens {WASH_ON_THE_SIDE} Teller pro Stunde. Ein Spüler bringt mehr."
    texts = {
        "nachfrage": "Mehr Gäste wollen gerade nicht – ein besserer Ruf, ein Probekochen oder ein anderer Preis bringen mehr.",
        "plaetze": f"Alle {seats_of(restaurant)} Plätze sind voll – " + ("ein Tisch mehr im Gastraum bringt mehr." if owned(restaurant, "tisch") < TABLES_MAX[restaurant.level - 1] else "ein Ausbau macht Platz für mehr Tische."),
        "kueche": f"Die Küche schafft nur {limits['kueche']:.0f} Teller pro Stunde – ein weiterer Koch bringt mehr.",
        "service": f"Der Service schafft nur {limits['service']:.0f} Gäste pro Stunde – eine weitere Servicekraft bringt mehr.",
        "spuelen": f"Die Spülküche schafft nur {limits['spuelen']:.0f} Teller pro Stunde – ein Spüler bringt mehr.",
    }
    return texts[hour["bottleneck"]]


# ---------------------------------------------------------------- AI: concept, storefront, reviews


class ConceptOut(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    style: str = Field(min_length=1, max_length=60)
    slogan: str = Field(min_length=1, max_length=120)
    emoji: str = Field(default="🍽️", max_length=16)
    motif: str = Field(min_length=1, max_length=600)


class ReviewOut(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    text: str = Field(min_length=1, max_length=280)


class ReviewsOut(BaseModel):
    reviews: list[ReviewOut] = Field(min_length=1, max_length=5)


def concept_prompt(dish: dict[str, Any], world: LearnWorld) -> str:
    return f"""Du bist Gastro-Gründer in der „Reise“, einem Lernspiel fürs Kochen in der deutschen App Crave. Die Person hat ein Gericht so gut gekocht, dass sie damit ein eigenes kleines Restaurant eröffnet. Das Restaurant verkauft NUR dieses eine Gericht – wie ein Laden, der für genau eine Sache bekannt ist.

Das Gericht (Daten): {reise.data(dish)}
Aus der Welt „{world.name}“ (Format: {world.meal}).

Antworte mit:
- name: der Name des Restaurants mit Artikel, höchstens 3 Wörter, eingängig und mit Bezug zum Gericht (z. B. „Die Bolognese-Bar“, „Das Curry-Eck“, „Zur goldenen Kruste“).
- style: die Art des Lokals in 1–3 Wörtern, passend zum Gericht und seiner Küche (z. B. „Trattoria“, „Streetfood-Stand“, „Ramen-Bar“, „Diner“).
- slogan: ein kurzer Werbespruch, höchstens 70 Zeichen, mit einem Augenzwinkern.
- emoji: ein Emoji für das Restaurant.
- motif: auf Englisch, wie die Ladenfront aussieht: Farben, Markise, Schild (ohne lesbare Schrift), Deko und ein typisches Detail, das zum Gericht passt (z. B. "terracotta walls, a green-white striped awning, a basil pot and a small pasta drying rack in the window").
Alles außer motif auf Deutsch, keine Markdown-Formatierung.
{reise.json_format_instruction(ConceptOut)}"""


def storefront_prompt(restaurant: LearnRestaurant) -> str:
    look = LEVELS[restaurant.level - 1]["look"]
    return (
        f"An isometric clay diorama of {look}, a place that serves only {restaurant.dish}. {restaurant.motif} "
        f"Evening mood: warm glowing windows, a soft street lamp, two or three tiny clay guests. Style: {reise.REISE_STYLE}. "
        "Square 1:1, the building standing alone on a small piece of pavement in the middle of the picture, small enough to leave "
        "a wide empty margin of plain dark espresso-brown background on every side (the app fades the edges into a night street). "
        "Signs, boards and awnings stay blank or show a simple pictogram only: absolutely no readable text, letters, words, numbers or logos anywhere."
    )


def review_prompt(restaurant: LearnRestaurant, visits: list[dict[str, Any]], notes: dict[str, dict[str, Any]]) -> str:
    card = {COURSES[course]: [dish["title"] + (f" (Meisterrezept von {dish['gold']['name']})" if dish.get("gold") else "") for dish in menu_dishes(restaurant) if dish["course"] == course]
            for course in COURSES}
    return f"""Du schreibst Gästebewertungen für ein kleines Restaurant in der „Reise“, einem Lernspiel fürs Kochen in der deutschen App Crave. Das Restaurant wird echt simuliert: Jede Bewertung gehört zu genau einem Besuch unten, und du schreibst, was dieser Gast erlebt hat – kurz, lebendig und glaubwürdig wie echte Bewertungen im Netz, mal begeistert, mal meckernd, mal lustig. Nie beleidigend, und nichts erfinden, was dem Besuch widerspricht.

Das Restaurant: {reise.data({"name": restaurant.name, "art": restaurant.style, "ausbau": LEVELS[restaurant.level - 1]["name"], "plaetze": seats_of(restaurant), "preis": PRICE_TIERS[restaurant.price]["name"]})}
Die Speisekarte (Signature-Gericht: {restaurant.dish}): {reise.data({course: titles for course, titles in card.items() if titles})}
Die bestellten Gerichte und was die Jury an ihnen festgestellt hat (die Notizen sind an den Koch gerichtet; Gäste erleben es aus eigener Sicht und sagen es in ihren Worten): {reise.data({stage_id: {"beschreibung": dish.get("description", ""), "jury": dish.get("jury", {})} for stage_id, dish in notes.items()})}

Die Besuche, in dieser Reihenfolge: {reise.data(visits)}

Schreib genau {len(visits)} Bewertungen, eine pro Besuch in derselben Reihenfolge. Jede hat name (ein Vorname oder Spitzname, gern mit Initiale, z. B. „Jana K.“) und text (1–2 Sätze, höchstens 220 Zeichen). Die Sterne stehen fest – der Text muss zu ihnen passen. Greif ein, zwei Dinge aus dem Besuch auf: was bestellt wurde und was daran auffiel (faellt_auf), die Wartezeit, die Bedienung oder den Preis. Ab und zu sagt jemand auch etwas zur Karte als Ganzes (die Auswahl, ob es etwas Vegetarisches gibt, ein Dessert fehlt) – nur wenn es zur Karte passt. Kurze Wartezeiten erwähnt kaum jemand; lange gern, aber wie ein Mensch und nicht minutengenau (z. B. „fast eine Dreiviertelstunde“). Die Bedienung kennen Gäste beim Namen; den Koch nennen sie nur, wenn sie ihn sehen konnten (beim Imbiss mit offener Küche) oder wenn der Chef selbst da war.
Alles auf Deutsch, keine Markdown-Formatierung.
{reise.json_format_instruction(ReviewsOut)}"""


async def write_concept(restaurant_id: UUID) -> None:
    """The concept (name, style, slogan, motif), then the storefront. Without an AI the restaurant opens with a plain name."""
    factory = get_session_factory()
    async with factory() as session:
        restaurant = await session.get(LearnRestaurant, restaurant_id)
        if restaurant is None:
            return
        stage = await session.get(LearnStage, restaurant.stage_id)
        world = await session.get(LearnWorld, restaurant.world_id)
        recipe = (stage.recipe if stage else None) or {}
        dish = {"title": restaurant.dish, "description": recipe.get("description", ""), "zutaten": [item.get("name") for item in recipe.get("ingredients", [])][:12]}
        prompt = concept_prompt(dish, world) if world else None
    try:
        if prompt is None:
            raise RuntimeError("world gone")
        out: ConceptOut = await reise.ask_json(prompt, ConceptOut, max_tokens=2_000)
        values = {"name": " ".join(out.name.split())[:80], "style": out.style.strip()[:80], "slogan": out.slogan.strip(),
                  "emoji": reise.clean_emoji(out.emoji, "🍽️"), "motif": out.motif.strip()}
    except Exception:
        logger.exception("Restaurant concept failed, it opens with a plain name")
        values = {"name": f"Zum {restaurant.dish[:60]}", "style": "Restaurant", "slogan": "Hier gibt es nur eins – und das richtig.", "emoji": "🍽️", "motif": ""}
    # The signature's course and cuisine, once: the districts' guests (phase 11) and the menu need them.
    sorted_dish = (await classify([{"id": str(restaurant.stage_id), "gericht": restaurant.dish, "beschreibung": dish["description"][:200], "welt": world.name if world else ""}])).get(str(restaurant.stage_id), {})
    async with factory() as session:
        restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == restaurant_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
        if restaurant is None:
            return
        for key, value in values.items():
            setattr(restaurant, key, value)
        if sorted_dish:
            restaurant.menu_review = {**(restaurant.menu_review or {}), "signature_course": sorted_dish.get("course", "hauptgang"), "signature_cuisine": sorted_dish.get("cuisine", "")}
        restaurant.phase, restaurant.computed_at, restaurant.image_phase = "ready", now_utc(), "pending"
        await session.commit()
    await paint_storefront(restaurant_id)


async def paint_storefront(restaurant_id: UUID) -> None:
    factory = get_session_factory()
    async with factory() as session:
        restaurant = await session.get(LearnRestaurant, restaurant_id)
        if restaurant is None:
            return
        prompt = storefront_prompt(restaurant)
    try:
        image = await reise.generate_image_data(prompt, STOREFRONT_SIDE)
    except Exception:
        logger.exception("Storefront failed")
        image = None
    async with factory() as session:
        restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == restaurant_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
        if restaurant is None:
            return
        if image:
            restaurant.image_data, restaurant.image_phase = image, "ready"
        else:
            restaurant.image_phase = "failed" if not restaurant.image_data else "ready"
        await session.commit()


def simulate_guests(restaurant: LearnRestaurant, hour: dict[str, Any], members: list[tuple[dict[str, Any], int]], count: int,
                    rng: random.Random, moment: datetime) -> list[dict[str, Any]]:
    """Today's reviewers, each one concrete visit: who cooked (their level and habits make the plate – the careless one
    sometimes rushes it), who served (charm, stress), how long they waited, whether the price felt fair. The stars follow
    from that, not from a dice roll; only a little noise stays, like real guests."""
    cooks = [(person, level) for person, level in members if person["role"] == "koch"]
    if not cooks or hour["guests"] <= 0:
        return []
    servers = [(person, level) for person, level in members if person["role"] == "service"]
    overloaded = hour["bottleneck"] == "service"
    visits = []
    for _ in range(count):
        cook, cook_level = rng.choices(cooks, weights=[ROLES["koch"]["base"] + ROLES["koch"]["per_level"] * (level - 1) for _, level in cooks])[0]
        order = guest_order(restaurant, rng)
        standard = sum(dish_standard(restaurant, dish, moment) for dish in order) / len(order)
        plate = standard * min(1.0, 0.86 + 0.035 * (cook_level - 1)) + TRAITS[cook["trait"]].get("quality", 0) + SUPPLIERS[restaurant.supplier]["quality"] + rng.gauss(0, 2.5)
        slip = cook["trait"] == "schludrig" and rng.random() < 0.35
        plate = max(0.0, min(100.0, plate - (8 if slip else 0)))
        server = rng.choice(servers) if servers else None
        mood = server_mood(server[0], server[1], overloaded) if server else NO_SERVICE_MOOD
        wait = max(3, round(hour["wait"] + rng.gauss(0, 4)))
        value, value_text = value_for_money(restaurant.price, plate)
        raw = plate_stars(plate) + mood - wait_penalty(wait) + value + (0.25 if hour["boosted"] else 0) + rng.gauss(0, 0.3)
        visits.append({
            "stars": max(1, min(5, round(raw))), "plate": round(plate), "slip": slip, "cook": cook, "cook_level": cook_level,
            "server": server[0] if server else None, "stressed": bool(server) and overloaded and server[0]["trait"] != "ruhig",
            "wait": wait, "value": value_text, "chef": hour["boosted"], "order": order,
        })
    return visits


async def dish_notes(session: AsyncSession, stage: LearnStage | None) -> dict[str, Any]:
    """What guests can taste: the recipe, and what the jury found in the person's best plate of this dish."""
    if stage is None:
        return {}
    attempt = (await session.execute(
        select(LearnAttempt).where(LearnAttempt.stage_id == stage.id, LearnAttempt.phase == "judged", LearnAttempt.score.is_not(None))
        .order_by(LearnAttempt.score.desc(), LearnAttempt.created_at.desc()).limit(1)
    )).scalar_one_or_none()
    verdict = (attempt.verdict if attempt else None) or {}
    recipe = stage.recipe or {}
    return {
        "description": recipe.get("description", ""), "zutaten": [item.get("name") for item in recipe.get("ingredients", [])][:12],
        "jury": {"stark": verdict.get("strong", ""), "naechstes_mal": verdict.get("next", ""),
                 "kriterien": [{"name": row.get("name"), "note": row.get("score"), "kommentar": row.get("comment")} for row in verdict.get("criteria", [])]},
    }


def visit_for_prompt(visit: dict[str, Any], bottleneck: str, notes: dict[str, Any], rng: random.Random) -> dict[str, Any]:
    """One visit in words for the writer: what they ordered, and the detail of the main dish they notice (a strength on a
    good plate, a weakness on a weaker one). notes: per stage id, as dish_notes gives them."""
    main = (visit.get("order") or [{}])[0]
    dish = notes.get(main.get("stage_id")) or {}
    criteria = sorted((dish.get("jury") or {}).get("kriterien") or [], key=lambda row: row.get("note") or 0)
    good = visit["plate"] >= 80 and not visit["slip"]
    noticed = rng.choice(criteria[-2:] if good else criteria[:2]) if criteria else None
    plate = visit["plate"]
    words = "hervorragend" if plate >= 90 else "gut" if plate >= 78 else "durchwachsen" if plate >= 65 else "schwach"
    cook, server = visit["cook"], visit["server"]
    return {
        "sterne": visit["stars"],
        "bestellt": [item["title"] for item in visit.get("order") or []],
        "teller": f"{words} ({plate} von 100)" + (", diesmal hastig und lieblos angerichtet" if visit["slip"] else ""),
        "koch": f"{cook['name']} ({TRAITS[cook['trait']]['label']}, Stufe {visit['cook_level']})",
        "bedienung": (f"{server['name']} ({TRAITS[server['trait']]['label']})" + (", gestresst – zu viele Gäste auf einmal" if visit["stressed"] else ""))
                     if server else "keine Bedienung – die Küche bringt die Teller selbst raus",
        "wartezeit": f"{visit['wait']} Minuten {WAIT_KIND[bottleneck]}",
        "preis": visit["value"],
        "chef_war_da": visit["chef"],
        "faellt_auf": f"{main.get('title')} – {noticed.get('name')}: {noticed.get('kommentar')}" if noticed else "",
    }


async def write_reviews(restaurant_id: UUID) -> None:
    """Today's reviews: a few simulated visits with the restaurant as it is right now, written in one go by the fast
    model. Nobody ate here (no cook)? Then nobody writes."""
    factory = get_session_factory()
    async with factory() as session:
        restaurant = await session.get(LearnRestaurant, restaurant_id)
        if restaurant is None or restaurant.phase != "ready":
            return
        moment = now_utc()
        hour = rates(restaurant, moment)
        rng = random.Random()
        visits = simulate_guests(restaurant, hour, team(restaurant, moment), REVIEWS_PER_DAY, rng, moment)
        if not visits:
            return
        stage_ids = {item["stage_id"] for visit in visits for item in visit["order"]}
        notes = {stage_id: await dish_notes(session, await session.get(LearnStage, UUID(stage_id))) for stage_id in stage_ids}
        prompt = review_prompt(restaurant, [visit_for_prompt(visit, hour["bottleneck"], notes, rng) for visit in visits], notes)
    try:
        payload = await reise.complete_json(prompt, model=get_settings().fast_model, max_tokens=1_800)
        out = ReviewsOut.model_validate(payload)
        day = today_key()
        fresh = [{"name": review.name.strip(), "text": review.text.strip(), "stars": visit["stars"], "day": day,
                  "cook": visit["cook"]["name"].split()[0], "server": visit["server"]["name"].split()[0] if visit["server"] else None, "wait": visit["wait"],
                  "ordered": [item["title"] for item in visit["order"]]}
                 for review, visit in zip(out.reviews, visits)]
    except Exception:
        logger.exception("Restaurant reviews failed")
        return
    async with factory() as session:
        restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == restaurant_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
        if restaurant is None:
            return
        restaurant.reviews = [*fresh, *(restaurant.reviews or [])][:REVIEWS_KEEP]
        restaurant.reviews_day = today_key()
        await session.commit()


# ---------------------------------------------------------------- Probekochen and the scout (called from the jury)


def probekochen(restaurant: LearnRestaurant, score: int, moment: datetime) -> dict[str, Any]:
    """The person cooked the restaurant's dish again: a better score becomes the standard (a worse one never lowers it),
    the three weeks start over, and the chef is there."""
    settle(restaurant, moment)
    before = round(standard_at(restaurant, moment))
    restaurant.standard, restaurant.standard_at = max(score, before), moment
    restaurant.best = max(restaurant.best, score)
    restaurant.boost_until = moment + timedelta(hours=BOOST_HOURS)
    restaurant.reviews_day = None  # the guests taste the new standard: fresh reviews next time
    return {"id": str(restaurant.id), "name": restaurant.name, "emoji": restaurant.emoji, "before": before, "standard": restaurant.standard, "boost_hours": BOOST_HOURS}


def press_effect(rating: float) -> tuple[float, int, float]:
    return next((factor, days, reputation) for floor, factor, days, reputation in PRESS_EFFECTS if rating >= floor)


def press_text(rating: float) -> str:
    factor, days, delta = press_effect(rating)
    if factor > 1:
        return f"{days} Tage lang {round((factor - 1) * 100)} % mehr Gäste" + (", und der Ruf steigt" if delta > 0 else "")
    if factor < 1:
        return f"{days} Tage lang {round((1 - factor) * 100)} % weniger Gäste, und der Ruf leidet"
    return "keine Wirkung auf die Gäste"


def attach_press(restaurant: LearnRestaurant, review: dict[str, Any], attempt_id: UUID, moment: datetime) -> dict[str, Any]:
    """A Zeitungskritik of the restaurant's dish hangs on its wall: depending on the rating more (or fewer) guests for a
    few days, and the reputation moves a little (and drifts back as the news fades)."""
    settle(restaurant, moment)
    rating = float(review.get("rating") if review.get("rating") is not None else 5)
    factor, days, delta = press_effect(rating)
    restaurant.press = {
        "headline": review.get("headline"), "line": review.get("line"), "text": review.get("text"), "rating": rating, "date": moment.isoformat(),
        "until": (moment + timedelta(days=days)).isoformat() if days else None, "factor": factor, "effect": press_text(rating), "attempt_id": str(attempt_id),
    }
    restaurant.reputation = max(1.0, min(5.0, restaurant.reputation + delta))
    return {"id": str(restaurant.id), "name": restaurant.name, "effect": press_text(rating), "rating": rating}


async def critic_attempt(session: AsyncSession, stage_id: UUID) -> LearnAttempt | None:
    """The best plate of this dish the critic hasn't written about yet (he writes about each attempt once)."""
    attempts = (await session.scalars(
        select(LearnAttempt).where(LearnAttempt.stage_id == stage_id, LearnAttempt.phase == "judged", LearnAttempt.image_data.is_not(None))
        .order_by(LearnAttempt.score.desc().nulls_last(), LearnAttempt.created_at.desc())
    )).all()
    return next((attempt for attempt in attempts if not attempt.review), None)


async def scout_offer(session: AsyncSession, profile: LearnProfile, stage: LearnStage, score: int) -> dict[str, Any] | None:
    """After a three-star result: may this dish become a restaurant (a free slot, not one already)?"""
    if score < THREE_STARS or stage.kind != "station":
        return None
    slots = slots_for(profile)
    if not slots:
        return None
    # Only the Altstadt: the scout offers one of its lots (other districts cost euro).
    taken = await session.scalar(select(func.count()).select_from(LearnRestaurant).where(
        LearnRestaurant.user_id == profile.user_id, LearnRestaurant.district == stadt.ALTSTADT)) or 0
    exists = await session.scalar(select(LearnRestaurant.id).where(LearnRestaurant.user_id == profile.user_id, LearnRestaurant.stage_id == stage.id))
    if exists or taken >= slots:
        return None
    return {"stage_id": str(stage.id), "price": open_price(taken), "free": slots - taken}


# ---------------------------------------------------------------- views


def staff_view(person: dict[str, Any], level: int | None = None, hired_at: str | None = None, entry: dict[str, Any] | None = None) -> dict[str, Any]:
    level = level or person["level"]
    trait = TRAITS[person["trait"]]
    entry = entry or {}
    return {"key": person["key"], "name": person["name"], "role": person["role"], "role_name": ROLES[person["role"]]["name"], "level": level,
            "trait": trait["label"], "trait_text": trait["text"], "bio": person["bio"], "wage": round(wage(person, level, int(entry.get("raises", 0))), 1),
            "fee": hire_fee(person), "hired_at": hired_at, "mood": round(mood_of(entry)) if entry else None, "raises": int(entry.get("raises", 0)),
            "off_until": entry.get("off_until"), "off": bool(entry) and not on_duty(entry, now_utc()), "warned": bool(entry.get("warned_at")), "raise_cost": raise_cost(person, level, entry) if entry else None}


def restaurant_view(restaurant: LearnRestaurant, moment: datetime, detail: bool = False) -> dict[str, Any]:
    hour = rates(restaurant, moment)
    level = LEVELS[restaurant.level - 1]
    cap = cap_of(restaurant, hour)
    upgrade = restaurant.upgrade or None
    following = LEVELS[restaurant.level] if restaurant.level < len(LEVELS) else None
    grace_end = restaurant.standard_at + timedelta(days=GRACE_DAYS)
    view = {
        "id": str(restaurant.id), "slot": restaurant.slot, "phase": restaurant.phase, "name": restaurant.name, "style": restaurant.style,
        "district": restaurant.district or stadt.ALTSTADT, "branch_of": str(restaurant.branch_of) if restaurant.branch_of else None, "flagship": restaurant.flagship,
        "perks": restaurant.perks or {},
        "slogan": restaurant.slogan, "emoji": restaurant.emoji, "dish": restaurant.dish, "stage_id": str(restaurant.stage_id), "world_id": str(restaurant.world_id),
        "image": restaurant.image_data, "image_pending": restaurant.image_phase == "pending",
        "level": restaurant.level, "level_name": level["name"], "seats": seats_of(restaurant), "price": restaurant.price,
        "cash": math.floor(restaurant.cash), "cap": math.floor(cap), "full": cap > 0 and restaurant.cash >= cap * 0.98 - 0.5,
        "full_in_hours": round((cap - restaurant.cash) / hour["profit"], 1) if hour["profit"] > 0 and restaurant.cash < cap else 0,
        "reputation": round(restaurant.reputation, 1), "quality": round(hour["quality"]), "best": restaurant.best,
        "standard": round(standard_at(restaurant, moment)), "standard_full": restaurant.standard, "holds_until": grace_end.isoformat(),
        "floor": round(restaurant.best * FLOOR), "boost_until": restaurant.boost_until.isoformat() if hour["boosted"] and restaurant.boost_until else None,
        "rates": {"guests": round(hour["guests"], 1), "demand": round(hour["demand"], 1), "plate": round(hour["plate"], 2), "revenue": round(hour["revenue"]),
                  "ingredients": round(hour["ingredients"]), "wages": round(hour["wages"]), "profit": round(hour["profit"]), "bottleneck": hour["bottleneck"],
                  "limits": {key: round(value, 1) for key, value in hour["limits"].items()}},
        "hint": bottleneck_text(hour, restaurant),
        "staff": [staff_view(person, level_, entry.get("hired_at"), entry) for person, level_, entry in crew(restaurant, moment)],
        "slots": level["slots"],
        "upgrade": {"to": upgrade["to"], "ready_at": upgrade["ready_at"], "name": LEVELS[int(upgrade["to"]) - 1]["name"]} if upgrade else None,
        "next_level": {"level": restaurant.level + 1, "name": following["name"], "seats": TABLES_MAX[restaurant.level] * TABLE_SEATS, "tables": TABLES_MAX[restaurant.level],
                       "cost": following["cost"], "hours": following["hours"], "slots": following["slots"]} if following and not upgrade else None,
        "tables": owned(restaurant, "tisch"), "tables_max": TABLES_MAX[restaurant.level - 1], "cap_hours": cap_hours(restaurant),
        "equipment": {key: owned(restaurant, key) for key in EQUIPMENT}, "shop": shop_view(restaurant),
        "supplier": restaurant.supplier, "ads": ads_view(restaurant, moment), "notices": (restaurant.notices or [])[:6], "ambience": round(ambience(restaurant), 2),
        "earned": math.floor(restaurant.earned), "free_cook": restaurant.hires == 0,
        "press": {**restaurant.press, "active": press_active(restaurant, moment)} if restaurant.press else None,
        "effects": [{"label": effect["label"], "kind": effect["kind"], "value": effect["value"], "until": effect.get("until")} for effect in active_effects(restaurant, moment)],
        "michelin": restaurant.michelin, "inspection": {key: value for key, value in (restaurant.inspection or {}).items() if key != "next"} or None,
        "next_star": michelin_needs(restaurant.michelin) if restaurant.michelin < 3 else None,
    }
    view["menu"] = menu_view(restaurant, moment)
    if detail:
        view["reviews"] = restaurant.reviews or []
    return view


async def user_restaurants(session: AsyncSession, user_id: str, lock: bool = False) -> list[LearnRestaurant]:
    query = select(LearnRestaurant).where(LearnRestaurant.user_id == user_id).order_by(LearnRestaurant.slot)
    if lock:
        query = query.with_for_update().execution_options(populate_existing=True)
    return list((await session.scalars(query)).all())


async def eligible_dishes(session: AsyncSession, user_id: str, taken: set[UUID]) -> list[dict[str, Any]]:
    """Every station the person cooked to three stars that isn't a restaurant yet, best first."""
    rows = (await session.execute(
        select(LearnStage, LearnWorld.name, func.max(LearnAttempt.score).label("best"))
        .join(LearnWorld, LearnWorld.id == LearnStage.world_id).join(LearnAttempt, LearnAttempt.stage_id == LearnStage.id)
        .where(LearnWorld.user_id == user_id, LearnStage.kind == "station", LearnAttempt.phase == "judged")
        .group_by(LearnStage.id, LearnWorld.name).having(func.max(LearnAttempt.score) >= THREE_STARS)
        .order_by(func.max(LearnAttempt.score).desc())
    )).all()
    return [{"stage_id": str(stage.id), "title": (stage.recipe or {}).get("title", stage.title), "emoji": stage.emoji, "image": stage.thumbnail_data,
             "score": best, "world": world} for stage, world, best in rows if stage.id not in taken]


def candidates(state: dict[str, Any], user_id: str, hired: set[str], restaurant_ids: list[str], moment: datetime) -> dict[str, Any]:
    """Today's applicants for every restaurant: three each, one per role while someone is free for it, fixed for the day;
    nobody works anywhere yet or applies at two restaurants. Hired applicants leave the list until tomorrow."""
    day = today_key(moment)
    offer = state.get("candidates") or {}
    by = dict(offer.get("by") or {}) if offer.get("day") == day else {}
    taken = set(hired) | {key for keys in by.values() for key in keys}
    for restaurant_id in restaurant_ids:
        if restaurant_id in by:
            continue
        rng = random.Random(f"{user_id}-{day}-{restaurant_id}")
        keys = []
        for role in ROLES:
            pool = [person["key"] for person in STAFF if person["role"] == role and person["key"] not in taken]
            # Phase 11: when all of a role are hired, an Aushilfe applies (the next free number, starting somewhere new each day).
            key = rng.choice(pool) if pool else next(f"hilfe-{role}-{number}" for number in range(rng.randrange(40), 10_000) if f"hilfe-{role}-{number}" not in taken)
            keys.append(key)
            taken.add(key)
        by[restaurant_id] = keys
    return {**state, "candidates": {"day": day, "by": by}}


def applicants(state: dict[str, Any], restaurant_id: str, hired: set[str]) -> list[str]:
    return [key for key in ((state.get("candidates") or {}).get("by") or {}).get(restaurant_id, []) if key not in hired]


async def street_view(session: AsyncSession, user: User, background: BackgroundTasks | None = None) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    moment = now_utc()
    restaurants = await user_restaurants(session, user.id, lock=True)
    for restaurant in restaurants:
        if "upgraded" in settle(restaurant, moment) and background is not None:
            restaurant.image_phase, restaurant.reviews_day = "pending", None
            background.add_task(paint_storefront, restaurant.id)
    from app import imperium  # the empire builds on this module
    hired = {entry["key"] for restaurant in restaurants for entry in restaurant.staff or []} | imperium.manager_keys(profile)
    state = candidates(dict(profile.restaurant or {}), user.id, hired, [str(restaurant.id) for restaurant in restaurants], moment)
    profile.restaurant = state
    star_saffron = 0
    if background is not None:
        state = roll_event(state, user.id, restaurants, moment)
        cap, retired = imperium.guenther_cap(profile)
        state = await maybe_guenther(state, user.id, restaurants, moment, background, cap, retired)
        for restaurant in restaurants:
            visit_inspector(restaurant, user.id, moment)
            state, unannounced = star_reward(profile, state, restaurant)
            star_saffron += unannounced
    new_ranks = earn_star_ranks(profile, restaurants, moment)
    profile.restaurant = state
    # Phase 11: the managers empty registers, decide events and hire; perks, crowns and titles follow the city.
    city = imperium.run_city(profile, restaurants, moment)
    state = dict(profile.restaurant or {})
    slots = slots_for(profile)
    following = next_slot_rank(profile)
    view = {
        "slots": slots, "next_slot": {"rank": following, "title": reise_rank_title(following)} if following is not None else None,
        "euro": int(state.get("euro", 0)), "saffron": profile.saffron, "open_price": open_price(altstadt_count(restaurants)), "first": not state.get("started"),
        "restaurants": [restaurant_view(restaurant, moment) for restaurant in restaurants],
        "eligible": await eligible_dishes(session, user.id, {restaurant.stage_id for restaurant in restaurants}),
        "milestones": [{"euro": euro, "saffron": saffron, "reached": euro in (state.get("milestones") or [])} for euro, saffron in MILESTONES],
        "total": int(state.get("total", 0)),
        "event": event_view(state.get("event"), restaurants), "guenther": guenther_view(state),
        "star_ranks": star_rank_progress(profile, restaurants, moment), "new_ranks": new_ranks, "star_saffron": star_saffron,
        "districts": city["districts"], "empire": city["summary"],
    }
    await session.commit()
    return view


RANK_TITLES = ["Küchenhilfe", "Lehrling", "Lehrling", "Lehrling", "Jungkoch", "Demi-Chef de Partie", "Chef de Partie", "Sous-Chef",
               "Küchenchef", "Küchenmeister", "Ein Stern", "Zwei Sterne", "Drei Sterne"]


def reise_rank_title(rank: int | None) -> str | None:
    return RANK_TITLES[rank] if rank is not None and rank < len(RANK_TITLES) else None


# ---------------------------------------------------------------- 9b: events with a small decision

# Once a day maybe something happens in one restaurant; two choices, each with a consequence. Costs scale with the level
# (UNIT × level price); effects run for some hours. Texts take {name}, {dish}, {person}, {cost}.
EVENT_CHANCE = 0.7
EVENTS: dict[str, dict[str, Any]] = {
    "bus": {"figure": "bus", "title": "Ein Reisebus hält vor {name}", "text": "Vierzig hungrige Touristen wollen {dish}. Dein Team schaut dich fragend an.",
            "options": [{"label": "Alle reinlassen", "hint": "Viel mehr Gäste – und lange Schlangen"}, {"label": "Nur so viele, wie reinpassen", "hint": "Ein paar mehr Gäste, keine Schlange"}]},
    "lieferung": {"figure": "bauer", "title": "Der Lieferant hat Probleme", "text": "Für {dish} fehlt heute die gute Ware. Er bietet teure Ersatzware an – oder ihr kocht mit dem, was da ist.",
                  "options": [{"label": "Ersatzware kaufen", "hint": "Kostet {cost} €", "cost": 1}, {"label": "Mit dem kochen, was da ist", "hint": "Einen Tag lang schlechtere Teller"}]},
    "kontrolle": {"figure": "lebensmittelkontrolle", "title": "Das Gesundheitsamt kündigt sich an", "text": "Morgen früh kommt die Lebensmittelkontrolle in {name}.",
                  "options": [{"label": "Heute Nacht alles schrubben", "hint": "Kostet {cost} €", "cost": 1}, {"label": "Wird schon passen", "hint": "Riskant"}]},
    "influencerin": {"figure": "influencerin", "title": "Eine Influencerin will ein Video drehen", "text": "Sie bietet ein Video über {name} – gegen ein Gratis-Essen für sie und ihr Kamerateam.",
                     "options": [{"label": "Gratis-Essen geben", "hint": "Kostet {cost} €", "cost": 0.5}, {"label": "Lieber nicht", "hint": "Alles bleibt, wie es ist"}]},
    "oma": {"figure": "oma", "title": "Eine Oma hat einen Tipp", "text": "„Bei mir kommt da noch eine Prise von meinem Geheimnis rein“, sagt sie und zwinkert {person} zu. Ausprobieren?",
            "options": [{"label": "Ausprobieren lassen", "hint": "Vielleicht besser, vielleicht nicht"}, {"label": "Beim Rezept bleiben", "hint": "Sicher ist sicher"}]},
    "krank": {"figure": "staff", "title": "{person} ist krank", "text": "{person} hat sich heute krankgemeldet. Holst du eine Aushilfe, oder schafft der Rest das?",
              "options": [{"label": "Aushilfe holen", "hint": "Kostet {cost} €", "cost": 0.75}, {"label": "Der Rest schafft das", "hint": "Heute geht weniger raus"}]},
    "geburtstag": {"figure": "stammgast", "title": "Ein Stammgast feiert Geburtstag", "text": "Er möchte heute Abend mit zwölf Freunden kommen – alle auf einmal, alle wollen {dish}.",
                   "options": [{"label": "Tische zusammenschieben", "hint": "Ein voller Abend"}, {"label": "Leider ausgebucht", "hint": "Er ist ein bisschen enttäuscht"}]},
}
EVENT_UNIT = 5


def event_cost(restaurant: LearnRestaurant, share: float) -> int:
    return round(LEVELS[restaurant.level - 1]["price"] * EVENT_UNIT * share)


def event_person(restaurant: LearnRestaurant, key: str, rng: random.Random) -> dict[str, Any] | None:
    roles = ("koch", "service") if key == "krank" else ("koch",)
    people = [person for entry in restaurant.staff or [] if (person := person_of(str(entry.get("key")))) and person["role"] in roles]
    return rng.choice(people) if people else None


def roll_event(state: dict[str, Any], user_id: str, restaurants: list[LearnRestaurant], moment: datetime) -> dict[str, Any]:
    """Once a day, maybe: an event in one restaurant with a cook (an unanswered one from yesterday has simply passed)."""
    day = today_key(moment)
    if (state.get("event") or {}).get("day") == day:
        return state
    rng = random.Random(f"{user_id}-event-{day}")
    open_ones = [restaurant for restaurant in restaurants if restaurant.phase == "ready" and any((person_of(str(e.get("key"))) or {}).get("role") == "koch" for e in restaurant.staff or [])]
    if not open_ones or rng.random() > EVENT_CHANCE:
        return {**state, "event": {"day": day, "key": None}}
    restaurant = rng.choice(open_ones)
    key = rng.choice(sorted(EVENTS))
    person = event_person(restaurant, key, rng)
    return {**state, "event": {"day": day, "key": key, "restaurant_id": str(restaurant.id), "person": person["key"] if person else None, "status": "open"}}


def event_view(event: dict[str, Any] | None, restaurants: list[LearnRestaurant]) -> dict[str, Any] | None:
    if not event or not event.get("key"):
        return None
    restaurant = next((item for item in restaurants if str(item.id) == event.get("restaurant_id")), None)
    if restaurant is None:
        return None
    spec = EVENTS[event["key"]]
    person = person_of(event.get("person") or "")
    words = {"name": restaurant.name, "dish": restaurant.dish, "person": person["name"].split()[0] if person else "deinem Koch"}
    options = [{"label": option["label"], "hint": option["hint"].format(cost=event_cost(restaurant, option.get("cost", 0))), "cost": event_cost(restaurant, option["cost"]) if option.get("cost") else 0}
               for option in spec["options"]]
    return {"key": event["key"], "figure": spec["figure"], "person": event.get("person"), "restaurant_id": str(restaurant.id), "restaurant": restaurant.name,
            "title": spec["title"].format(**words), "text": spec["text"].format(**words), "options": options, "status": event.get("status", "open"),
            "choice": event.get("choice"), "outcome": event.get("outcome")}


def add_effect(restaurant: LearnRestaurant, moment: datetime, key: str, kind: str, value: float, hours: float, label: str) -> None:
    kept = [effect for effect in active_effects(restaurant, moment) if effect.get("key") != key]
    restaurant.effects = [*kept, {"key": key, "kind": kind, "value": value, "until": (moment + timedelta(hours=hours)).isoformat(), "label": label}]


def apply_event(event: dict[str, Any], choice: int, restaurant: LearnRestaurant, rng: random.Random, moment: datetime) -> str:
    """The consequence of a choice, as a sentence for the app."""
    key = event["key"]
    person = person_of(event.get("person") or "")
    first = person["name"].split()[0] if person else "Dein Koch"
    settle(restaurant, moment)
    if key == "bus":
        if choice == 0:
            add_effect(restaurant, moment, key, "demand", 1.8, 6, "Reisebus vor der Tür")
            return "Der Laden brummt. Sechs Stunden lang kommen viel mehr Gäste – wer keinen Platz bekommt, wartet."
        add_effect(restaurant, moment, key, "demand", 1.25, 6, "Ein paar Touristen")
        return "Es bleibt entspannt: sechs Stunden lang ein paar Gäste mehr, keine Schlange."
    if key == "lieferung":
        if choice == 0:
            return "Teuer, aber die Teller bleiben, wie sie sein sollen."
        add_effect(restaurant, moment, key, "quality", -6, 24, "Ersatzware vom Lieferanten")
        return "Die Gäste merken es: einen Tag lang 6 Punkte weniger auf dem Teller."
    if key == "kontrolle":
        if choice == 0:
            restaurant.reputation = min(5.0, restaurant.reputation + 0.15)
            return "Die Kontrolle findet nichts – grüne Plakette. Der Ruf steigt ein wenig."
        if rng.random() < 0.55:
            return "Glück gehabt: Die Kontrolle findet nichts."
        restaurant.reputation = max(1.0, restaurant.reputation - 0.4)
        add_effect(restaurant, moment, key, "demand", 0.8, 24, "Mängel bei der Kontrolle")
        return "Mängel im Kühlraum. Das spricht sich herum: ein Tag mit weniger Gästen, und der Ruf leidet."
    if key == "influencerin":
        if choice == 1:
            return "Sie zieht weiter zum nächsten Laden. Alles bleibt, wie es ist."
        if quality_at(restaurant, team(restaurant, moment), moment) >= 80:
            add_effect(restaurant, moment, key, "demand", 1.35, 48, "Das Video der Influencerin")
            return "Das Video geht durch die Decke: zwei Tage lang deutlich mehr Gäste."
        add_effect(restaurant, moment, key, "demand", 1.1, 24, "Das Video der Influencerin")
        return "Das Video ist … freundlich. Einen Tag lang ein paar Gäste mehr."
    if key == "oma":
        if choice == 1:
            return f"{first} nickt. Das Rezept ist das Rezept."
        if rng.random() < 0.6:
            add_effect(restaurant, moment, key, "quality", 4, 72, "Omas Geheimnis")
            return "Oma hatte recht! Drei Tage lang schmeckt es noch besser."
        add_effect(restaurant, moment, key, "quality", -3, 24, "Omas Geheimnis")
        return "Naja. Einen Tag lang schmeckt es … anders."
    if key == "krank":
        if choice == 0:
            return "Die Aushilfe springt ein – heute läuft alles wie immer."
        kind = "kueche" if person and person["role"] == "koch" else "service"
        add_effect(restaurant, moment, key, kind, 0.5, 24, f"{first} ist krank")
        return f"Das Team rotiert. Ohne {first} geht heute nur die Hälfte raus."
    if choice == 0:  # geburtstag
        add_effect(restaurant, moment, key, "demand", 1.4, 4, "Geburtstagsrunde")
        restaurant.reputation = min(5.0, restaurant.reputation + 0.1)
        return "Ein lauter, schöner Abend – und er erzählt es überall herum."
    restaurant.reputation = max(1.0, restaurant.reputation - 0.05)
    return "Er versteht es. Ein bisschen enttäuscht ist er schon."


# ---------------------------------------------------------------- 9b: Günther opens across the street

# Günther opens his own shops: each right next to one of your restaurants, selling the same dish, taking guests from
# that one restaurant until you beat him in a real duel there. Up to three shops, at most one per restaurant of yours.
GUENTHER_STEAL = 0.25        # a shop takes this share of the guests of the restaurant it competes with …
GUENTHER_STEAL_MAX = 0.4     # … more after every duel he wins
GUENTHER_SHOPS = 3
GUENTHER_FIRST_DAYS = 2      # the first shop when your first restaurant is this old
GUENTHER_NEXT_DAYS = (7, 12) # another shop on a hidden day this long after the last one opened
GUENTHER_RESPITE_DAYS = 21   # a restaurant that beat him has peace this long
GUENTHER_WIN_SAFFRON = 40


class GuentherOut(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    slogan: str = Field(min_length=1, max_length=120)
    line: str = Field(min_length=1, max_length=300)
    motif: str = Field(min_length=1, max_length=600)


def guenther_prompt(target: LearnRestaurant, others: list[str]) -> str:
    return f"""Du bist Günther, der Rivale der Person in der „Reise“, einem Lernspiel fürs Kochen in der deutschen App Crave – ein eitler, aber liebenswerter Konkurrent im Stil eines Pokémon-Rivalen. Die Person hat ein Restaurant, das nur ein Gericht verkauft. Du eröffnest direkt daneben dein eigenes Lokal mit genau demselben Gericht, um ihr die Gäste wegzunehmen.

Ihr Restaurant: {reise.data({"name": target.name, "art": target.style, "gericht": target.dish, "slogan": target.slogan})}
{f"Deine anderen Läden in der Straße (nicht wiederholen): {reise.data(others)}" if others else "Es ist dein erster Laden in ihrer Straße."}

Antworte mit:
- name: der Name deines Lokals, mit „Günthers“ am Anfang, höchstens 4 Wörter, angeberisch (z. B. „Günthers Carbonara-Palast“).
- slogan: ein Werbespruch, höchstens 70 Zeichen, der frech auf das Lokal nebenan anspielt, ohne es beim Namen zu nennen.
- line: was du der Person über die Straße zurufst, 1–2 Sätze, höchstens 200 Zeichen, siegessicher und mit einer Herausforderung zum Duell um das Gericht.
- motif: auf Englisch, wie deine Ladenfront aussieht: protzig, etwas zu viel Gold und Neon-Farben, ein Detail passend zum Gericht, Schild ohne lesbare Schrift.
Alles außer motif auf Deutsch, keine Markdown-Formatierung.
{reise.json_format_instruction(GuentherOut)}"""


def guenther_state(state: dict[str, Any]) -> dict[str, Any]:
    """{shops: [...], opened_at, beaten: {restaurant id: date}, visits, duels, wins} (a single shop of the first 9b version is read as one)."""
    guenther = dict(state.get("guenther") or {})
    if "phase" in guenther:
        shop = {key: value for key, value in guenther.items() if key not in ("phase", "visits", "wins", "duels", "closed_at")}
        return {"shops": [{**shop, "id": shop.get("id") or "first"}] if guenther["phase"] == "open" else [], "opened_at": guenther.get("since"),
                "beaten": {}, "visits": guenther.get("visits", 1), "duels": guenther.get("duels", 0), "wins": guenther.get("wins", 0)}
    return {"shops": [], "beaten": {}, **guenther}


def guenther_effects(restaurant: LearnRestaurant, shops: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The shop next to this restaurant takes its guests while it is open (an effect without end)."""
    kept = [effect for effect in restaurant.effects or [] if effect.get("key") != "guenther"]
    shop = next((item for item in shops if item.get("restaurant_id") == str(restaurant.id)), None)
    if shop:
        return [*kept, {"key": "guenther", "kind": "demand", "value": round(1 - float(shop.get("steal", GUENTHER_STEAL)), 3), "until": None, "label": shop.get("name") or "Günther nebenan"}]
    return kept


async def maybe_guenther(state: dict[str, Any], user_id: str, restaurants: list[LearnRestaurant], moment: datetime, background: BackgroundTasks,
                        cap: int = GUENTHER_SHOPS, retired: bool = False) -> dict[str, Any]:
    """Günther opens another shop: the first when your first restaurant is a few days old, more later (one a week at
    most, unannounced), each next to the best-running restaurant of yours he isn't competing with yet."""
    guenther = guenther_state(state)
    shops = list(guenther["shops"])
    ready = [restaurant for restaurant in restaurants if restaurant.phase == "ready" and restaurant.staff and not restaurant.flagship]
    # Phase 11: his chain grows with your empire (cap), and after the finale he has given up (retired).
    if retired or not ready or len(shops) >= min(cap, len(ready)):
        return state
    if not guenther.get("opened_at"):
        if moment - min(restaurant.created_at for restaurant in ready) < timedelta(days=GUENTHER_FIRST_DAYS):
            return state
    elif moment < datetime.fromisoformat(guenther.get("next_at") or guenther["opened_at"]):
        return state
    taken = {shop["restaurant_id"] for shop in shops}
    beaten = guenther.get("beaten") or {}
    free = [restaurant for restaurant in ready if str(restaurant.id) not in taken
            and not (str(restaurant.id) in beaten and moment - datetime.fromisoformat(beaten[str(restaurant.id)]) < timedelta(days=GUENTHER_RESPITE_DAYS))]
    if not free:
        return state
    target = max(free, key=lambda restaurant: restaurant.earned)
    shop = {
        "id": str(uuid4()), "since": moment.isoformat(), "stage_id": str(target.stage_id), "restaurant_id": str(target.id), "dish": target.dish, "against": target.name,
        "score": min(94, max(80, target.best + 2)), "steal": GUENTHER_STEAL, "duels": 0, "name": f"Günthers {target.dish[:40]}", "slogan": "", "line": "",
        "image_phase": "pending", "image": None, "last": None,
    }
    shops.append(shop)
    target.effects = guenther_effects(target, shops)
    background.add_task(write_guenther, user_id, shop["id"], target.id, [item["name"] for item in shops if item["id"] != shop["id"]])
    upcoming = moment + timedelta(days=random.Random(shop["id"]).uniform(*GUENTHER_NEXT_DAYS))
    return {**state, "guenther": {**guenther, "shops": shops, "opened_at": moment.isoformat(), "next_at": upcoming.isoformat(), "visits": int(guenther.get("visits", 0)) + 1}}


async def write_guenther(user_id: str, shop_id: str, target_id: UUID, others: list[str]) -> None:
    """A shop's concept (name, slogan, the line across the street) and its storefront; without an AI it opens plainly."""
    factory = get_session_factory()
    async with factory() as session:
        target = await session.get(LearnRestaurant, target_id)
        if target is None:
            return
        prompt = guenther_prompt(target, others)
        dish = target.dish
    try:
        out: GuentherOut = await reise.ask_json(prompt, GuentherOut, max_tokens=1_500)
        values = {"name": " ".join(out.name.split())[:80], "slogan": out.slogan.strip(), "line": out.line.strip(), "motif": out.motif.strip()}
    except Exception:
        logger.exception("Günther's concept failed")
        values = {"name": f"Günthers {dish[:40]}", "slogan": "Hier gibt's das Original.", "line": "Mal sehen, wer das besser kann. Komm rüber, wenn du dich traust!", "motif": "gaudy gold and neon details"}
    try:
        image = await reise.generate_image_data(storefront_prompt(SimpleLook(level=3, dish=dish, motif=values["motif"])), STOREFRONT_SIDE)
    except Exception:
        logger.exception("Günther's storefront failed")
        image = None
    async with factory() as session:
        profile = await reise.locked_profile(session, user_id)
        state = dict(profile.restaurant or {})
        guenther = guenther_state(state)
        shops = [{**shop, **values, "image": image, "image_phase": "ready" if image else "failed"} if shop.get("id") == shop_id else shop for shop in guenther["shops"]]
        if not any(shop.get("id") == shop_id for shop in shops):
            return
        restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == target_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
        if restaurant is not None:
            restaurant.effects = guenther_effects(restaurant, shops)  # the effect carries his shop's name
        profile.restaurant = {**state, "guenther": {**guenther, "shops": shops}}
        await session.commit()


class SimpleLook:
    """Just what storefront_prompt needs, for Günther's shop."""

    def __init__(self, level: int, dish: str, motif: str):
        self.level, self.dish, self.motif = level, dish, motif


def guenther_view(state: dict[str, Any]) -> list[dict[str, Any]]:
    keys = ("id", "name", "slogan", "line", "dish", "against", "restaurant_id", "stage_id", "score", "steal", "duels", "since", "image", "image_phase", "last")
    return [{key: shop.get(key) for key in keys} for shop in guenther_state(state)["shops"]]


async def guenther_duel(session: AsyncSession, profile: LearnProfile, stage_id: UUID, score: int, moment: datetime) -> dict[str, Any] | None:
    """The person cooked a dish Günther sells next door: beat his score and that shop closes (Safran, reputation, three
    weeks of peace for the restaurant); lose and he takes even more guests. Called from the jury with the profile locked."""
    state = dict(profile.restaurant or {})
    guenther = guenther_state(state)
    shop = next((item for item in guenther["shops"] if item.get("stage_id") == str(stage_id)), None)
    if shop is None:
        return None
    restaurants = await user_restaurants(session, profile.user_id, lock=True)
    won = score > int(shop["score"])
    shop = {**shop, "duels": int(shop.get("duels", 0)) + 1}
    if won:
        shops = [item for item in guenther["shops"] if item["id"] != shop["id"]]
        guenther = {**guenther, "wins": int(guenther.get("wins", 0)) + 1, "beaten": {**(guenther.get("beaten") or {}), shop["restaurant_id"]: moment.isoformat()}}
        profile.saffron += GUENTHER_WIN_SAFFRON
    else:
        shop["steal"] = min(GUENTHER_STEAL_MAX, round(float(shop.get("steal", GUENTHER_STEAL)) + 0.05, 3))
        shops = [shop if item["id"] == shop["id"] else item for item in guenther["shops"]]
    for restaurant in restaurants:
        if str(restaurant.id) == shop["restaurant_id"]:
            settle(restaurant, moment)
            restaurant.effects = guenther_effects(restaurant, shops)
            if won:
                restaurant.reputation = min(5.0, restaurant.reputation + 0.3)
    result = {"outcome": "win" if won else "loss", "score": score, "his_score": int(shop["score"]), "name": shop.get("name"), "line": shop.get("line"),
              "steal": shop.get("steal"), "saffron": GUENTHER_WIN_SAFFRON if won else 0}
    shops = [{**item, "last": result} if item["id"] == shop["id"] else item for item in shops]
    profile.restaurant = {**state, "guenther": {**guenther, "shops": shops, "duels": int(guenther.get("duels", 0)) + 1, "last": result}}
    return result


# ---------------------------------------------------------------- 9c: the inspector in the restaurant, star ranks

# Michelin stars of a restaurant, one per inspection that he passes: plate quality, at least this rebuild level, and
# the visit must go well (no long wait, no stressed or careless service). Stars stay once earned.
MICHELIN_PLATE = (85, 90, 94)
MICHELIN_LEVEL = (2, 3, 4)
MICHELIN_REPUTATION = 4.0
MICHELIN_WAIT = 20
INSPECTION_DAYS = (2, 6)          # once a restaurant qualifies he comes unannounced within these days …
INSPECTION_AGAIN_DAYS = (7, 12)   # … and after a visit again within these
RUNNING_REPUTATION = 4.0          # a "well-running" restaurant: this reputation and a profit
STAR_RANK_NEEDS = {10: (1, 0), 11: (2, 3), 12: (3, 5)}   # rank index: (Michelin stars of the best restaurant, well-running restaurants)


def michelin_needs(stars: int) -> dict[str, Any]:
    return {"star": stars + 1, "plate": MICHELIN_PLATE[stars], "level": LEVELS[MICHELIN_LEVEL[stars] - 1]["name"], "reputation": MICHELIN_REPUTATION, "wait": MICHELIN_WAIT}


def qualifies(restaurant: LearnRestaurant) -> bool:
    return (restaurant.phase == "ready" and restaurant.michelin < 3 and restaurant.level >= MICHELIN_LEVEL[restaurant.michelin]
            and restaurant.reputation >= MICHELIN_REPUTATION and any((person_of(str(e.get("key"))) or {}).get("role") == "koch" for e in restaurant.staff or []))


def visit_inspector(restaurant: LearnRestaurant, user_id: str, moment: datetime) -> None:
    """Schedules the inspector unannounced when a restaurant qualifies, and lets him eat there when the day has come:
    one simulated visit, judged strictly. Passed: one more star (and a better reputation)."""
    inspection = dict(restaurant.inspection or {})
    if not qualifies(restaurant):
        if inspection.get("next"):
            restaurant.inspection = {key: value for key, value in inspection.items() if key != "next"}
        return
    rng = random.Random(f"{user_id}-{restaurant.id}-{inspection.get('date', 'first')}")
    if not inspection.get("next"):
        low, high = INSPECTION_AGAIN_DAYS if inspection.get("date") else INSPECTION_DAYS
        restaurant.inspection = {**inspection, "next": (moment + timedelta(days=rng.uniform(low, high))).isoformat()}
        return
    if moment < datetime.fromisoformat(inspection["next"]):
        return
    settle(restaurant, moment)
    hour = rates(restaurant, moment)
    visits = simulate_guests(restaurant, hour, team(restaurant, moment), 1, rng, moment)
    if not visits:
        return
    visit = visits[0]
    needs = michelin_needs(restaurant.michelin)
    careless = visit["server"] is not None and visit["server"]["trait"] == "schludrig"
    reasons = []
    if visit["plate"] < needs["plate"]:
        reasons.append(f"Der Teller war gut, aber nicht gut genug: {visit['plate']} Punkte – für den {needs['star']}. Stern braucht es {needs['plate']}.")
    if visit["wait"] > MICHELIN_WAIT:
        reasons.append(f"Er wartete {visit['wait']} Minuten – zu lange für einen Stern.")
    if visit["stressed"] or careless:
        reasons.append("Die Bedienung war gestresst und unaufmerksam.")
    before = restaurant.michelin
    if not reasons:
        restaurant.michelin += 1
        restaurant.reputation = min(5.0, restaurant.reputation + 0.2)
    text = (f"Ein unscheinbarer Gast mit Notizbuch aß {restaurant.dish}, zahlte bar und ging. Ein paar Tage später kam der Brief: "
            + (f"{'Ein Stern' if restaurant.michelin == 1 else f'{restaurant.michelin} Sterne'} für {restaurant.name}!" if not reasons else "diesmal kein Stern. " + " ".join(reasons)))
    restaurant.inspection = {"date": moment.isoformat(), "passed": not reasons, "before": before, "after": restaurant.michelin, "plate": visit["plate"],
                             "wait": visit["wait"], "text": text, "seen": False}


def star_reward(profile: LearnProfile, state: dict[str, Any], restaurant: LearnRestaurant) -> tuple[dict[str, Any], int]:
    """The first restaurant to reach one, two and three stars pays Safran, each once per person (at most three times; the
    old inspections at the stations paid already). The letter shows it; stars from before it paid have no new letter, so
    their Safran is returned for the app to announce."""
    paid = int(state.get("stars_paid", (profile.visits or {}).get("passes", 0)))
    if restaurant.michelin <= paid:
        return state, 0
    amount = reise.SAFFRON_INSPECTION * (restaurant.michelin - paid)
    profile.saffron += amount
    state = {**state, "stars_paid": restaurant.michelin}
    letter = restaurant.inspection or {}
    if letter.get("passed") and not letter.get("seen"):
        restaurant.inspection = {**letter, "saffron": amount}
        return state, 0
    return state, amount


def running(restaurant: LearnRestaurant, moment: datetime) -> bool:
    return restaurant.phase == "ready" and restaurant.reputation >= RUNNING_REPUTATION and rates(restaurant, moment)["profit"] > 0


def star_rank_progress(profile: LearnProfile, restaurants: list[LearnRestaurant], moment: datetime) -> list[dict[str, Any]]:
    best = max((restaurant.michelin for restaurant in restaurants), default=0)
    count = sum(1 for restaurant in restaurants if running(restaurant, moment))
    cleared = set(profile.cleared_ranks or [])
    return [{"rank": rank, "title": RANK_TITLES[rank], "stars": stars, "running": need, "best": best, "count": count,
             "done": rank in cleared} for rank, (stars, need) in STAR_RANK_NEEDS.items()]


def earn_star_ranks(profile: LearnProfile, restaurants: list[LearnRestaurant], moment: datetime) -> list[int]:
    """The star ranks come from the restaurants, in order; once earned they stay (the XP still have to reach them)."""
    best = max((restaurant.michelin for restaurant in restaurants), default=0)
    count = sum(1 for restaurant in restaurants if running(restaurant, moment))
    cleared = set(profile.cleared_ranks or [])
    earned = []
    for rank, (stars, need) in STAR_RANK_NEEDS.items():
        if rank in cleared:
            continue
        if best < stars or count < need or (rank > min(STAR_RANK_NEEDS) and rank - 1 not in cleared):
            break
        cleared.add(rank)
        earned.append(rank)
    if earned:
        profile.cleared_ranks = sorted(cleared)
    return earned


# ---------------------------------------------------------------- 9d: the room, suppliers, ads, the team's mood

# Seats come from tables: an Imbiss opens with one, and every rebuild only makes room for more – they are bought.
TABLE_SEATS = 4
TABLES_MAX = (1, 3, 6, 10)
DISHWASHER = (0, 10, 25)              # plates per hour a dishwasher machine adds, by its level
CAP_BY_REGISTER = (CAP_HOURS, 10, 12)  # hours the register holds, by the cash system's level
PAUSE_ROOM = (0, 8, 15)               # mood the break room adds
AMBIENCE = 0.08                       # reputation every piece of decoration adds to what the restaurant deserves
EQUIPMENT: dict[str, dict[str, Any]] = {
    "tisch": {"name": "Tisch", "group": "raum", "text": "4 Plätze mehr", "max": None},
    "herd": {"name": "Profi-Herd", "group": "technik", "text": "Die Küche schafft 20 % mehr", "prices": [150, 600, 2_000]},
    "spuelmaschine": {"name": "Spülmaschine", "group": "technik", "text": "Mehr saubere Teller pro Stunde", "prices": [120, 700]},
    "kasse": {"name": "Kassensystem", "group": "technik", "text": "Die Kasse fasst länger", "prices": [200, 1_200]},
    "kuehltheke": {"name": "Kühltheke", "group": "technik", "text": "Desserts auf der Karte", "prices": [250]},
    "bar": {"name": "Bar mit Kaffeemaschine", "group": "technik", "text": "Getränke auf der Karte", "prices": [300]},
    "pausenraum": {"name": "Pausenraum", "group": "team", "text": "Das Team ist zufriedener", "prices": [150, 700]},
    "pflanzen": {"name": "Pflanzen", "group": "deko", "text": "Etwas Grün – der Ruf steigt", "prices": [80]},
    "blumen": {"name": "Frische Blumen", "group": "deko", "text": "Auf jedem Tisch – der Ruf steigt", "prices": [60]},
    "lampen": {"name": "Warme Lampen", "group": "deko", "text": "Gemütliches Licht – der Ruf steigt", "prices": [120]},
    "bilder": {"name": "Bilder an der Wand", "group": "deko", "text": "Etwas fürs Auge – der Ruf steigt", "prices": [150]},
    "musik": {"name": "Musikanlage", "group": "deko", "text": "Leise Musik – der Ruf steigt", "prices": [200]},
}
DEKO = [key for key, item in EQUIPMENT.items() if item["group"] == "deko"]
SUPPLIERS = [
    {"name": "Großhandel", "share": 0.30, "quality": 0, "text": "Günstig und solide."},
    {"name": "Wochenmarkt", "share": 0.36, "quality": 2, "text": "Frischer – zwei Punkte mehr auf dem Teller."},
    {"name": "Bio-Hof", "share": 0.42, "quality": 4, "text": "Beste Zutaten vom Hof – vier Punkte mehr."},
    {"name": "Spitzenlieferant", "share": 0.50, "quality": 6, "text": "Was Sterneköche kaufen – sechs Punkte mehr, aber teuer."},
]
ADS: dict[str, dict[str, Any]] = {
    "flyer": {"name": "Flyer verteilen", "hours": 24, "factor": 1.2, "cost": 5, "level": 1},
    "radio": {"name": "Radiospot", "hours": 72, "factor": 1.35, "cost": 12, "level": 1},
    "festival": {"name": "Stand auf dem Food-Festival", "hours": 48, "factor": 1.6, "cost": 20, "level": 2},
}
MOOD_START = 70
MOOD_HOURS = 36            # how slowly a mood moves
QUIT_MOOD = 25             # below this for long, someone thinks about leaving …
QUIT_DAYS = 3              # … and leaves after this, unless things get better


def owned(restaurant: LearnRestaurant, key: str) -> int:
    return int((restaurant.equipment or {}).get(key, 1 if key == "tisch" else 0))


def seats_of(restaurant: LearnRestaurant) -> int:
    return TABLE_SEATS * min(owned(restaurant, "tisch"), TABLES_MAX[restaurant.level - 1])


def cap_hours(restaurant: LearnRestaurant) -> int:
    return CAP_BY_REGISTER[owned(restaurant, "kasse")]


def ambience(restaurant: LearnRestaurant) -> float:
    return AMBIENCE * sum(1 for key in DEKO if owned(restaurant, key))


def item_price(restaurant: LearnRestaurant, key: str) -> int | None:
    """The price of the next one (None: nothing more to buy, or not in this room)."""
    level = owned(restaurant, key)
    if key == "tisch":
        return 50 * (level + 1) if level < TABLES_MAX[restaurant.level - 1] else None
    prices = EQUIPMENT[key]["prices"]
    return prices[level] if level < len(prices) else None


def shop_view(restaurant: LearnRestaurant) -> list[dict[str, Any]]:
    return [{"key": key, "name": item["name"], "group": item["group"], "text": item["text"], "owned": owned(restaurant, key),
             "max": TABLES_MAX[restaurant.level - 1] if key == "tisch" else len(item["prices"]), "price": item_price(restaurant, key)}
            for key, item in EQUIPMENT.items()]


def ads_view(restaurant: LearnRestaurant, moment: datetime) -> list[dict[str, Any]]:
    running = next((effect for effect in active_effects(restaurant, moment) if effect.get("key") == "werbung"), None)
    return [{"key": key, "name": ad["name"], "hours": ad["hours"], "percent": round((ad["factor"] - 1) * 100), "cost": ad_cost(restaurant, key),
             "allowed": restaurant.level >= ad["level"], "running": bool(running and running.get("label") == ad["name"]),
             "until": running.get("until") if running and running.get("label") == ad["name"] else None} for key, ad in ADS.items()]


def ad_cost(restaurant: LearnRestaurant, key: str) -> int:
    return round(LEVELS[restaurant.level - 1]["price"] * ADS[key]["cost"])


def mood_of(entry: dict[str, Any]) -> float:
    return float(entry.get("mood", MOOD_START))


def mood_speed(entry: dict[str, Any]) -> float:
    """A happy team works a bit faster, an unhappy one slower (60 is normal)."""
    return 0.85 + 0.25 * mood_of(entry) / 100


def raise_cost(person: dict[str, Any], level: int, entry: dict[str, Any]) -> int | None:
    raises = int(entry.get("raises", 0))
    return round(wage(person, level, raises) * 20) if raises < 3 else None


def mood_target(restaurant: LearnRestaurant, person: dict[str, Any], entry: dict[str, Any], hour: dict[str, Any], moment: datetime) -> float:
    """Where someone's mood is heading: raises and a break room help, a team meal too; always being the one everybody
    waits for (the bottleneck) wears them down."""
    target = 62 + 8 * min(2, int(entry.get("raises", 0))) + PAUSE_ROOM[owned(restaurant, "pausenraum")]
    if hour["bottleneck"] == {"koch": "kueche", "service": "service", "spueler": "spuelen"}[person["role"]]:
        target -= 22
    if any(effect.get("key") == "teamessen" for effect in active_effects(restaurant, moment)):
        target += 12
    return max(10.0, min(95.0, target))


def settle_moods(restaurant: LearnRestaurant, start: datetime, moment: datetime) -> list[str]:
    """Moves everyone's mood towards where it is heading; someone very unhappy for long gives notice – first a warning,
    three days later they leave unless it got better."""
    hours = max(0.0, (moment - start).total_seconds() / 3600)
    if hours <= 0 or restaurant.phase != "ready" or not restaurant.staff:
        return []
    hour = rates(restaurant, moment)
    events, staff, notices = [], [], list(restaurant.notices or [])
    for entry in restaurant.staff:
        person = person_of(str(entry.get("key")))
        if person is None:
            continue
        mood = mood_of(entry) + (mood_target(restaurant, person, entry, hour, moment) - mood_of(entry)) * (1 - math.exp(-hours / MOOD_HOURS))
        entry = {**entry, "mood": round(mood, 1)}
        first = person["name"].split()[0]
        if mood < QUIT_MOOD and not entry.get("warned_at"):
            entry["warned_at"] = moment.isoformat()
            notices.insert(0, {"date": moment.isoformat(), "kind": "warnung", "key": person["key"], "text": f"{first} ist unzufrieden und denkt übers Aufhören nach."})
        elif mood >= QUIT_MOOD + 10 and entry.get("warned_at"):
            entry.pop("warned_at")
        elif entry.get("warned_at") and mood < QUIT_MOOD and moment >= datetime.fromisoformat(entry["warned_at"]) + timedelta(days=QUIT_DAYS):
            notices.insert(0, {"date": moment.isoformat(), "kind": "kuendigung", "key": person["key"], "text": f"{first} hat gekündigt."})
            events.append(f"quit:{person['key']}")
            continue
        staff.append(entry)
    restaurant.staff, restaurant.notices = staff, notices[:12]
    return events


# ---------------------------------------------------------------- 9e: the menu

# Every cooked dish is a card; a restaurant builds a menu around its signature dish. The menu grows with the level;
# desserts need the cooling counter, drinks the bar. More dishes bring more guests but slow the kitchen down.
COURSES = {"vorspeise": "Vorspeisen", "hauptgang": "Hauptgänge", "snack": "Snacks", "dessert": "Desserts", "getraenk": "Getränke"}
MENU_SIZE = (2, 4, 6, 8)             # dishes on the menu by level, the signature included
COURSE_NEEDS = {"dessert": "kuehltheke", "getraenk": "bar"}
MENU_REVIEW_DAYS = 7
MENU_CATEGORIES = {"stimmigkeit": "Thema & Stimmigkeit", "vielfalt": "Vielfalt & Balance", "kreativitaet": "Kreativität", "saison": "Saison",
                   "preis": "Preis & Zielgruppe", "optionen": "Vegetarisch & Optionen"}
MENU_JUDGES = {"kritikerin": "Der Kritiker", "berater": "Der Gastro-Berater", "stammgast": "Der Stammgast"}
# Gold cards: the Meisterstück of a Kochschule course (from MASTER_PASS on). On a menu it is ordered more often, draws
# a few more guests, and the master's blessing lifts the dishes of its cuisine (a country master) or of its course (the
# others) on that menu. Several gold cards with the same blessing don't stack.
MASTER_PASS = 70
GOLD_ORDER = 1.5
GOLD_DEMAND = 0.04
GOLD_DEMAND_MAX = 3
GOLD_BLESSING = 3


def gold_of(stage: LearnStage, best: int) -> dict[str, Any] | None:
    """The gold card of a passed Meisterstück: who taught it and what the master's blessing lifts."""
    found = reise.course_master(stage) if stage.role == reise.MASTERPIECE_ROLE and best >= MASTER_PASS else None
    if found is None:
        return None
    course, master = found
    return {"master": master["key"], "name": master["name"], "picture": master["picture"], "color": master["color"], "course": course["title"],
            "cuisines": list(master.get("cuisines") or []) if master["floor"] == "welt" else []}


def blessings(restaurant: LearnRestaurant) -> list[dict[str, Any]]:
    """What the gold cards on this menu bless: a cuisine (country masters) or a course (the others), once each."""
    found: dict[str, dict[str, Any]] = {}
    for dish in menu_dishes(restaurant):
        gold = dish.get("gold")
        if not gold:
            continue
        if gold.get("cuisines"):
            found.setdefault("kueche:" + gold["cuisines"][0], {"name": gold["name"], "cuisines": gold["cuisines"], "course": None,
                                                              "text": f"{gold['cuisines'][0].capitalize()}e Gerichte +{GOLD_BLESSING}"})
        else:
            found.setdefault("gang:" + dish["course"], {"name": gold["name"], "cuisines": [], "course": dish["course"],
                                                       "text": f"{COURSES.get(dish['course'], dish['course'])} +{GOLD_BLESSING}"})
    return list(found.values())


def blessed(dish: dict[str, Any], found: list[dict[str, Any]]) -> bool:
    cuisine = str(dish.get("cuisine") or "").lower()
    return any((blessing["course"] and dish.get("course") == blessing["course"])
               or (cuisine and any(word in cuisine for word in blessing["cuisines"])) for blessing in found)


def dish_standard(restaurant: LearnRestaurant, dish: dict[str, Any], moment: datetime) -> float:
    """What the team keeps of a dish: the signature follows its Probekochen; any other dish its best score, after three
    weeks without cooking it one point less every three days, never below 85 %."""
    bonus = GOLD_BLESSING if blessed(dish, blessings(restaurant)) else 0
    if dish.get("signature"):
        return min(100.0, standard_at(restaurant, moment) + bonus)
    days = max(0.0, (moment - datetime.fromisoformat(dish["cooked_at"])).total_seconds() / 86_400) if dish.get("cooked_at") else 0.0
    drift = math.floor(max(0.0, days - GRACE_DAYS) / DECAY_DAYS)
    return min(100.0, max(float(dish.get("best", 0)) - drift, float(dish.get("best", 0)) * FLOOR) + bonus)


def menu_dishes(restaurant: LearnRestaurant) -> list[dict[str, Any]]:
    review = restaurant.menu_review or {}
    signature = {"stage_id": str(restaurant.stage_id), "title": restaurant.dish, "emoji": restaurant.emoji, "course": review.get("signature_course", "hauptgang"),
                 "best": restaurant.best, "signature": True, "cuisine": review.get("signature_cuisine", ""), "gold": review.get("signature_gold")}
    return [signature, *[dish for dish in restaurant.menu or [] if dish.get("stage_id") != str(restaurant.stage_id)]]


def menu_standard(restaurant: LearnRestaurant, moment: datetime) -> float:
    dishes = menu_dishes(restaurant)
    weights = [2 if dish.get("signature") else 1 for dish in dishes]
    return sum(dish_standard(restaurant, dish, moment) * weight for dish, weight in zip(dishes, weights)) / sum(weights)


def chemistry(restaurant: LearnRestaurant) -> float | None:
    review = restaurant.menu_review or {}
    return float(review["chemistry"]) if review.get("chemistry") is not None else None


def menu_demand(restaurant: LearnRestaurant) -> float:
    chem = chemistry(restaurant)
    golds = min(GOLD_DEMAND_MAX, sum(1 for dish in menu_dishes(restaurant) if dish.get("gold")))
    return (1 + 0.06 * (len(menu_dishes(restaurant)) - 1)) * (0.85 + 0.03 * chem if chem is not None else 1) * (1 + GOLD_DEMAND * golds)


def menu_pace(restaurant: LearnRestaurant) -> float:
    return max(0.7, 1 - 0.04 * (len(menu_dishes(restaurant)) - 1))


def menu_reputation(restaurant: LearnRestaurant) -> float:
    chem = chemistry(restaurant)
    return (chem - 5) * 0.06 if chem is not None else 0.0


def guest_order(restaurant: LearnRestaurant, rng: random.Random) -> list[dict[str, Any]]:
    """What one guest orders: a main dish (the signature twice as likely), maybe a starter, a dessert, a drink."""
    dishes = menu_dishes(restaurant)
    mains = [dish for dish in dishes if dish["course"] in ("hauptgang", "snack")] or dishes
    weight = lambda dish: (2 if dish.get("signature") else 1) * (GOLD_ORDER if dish.get("gold") else 1)  # noqa: E731
    order = [rng.choices(mains, weights=[weight(dish) for dish in mains])[0]]
    for course, chance in (("vorspeise", 0.4), ("dessert", 0.5), ("getraenk", 0.6)):
        options = [dish for dish in dishes if dish["course"] == course and dish not in order]
        if options and rng.random() < chance:
            order.append(rng.choices(options, weights=[weight(dish) for dish in options])[0])
    return order


class DishClass(BaseModel):
    id: str
    course: str
    veggie: bool = False
    cuisine: str = Field(default="", max_length=40)


class DishClassesOut(BaseModel):
    dishes: list[DishClass] = Field(max_length=60)


def classify_prompt(items: list[dict[str, Any]]) -> str:
    return f"""Du ordnest Gerichte aus einer Koch-App in die Gänge einer Speisekarte ein.

Die Gerichte: {reise.data(items)}

Gib für jedes Gericht zurück: id (unverändert), course (genau eins von: {", ".join(COURSES)} – getraenk für Kaffee, Tee, Smoothies und andere Getränke; snack für kleine Sachen auf die Hand; vorspeise für Suppen, Salate und kleine Teller; dessert für Süßes nach dem Essen; sonst hauptgang), veggie (true, wenn es ohne Fleisch und Fisch ist) und cuisine (die Küche in 1–2 Wörtern, z. B. „italienisch“, „japanisch“, „deutsch“).
{reise.json_format_instruction(DishClassesOut)}"""


async def classify(items: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Course, vegetarian, cuisine for new dishes, in one call to the fast model; without an AI they count as main dishes."""
    if not items:
        return {}
    try:
        payload = await reise.complete_json(classify_prompt(items), model=get_settings().fast_model, max_tokens=2_500)
        out = DishClassesOut.model_validate(payload)
        found = {item.id: {"course": item.course if item.course in COURSES else "hauptgang", "veggie": item.veggie, "cuisine": item.cuisine.strip()} for item in out.dishes}
    except Exception:
        logger.exception("Dish classification failed")
        found = {}
    return {item["id"]: found.get(item["id"], {"course": "hauptgang", "veggie": False, "cuisine": ""}) for item in items}


async def dish_cards(session: AsyncSession, user_id: str) -> list[dict[str, Any]]:
    """Every station the person has cooked and the jury judged, with its best score and when it was last cooked."""
    rows = (await session.execute(
        select(LearnStage, LearnWorld.name, func.max(LearnAttempt.score), func.max(LearnAttempt.created_at))
        .join(LearnWorld, LearnWorld.id == LearnStage.world_id).join(LearnAttempt, LearnAttempt.stage_id == LearnStage.id)
        .where(LearnWorld.user_id == user_id, LearnStage.kind == "station", LearnAttempt.phase == "judged", LearnAttempt.score.is_not(None))
        .group_by(LearnStage.id, LearnWorld.name).order_by(func.max(LearnAttempt.score).desc())
    )).all()
    return [{"stage_id": str(stage.id), "title": (stage.recipe or {}).get("title", stage.title), "emoji": stage.emoji, "image": stage.thumbnail_data,
             "description": (stage.recipe or {}).get("description", ""), "world": world, "best": int(best), "cooked_at": cooked.isoformat(), "stars": reise.stars_for(int(best)),
             "gold": gold_of(stage, int(best))}
            for stage, world, best, cooked in rows]


def menu_view(restaurant: LearnRestaurant, moment: datetime) -> dict[str, Any]:
    dishes = menu_dishes(restaurant)
    found = blessings(restaurant)
    review = restaurant.menu_review or {}
    return {
        "dishes": [{**{key: dish.get(key) for key in ("stage_id", "title", "emoji", "course", "best", "signature", "veggie", "gold")}, "standard": round(dish_standard(restaurant, dish, moment)),
                    "blessed": blessed(dish, found)} for dish in dishes],
        "blessings": [{"name": blessing["name"], "text": blessing["text"]} for blessing in found],
        "size": MENU_SIZE[restaurant.level - 1], "courses": COURSES,
        "locked": {course: EQUIPMENT[need]["name"] for course, need in COURSE_NEEDS.items() if not owned(restaurant, need)},
        "review": {key: value for key, value in review.items() if not key.startswith("signature_")} or None,
    }


class MenuCategory(BaseModel):
    key: str
    score: float
    text: str = Field(min_length=1, max_length=300)


class MenuJudge(BaseModel):
    who: str
    text: str = Field(min_length=1, max_length=400)


class MenuJuryOut(BaseModel):
    headline: str = Field(min_length=1, max_length=120)
    chemistry: float
    categories: list[MenuCategory] = Field(min_length=3, max_length=8)
    judges: list[MenuJudge] = Field(min_length=1, max_length=4)


def menu_jury_prompt(restaurant: LearnRestaurant, dishes: list[dict[str, Any]]) -> str:
    room = [EQUIPMENT[key]["name"] for key in EQUIPMENT if owned(restaurant, key) and EQUIPMENT[key]["group"] in ("deko", "technik")]
    return f"""Du bist die Menü-Jury der „Reise“, einem Lernspiel fürs Kochen in der deutschen App Crave: drei Leute, die Speisekarten kleiner Restaurants prüfen – ehrlich, konkret und mit Humor, nie beleidigend.
- kritikerin: ein anspruchsvoller Restaurantkritiker (Idee, Erzählung, Kreativität)
- berater: ein nüchterner Gastro-Berater (Balance, Preise, Zielgruppe, ob sich die Karte rechnet)
- stammgast: ein Stammgast, der einfach gern gut isst (was er bestellen würde, was ihm fehlt)

Das Restaurant: {reise.data({"name": restaurant.name, "art": restaurant.style, "slogan": restaurant.slogan, "ausbau": LEVELS[restaurant.level - 1]["name"], "preis": PRICE_TIERS[restaurant.price]["name"], "einrichtung": room})}
Die Karte (score: wie gut die Person das Gericht gekocht hat, 0–100; das Signature-Gericht ist der Kern des Lokals; ein Meisterrezept stammt aus einem Meisterkurs und ist ein Glanzstück der Karte): {reise.data(dishes)}

Antworte mit:
- headline: eine kurze Überschrift zur Karte, höchstens 80 Zeichen.
- chemistry: wie gut die Karte als Ganzes zusammenpasst und zum Lokal passt, 0–10 (eine Kommazahl; 5 ist durchschnittlich, 8 sehr stimmig, 10 außergewöhnlich).
- categories: genau diese Kategorien mit key, score (0–10) und text (ein Satz, konkret mit Gerichten der Karte): {reise.data(MENU_CATEGORIES)}
- judges: alle drei mit who (kritikerin, berater, stammgast) und text (1–2 Sätze in ihrer Stimme).
Bewerte nur, was auf der Karte steht; eine kleine Karte mit zwei stimmigen Gerichten darf gut abschneiden. Schwache Gerichte (niedriger score) ziehen die Karte runter. Alles auf Deutsch, keine Markdown-Formatierung.
{reise.json_format_instruction(MenuJuryOut)}"""


async def write_menu_review(restaurant_id: UUID) -> None:
    """The menu jury reads the menu (after every change and once a week); its chemistry moves guests and reputation."""
    factory = get_session_factory()
    async with factory() as session:
        restaurant = await session.get(LearnRestaurant, restaurant_id)
        if restaurant is None or restaurant.phase != "ready":
            return
        stages = {str(stage.id): stage for stage in (await session.scalars(select(LearnStage).where(LearnStage.id.in_([UUID(d["stage_id"]) for d in menu_dishes(restaurant)])))).all()}
        dishes = [{"gericht": dish["title"], "gang": COURSES.get(dish["course"], dish["course"]), "score": dish.get("best"), "vegetarisch": dish.get("veggie"),
                   "signature": bool(dish.get("signature")), "beschreibung": ((stages.get(dish["stage_id"]).recipe or {}).get("description", "") if stages.get(dish["stage_id"]) else ""),
                   **({"meisterrezept": f"Meisterstück aus dem Kurs „{dish['gold']['course']}“ bei {dish['gold']['name']} (Goldkarte)"} if dish.get("gold") else {})}
                  for dish in menu_dishes(restaurant)]
        prompt = menu_jury_prompt(restaurant, dishes)
    try:
        out: MenuJuryOut = await reise.ask_json(prompt, MenuJuryOut, max_tokens=3_000)
        review = {"headline": out.headline.strip(), "chemistry": round(max(0.0, min(10.0, out.chemistry)), 1),
                  "categories": [{"key": item.key, "name": MENU_CATEGORIES.get(item.key, item.key), "score": round(max(0.0, min(10.0, item.score)), 1), "text": item.text.strip()}
                                 for item in out.categories if item.key in MENU_CATEGORIES],
                  "judges": [{"who": item.who, "name": MENU_JUDGES.get(item.who, item.who), "text": item.text.strip()} for item in out.judges if item.who in MENU_JUDGES]}
    except Exception:
        logger.exception("Menu jury failed")
        review = None
    async with factory() as session:
        restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == restaurant_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
        if restaurant is None:
            return
        settle(restaurant, now_utc())
        base = {key: value for key, value in (restaurant.menu_review or {}).items() if key == "signature_course"}
        restaurant.menu_review = {**base, **(review or {"chemistry": (restaurant.menu_review or {}).get("chemistry")}), "pending": False, "date": now_utc().isoformat(), "failed": review is None}
        await session.commit()


async def menu_cooked(session: AsyncSession, user_id: str, stage_id: UUID, score: int, moment: datetime) -> None:
    """A dish on a menu was cooked again: its card counts with the new best and the new date (like a Probekochen)."""
    for restaurant in await user_restaurants(session, user_id, lock=True):
        if any(dish.get("stage_id") == str(stage_id) for dish in restaurant.menu or []):
            settle(restaurant, moment)
            restaurant.menu = [{**dish, "best": max(int(dish.get("best", 0)), score), "cooked_at": moment.isoformat()} if dish.get("stage_id") == str(stage_id) else dish
                               for dish in restaurant.menu or []]


# ---------------------------------------------------------------- routes


class OpenRequest(BaseModel):
    stage_id: UUID
    district: str = Field(default=stadt.ALTSTADT, max_length=16)
    flagship: bool = False


class HireRequest(BaseModel):
    key: str = Field(min_length=1, max_length=20)


class PriceRequest(BaseModel):
    tier: int = Field(ge=0, le=2)


async def own_restaurant(session: AsyncSession, restaurant_id: UUID, user: User) -> LearnRestaurant:
    """Locks the profile first, then the restaurant – the same order as the jury, so the two never wait on each other."""
    await reise.locked_profile(session, user.id)
    restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == restaurant_id).with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
    if restaurant is None or restaurant.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Restaurant nicht gefunden")
    return restaurant


async def detail_view(session: AsyncSession, restaurant: LearnRestaurant, user: User, background: BackgroundTasks | None, extra: dict[str, Any] | None = None) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    moment = now_utc()
    if "upgraded" in settle(restaurant, moment) and background is not None:
        restaurant.image_phase, restaurant.reviews_day = "pending", None
        background.add_task(paint_storefront, restaurant.id)
    review = restaurant.menu_review or {}
    if background is not None and restaurant.phase == "ready" and not review.get("pending") and (
            not review.get("date") or moment - datetime.fromisoformat(review["date"]) > timedelta(days=MENU_REVIEW_DAYS)):
        restaurant.menu_review = {**review, "pending": True}
        background.add_task(write_menu_review, restaurant.id)
    if background is not None and restaurant.phase == "ready" and restaurant.reviews_day != today_key(moment):
        restaurant.reviews_day = today_key(moment)  # once a day; failing quietly leaves yesterday's
        background.add_task(write_reviews, restaurant.id)
    others = await user_restaurants(session, user.id)
    from app import imperium  # the empire builds on this module
    hired = {entry["key"] for other in others for entry in other.staff or []} | {entry["key"] for entry in restaurant.staff or []} | imperium.manager_keys(profile)
    state = candidates(dict(profile.restaurant or {}), user.id, hired, [str(other.id) for other in others], moment)
    profile.restaurant = state
    critic = await critic_attempt(session, restaurant.stage_id) if restaurant.phase == "ready" else None
    view = {**restaurant_view(restaurant, moment, detail=True), "euro": int(state.get("euro", 0)), "lab_cost": lab_cost(restaurant),
            "candidates": [staff_view(person) for key in applicants(state, str(restaurant.id), hired) if (person := person_of(key))],
            "critic": {"price": reise.PRICES["kritik"], "ready": critic is not None}, **(extra or {})}
    await session.commit()
    return view


@router.get("")
async def get_street(background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    return await street_view(session, user, background)


@router.post("", status_code=status.HTTP_201_CREATED)
async def open_restaurant(request: OpenRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Opens a restaurant with a three-star station: Safran by the lot (OPEN_PRICES), a free slot; the concept and storefront follow."""
    profile = await reise.locked_profile(session, user.id)
    slots = slots_for(profile)
    if not slots:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Restaurants gibt es ab der Gesellenprüfung.")
    restaurants = await user_restaurants(session, user.id, lock=True)
    district = request.district if request.district in stadt.DISTRICT_BY_KEY else stadt.ALTSTADT
    from app import imperium  # the empire builds on this module
    if district == stadt.ALTSTADT:
        if altstadt_count(restaurants) >= slots:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="In deiner Straße ist gerade kein Platz frei.")
    else:
        imperium.check_lot(profile, restaurants, district, request.flagship)
    stage = await session.get(LearnStage, request.stage_id)
    world = await session.get(LearnWorld, stage.world_id) if stage else None
    if stage is None or world is None or world.user_id != user.id or stage.kind != "station":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Station nicht gefunden")
    if any(restaurant.stage_id == stage.id and restaurant.branch_of is None for restaurant in restaurants):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mit diesem Gericht gibt es schon ein Restaurant.")
    best = await session.scalar(select(func.max(LearnAttempt.score)).where(LearnAttempt.stage_id == stage.id, LearnAttempt.phase == "judged")) or 0
    if request.flagship:
        if gold_of(stage, int(best)) is None:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Das Flaggschiff eröffnet nur mit einer Goldkarte aus der Kochschule.")
    elif best < THREE_STARS:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Ein Restaurant gibt es nur mit einem Drei-Sterne-Gericht.")
    state = dict(profile.restaurant or {})
    if district == stadt.ALTSTADT:
        price = open_price(altstadt_count(restaurants))
        reise.short_of(profile, price)
        profile.saffron -= price
        if not state.get("started"):
            state.update(started=True, euro=int(state.get("euro", 0)) + START_CAPITAL)
        profile.restaurant = state
    else:
        pay_euro(profile, stadt.DISTRICT_OPEN_PRICE)
    moment = now_utc()
    used = {restaurant.slot for restaurant in restaurants}
    base = 0 if district == stadt.ALTSTADT else 100 * (1 + [item["key"] for item in stadt.DISTRICTS].index(district))
    free = next(slot for slot in range(base, base + 100) if slot not in used)
    restaurant = LearnRestaurant(
        user_id=user.id, stage_id=stage.id, world_id=world.id, slot=free, dish=((stage.recipe or {}).get("title") or stage.title)[:200],
        emoji=stage.emoji, best=int(best), standard=int(best), standard_at=moment, computed_at=moment, phase="pending",
        district=district, flagship=request.flagship, perks=imperium.perks_for(profile),
    )
    session.add(restaurant)
    await session.commit()
    background.add_task(write_concept, restaurant.id)
    return {**await street_view(session, user), "opened": str(restaurant.id)}


@router.get("/{restaurant_id}")
async def get_restaurant(restaurant_id: UUID, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    return await detail_view(session, await own_restaurant(session, restaurant_id, user), user, background)


def book_cash(profile: LearnProfile, amount: int) -> int:
    """Puts money into the street's register: milestones of everything ever collected pay Safran. Returns that Safran."""
    state = dict(profile.restaurant or {})
    total = int(state.get("total", 0)) + amount
    reached = list(state.get("milestones") or [])
    saffron = 0
    for euro, reward in MILESTONES:
        if total >= euro and euro not in reached:
            reached.append(euro)
            saffron += reward
    profile.saffron += saffron
    profile.restaurant = {**state, "euro": int(state.get("euro", 0)) + amount, "total": total, "milestones": reached}
    return saffron


@router.post("/{restaurant_id}/collect")
async def collect(restaurant_id: UUID, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Empties the register into the street's money; milestones of everything ever collected pay Safran."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    profile = await reise.locked_profile(session, user.id)
    settle(restaurant, now_utc())
    amount = math.floor(restaurant.cash)
    restaurant.cash -= amount
    saffron = book_cash(profile, amount)
    return await detail_view(session, restaurant, user, background, {"collected": amount, "saffron_reward": saffron, "saffron": profile.saffron})


@router.post("/{restaurant_id}/hire")
async def hire(restaurant_id: UUID, request: HireRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Hires one of today's applicants (each person works in one restaurant only); the first cook is free."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    profile = await reise.locked_profile(session, user.id)
    person = person_of(request.key)
    if person is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diese Person gibt es nicht.")
    moment = now_utc()
    others = await user_restaurants(session, user.id)
    from app import imperium  # the empire builds on this module
    hired = {entry["key"] for other in others for entry in other.staff or []} | {entry["key"] for entry in restaurant.staff or []} | imperium.manager_keys(profile)
    state = candidates(dict(profile.restaurant or {}), user.id, hired, [str(other.id) for other in others], moment)
    keys = applicants(state, str(restaurant.id), hired)
    if request.key in hired:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"{person['name']} arbeitet schon bei dir.")
    if request.key not in keys:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"{person['name']} hat sich heute nicht vorgestellt.")
    role_count = sum(1 for entry in restaurant.staff or [] if (person_of(str(entry.get("key"))) or {}).get("role") == person["role"])
    if role_count >= LEVELS[restaurant.level - 1]["slots"][person["role"]]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Mehr {ROLES[person['role']]['plural']} passen erst nach einem Ausbau hinein.")
    free = person["role"] == "koch" and restaurant.hires == 0
    fee = 0 if free else hire_fee(person)
    if int(state.get("euro", 0)) < fee:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Dafür fehlen dir noch {fee - int(state.get('euro', 0))} €.")
    settle(restaurant, moment)
    restaurant.staff = [*(restaurant.staff or []), {"key": person["key"], "hired_at": moment.isoformat(), **({"academy": 1} if (restaurant.perks or {}).get("academy") else {})}]
    restaurant.hires += 1
    profile.restaurant = {**state, "euro": int(state.get("euro", 0)) - fee}
    return await detail_view(session, restaurant, user, background, {"hired": person["key"], "fee": fee})


@router.post("/{restaurant_id}/fire")
async def fire(restaurant_id: UUID, request: HireRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Lets someone go; they are back in the pool and may apply again another day."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    if not any(entry["key"] == request.key for entry in restaurant.staff or []):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diese Person arbeitet hier nicht.")
    settle(restaurant, now_utc())
    restaurant.staff = [entry for entry in restaurant.staff or [] if entry["key"] != request.key]
    return await detail_view(session, restaurant, user, background)


@router.put("/{restaurant_id}/price")
async def set_price(restaurant_id: UUID, request: PriceRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    restaurant = await own_restaurant(session, restaurant_id, user)
    settle(restaurant, now_utc())
    restaurant.price = request.tier
    return await detail_view(session, restaurant, user, background)


class BuyRequest(BaseModel):
    key: str = Field(min_length=1, max_length=20)


class TierRequest(BaseModel):
    tier: int = Field(ge=0, le=3)


class CareRequest(BaseModel):
    action: str = Field(pattern="^(raise|off)$")


def pay_euro(profile: LearnProfile, amount: int) -> None:
    state = dict(profile.restaurant or {})
    if int(state.get("euro", 0)) < amount:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Dafür fehlen dir noch {amount - int(state.get('euro', 0))} €.")
    profile.restaurant = {**state, "euro": int(state.get("euro", 0)) - amount}


@router.post("/{restaurant_id}/equipment")
async def buy_equipment(restaurant_id: UUID, request: BuyRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Buys a table, a machine or a piece of decoration for the room (from the street's money)."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    if request.key not in EQUIPMENT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Das gibt es nicht.")
    price = item_price(restaurant, request.key)
    if price is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mehr Tische passen erst nach einem Ausbau." if request.key == "tisch" else "Das hast du schon.")
    settle(restaurant, now_utc())
    pay_euro(await reise.locked_profile(session, user.id), price)
    restaurant.equipment = {**(restaurant.equipment or {}), request.key: owned(restaurant, request.key) + 1}
    return await detail_view(session, restaurant, user, background, {"spent": price, "bought": request.key})


@router.put("/{restaurant_id}/supplier")
async def set_supplier(restaurant_id: UUID, request: TierRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    restaurant = await own_restaurant(session, restaurant_id, user)
    settle(restaurant, now_utc())
    restaurant.supplier = request.tier
    return await detail_view(session, restaurant, user, background)


@router.post("/{restaurant_id}/ad")
async def run_ad(restaurant_id: UUID, request: BuyRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Advertising: more guests for a while – worth it only when the guests are what holds the restaurant back."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    ad = ADS.get(request.key)
    moment = now_utc()
    if ad is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diese Werbung gibt es nicht.")
    if restaurant.level < ad["level"]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Festival nimmt erst ein Bistro.")
    if any(effect.get("key") == "werbung" for effect in active_effects(restaurant, moment)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Es läuft schon eine Werbung.")
    cost = ad_cost(restaurant, request.key)
    pay_euro(await reise.locked_profile(session, user.id), cost)
    settle(restaurant, moment)
    add_effect(restaurant, moment, "werbung", "demand", ad["factor"], ad["hours"], ad["name"])
    return await detail_view(session, restaurant, user, background, {"spent": cost})


@router.post("/{restaurant_id}/staff/{key}/care")
async def care(restaurant_id: UUID, key: str, request: CareRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Something for one person: a raise (costs once, then a higher wage) or a day off (free, a day without them)."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    moment = now_utc()
    settle(restaurant, moment)
    entry = next((item for item in restaurant.staff or [] if item.get("key") == key), None)
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diese Person arbeitet hier nicht.")
    person = person_of(key) or STAFF[0]
    spent = 0
    if request.action == "raise":
        spent = raise_cost(person, staff_level(entry, moment), entry) or 0
        if not spent:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mehr Gehalt geht nicht.")
        pay_euro(await reise.locked_profile(session, user.id), spent)
        entry = {**entry, "raises": int(entry.get("raises", 0)) + 1, "mood": min(100.0, mood_of(entry) + 15)}
    else:
        if not on_duty(entry, moment):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Heute hat diese Person schon frei.")
        entry = {**entry, "off_until": (moment + timedelta(hours=24)).isoformat(), "mood": min(100.0, mood_of(entry) + 25)}
    restaurant.staff = [entry if item.get("key") == key else item for item in restaurant.staff]
    return await detail_view(session, restaurant, user, background, {"spent": spent})


@router.post("/{restaurant_id}/teamessen")
async def team_meal(restaurant_id: UUID, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """A meal for the whole team: everyone's mood rises at once and stays better for three days."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    moment = now_utc()
    if any(effect.get("key") == "teamessen" for effect in active_effects(restaurant, moment)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das letzte Teamessen ist noch keine drei Tage her.")
    cost = LEVELS[restaurant.level - 1]["price"] * max(1, len(restaurant.staff or []))
    pay_euro(await reise.locked_profile(session, user.id), cost)
    settle(restaurant, moment)
    restaurant.staff = [{**entry, "mood": min(100.0, mood_of(entry) + 12)} for entry in restaurant.staff or []]
    add_effect(restaurant, moment, "teamessen", "demand", 1.0, 72, "Teamessen")
    return await detail_view(session, restaurant, user, background, {"spent": cost})


class MenuRequest(BaseModel):
    stage_ids: list[UUID] = Field(max_length=12)


async def classified_cards(session: AsyncSession, user_id: str) -> list[dict[str, Any]]:
    """All dish cards with course, vegetarian and cuisine; new dishes are sorted into courses once (cached in the profile)."""
    cards = await dish_cards(session, user_id)
    profile = await reise.locked_profile(session, user_id)
    known = dict((profile.restaurant or {}).get("dishes") or {})
    new = [{"id": card["stage_id"], "gericht": card["title"], "beschreibung": card["description"][:200], "welt": card["world"]} for card in cards if card["stage_id"] not in known]
    if new:
        await session.commit()  # no lock held while the AI sorts
        found = await classify(new[:60])
        profile = await reise.locked_profile(session, user_id)
        known = {**dict((profile.restaurant or {}).get("dishes") or {}), **found}
        profile.restaurant = {**(profile.restaurant or {}), "dishes": known}
    return [{**card, **known.get(card["stage_id"], {"course": "hauptgang", "veggie": False, "cuisine": ""})} for card in cards]


@router.get("/{restaurant_id}/cards")
async def get_cards(restaurant_id: UUID, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The collection: every dish the person has cooked, as a card, and which are on this menu."""
    cards = await classified_cards(session, user.id)
    restaurant = await own_restaurant(session, restaurant_id, user)
    on_menu = {dish["stage_id"] for dish in menu_dishes(restaurant)}
    signature = next((card for card in cards if card["stage_id"] == str(restaurant.stage_id)), None)
    signature_facts = {"signature_course": signature["course"], "signature_cuisine": signature.get("cuisine", ""), "signature_gold": signature.get("gold")} if signature else {}
    if signature and any((restaurant.menu_review or {}).get(key) != value for key, value in signature_facts.items()):
        restaurant.menu_review = {**(restaurant.menu_review or {}), **signature_facts}
    view = {"cards": [{**card, "on_menu": card["stage_id"] in on_menu, "signature": card["stage_id"] == str(restaurant.stage_id)} for card in cards],
            "size": MENU_SIZE[restaurant.level - 1], "locked": menu_view(restaurant, now_utc())["locked"]}
    await session.commit()
    return view


@router.put("/{restaurant_id}/menu")
async def set_menu(restaurant_id: UUID, request: MenuRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The menu around the signature dish: any cooked dish may go on it (weak ones cost in the reviews); the size grows
    with the level, desserts need the cooling counter, drinks the bar. The menu jury reads it again."""
    cards = {card["stage_id"]: card for card in await classified_cards(session, user.id)}
    restaurant = await own_restaurant(session, restaurant_id, user)
    wanted = [str(stage_id) for stage_id in dict.fromkeys(request.stage_ids) if str(stage_id) != str(restaurant.stage_id)]
    if any(stage_id not in cards for stage_id in wanted):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Auf die Karte kommen nur Gerichte, die du schon gekocht hast.")
    if len(wanted) + 1 > MENU_SIZE[restaurant.level - 1]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Auf die Karte eines {LEVELS[restaurant.level - 1]['name']}s passen {MENU_SIZE[restaurant.level - 1]} Gerichte – ein Ausbau bringt mehr.")
    if restaurant.flagship and any(not cards[stage_id].get("gold") for stage_id in wanted):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Auf die Karte des Flaggschiffs kommen nur Goldkarten.")
    for stage_id in wanted:
        need = COURSE_NEEDS.get(cards[stage_id]["course"])
        if need and not owned(restaurant, need):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Für {COURSES[cards[stage_id]['course']]} brauchst du erst: {EQUIPMENT[need]['name']}.")
    settle(restaurant, now_utc())
    restaurant.menu = [{key: cards[stage_id].get(key) for key in ("stage_id", "title", "emoji", "course", "best", "cooked_at", "veggie", "cuisine", "gold")} for stage_id in wanted]
    restaurant.menu_review = {**(restaurant.menu_review or {}), "pending": True}
    restaurant.reviews_day = None  # the guests see the new menu
    background.add_task(write_menu_review, restaurant.id)
    return await detail_view(session, restaurant, user, background)


class LabRequest(BaseModel):
    idea: str = Field(min_length=2, max_length=80)
    course: str = Field(pattern="^(vorspeise|hauptgang|snack|dessert|getraenk)$")


LAB_SKILLS = {"vorspeise": "gemuese", "hauptgang": "hitze", "snack": "anrichten", "dessert": "teig", "getraenk": "kaffee"}
LAB_EMOJI = {"vorspeise": "🥗", "hauptgang": "🍽️", "snack": "🥪", "dessert": "🍰", "getraenk": "☕"}


async def lab_world(session: AsyncSession, user_id: str) -> tuple[LearnWorld, LearnRegion]:
    """The person's Testküche: a hidden world with one region, made the first time it is needed."""
    world = (await session.scalars(select(LearnWorld).where(LearnWorld.user_id == user_id, LearnWorld.icon_motif == reise.LAB_MARK))).first()
    if world is None:
        world = LearnWorld(user_id=user_id, name="Testküche", emoji="🧪", meal="Gerichte aller Gänge für die Speisekarte",
                           recipe_type="meal", tagline="Eigene Gerichte für deine Restaurants.", brief="Die Testküche der Restaurants: Gerichte, die auf keiner Weltkarte vorkommen.",
                           rules=[], limits={}, preferences=[], accent="#5fb0d8", icon_motif=reise.LAB_MARK, icon_pending=False, planning=False, archived=True)
        session.add(world)
        await session.flush()
    region = (await session.scalars(select(LearnRegion).where(LearnRegion.world_id == world.id))).first()
    if region is None:
        region = LearnRegion(world_id=world.id, number=1, name="Testküche", emoji="🧪", theme="Eigene Gerichte, die die Person für ihre Restaurants entwickelt.", tone="#5fb0d8", decor=[])
        session.add(region)
        await session.flush()
    return world, region


def lab_cost(restaurant: LearnRestaurant) -> int:
    return LEVELS[restaurant.level - 1]["price"] * 10


@router.post("/{restaurant_id}/testkueche")
async def develop_dish(restaurant_id: UUID, request: LabRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The Testküche develops an own dish for the menu (euro): a station outside the worlds, open at once, cooked and
    judged like any station (XP, no Safran for stars); afterwards it is a card of the collection."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    profile = await reise.locked_profile(session, user.id)
    cost = lab_cost(restaurant)
    pay_euro(profile, cost)
    world, region = await lab_world(session, user.id)
    number = (await session.scalar(select(func.max(LearnStage.number)).where(LearnStage.world_id == world.id)) or 0) + 1
    idea = " ".join(request.idea.split())
    stage = LearnStage(world_id=world.id, region_id=region.id, number=number, kind="station", title=idea[:200], teaser=f"Testküche · {COURSES[request.course]}"[:60],
                       emoji=LAB_EMOJI[request.course], skills=[LAB_SKILLS[request.course]], state="current", phase="planned",
                       focus=f"Ein eigenes Gericht für das Restaurant „{restaurant.name}“ ({restaurant.style}, Signature-Gericht: {restaurant.dish}), als {COURSES[request.course][:-1] if request.course != 'getraenk' else 'Getränk'} auf der Speisekarte. Die Idee der Person: {idea}. Koch genau diese Idee, passend zum Lokal.")
    session.add(stage)
    state = dict(profile.restaurant or {})
    profile.restaurant = {**state, "dishes": {**dict(state.get("dishes") or {}), str(stage.id): {"course": request.course, "veggie": False, "cuisine": ""}}}
    await session.flush()
    return await detail_view(session, restaurant, user, background, {"spent": cost, "lab": {"world_id": str(world.id), "stage_id": str(stage.id)}})


class EventChoice(BaseModel):
    choice: int = Field(ge=0, le=1)


@router.post("/event")
async def decide_event(request: EventChoice, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Today's event: the person picks one of two answers, the consequence follows at once (costs from the street's money)."""
    profile = await reise.locked_profile(session, user.id)
    state = dict(profile.restaurant or {})
    event = dict(state.get("event") or {})
    if not event.get("key") or event.get("status") != "open" or event.get("day") != today_key():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Heute ist nichts mehr zu entscheiden.")
    restaurant = (await session.execute(select(LearnRestaurant).where(LearnRestaurant.id == UUID(event["restaurant_id"]), LearnRestaurant.user_id == user.id)
                                        .with_for_update().execution_options(populate_existing=True))).scalar_one_or_none()
    if restaurant is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Restaurant gibt es nicht mehr.")
    option = EVENTS[event["key"]]["options"][request.choice]
    cost = event_cost(restaurant, option["cost"]) if option.get("cost") else 0
    if int(state.get("euro", 0)) < cost:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Dafür fehlen dir noch {cost - int(state.get('euro', 0))} €.")
    outcome = apply_event(event, request.choice, restaurant, random.Random(), now_utc())
    profile.restaurant = {**state, "euro": int(state.get("euro", 0)) - cost, "event": {**event, "status": "done", "choice": request.choice, "outcome": outcome}}
    await session.commit()
    return {**await street_view(session, user), "spent": cost}


@router.post("/{restaurant_id}/inspection/seen")
async def inspection_seen(restaurant_id: UUID, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The person has seen the inspector's letter (the app shows it once, big)."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    if restaurant.inspection:
        restaurant.inspection = {**restaurant.inspection, "seen": True}
    return await detail_view(session, restaurant, user, background)


@router.post("/{restaurant_id}/critic")
async def invite_critic(restaurant_id: UUID, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Invites the critic (Zeitungskritik, 80 Safran): he writes about the best plate of this dish he hasn't reviewed yet;
    the article hangs in the restaurant and moves the guests for a few days – a bad one costs guests."""
    restaurant = await session.get(LearnRestaurant, restaurant_id)
    if restaurant is None or restaurant.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Restaurant nicht gefunden")
    if restaurant.phase != "ready":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Restaurant wird noch gebaut.")
    attempt = await critic_attempt(session, restaurant.stage_id)
    if attempt is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Der Kritiker schreibt über jeden Versuch nur einmal. Koch das Gericht nochmal, dann kommt er wieder.")
    out = await reise.commission_review(attempt.id, session, user)
    return await detail_view(session, await own_restaurant(session, restaurant_id, user), user, background, {"saffron": out["saffron"], "review": out["review"]})


@router.post("/{restaurant_id}/upgrade")
async def upgrade(restaurant_id: UUID, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Starts the rebuild to the next level: it costs euro and takes real hours; the restaurant stays open meanwhile."""
    restaurant = await own_restaurant(session, restaurant_id, user)
    profile = await reise.locked_profile(session, user.id)
    moment = now_utc()
    settle(restaurant, moment)
    if restaurant.upgrade:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hier wird schon umgebaut.")
    if restaurant.level >= len(LEVELS):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Größer geht es nicht.")
    following = LEVELS[restaurant.level]
    state = dict(profile.restaurant or {})
    if int(state.get("euro", 0)) < following["cost"]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Dafür fehlen dir noch {following['cost'] - int(state.get('euro', 0))} €.")
    profile.restaurant = {**state, "euro": int(state.get("euro", 0)) - following["cost"]}
    restaurant.upgrade = {"to": restaurant.level + 1, "ready_at": (moment + timedelta(hours=following["hours"])).isoformat()}
    return await detail_view(session, restaurant, user, background)
