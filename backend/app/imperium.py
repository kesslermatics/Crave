"""Das Imperium (Reise, Phase 11): aus der Straße wird eine Stadt.

- Viertel (app/stadt.py) kauft man mit dem Geld der Straße; jedes hat eigene Plätze und Gäste, die anders rechnen.
- Filialen kopieren ein laufendes Lokal in ein anderes Viertel; ein Probekochen hebt Original und Filialen.
- Geschäftsführer (befördert aus dem Team) leeren die Kassen ihres Viertels gegen einen Anteil, entscheiden Ereignisse
  nach einer Haltung und stellen Leute ein.
- Foodtrucks fahren eine Wochenroute (oder ein Fahrer sucht den besten Stopp); einmal im Monat ein Street-Food-Festival,
  bei dem echt gekocht wird.
- Große Projekte (Markthalle, Zentralküche, Manufaktur, Akademie, Fernsehstudio, Flaggschiff) wirken auf alle Lokale.
- Ruhm aus Wünschen, Festival, Kochshow, Kronen und dem Finale bringt überall Gäste.
- Die Kochshow: jede Woche eine Folge als echte Station, mit Live-Chat; das Kochbuch: die besten Gerichte als Buch.
- Günther Gastro GmbH: Stadtkronen pro Viertel, ein Menü-Duell über drei Gänge als Finale.

Echtes Kochen (Wunsch, Festival, Show, Finale) liegt in einer versteckten Welt pro Person (`icon_motif` „imperium“), ein
Weg pro Art; die Jury ruft `after_judged`. Der Zustand steht in `learn_profiles.empire`, was das Imperium jedem Lokal
gibt in `learn_restaurants.perks` (`sync_perks`).
"""

import logging
import math
import random
from datetime import UTC, date, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import reise, stadt
from app import restaurant as street
from app.auth import get_current_user
from app.config import get_settings
from app.db import get_session
from app.models import LearnAttempt, LearnProfile, LearnRegion, LearnRestaurant, LearnStage, LearnWorld, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/reise/imperium", tags=["reise"])

DISTRICT_KEYS = [district["key"] for district in stadt.DISTRICTS]
# How a manager answers each event: the choice index per policy (sicher, mutig, sparsam).
MANAGER_CHOICE = {
    "bus": {"sicher": 1, "mutig": 0, "sparsam": 1}, "lieferung": {"sicher": 0, "mutig": 1, "sparsam": 1},
    "kontrolle": {"sicher": 0, "mutig": 1, "sparsam": 1}, "influencerin": {"sicher": 1, "mutig": 0, "sparsam": 1},
    "oma": {"sicher": 1, "mutig": 0, "sparsam": 1}, "krank": {"sicher": 0, "mutig": 1, "sparsam": 1},
    "geburtstag": {"sicher": 0, "mutig": 0, "sparsam": 0},
}
KINDS = {"wunsch": "Wünsche der Viertel", "festival": "Street-Food-Festival", "show": "Deine Kochshow", "finale": "Das Menü-Duell"}


def now_utc() -> datetime:
    return datetime.now(UTC)


def empire_of(profile: LearnProfile) -> dict[str, Any]:
    return dict(profile.empire or {})


def unlocked(empire: dict[str, Any]) -> list[str]:
    owned = set((empire.get("districts") or {}).keys())
    return [key for key in DISTRICT_KEYS if key == stadt.ALTSTADT or key in owned]


def project_done(empire: dict[str, Any], key: str) -> bool:
    return bool(((empire.get("projects") or {}).get(key) or {}).get("done"))


def fame_of(empire: dict[str, Any]) -> float:
    return float(empire.get("fame", 0))


def add_fame(empire: dict[str, Any], amount: float) -> dict[str, Any]:
    return {**empire, "fame": round(fame_of(empire) + max(0.0, amount), 1)}


def report(empire: dict[str, Any], moment: datetime, district: str | None, text: str) -> dict[str, Any]:
    entry = {"date": moment.isoformat(), "district": district, "text": text}
    return {**empire, "reports": [entry, *(empire.get("reports") or [])][:30]}


def guenther_beaten(empire: dict[str, Any]) -> bool:
    return bool((empire.get("guenther") or {}).get("beaten"))


# ---------------------------------------------------------------- perks: what the empire gives every restaurant


def perks_for(profile: LearnProfile) -> dict[str, Any]:
    empire = empire_of(profile)
    level, _, _ = stadt.fame_level(fame_of(empire))
    demand = (1 + stadt.FAME_DEMAND * level) * (1 + stadt.FINALE_DEMAND if guenther_beaten(empire) else 1)
    perks: dict[str, Any] = {"demand": round(demand, 3)}
    if project_done(empire, "markthalle"):
        perks["ingredients"] = 0.05
    if project_done(empire, "zentralkueche"):
        perks["kitchen"] = 1.15
    if project_done(empire, "manufaktur"):
        perks["revenue"] = 1.06
    if project_done(empire, "akademie"):
        perks["academy"] = 1
    return perks


def sync_perks(profile: LearnProfile, restaurants: list[LearnRestaurant], moment: datetime) -> None:
    """Every restaurant carries what the empire gives it; the hours before a change are booked with the old perks."""
    perks = perks_for(profile)
    for restaurant in restaurants:
        if (restaurant.perks or {}) != perks:
            street.settle(restaurant, moment)
            restaurant.perks = perks


def finish_projects(empire: dict[str, Any], moment: datetime) -> tuple[dict[str, Any], list[str]]:
    projects = dict(empire.get("projects") or {})
    done = []
    for key, project in projects.items():
        building = project.get("building")
        if building and not project.get("done") and datetime.fromisoformat(building["ready_at"]) <= moment:
            projects[key] = {**project, "done": building["ready_at"], "building": None}
            done.append(key)
    return {**empire, "projects": projects}, done


# ---------------------------------------------------------------- districts and lots


def lots_of(district: str, empire: dict[str, Any], altstadt_slots: int) -> int:
    if district == stadt.ALTSTADT:
        return altstadt_slots
    return int(stadt.DISTRICT_BY_KEY[district]["lots"] or 0)


def check_lot(profile: LearnProfile, restaurants: list[LearnRestaurant], district: str, flagship: bool) -> None:
    """Refuses an opening (or branch) in a district without a free lot."""
    empire = empire_of(profile)
    if district not in unlocked(empire):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Dieses Viertel gehört dir noch nicht.")
    here = [restaurant for restaurant in restaurants if (restaurant.district or stadt.ALTSTADT) == district]
    if flagship:
        if district != "villen" or not project_done(empire, "flaggschiff"):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Flaggschiff braucht das fertige Projekt im Villenviertel.")
        if any(restaurant.flagship for restaurant in restaurants):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ein Flaggschiff hast du schon.")
        return
    if sum(1 for restaurant in here if not restaurant.flagship) >= lots_of(district, empire, street.slots_for(profile)):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="In diesem Viertel ist gerade kein Platz frei.")


def manager_keys(profile: LearnProfile) -> set[str]:
    return {str((info.get("manager") or {}).get("key")) for info in (empire_of(profile).get("districts") or {}).values() if info.get("manager")}


def district_info(empire: dict[str, Any], key: str) -> dict[str, Any]:
    return dict((empire.get("districts") or {}).get(key) or {})


def set_district(empire: dict[str, Any], key: str, info: dict[str, Any]) -> dict[str, Any]:
    return {**empire, "districts": {**dict(empire.get("districts") or {}), key: info}}


# ---------------------------------------------------------------- managers


def run_managers(profile: LearnProfile, restaurants: list[LearnRestaurant], moment: datetime) -> None:
    """Each district's manager empties its registers (minus a share), answers the day's event there and fills empty roles."""
    empire = empire_of(profile)
    day = street.today_key(moment)
    for key in unlocked(empire):
        info = district_info(empire, key)
        manager = info.get("manager")
        if not manager:
            continue
        person = street.person_of(str(manager.get("key"))) or {}
        rate = 0.05 if person.get("trait") == "sparsam" else stadt.MANAGER_FEE
        collected = fees = 0
        for restaurant in restaurants:
            if (restaurant.district or stadt.ALTSTADT) != key or restaurant.phase != "ready":
                continue
            street.settle(restaurant, moment)
            amount = math.floor(restaurant.cash)
            if amount < 10:
                continue
            restaurant.cash -= amount
            fee = round(amount * rate)
            street.book_cash(profile, amount - fee)
            collected, fees = collected + amount - fee, fees + fee
        if collected:
            today = info.get("today") if (info.get("today") or {}).get("day") == day else {"day": day, "euro": 0, "fees": 0}
            info["today"] = {"day": day, "euro": int(today["euro"]) + collected, "fees": int(today["fees"]) + fees}
            info["collected"] = int(info.get("collected", 0)) + collected
            empire = set_district(empire, key, info)
    # The day's event, if it happens in a district with a manager.
    state = dict(profile.restaurant or {})
    event = dict(state.get("event") or {})
    if event.get("key") and event.get("status") == "open" and event.get("day") == day:
        target = next((restaurant for restaurant in restaurants if str(restaurant.id) == event.get("restaurant_id")), None)
        manager = district_info(empire, (target.district or stadt.ALTSTADT) if target else "").get("manager") if target else None
        if target is not None and manager:
            options = street.EVENTS[event["key"]]["options"]
            choice = MANAGER_CHOICE.get(event["key"], {}).get(str(manager.get("policy", "sicher")), 1)
            cost = street.event_cost(target, options[choice]["cost"]) if options[choice].get("cost") else 0
            if cost > int(state.get("euro", 0)):
                choice = next((index for index, option in enumerate(options) if not option.get("cost")), choice)
                cost = 0
            outcome = street.apply_event(event, choice, target, random.Random(f"{profile.user_id}-{day}-manager"), moment)
            state = {**state, "euro": int(state.get("euro", 0)) - cost,
                     "event": {**event, "status": "done", "choice": choice, "outcome": outcome, "by": manager.get("name")}}
            profile.restaurant = state
            empire = report(empire, moment, target.district, f"{manager.get('name')} hat entschieden: „{options[choice]['label']}“ – {outcome}")
    # Empty roles: the manager hires today's applicant for them.
    state = dict(profile.restaurant or {})
    hired = {str(entry.get("key")) for restaurant in restaurants for entry in restaurant.staff or []} | manager_keys(profile)
    for key in unlocked(empire):
        manager = district_info(empire, key).get("manager")
        if not manager:
            continue
        for restaurant in restaurants:
            if (restaurant.district or stadt.ALTSTADT) != key or restaurant.phase != "ready":
                continue
            roles = {(street.person_of(str(entry.get("key"))) or {}).get("role") for entry in restaurant.staff or []}
            for applicant in street.applicants(state, str(restaurant.id), hired):
                person = street.person_of(applicant)
                if person is None or person["role"] in roles:
                    continue
                fee = 0 if person["role"] == "koch" and restaurant.hires == 0 else street.hire_fee(person)
                if int(state.get("euro", 0)) < fee:
                    continue
                street.settle(restaurant, moment)
                restaurant.staff = [*(restaurant.staff or []), {"key": applicant, "hired_at": moment.isoformat(), **({"academy": 1} if (restaurant.perks or {}).get("academy") else {})}]
                restaurant.hires += 1
                roles.add(person["role"])
                hired.add(applicant)
                state = {**state, "euro": int(state.get("euro", 0)) - fee}
                empire = report(empire, moment, key, f"{manager.get('name')} hat {person['name']} für {restaurant.name} eingestellt ({street.ROLES[person['role']]['name']}).")
    profile.restaurant = state
    profile.empire = empire


# ---------------------------------------------------------------- crowns, titles


def crowns_of(profile: LearnProfile, restaurants: list[LearnRestaurant], moment: datetime) -> dict[str, str | None]:
    """Who leads each district: your guests per hour against what Günther's shops there take and sell themselves."""
    shops = street.guenther_state(dict(profile.restaurant or {}))["shops"]
    by_id = {str(restaurant.id): restaurant for restaurant in restaurants}
    mine: dict[str, float] = {}
    his: dict[str, float] = {}
    for restaurant in restaurants:
        if restaurant.phase == "ready":
            district = restaurant.district or stadt.ALTSTADT
            mine[district] = mine.get(district, 0.0) + street.rates(restaurant, moment)["guests"]
    for shop in shops:
        target = by_id.get(str(shop.get("restaurant_id")))
        if target is None:
            continue
        district = target.district or stadt.ALTSTADT
        his[district] = his.get(district, 0.0) + 8 + float(shop.get("steal", street.GUENTHER_STEAL)) * street.rates(target, moment)["demand"]
    result: dict[str, str | None] = {}
    for key in DISTRICT_KEYS:
        you, he = mine.get(key, 0.0), his.get(key, 0.0)
        result[key] = "du" if you > 0 and you >= he else "guenther" if he > 0 else None
    return result


def earned_titles(empire: dict[str, Any], restaurants: list[LearnRestaurant], crowns: dict[str, str | None]) -> list[str]:
    owned = unlocked(empire)
    with_restaurant = {restaurant.district or stadt.ALTSTADT for restaurant in restaurants if restaurant.phase == "ready" and not restaurant.flagship}
    keys = []
    if len(owned) >= 2:
        keys.append("gastronom")
    if len(owned) == len(DISTRICT_KEYS) and all(key in with_restaurant for key in DISTRICT_KEYS):
        keys.append("baron")
    if guenther_beaten(empire):
        keys.append("bezwinger")
    if all(crowns.get(key) == "du" for key in DISTRICT_KEYS):
        keys.append("koenig")
    if any(restaurant.flagship and restaurant.michelin >= 3 for restaurant in restaurants):
        keys.append("legende")
    return keys


def guenther_cap(profile: LearnProfile) -> tuple[int, bool]:
    """How many shops Günther may run (his chain grows with your districts) and whether he has given up."""
    empire = empire_of(profile)
    extra = (len(unlocked(empire)) - 1) * stadt.GUENTHER_EXTRA_SHOPS_PER_DISTRICT
    return min(stadt.GUENTHER_SHOPS_MAX, street.GUENTHER_SHOPS + extra), guenther_beaten(empire)


def run_city(profile: LearnProfile, restaurants: list[LearnRestaurant], moment: datetime) -> dict[str, Any]:
    """Called with every street view: projects finish, perks follow, managers work, crowns and titles are counted."""
    empire, finished = finish_projects(empire_of(profile), moment)
    for key in finished:
        empire = report(empire, moment, None, f"{stadt.PROJECT_BY_KEY[key]['name']} ist fertig gebaut.")
    profile.empire = empire
    sync_perks(profile, restaurants, moment)
    run_managers(profile, restaurants, moment)
    empire = empire_of(profile)
    crowns = crowns_of(profile, restaurants, moment)
    rewarded = set(empire.get("crown_fame") or [])
    for key, holder in crowns.items():
        if holder == "du" and key not in rewarded:
            rewarded.add(key)
            empire = add_fame(empire, stadt.CROWN_FAME)
            empire = report(empire, moment, key, f"Die Krone von {stadt.DISTRICT_BY_KEY[key]['name']} gehört dir.")
    titles = dict(empire.get("titles") or {})
    new_titles = [key for key in earned_titles(empire, restaurants, crowns) if key not in titles]
    for key in new_titles:
        titles[key] = moment.isoformat()
    empire = {**empire, "crowns": crowns, "crown_fame": sorted(rewarded), "titles": titles}
    profile.empire = empire
    sync_perks(profile, restaurants, moment)
    slots = street.slots_for(profile)
    owned = unlocked(empire)
    rank = reise.rank_index(profile.xp, profile.cleared_ranks)
    districts = []
    for district in stadt.DISTRICTS:
        key = district["key"]
        info = district_info(empire, key)
        here = [restaurant for restaurant in restaurants if (restaurant.district or stadt.ALTSTADT) == key]
        districts.append({
            "key": key, "name": district["name"], "short": district["short"], "color": district["color"], "unlocked": key in owned,
            "lots": lots_of(key, empire, slots), "used": sum(1 for restaurant in here if not restaurant.flagship), "price": district["price"],
            "needs": street.reise_rank_title(district["needs_rank"]) if district.get("needs_rank") and rank < district["needs_rank"] else None,
            "manager": {"key": info["manager"]["key"], "name": info["manager"]["name"]} if info.get("manager") else None,
            "crown": crowns.get(key), "flagship_lot": key == "villen" and project_done(empire, "flaggschiff") and not any(restaurant.flagship for restaurant in restaurants),
        })
    level, level_name, _ = stadt.fame_level(fame_of(empire))
    return {"districts": districts, "summary": {
        "name": empire.get("name") or "", "fame": fame_of(empire), "fame_level": level, "fame_name": level_name, "districts": len(owned),
        "new_titles": [{"key": key, "name": next(title["name"] for title in stadt.TITLES if title["key"] == key)} for key in new_titles],
        "finished": [stadt.PROJECT_BY_KEY[key]["name"] for key in finished],
    }}


# ---------------------------------------------------------------- the hidden world for the empire's real cooking


async def empire_world(session: AsyncSession, user_id: str) -> LearnWorld:
    world = (await session.scalars(select(LearnWorld).where(LearnWorld.user_id == user_id, LearnWorld.icon_motif == reise.EMPIRE_MARK))).first()
    if world is None:
        world = LearnWorld(user_id=user_id, name="Imperium", emoji="🏙️", meal="Gerichte aller Art für dein Imperium", recipe_type="meal",
                           tagline="Wünsche, Festivals, die Kochshow und das große Duell.", brief="Das Imperium: echtes Kochen für die Stadt.",
                           rules=[], limits={}, preferences=[], accent="#f0b429", icon_motif=reise.EMPIRE_MARK, icon_pending=False, planning=False, archived=True)
        session.add(world)
        await session.flush()
    return world


async def kind_region(session: AsyncSession, world: LearnWorld, profile: LearnProfile, kind: str) -> LearnRegion:
    branch = f"imp:{kind}"
    region = (await session.scalars(select(LearnRegion).where(LearnRegion.world_id == world.id, LearnRegion.branch == branch))).first()
    if region is None:
        level = max(3, min(8, reise.rank_index(profile.xp, profile.cleared_ranks)))
        region = LearnRegion(world_id=world.id, number=level, branch=branch, name=KINDS[kind], emoji={"wunsch": "📮", "festival": "🎪", "show": "🎬", "finale": "⚔️"}[kind],
                             theme=KINDS[kind], tone="#f0b429", decor=[], landmark_phase="skip")
        session.add(region)
        await session.flush()
    return region


async def new_station(session: AsyncSession, profile: LearnProfile, kind: str, title: str, teaser: str, emoji: str, skills: list[str], focus: str,
                      special: dict[str, Any]) -> LearnStage:
    world = await empire_world(session, profile.user_id)
    region = await kind_region(session, world, profile, kind)
    number = (await session.scalar(select(func.max(LearnStage.number)).where(LearnStage.world_id == world.id)) or 0) + 1
    stage = LearnStage(world_id=world.id, region_id=region.id, number=number, kind="station", title=title[:200], teaser=teaser[:60], emoji=emoji,
                       skills=reise.known_skills(skills), focus=focus[:1_000], state="current", phase="planned",
                       special={"kind": "imperium", "type": kind, "emoji": emoji, **special})
    session.add(stage)
    await session.flush()
    return stage


# ---------------------------------------------------------------- wishes, festival, show


def week_key(moment: datetime) -> str:
    year, week, _ = moment.astimezone(street.BERLIN).isocalendar()
    return f"{year}-W{week:02d}"


def month_key(moment: datetime) -> str:
    return moment.astimezone(street.BERLIN).strftime("%Y-%m")


def wish_of(profile: LearnProfile, key: str, moment: datetime) -> dict[str, Any]:
    """This week's wish of a district: a fixed text per week; once taken it keeps its station."""
    info = district_info(empire_of(profile), key)
    wish = dict(info.get("wish") or {})
    week = week_key(moment)
    if wish.get("week") != week and not (wish.get("stage_id") and not wish.get("done")):
        options = stadt.WISHES.get(key, stadt.WISHES[stadt.ALTSTADT])
        wish = {"week": week, "text": random.Random(f"{profile.user_id}-{key}-{week}").choice(options), "stage_id": None, "done": None}
    return wish


async def recent_form(session: AsyncSession, user_id: str) -> int:
    scores = (await session.scalars(select(LearnAttempt.score).where(LearnAttempt.user_id == user_id, LearnAttempt.phase == "judged", LearnAttempt.score.is_not(None))
                                    .order_by(LearnAttempt.created_at.desc()).limit(8))).all()
    return round(sum(scores) / len(scores)) if scores else 75


class ShowMessage(BaseModel):
    step: int = 0
    user: str = Field(min_length=1, max_length=40)
    text: str = Field(min_length=1, max_length=200)
    kind: str = "msg"


class ShowReactions(BaseModel):
    top: list[str] = Field(default_factory=list, max_length=5)
    mid: list[str] = Field(default_factory=list, max_length=5)
    low: list[str] = Field(default_factory=list, max_length=5)


class ShowChatOut(BaseModel):
    messages: list[ShowMessage] = Field(min_length=8, max_length=60)
    reactions: ShowReactions


def chat_prompt(stage: LearnStage, empire: dict[str, Any]) -> str:
    recipe = stage.recipe or {}
    steps = [{"index": index, "text": text} for index, text in enumerate(recipe.get("instructions", []))]
    show = empire.get("show") or {}
    return f"""Du schreibst den Live-Chat einer Kochshow im Stil eines Twitch-Streams in der „Reise“, einem Lernspiel fürs Kochen in der deutschen App Crave. Die Person kocht gerade live; ihre Show hat {int(show.get("followers", 0))} Follower.
Das Gericht der Folge: {reise.data({"titel": recipe.get("title", stage.title), "beschreibung": recipe.get("description", "")})}
Die Schritte (Daten): {reise.data(steps)}

Schreib den Chat:
- messages: 25–40 Nachrichten, je mit step (der Index des Schritts, zu dem sie passt, aufsteigend), user (ein ausgedachter Twitch-Name, gern mit Zahlen oder Unterstrichen, gemischt, manche kommen öfter vor), text (höchstens 120 Zeichen, locker, Emotes wie „Kreygasm“, „PogChamp“, „LUL“, „monkaS“ oder Emojis, Fragen an die Person, Tipps, Insider, ab und zu ein Troll, der freundlich abgewiesen wird) und kind („msg“, „sub“ für eine Abo-Nachricht oder „donation“ für eine kleine Spende mit Betrag im Text).
- Die Nachrichten reagieren auf das, was im jeweiligen Schritt passiert (Zwiebeln: „wer schneidet hier Zwiebeln 😭“, scharfe Pfanne: „das zischen 🔥“).
- reactions: je 3 Sätze aus dem Chat, nachdem das fertige Gericht in die Kamera gehalten wurde: top (es sieht großartig aus), mid (ordentlich), low (ging daneben, aber liebevoll).
Alles auf Deutsch, nie beleidigend, keine echten Personen, keine Links. Keine Markdown-Formatierung.
{reise.json_format_instruction(ShowChatOut)}"""


async def after_judged(session: AsyncSession, profile: LearnProfile, stage: LearnStage, attempt: LearnAttempt, score: int) -> dict[str, Any] | None:
    """Called by the jury (profile locked) for a station of the empire: the wish, the festival, the show, the finale."""
    special = dict(stage.special or {})
    if special.get("kind") != "imperium":
        return None
    kind = special.get("type")
    moment = now_utc()
    empire = empire_of(profile)
    restaurants = await street.user_restaurants(session, profile.user_id, lock=True)
    result: dict[str, Any] = {"type": kind, "label": special.get("label")}
    if kind == "wunsch":
        key = str(special.get("district"))
        info = district_info(empire, key)
        wish = dict(info.get("wish") or {})
        passed = score >= stadt.WISH_PASS
        result.update(district=key, district_name=stadt.DISTRICT_BY_KEY[key]["name"], text=special.get("wish"), passed=passed, pass_score=stadt.WISH_PASS)
        if passed and not special.get("rewarded"):
            special["rewarded"] = True
            for restaurant in restaurants:
                if (restaurant.district or stadt.ALTSTADT) == key and restaurant.phase == "ready":
                    street.add_effect(restaurant, moment, f"wunsch-{key}", "demand", stadt.WISH_BOOST, stadt.WISH_DAYS * 24, "Das Viertel spricht über dich")
            empire = add_fame(empire, stadt.WISH_FAME)
            if wish.get("stage_id") == str(stage.id):
                info["wish"] = {**wish, "done": moment.isoformat()}
                empire = set_district(empire, key, info)
            empire = report(empire, moment, key, f"Wunsch erfüllt: {special.get('wish')}. Eine Woche lang mehr Gäste im Viertel.")
            result.update(rewarded=True, fame=stadt.WISH_FAME, days=stadt.WISH_DAYS)
    elif kind == "festival":
        festival = dict(empire.get("festival") or {})
        if festival.get("stage_id") == str(stage.id):
            best = max(score, int(festival.get("best") or 0))
            rivals = festival.get("rivals") or []
            place = 1 + sum(1 for rival in rivals if int(rival["score"]) > best)
            euro_prize, fame_prize, trophy = stadt.FESTIVAL_PRIZES[min(place, len(stadt.FESTIVAL_PRIZES)) - 1]
            paid, famed = int(festival.get("paid", 0)), int(festival.get("famed", 0))
            gain_euro, gain_fame = max(0, euro_prize - paid), max(0, fame_prize - famed)
            if gain_euro:
                street.book_cash(profile, gain_euro)
            empire = add_fame(empire, gain_fame)
            festival.update(best=best, place=min(place, int(festival.get("place") or place)), paid=max(paid, euro_prize), famed=max(famed, fame_prize))
            trophies = dict(empire.get("trophies") or {})
            if trophy and (festival["month"] not in trophies or ["bronze", "silber", "gold"].index(trophy) > ["bronze", "silber", "gold"].index(trophies[festival["month"]]["trophy"])):
                trophies[festival["month"]] = {"trophy": trophy, "theme": festival.get("theme"), "score": best}
            empire = {**empire, "festival": festival, "trophies": trophies}
            result.update(theme=festival.get("theme"), score=score, best=best, place=place, rivals=rivals, euro=gain_euro, fame=gain_fame, trophy=trophy)
    elif kind == "show":
        show = dict(empire.get("show") or {})
        if not special.get("aired"):
            special["aired"] = True
            rng = random.Random(str(attempt.id))
            followers = int(show.get("followers", 0))
            viewers = round((300 + followers * 0.35 + fame_of(empire) * 1.5) * (score / 80) ** 2 * rng.uniform(0.9, 1.15))
            gained = round(viewers * (0.08 + max(0, score - 70) / 400))
            donations = round(viewers * 0.6)
            street.book_cash(profile, donations)
            fame = round(viewers * stadt.SHOW_FAME, 1)
            empire = add_fame(empire, fame)
            for restaurant in restaurants:
                if restaurant.phase == "ready":
                    street.add_effect(restaurant, moment, "kochshow", "demand", stadt.SHOW_BOOST, stadt.SHOW_BOOST_HOURS, "Nach deiner Kochshow")
            bucket = "top" if score >= 85 else "mid" if score >= 65 else "low"
            reactions = ((special.get("chat") or {}).get("reactions") or {}).get(bucket) or {
                "top": ["Kreygasm", "Das will ich JETZT essen", "Bester Stream der Woche 🔥"], "mid": ["Sieht gut aus!", "Solide 👍", "Rezept bitte!"],
                "low": ["Passiert den Besten 😅", "Nächstes Mal klappt's", "Wir lieben dich trotzdem ❤️"]}[bucket]
            show = {**show, "followers": followers + gained, "peak": max(int(show.get("peak", 0)), viewers)}
            empire = {**empire, "show": show}
            special["result"] = {"viewers": viewers, "followers": gained, "donations": donations, "fame": fame, "reactions": reactions}
        result.update(episode=special.get("episode"), **(special.get("result") or {}), total_followers=int(show.get("followers", 0)))
    elif kind == "finale":
        guenther = dict(empire.get("guenther") or {})
        finale = dict(guenther.get("finale") or {})
        course = str(special.get("course"))
        scores = {**dict(finale.get("scores") or {}), course: max(score, int((finale.get("scores") or {}).get(course) or 0))}
        finale["scores"] = scores
        targets = finale.get("targets") or {}
        complete = all(key in scores for key, _ in stadt.FINALE_COURSES)
        mine, his = sum(scores.values()), sum(int(value) for value in targets.values())
        won = complete and mine > his
        result.update(course=course, course_name=dict(stadt.FINALE_COURSES).get(course), score=score, target=targets.get(course), scores=scores, targets=targets,
                      complete=complete, won=won, total=mine, his_total=his)
        if won and not guenther.get("beaten"):
            guenther["beaten"] = moment.isoformat()
            state = dict(profile.restaurant or {})
            closed = len(street.guenther_state(state)["shops"])
            profile.restaurant = {**state, "guenther": {**street.guenther_state(state), "shops": []}}
            for restaurant in restaurants:
                restaurant.effects = [effect for effect in restaurant.effects or [] if effect.get("key") != "guenther"]
            empire = add_fame(empire, stadt.FINALE_FAME)
            empire = report(empire, moment, "villen", "Günther gibt auf: Er verkauft dir seine Kette. Seine Gäste kommen jetzt zu dir.")
            result.update(beaten=True, closed=closed, fame=stadt.FINALE_FAME)
        guenther["finale"] = finale
        empire = {**empire, "guenther": guenther}
    stage.special = special
    profile.empire = empire
    sync_perks(profile, restaurants, moment)
    return result


# ---------------------------------------------------------------- trucks


def stop_open(stop: dict[str, Any], day: date) -> bool:
    return day.weekday() in stop["days"] and (not stop.get("months") or day.month in stop["months"])


def truck_income(truck: dict[str, Any], stop_key: str, day: date, fame_level: int) -> float:
    """What a day at a stop brings: the crowd, how the dishes fit, how good they are."""
    stop = stadt.STOP_BY_KEY.get(stop_key)
    dishes = truck.get("dishes") or []
    if stop is None or not dishes or not stop_open(stop, day):
        return 0.0
    level = stadt.TRUCK_LEVELS[int(truck.get("level", 1)) - 1]
    fit = sum(1 for dish in dishes if dish.get("course") in stop["likes"] or (stop.get("veggie") and dish.get("veggie"))
              or any(word in str(dish.get("title", "")).lower() for word in stop.get("keywords", []))) / len(dishes)
    quality = min(1.3, max(0.5, (sum(int(dish.get("best", 0)) for dish in dishes) / len(dishes) / 80) ** 2))
    plate = stadt.TRUCK_PLATE * (1.25 if stop.get("rich") else 1)
    guests = level["guests"] * stop["crowd"] * (0.7 + 0.6 * fit) * quality * (1 + stadt.FAME_DEMAND * fame_level)
    return guests * plate * (1 - stadt.TRUCK_COSTS)


def best_stop(truck: dict[str, Any], day: date, fame_level: int) -> str | None:
    options = [(truck_income(truck, stop["key"], day, fame_level), stop["key"]) for stop in stadt.TRUCK_STOPS]
    value, key = max(options)
    return key if value > 0 else None


def settle_truck(profile: LearnProfile, truck: dict[str, Any], today: date) -> dict[str, Any]:
    """Books every finished day since the last: the planned stop (or the driver's choice); a driver brings the money in."""
    level, _, _ = stadt.fame_level(fame_of(empire_of(profile)))
    last = date.fromisoformat(truck.get("settled") or (today - timedelta(days=1)).isoformat())
    day = last + timedelta(days=1)
    log = list(truck.get("log") or [])
    cash = float(truck.get("cash", 0))
    count = 0
    while day < today and count < 14:
        stop = best_stop(truck, day, level) if truck.get("driver") else (truck.get("route") or [None] * 7)[day.weekday()]
        euro = truck_income(truck, stop, day, level) if stop else 0.0
        if truck.get("driver"):
            euro = max(0.0, euro - stadt.DRIVER_WAGE)
            if euro:
                street.book_cash(profile, math.floor(euro))
        else:
            cash = min(cash + euro, 7 * stadt.TRUCK_LEVELS[int(truck.get("level", 1)) - 1]["guests"] * stadt.TRUCK_PLATE)
        log = [{"day": day.isoformat(), "stop": stop, "euro": round(euro)}, *log][:7]
        day += timedelta(days=1)
        count += 1
    return {**truck, "cash": round(cash, 2), "log": log, "settled": (today - timedelta(days=1)).isoformat()}


def settle_trucks(profile: LearnProfile, moment: datetime) -> None:
    empire = empire_of(profile)
    today = moment.astimezone(street.BERLIN).date()
    trucks = [settle_truck(profile, truck, today) for truck in empire.get("trucks") or []]
    profile.empire = {**empire_of(profile), "trucks": trucks}


# ---------------------------------------------------------------- the view


async def staff_for_managers(restaurants: list[LearnRestaurant], moment: datetime) -> list[dict[str, Any]]:
    people = []
    for restaurant in restaurants:
        for person, level, _ in street.crew(restaurant, moment):
            people.append({"key": person["key"], "name": person["name"], "role": street.ROLES[person["role"]]["name"], "trait": street.TRAITS[person["trait"]]["label"],
                           "level": level, "restaurant": restaurant.name, "aushilfe": bool(person.get("aushilfe"))})
    return people


async def empire_view(session: AsyncSession, user: User) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    moment = now_utc()
    restaurants = await street.user_restaurants(session, user.id, lock=True)
    for restaurant in restaurants:
        street.settle(restaurant, moment)
    settle_trucks(profile, moment)
    city = run_city(profile, restaurants, moment)
    empire = empire_of(profile)
    owned = unlocked(empire)
    # This week's wishes are fixed per week.
    for key in owned:
        info = district_info(empire, key)
        wish = wish_of(profile, key, moment)
        if info.get("wish") != wish:
            empire = set_district(empire, key, {**info, "wish": wish})
    profile.empire = empire
    rank = reise.rank_index(profile.xp, profile.cleared_ranks)
    state = dict(profile.restaurant or {})
    euro = int(state.get("euro", 0))
    by_district: dict[str, list[LearnRestaurant]] = {}
    for restaurant in restaurants:
        by_district.setdefault(restaurant.district or stadt.ALTSTADT, []).append(restaurant)
    districts = []
    for district, summary in zip(stadt.DISTRICTS, city["districts"]):
        key = district["key"]
        info = district_info(empire, key)
        here = by_district.get(key, [])
        hourly = sum(street.rates(restaurant, moment)["profit"] for restaurant in here if restaurant.phase == "ready")
        districts.append({
            **summary, "guests": district["guests"], "tip": district["tip"],
            "restaurants": [{"id": str(restaurant.id), "name": restaurant.name, "emoji": restaurant.emoji, "level": street.LEVELS[restaurant.level - 1]["name"],
                             "cash": math.floor(restaurant.cash), "branch": restaurant.branch_of is not None, "flagship": restaurant.flagship} for restaurant in here],
            "profit": round(hourly), "since": info.get("since"),
            "manager": ({**info["manager"], "policy_text": stadt.MANAGER_POLICIES.get(info["manager"].get("policy", "sicher"))} if info.get("manager") else None),
            "today": info.get("today") if (info.get("today") or {}).get("day") == street.today_key(moment) else None,
            "wish": info.get("wish") if key in owned else None,
            "can_buy": key not in owned and euro >= district["price"] and not summary.get("needs"),
        })
    shops = street.guenther_state(state)["shops"]
    guenther = dict(empire.get("guenther") or {})
    crowns_held = sum(1 for holder in (empire.get("crowns") or {}).values() if holder == "du")
    finale = guenther.get("finale")
    level, level_name, following = stadt.fame_level(fame_of(empire))
    show = dict(empire.get("show") or {})
    festival = dict(empire.get("festival") or {})
    month = month_key(moment)
    world = (await session.scalars(select(LearnWorld).where(LearnWorld.user_id == user.id, LearnWorld.icon_motif == reise.EMPIRE_MARK))).first()
    projects = dict(empire.get("projects") or {})
    view = {
        "open": street.slots_for(profile) > 0, "name": empire.get("name") or "", "euro": euro, "total": int(state.get("total", 0)), "rank": rank,
        "world_id": str(world.id) if world else None,
        "fame": {"value": fame_of(empire), "level": level, "name": level_name, "next": following, "demand": round(stadt.FAME_DEMAND * level * 100)},
        "titles": [{**title, "earned": (empire.get("titles") or {}).get(title["key"])} for title in stadt.TITLES],
        "new_titles": city["summary"]["new_titles"], "finished": city["summary"]["finished"],
        "districts": districts, "district_open_price": stadt.DISTRICT_OPEN_PRICE, "branch_price": stadt.BRANCH_PRICE,
        "manager_fee": round(stadt.MANAGER_FEE * 100), "policies": stadt.MANAGER_POLICIES,
        "staff": await staff_for_managers(restaurants, moment), "can_promote_guenther": guenther_beaten(empire) and "guenther" not in manager_keys(profile),
        "waiting": sum(math.floor(restaurant.cash) for restaurant in restaurants),
        "trucks": [{**truck, "level_name": stadt.TRUCK_LEVELS[int(truck.get("level", 1)) - 1]["name"], "max_dishes": stadt.TRUCK_LEVELS[int(truck.get("level", 1)) - 1]["dishes"],
                    "next_level": ({**stadt.TRUCK_LEVELS[int(truck.get("level", 1))], "level": int(truck.get("level", 1)) + 1} if int(truck.get("level", 1)) < len(stadt.TRUCK_LEVELS) else None),
                    "today": {"stop": (best_stop(truck, moment.astimezone(street.BERLIN).date(), level) if truck.get("driver") else (truck.get("route") or [None] * 7)[moment.astimezone(street.BERLIN).weekday()])},
                    "cash": math.floor(float(truck.get("cash", 0)))} for truck in empire.get("trucks") or []],
        "truck_price": stadt.TRUCK_PRICE, "truck_max": stadt.TRUCK_MAX, "driver_wage": stadt.DRIVER_WAGE,
        "stops": [{key: value for key, value in stop.items() if key != "keywords"} for stop in stadt.TRUCK_STOPS], "weekdays": stadt.WEEKDAYS,
        "festival": {"month": month, "theme": stadt.FESTIVAL_THEMES[int(month[-2:]) - 1], "entered": festival.get("month") == month,
                     **({key: festival.get(key) for key in ("stage_id", "best", "place", "rivals")} if festival.get("month") == month else {})},
        "trophies": [{"month": key, **value} for key, value in sorted((empire.get("trophies") or {}).items(), reverse=True)],
        "projects": [{"key": project["key"], "name": project["name"], "text": project["text"], "price": project["price"], "hours": project["hours"],
                      "state": "done" if (projects.get(project["key"]) or {}).get("done") else "building" if (projects.get(project["key"]) or {}).get("building") else "open",
                      "ready_at": ((projects.get(project["key"]) or {}).get("building") or {}).get("ready_at"),
                      "locked": "Erst das Villenviertel." if project.get("needs") and project["needs"] not in owned else None} for project in stadt.PROJECTS],
        "show": {"available": project_done(empire, "studio"), "episodes": int(show.get("episodes", 0)), "followers": int(show.get("followers", 0)),
                 "peak": int(show.get("peak", 0)), "this_week": show.get("week") == week_key(moment), "stage_id": show.get("stage_id")},
        "cookbooks": [{key: book.get(key) for key in ("id", "title", "date", "count")} for book in empire.get("cookbooks") or []],
        "cookbook_price": stadt.COOKBOOK_PRICE, "cookbook_recipes": stadt.COOKBOOK_RECIPES,
        "guenther": {"shops": [{"name": shop.get("name"), "against": shop.get("against"), "district": next((restaurant.district for restaurant in restaurants if str(restaurant.id) == shop.get("restaurant_id")), None)} for shop in shops],
                     "crowns": crowns_held, "needed": stadt.FINALE_CROWNS, "beaten": guenther.get("beaten"),
                     "finale_open": not guenther.get("beaten") and crowns_held >= stadt.FINALE_CROWNS and "villen" in owned,
                     "finale": finale},
        "reports": (empire.get("reports") or [])[:12],
    }
    await session.commit()
    return view


# ---------------------------------------------------------------- routes


@router.get("")
async def get_empire(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    return await empire_view(session, user)


class NameRequest(BaseModel):
    name: str = Field(min_length=2, max_length=40)


@router.put("/name")
async def set_name(request: NameRequest, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    profile.empire = {**empire_of(profile), "name": " ".join(request.name.split())}
    return await empire_view(session, user)


@router.post("/districts/{key}")
async def buy_district(key: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Buys a district (land and licence) with the street's money."""
    district = stadt.DISTRICT_BY_KEY.get(key)
    if district is None or key == stadt.ALTSTADT:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dieses Viertel gibt es nicht.")
    profile = await reise.locked_profile(session, user.id)
    if street.slots_for(profile) == 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Imperium beginnt mit deiner Straße.")
    empire = empire_of(profile)
    if key in unlocked(empire):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Viertel gehört dir schon.")
    if district.get("needs_rank") and reise.rank_index(profile.xp, profile.cleared_ranks) < district["needs_rank"]:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Ins {district['name']} kommst du erst ab {street.reise_rank_title(district['needs_rank'])}.")
    street.pay_euro(profile, district["price"])
    moment = now_utc()
    empire = set_district(empire_of(profile), key, {"since": moment.isoformat()})
    profile.empire = report(empire, moment, key, f"{district['name']} gehört jetzt zu deinem Imperium.")
    out = await empire_view(session, user)
    return {**out, "spent": district["price"]}


class ManagerRequest(BaseModel):
    key: str = Field(min_length=1, max_length=40)
    policy: str = Field(default="sicher", pattern="^(sicher|mutig|sparsam)$")


@router.post("/districts/{key}/manager")
async def promote(key: str, request: ManagerRequest, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Promotes someone from the team to run a district (they leave their restaurant); after the finale Günther too."""
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    if key not in unlocked(empire):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Dieses Viertel gehört dir noch nicht.")
    if district_info(empire, key).get("manager"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Viertel hat schon eine Geschäftsführung.")
    moment = now_utc()
    if request.key == "guenther":
        if not guenther_beaten(empire) or "guenther" in manager_keys(profile):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Günther arbeitet (noch) nicht für dich.")
        manager = {"key": "guenther", "name": "Günther", "since": moment.isoformat(), "policy": request.policy}
    else:
        restaurants = await street.user_restaurants(session, user.id, lock=True)
        home = next((restaurant for restaurant in restaurants if any(entry.get("key") == request.key for entry in restaurant.staff or [])), None)
        person = street.person_of(request.key)
        if home is None or person is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diese Person arbeitet nicht bei dir.")
        street.settle(home, moment)
        home.staff = [entry for entry in home.staff or [] if entry.get("key") != request.key]
        manager = {"key": request.key, "name": person["name"], "trait": person["trait"], "since": moment.isoformat(), "policy": request.policy, "from": home.name}
    info = district_info(empire, key)
    empire = set_district(empire, key, {**info, "manager": manager})
    profile.empire = report(empire, moment, key, f"{manager['name']} führt jetzt {stadt.DISTRICT_BY_KEY[key]['name']}.")
    return await empire_view(session, user)


class PolicyRequest(BaseModel):
    policy: str = Field(pattern="^(sicher|mutig|sparsam)$")


@router.put("/districts/{key}/manager")
async def set_policy(key: str, request: PolicyRequest, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    info = district_info(empire, key)
    if not info.get("manager"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hier gibt es keine Geschäftsführung.")
    profile.empire = set_district(empire, key, {**info, "manager": {**info["manager"], "policy": request.policy}})
    return await empire_view(session, user)


@router.delete("/districts/{key}/manager")
async def dismiss(key: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The manager steps down; the person can apply again like anyone else."""
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    info = district_info(empire, key)
    if not info.get("manager"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hier gibt es keine Geschäftsführung.")
    info.pop("manager")
    profile.empire = set_district(empire, key, info)
    return await empire_view(session, user)


@router.post("/districts/{key}/wish")
async def take_wish(key: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """This week's wish of a district becomes a station (open at once)."""
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    if key not in unlocked(empire):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Dieses Viertel gehört dir noch nicht.")
    moment = now_utc()
    wish = wish_of(profile, key, moment)
    if wish.get("stage_id"):
        stage_id = wish["stage_id"]
    else:
        district = stadt.DISTRICT_BY_KEY[key]
        focus = (f"Ein Wunsch der Gäste aus dem Viertel „{district['name']}“ ({district['guests']}): {wish['text']}. "
                 "Koch genau so ein Gericht – ein ganzes Gericht, das diesen Gästen gefällt.")
        stage = await new_station(session, profile, "wunsch", f"Wunsch: {wish['text']}", "Wunsch der Gäste", "📮", ["wuerzen"], focus,
                                  {"district": key, "wish": wish["text"], "label": f"Wunsch aus {district['name']}", "note": focus})
        stage_id = str(stage.id)
        wish = {**wish, "stage_id": stage_id}
        profile.empire = set_district(empire_of(profile), key, {**district_info(empire_of(profile), key), "wish": wish})
    out = await empire_view(session, user)
    return {**out, "station": {"world_id": out["world_id"], "stage_id": stage_id}}


class BranchRequest(BaseModel):
    district: str = Field(min_length=1, max_length=16)


@router.post("/restaurants/{restaurant_id}/branch")
async def open_branch(restaurant_id: UUID, request: BranchRequest, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """A branch of a running restaurant in another district: same dish, name and storefront, a level lower, its own team;
    its standard follows the original (a Probekochen raises them all)."""
    original = await street.own_restaurant(session, restaurant_id, user)
    profile = await reise.locked_profile(session, user.id)
    if original.phase != "ready" or original.branch_of is not None or original.flagship:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Filialen eröffnet nur ein laufendes Original.")
    if request.district == (original.district or stadt.ALTSTADT):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Eine Filiale gehört in ein anderes Viertel.")
    restaurants = await street.user_restaurants(session, user.id, lock=True)
    if any(restaurant.branch_of == original.id and restaurant.district == request.district for restaurant in restaurants):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="In diesem Viertel gibt es schon eine Filiale davon.")
    check_lot(profile, restaurants, request.district, False)
    price = stadt.BRANCH_PRICE + 1_500 * (original.level - 1)
    street.pay_euro(profile, price)
    moment = now_utc()
    street.settle(original, moment)
    used = {restaurant.slot for restaurant in restaurants}
    base = 100 * (1 + DISTRICT_KEYS.index(request.district))
    branch = LearnRestaurant(
        user_id=user.id, stage_id=original.stage_id, world_id=original.world_id, slot=next(slot for slot in range(base, base + 100) if slot not in used),
        phase="ready", name=original.name, style=original.style, slogan=original.slogan, emoji=original.emoji, dish=original.dish, motif=original.motif,
        image_data=original.image_data, image_phase="ready" if original.image_data else "none", level=max(1, original.level - 1), price=original.price,
        best=original.best, standard=original.standard, standard_at=original.standard_at, reputation=round(original.reputation * stadt.BRANCH_REPUTATION, 2),
        computed_at=moment, menu=list(original.menu or []), menu_review={key: value for key, value in (original.menu_review or {}).items() if key != "pending"},
        district=request.district, branch_of=original.id, perks=perks_for(profile),
    )
    session.add(branch)
    profile.empire = report(empire_of(profile), moment, request.district, f"Filiale von {original.name} eröffnet in {stadt.DISTRICT_BY_KEY[request.district]['name']}.")
    await session.flush()
    out = await empire_view(session, user)
    return {**out, "spent": price, "branch": str(branch.id)}


@router.post("/collect")
async def collect_all(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Die Zentrale: every register at once (the managers' share only for what they collect themselves), and the trucks."""
    profile = await reise.locked_profile(session, user.id)
    moment = now_utc()
    restaurants = await street.user_restaurants(session, user.id, lock=True)
    amount = 0
    for restaurant in restaurants:
        street.settle(restaurant, moment)
        cash = math.floor(restaurant.cash)
        restaurant.cash -= cash
        amount += cash
    settle_trucks(profile, moment)
    empire = empire_of(profile)
    trucks = []
    for truck in empire.get("trucks") or []:
        cash = math.floor(float(truck.get("cash", 0)))
        amount += cash
        trucks.append({**truck, "cash": float(truck.get("cash", 0)) - cash})
    profile.empire = {**empire, "trucks": trucks}
    saffron = street.book_cash(profile, amount)
    out = await empire_view(session, user)
    return {**out, "collected": amount, "saffron_reward": saffron, "saffron": profile.saffron}


# Trucks


@router.post("/trucks")
async def buy_truck(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    if street.slots_for(profile) == 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Den Foodtruck gibt es ab dem ersten Restaurant.")
    empire = empire_of(profile)
    trucks = list(empire.get("trucks") or [])
    if len(trucks) >= stadt.TRUCK_MAX:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Mehr Trucks passen nicht auf den Hof.")
    street.pay_euro(profile, stadt.TRUCK_PRICE)
    moment = now_utc()
    today = moment.astimezone(street.BERLIN).date()
    route = ["campus", "campus", "feierabend", "feierabend", "hafenfest", "stadion", "park"]
    trucks.append({"id": str(uuid4())[:8], "name": ["Erster Truck", "Zweiter Truck", "Dritter Truck"][len(trucks)], "level": 1, "dishes": [], "route": route,
                   "driver": False, "cash": 0, "settled": (today - timedelta(days=1)).isoformat(), "log": []})
    profile.empire = report({**empire_of(profile), "trucks": trucks}, moment, None, "Ein Foodtruck steht auf deinem Hof.")
    return {**await empire_view(session, user), "spent": stadt.TRUCK_PRICE}


class TruckRequest(BaseModel):
    name: str | None = Field(default=None, max_length=40)
    dishes: list[UUID] | None = Field(default=None, max_length=4)
    route: list[str | None] | None = Field(default=None, min_length=7, max_length=7)
    driver: bool | None = None


def find_truck(empire: dict[str, Any], truck_id: str) -> tuple[list[dict[str, Any]], int]:
    trucks = list(empire.get("trucks") or [])
    index = next((position for position, truck in enumerate(trucks) if truck.get("id") == truck_id), None)
    if index is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diesen Truck gibt es nicht.")
    return trucks, index


@router.put("/trucks/{truck_id}")
async def edit_truck(truck_id: str, request: TruckRequest, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Name, dishes from the collection, the week's route, the driver (who then picks the stop and brings the money)."""
    cards = {card["stage_id"]: card for card in await street.classified_cards(session, user.id)} if request.dishes is not None else {}
    profile = await reise.locked_profile(session, user.id)
    settle_trucks(profile, now_utc())
    empire = empire_of(profile)
    trucks, index = find_truck(empire, truck_id)
    truck = dict(trucks[index])
    if request.name:
        truck["name"] = " ".join(request.name.split())
    if request.dishes is not None:
        wanted = [str(stage_id) for stage_id in dict.fromkeys(request.dishes)]
        if any(stage_id not in cards for stage_id in wanted):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="In den Truck kommen nur Gerichte, die du schon gekocht hast.")
        if len(wanted) > stadt.TRUCK_LEVELS[int(truck.get("level", 1)) - 1]["dishes"]:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="So viele Gerichte passen nicht in diesen Truck.")
        truck["dishes"] = [{key: cards[stage_id].get(key) for key in ("stage_id", "title", "emoji", "course", "best", "veggie", "cuisine")} for stage_id in wanted]
    if request.route is not None:
        if any(stop is not None and stop not in stadt.STOP_BY_KEY for stop in request.route):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Diesen Stopp gibt es nicht.")
        truck["route"] = request.route
    if request.driver is not None:
        truck["driver"] = request.driver
    trucks[index] = truck
    profile.empire = {**empire, "trucks": trucks}
    return await empire_view(session, user)


@router.post("/trucks/{truck_id}/upgrade")
async def upgrade_truck(truck_id: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    trucks, index = find_truck(empire, truck_id)
    level = int(trucks[index].get("level", 1))
    if level >= len(stadt.TRUCK_LEVELS):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Größer geht es nicht.")
    cost = stadt.TRUCK_LEVELS[level]["cost"]
    street.pay_euro(profile, cost)
    trucks[index] = {**trucks[index], "level": level + 1}
    profile.empire = {**empire_of(profile), "trucks": trucks}
    return {**await empire_view(session, user), "spent": cost}


@router.post("/trucks/{truck_id}/collect")
async def collect_truck(truck_id: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    profile = await reise.locked_profile(session, user.id)
    settle_trucks(profile, now_utc())
    empire = empire_of(profile)
    trucks, index = find_truck(empire, truck_id)
    amount = math.floor(float(trucks[index].get("cash", 0)))
    trucks[index] = {**trucks[index], "cash": float(trucks[index].get("cash", 0)) - amount}
    profile.empire = {**empire, "trucks": trucks}
    saffron = street.book_cash(profile, amount)
    return {**await empire_view(session, user), "collected": amount, "saffron_reward": saffron, "saffron": profile.saffron}


@router.post("/festival")
async def enter_festival(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """This month's Street-Food-Festival: a theme, three rival trucks (Günther's among them), a real dish."""
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    if not empire.get("trucks"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Zum Festival kommst du mit einem Foodtruck.")
    moment = now_utc()
    month = month_key(moment)
    festival = dict(empire.get("festival") or {})
    if festival.get("month") == month:
        stage_id = festival["stage_id"]
    else:
        theme = stadt.FESTIVAL_THEMES[int(month[-2:]) - 1]
        form = await recent_form(session, user.id)
        rng = random.Random(f"{user.id}-{month}")
        rivals = [{**rival, "score": min(95, form + 2) if rival.get("guenther") else rng.randint(max(60, form - 12), min(94, form + 8))} for rival in stadt.FESTIVAL_RIVALS]
        focus = (f"Street-Food-Festival, Thema: „{theme}“. Ein Gericht, das man am Foodtruck verkauft – auf die Hand oder aus der Schale, "
                 "schnell anzurichten, mit einem Twist, der zum Thema passt. Es muss gegen drei andere Trucks bestehen.")
        stage = await new_station(session, profile, "festival", f"Festival: {theme}", "Street-Food", "🎪", ["anrichten", "planung"], focus,
                                  {"month": month, "theme": theme, "label": f"Street-Food-Festival: {theme}", "note": focus})
        stage_id = str(stage.id)
        profile.empire = {**empire_of(profile), "festival": {"month": month, "theme": theme, "stage_id": stage_id, "rivals": rivals, "best": None, "place": None, "paid": 0, "famed": 0}}
    out = await empire_view(session, user)
    return {**out, "station": {"world_id": out["world_id"], "stage_id": stage_id}}


# Projects


@router.post("/projects/{key}")
async def build_project(key: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    project = stadt.PROJECT_BY_KEY.get(key)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dieses Projekt gibt es nicht.")
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    if street.slots_for(profile) == 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Das Imperium beginnt mit deiner Straße.")
    current = (empire.get("projects") or {}).get(key) or {}
    if current.get("done") or current.get("building"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Daran wird schon gebaut.")
    if project.get("needs") and project["needs"] not in unlocked(empire):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Dafür brauchst du erst das Villenviertel.")
    street.pay_euro(profile, project["price"])
    moment = now_utc()
    projects = {**dict(empire.get("projects") or {}), key: {"building": {"ready_at": (moment + timedelta(hours=project["hours"])).isoformat()}}}
    profile.empire = report({**empire_of(profile), "projects": projects}, moment, None, f"Baustart: {project['name']}.")
    return {**await empire_view(session, user), "spent": project["price"]}


# The show


class ShowRequest(BaseModel):
    idea: str = Field(min_length=2, max_length=80)


@router.post("/show")
async def record_episode(request: ShowRequest, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """This week's episode of the show: a dish of your choosing, cooked live with the chat."""
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    if not project_done(empire, "studio"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Die Kochshow braucht erst das Fernsehstudio.")
    moment = now_utc()
    show = dict(empire.get("show") or {})
    if show.get("week") == week_key(moment):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Diese Woche lief deine Show schon. Nächste Woche gibt es eine neue Folge.")
    episode = int(show.get("episodes", 0)) + 1
    idea = " ".join(request.idea.split())
    focus = (f"Folge {episode} deiner Kochshow, live gestreamt mit Chat. Die Idee der Person: {idea}. Koch genau diese Idee als ganzes Gericht, "
             "das vor der Kamera gut aussieht und Schritte hat, bei denen der Chat mitfiebert.")
    stage = await new_station(session, profile, "show", idea, f"Folge {episode}", "🎬", ["anrichten"], focus,
                              {"episode": episode, "label": f"Kochshow · Folge {episode}", "note": focus})
    profile.empire = {**empire_of(profile), "show": {**show, "episodes": episode, "week": week_key(moment), "stage_id": str(stage.id)}}
    out = await empire_view(session, user)
    return {**out, "station": {"world_id": out["world_id"], "stage_id": str(stage.id)}}


@router.get("/show/{stage_id}/chat")
async def show_chat(stage_id: UUID, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The live chat of an episode, written once by the fast model as soon as the recipe stands."""
    stage = await session.get(LearnStage, stage_id)
    world = await session.get(LearnWorld, stage.world_id) if stage else None
    if stage is None or world is None or world.user_id != user.id or (stage.special or {}).get("type") != "show":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diese Folge gibt es nicht.")
    chat = (stage.special or {}).get("chat")
    if not chat:
        if stage.phase != "ready" or not stage.recipe:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Die Folge ist noch nicht fertig vorbereitet.")
        profile = await reise.load_profile(session, user.id)
        prompt = chat_prompt(stage, empire_of(profile))
        await session.commit()
        try:
            out = ShowChatOut.model_validate(await reise.complete_json(prompt, model=get_settings().fast_model, max_tokens=4_000))
            chat = {"messages": [message.model_dump() for message in sorted(out.messages, key=lambda item: item.step)], "reactions": out.reactions.model_dump()}
        except Exception:
            logger.exception("Show chat failed")
            chat = {"messages": [{"step": 0, "user": "kochfan_92", "text": "Los geht's! 🔥", "kind": "msg"}, {"step": 0, "user": "pfanne_pia", "text": "Was gibt's heute?", "kind": "msg"}],
                    "reactions": {"top": [], "mid": [], "low": []}, "fallback": True}
        stage = (await session.execute(select(LearnStage).where(LearnStage.id == stage_id).with_for_update().execution_options(populate_existing=True))).scalar_one()
        stage.special = {**(stage.special or {}), "chat": chat}
        await session.commit()
    followers = int(((await reise.load_profile(session, user.id)).empire or {}).get("show", {}).get("followers", 0))
    return {"messages": chat["messages"], "viewers": 300 + round(followers * 0.35), "followers": followers}


# The cookbook


class CookbookRequest(BaseModel):
    title: str = Field(min_length=2, max_length=60)


@router.post("/cookbooks")
async def print_cookbook(request: CookbookRequest, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """An edition of your cookbook: the best dishes of your whole Reise, as a book to print or save as PDF."""
    profile = await reise.locked_profile(session, user.id)
    rows = (await session.execute(
        select(LearnStage.id, func.max(LearnAttempt.score)).join(LearnWorld, LearnWorld.id == LearnStage.world_id).join(LearnAttempt, LearnAttempt.stage_id == LearnStage.id)
        .where(LearnWorld.user_id == user.id, LearnStage.kind == "station", LearnStage.recipe.is_not(None), LearnAttempt.phase == "judged", LearnAttempt.score.is_not(None))
        .group_by(LearnStage.id).order_by(func.max(LearnAttempt.score).desc()).limit(stadt.COOKBOOK_RECIPES)
    )).all()
    if len(rows) < 3:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Für ein Kochbuch brauchst du mindestens drei gekochte Gerichte.")
    street.pay_euro(profile, stadt.COOKBOOK_PRICE)
    moment = now_utc()
    book = {"id": str(uuid4())[:8], "title": " ".join(request.title.split()), "date": moment.isoformat(), "count": len(rows), "stages": [str(stage_id) for stage_id, _ in rows]}
    profile.empire = report({**empire_of(profile), "cookbooks": [book, *(empire_of(profile).get("cookbooks") or [])]}, moment, None, f"Dein Kochbuch „{book['title']}“ ist gedruckt.")
    return {**await empire_view(session, user), "spent": stadt.COOKBOOK_PRICE, "book": book["id"]}


@router.get("/cookbooks/{book_id}")
async def get_cookbook(book_id: str, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    profile = await reise.load_profile(session, user.id)
    empire = empire_of(profile)
    book = next((item for item in empire.get("cookbooks") or [] if item.get("id") == book_id), None)
    if book is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Dieses Kochbuch gibt es nicht.")
    ids = [UUID(stage_id) for stage_id in book["stages"]]
    stages = {stage.id: stage for stage in (await session.scalars(select(LearnStage).where(LearnStage.id.in_(ids)))).all()}
    worlds = {world.id: world.name for world in (await session.scalars(select(LearnWorld).where(LearnWorld.id.in_({stage.world_id for stage in stages.values()})))).all()}
    best = {}
    for attempt in (await session.scalars(select(LearnAttempt).where(LearnAttempt.stage_id.in_(ids), LearnAttempt.phase == "judged").order_by(LearnAttempt.score.desc()))).all():
        best.setdefault(attempt.stage_id, attempt)
    recipes = []
    for stage_id in ids:
        stage = stages.get(stage_id)
        if stage is None or not stage.recipe:
            continue
        recipe, attempt = stage.recipe, best.get(stage_id)
        recipes.append({
            "title": recipe.get("title", stage.title), "emoji": stage.emoji, "description": (stage.lesson or {}).get("description") or recipe.get("description", ""),
            "servings": recipe.get("servings"), "minutes": recipe.get("total_time_minutes"), "kcal": recipe.get("calories"),
            "protein": round(recipe.get("protein_g") or 0) or None,
            "ingredients": [f"{reise.format_amount(item.get('amount'), item.get('unit', ''))} {item.get('name', '')}".strip() for item in recipe.get("ingredients", [])],
            "steps": recipe.get("instructions", []), "score": attempt.score if attempt else None, "stars": reise.stars_for(attempt.score) if attempt and attempt.score else 0,
            "photo": (attempt.thumbnail_data if attempt else None) or stage.thumbnail_data, "world": worlds.get(stage.world_id, ""),
            "praise": ((attempt.verdict or {}).get("strong") if attempt else None), "date": attempt.created_at.isoformat() if attempt else None,
            "tips": [card.get("text") for card in (stage.lesson or {}).get("cards", []) if card.get("kind") in ("tipp", "erkennen")][:2],
        })
    return {"title": book["title"], "date": book["date"], "group": empire.get("name") or "", "recipes": recipes}


# The finale


@router.post("/finale")
async def start_finale(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Günther's last stand in the Villenviertel: three courses, his scores stand from the start; beat his total."""
    profile = await reise.locked_profile(session, user.id)
    empire = empire_of(profile)
    guenther = dict(empire.get("guenther") or {})
    crowns_held = sum(1 for holder in (empire.get("crowns") or {}).values() if holder == "du")
    if guenther.get("beaten"):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Günther hat schon aufgegeben.")
    if guenther.get("finale"):
        out = await empire_view(session, user)
        return {**out, "station": {"world_id": out["world_id"], "stage_id": next(iter(guenther["finale"]["stages"].values()))}}
    if crowns_held < stadt.FINALE_CROWNS or "villen" not in unlocked(empire):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Das Duell gibt es mit {stadt.FINALE_CROWNS} Kronen und dem Villenviertel.")
    form = await recent_form(session, user.id)
    rng = random.Random(f"{user.id}-finale")
    targets, stages = {}, {}
    for course, name in stadt.FINALE_COURSES:
        targets[course] = min(95, max(86, form + 4 + rng.randint(-2, 2)))
        focus = (f"Das große Menü-Duell gegen Günther im Villenviertel, Gang: {name}. Ein {name} auf Sterneniveau, der zu einem Menü aus Vorspeise, "
                 "Hauptgang und Dessert passt – präzise, mit Tiefe und schön angerichtet.")
        stage = await new_station(session, profile, "finale", f"Menü-Duell: {name}", name, {"vorspeise": "🥗", "hauptgang": "🍽️", "dessert": "🍰"}[course],
                                  ["anrichten", "planung"], focus, {"course": course, "label": f"Menü-Duell gegen Günther · {name}", "note": focus})
        stages[course] = str(stage.id)
    moment = now_utc()
    guenther["finale"] = {"stages": stages, "targets": targets, "scores": {}, "started": moment.isoformat()}
    profile.empire = report({**empire_of(profile), "guenther": guenther}, moment, "villen", "Günther fordert dich zum großen Menü-Duell.")
    out = await empire_view(session, user)
    return {**out, "station": {"world_id": out["world_id"], "stage_id": stages["vorspeise"]}}


@router.get("/cards")
async def truck_cards(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """The collection for the trucks (every cooked dish, sorted into courses)."""
    cards = await street.classified_cards(session, user.id)
    await session.commit()
    return {"cards": cards}
