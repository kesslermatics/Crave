"""Die Kochschule der Straße (Reise, Meisterkurse): Meister aus aller Welt, aus dem Handwerk, dem Alltag und der
Profiküche geben Kurse, die man mit dem Geld der Straße kauft.

Ein Kurs sind zwei Lektionen und ein Meisterstück. Die KI plant sie beim Kauf passend zur Person (Rang, Küchenprofil);
sie liegen als ein eigener Weg (branch "kurs:<key>") in der versteckten Kochschul-Welt der Person, wie die Testküche:
nicht in der Weltenliste, keine Besuche, kein Günther, XP ja, Safran für Sterne nein. Der Meister spricht in den
Lernkarten und im Chat, und das Meisterstück bewertet er selbst. Ab MASTER_PASS gibt es den Meisterbrief, die Goldkarte
für die Speisekarte und einen Bonus auf die Fähigkeiten des Kurses; wer alle Kurse eines Meisters schafft, bekommt
sein Ausrüstungsteil. Die Meister selbst stehen in app/meister.py.
"""

import logging
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import reise, stadt
from app import restaurant as street
from app.auth import get_current_user
from app.db import get_session, get_session_factory
from app.meister import FLOORS, MASTERS
from app.models import LearnAttempt, LearnProfile, LearnRegion, LearnStage, LearnWorld, User

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/reise/kochschule", tags=["reise"])

MASTERS_BY_KEY: dict[str, dict[str, Any]] = {master["key"]: master for master in MASTERS}
COURSES: dict[str, dict[str, Any]] = {course["key"]: {**course, "master": master["key"]} for master in MASTERS for course in master["courses"]}
LESSONS = 2
MASTER_PASS = 70        # the Meisterstück passes from two stars on – judged by the master himself
SKILL_BONUS = 150       # skill XP for every skill of the course, once, with the Meisterbrief
FORMATS = {"dessert": "Desserts", "getraenk": "Getränke"}


def course_of(stage: LearnStage) -> tuple[dict[str, Any], dict[str, Any]] | None:
    """The course and master of a Kochschule station (from its special), or None."""
    special = stage.special or {}
    course = COURSES.get(str(special.get("key"))) if special.get("kind") == "kurs" else None
    return (course, MASTERS_BY_KEY[course["master"]]) if course else None


def course_level(profile: LearnProfile, master: dict[str, Any]) -> int:
    """The course's level as a region number (level text and XP follow it): the person's rank, 3 to 8; the
    Profiküche at least 7."""
    rank = reise.rank_index(profile.xp, profile.cleared_ranks)
    level = max(3, min(8, rank))
    return max(level, 7) if master["floor"] == "profi" else level


def price_of(profile: LearnProfile, course: dict[str, Any]) -> int:
    """The Akademie of the empire (phase 11) makes every course cheaper."""
    built = bool((((profile.empire or {}).get("projects") or {}).get("akademie") or {}).get("done"))
    return round(course["price"] * (stadt.SCHOOL_DISCOUNT if built else 1))


def school_open(profile: LearnProfile) -> bool:
    return street.slots_for(profile) > 0


async def school_world(session: AsyncSession, user_id: str, create: bool = True) -> LearnWorld | None:
    """The person's Kochschule: a hidden world, one path (branch) per course, made with the first course."""
    world = (await session.scalars(select(LearnWorld).where(LearnWorld.user_id == user_id, LearnWorld.icon_motif == reise.SCHOOL_MARK))).first()
    if world is None and create:
        world = LearnWorld(user_id=user_id, name="Kochschule", emoji="🎓", meal="Gerichte, Desserts und Getränke aus den Meisterkursen",
                           recipe_type="meal", tagline="Meisterkurse in deiner Straße.",
                           brief="Die Kochschule der Straße: Meisterkurse bei Meistern aus aller Welt, außerhalb der Weltkarten.",
                           rules=[], limits={}, preferences=[], accent="#d4a72c", icon_motif=reise.SCHOOL_MARK, icon_pending=False, planning=False, archived=True)
        session.add(world)
        await session.flush()
    return world


# ---------------------------------------------------------------- planning a course


class PlannedDish(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    teaser: str = Field(default="", max_length=60)
    emoji: str = Field(default="🍽️", max_length=16)
    skills: list[str] = Field(default_factory=list, max_length=3)
    focus: str = Field(min_length=1, max_length=500)


class CoursePlanOut(BaseModel):
    lessons: list[PlannedDish] = Field(min_length=LESSONS, max_length=LESSONS + 1)
    masterpiece: PlannedDish
    quote: str = Field(default="", max_length=240)


def format_note(course: dict[str, Any]) -> str:
    if course.get("format") == "dessert":
        return "Der Kurs dreht sich um Desserts und Süßes: Lektionen und Meisterstück sind Desserts, keine Mahlzeiten."
    if course.get("format") == "getraenk":
        return ("Der Kurs dreht sich um Getränke: Lektionen und Meisterstück sind Getränke (mit Alkohol nur, wenn nichts im Küchenprofil dagegen spricht; "
                "im Zweifel alkoholfrei), keine Mahlzeiten.")
    return "Lektionen und Meisterstück sind ganze Gerichte; ist das Meisterstück ein Dessert, dürfen die Lektionen auch Desserts sein."


def plan_prompt(profile: LearnProfile, master: dict[str, Any], course: dict[str, Any], level: int) -> str:
    masterpiece = (f"Das Meisterstück ist genau dieses Gericht: {reise.data(course['title'])}, so authentisch wie möglich. Zutaten, die man in Deutschland "
                   "schwer bekommt, ersetzt du nur, wenn es nicht anders geht, durch den besten gängigen Ersatz."
                   if course.get("dish") else
                   "Das Meisterstück wählst du: ein Gericht, das alles verbindet, was der Kurs lehrt, und das man stolz vorzeigt.")
    skills = {key: reise.skill_level(dict((profile.skills or {}).get(key) or {})) for key in reise.SKILLS}
    return f"""Du bist {master['voice']}
In der „Reise“, dem Kochlernspiel der deutschen App Crave, gibst du einen Meisterkurs in der Kochschule: {reise.data({"kurs": course["title"], "worum_es_geht": course["pitch"]})}.
Plane den Kurs für diese Person: genau {LESSONS} Lektionen und das Meisterstück.
- Jede Lektion ist ein eigenes, vollständiges Rezept (nie nur eine Sauce, ein Teig oder eine Beilage), das genau eine Technik des Kurses gründlich übt; die zweite baut auf der ersten auf. Keine Lektion ist das Meisterstück selbst oder ihm sehr ähnlich.
- {masterpiece}
- {format_note(course)}
Niveau: {reise.level_text(level)}
Fähigkeiten der Person (Stufe 0–10, Daten): {reise.data(skills)}
{reise.kitchen_rules(profile)}

Antworte mit:
- lessons: genau {LESSONS} Einträge, masterpiece: ein Eintrag, je mit title (der Name des Gerichts, höchstens 45 Zeichen), teaser (der Lernfokus in 1–3 Wörtern), emoji (das Gericht), skills (1–2 Schlüssel aus {reise.data(list(reise.SKILLS))}) und focus (1–2 Sätze: was die Person an diesem Gericht lernt).
- quote: dein Satz an die Person vor dem Meisterstück, in deiner Stimme, höchstens 140 Zeichen.
Alles auf Deutsch, keine Markdown-Formatierung.
{reise.json_format_instruction(CoursePlanOut)}"""


def set_course(profile: LearnProfile, key: str, **changes: Any) -> None:
    state = dict(profile.school or {})
    courses = dict(state.get("courses") or {})
    courses[key] = {**dict(courses.get(key) or {}), **changes}
    profile.school = {**state, "courses": courses}


async def plan_course(user_id: str, key: str) -> None:
    """Plans the two lessons and the Meisterstück of a course that was just bought (or failed before)."""
    course = COURSES[key]
    master = MASTERS_BY_KEY[course["master"]]
    factory = get_session_factory()
    async with factory() as session:
        profile = await reise.load_profile(session, user_id)
        region = await session.get(LearnRegion, UUID(str(((profile.school or {}).get("courses") or {}).get(key, {}).get("region_id"))))
        if region is None:
            return
        prompt = plan_prompt(profile, master, course, region.number)
    try:
        out: CoursePlanOut = await reise.ask_json(prompt, CoursePlanOut, max_tokens=3_000)
    except Exception:
        logger.exception("Kochschule course plan failed")
        async with factory() as session:
            profile = await reise.locked_profile(session, user_id)
            set_course(profile, key, phase="failed", error="Der Meister konnte den Kurs gerade nicht vorbereiten. Bitte versuche es erneut.")
            await session.commit()
        return
    async with factory() as session:
        profile = await reise.locked_profile(session, user_id)
        region = await session.get(LearnRegion, UUID(str(((profile.school or {}).get("courses") or {}).get(key, {}).get("region_id"))))
        if region is None:
            return
        if await session.scalar(select(func.count()).select_from(LearnStage).where(LearnStage.region_id == region.id)):
            set_course(profile, key, phase="ready", error=None)
            await session.commit()
            return
        number = await session.scalar(select(func.max(LearnStage.number)).where(LearnStage.world_id == region.world_id)) or 0
        dishes = [*out.lessons[:LESSONS], out.masterpiece]
        parts = len(dishes)
        for index, dish in enumerate(dishes):
            last = index == parts - 1
            title = course["title"] if last and course.get("dish") else " ".join(dish.title.split())
            session.add(LearnStage(
                world_id=region.world_id, region_id=region.id, number=number + index + 1, kind="station", role=reise.MASTERPIECE_ROLE if last else None,
                title=title[:200], teaser=("Meisterstück" if last else (dish.teaser.strip() or f"Lektion {index + 1}"))[:60],
                emoji=reise.clean_emoji(dish.emoji, "🍽️"), skills=reise.known_skills(dish.skills or course["skills"]), focus=dish.focus.strip()[:1_000],
                state="current" if index == 0 else "locked", phase="planned",
                special={"kind": "kurs", "key": key, "master": master["key"], "name": master["name"], "label": course["title"], "emoji": "🎓",
                         "part": index + 1, "parts": parts, **({"quote": out.quote.strip()} if last and out.quote.strip() else {})},
            ))
        region.emoji = reise.clean_emoji(out.masterpiece.emoji, "🎓")
        set_course(profile, key, phase="ready", error=None)
        await session.commit()


# ---------------------------------------------------------------- after the jury


def after_judged(profile: LearnProfile, stage: LearnStage, attempt: LearnAttempt, score: int) -> dict[str, Any] | None:
    """Called by the jury (profile locked) for a Kochschule station: the course's progress; for the Meisterstück the
    Meisterbrief, the gold card, the skill bonus and – with the master's last course – his gear."""
    found = course_of(stage)
    if found is None:
        return None
    course, master = found
    special = stage.special or {}
    result: dict[str, Any] = {"course": course["key"], "title": course["title"], "master": master["key"], "name": master["name"], "picture": master["picture"],
                              "color": master["color"], "part": int(special.get("part", 1)), "parts": int(special.get("parts", LESSONS + 1))}
    if stage.role != reise.MASTERPIECE_ROLE:
        return result
    state = dict(profile.school or {})
    entry = dict((state.get("courses") or {}).get(course["key"]) or {})
    before = entry.get("score")
    passed = score >= MASTER_PASS
    result.update(masterpiece=True, passed=passed, pass_score=MASTER_PASS, best_before=before)
    if not passed:
        return result
    moment = datetime.now(UTC).isoformat()
    first = not entry.get("done")
    better = before is None or score > int(before)
    set_course(profile, course["key"], done=entry.get("done") or moment, score=max(score, int(before or 0)),
               **({"attempt_id": str(attempt.id)} if better else {}), stage_id=str(stage.id))
    result.update(letter=first, improved=not first and better, gold=True)
    if first:
        all_skills = dict(profile.skills or {})
        for key in course["skills"]:
            entry_skill = dict(all_skills.get(key) or {"xp": 0, "ratings": []})
            entry_skill["xp"] = int(entry_skill.get("xp", 0)) + SKILL_BONUS
            all_skills[key] = entry_skill
        profile.skills = all_skills
        result["skills"] = [reise.SKILLS[key] for key in course["skills"] if key in reise.SKILLS]
        result["skill_bonus"] = SKILL_BONUS
        state = dict(profile.school or {})
        done = {key for key, value in (state.get("courses") or {}).items() if value.get("done")}
        gear = dict(state.get("gear") or {})
        if master["key"] not in gear and all(item["key"] in done for item in master["courses"]):
            gear[master["key"]] = moment
            profile.school = {**state, "gear": gear}
            result["gear"] = {"name": master["gear"]["name"], "picture": f"meister/gear/{master['key']}"}
        else:
            result["left"] = [item["title"] for item in master["courses"] if item["key"] not in done]
    return result


# ---------------------------------------------------------------- the view


async def school_view(session: AsyncSession, user: User) -> dict[str, Any]:
    profile = await reise.load_profile(session, user.id)
    state = dict(profile.school or {})
    courses = dict(state.get("courses") or {})
    gear = dict(state.get("gear") or {})
    world = await school_world(session, user.id, create=False)
    stages: list[LearnStage] = list((await session.scalars(select(LearnStage).where(LearnStage.world_id == world.id).order_by(LearnStage.number))).all()) if world else []
    best = dict((await session.execute(select(LearnAttempt.stage_id, func.max(LearnAttempt.score)).where(
        LearnAttempt.stage_id.in_([stage.id for stage in stages]), LearnAttempt.phase == "judged").group_by(LearnAttempt.stage_id))).all()) if stages else {}
    by_course: dict[str, list[LearnStage]] = {}
    for stage in stages:
        special = stage.special or {}
        if special.get("kind") == "kurs":
            by_course.setdefault(str(special.get("key")), []).append(stage)
    letters_from = {UUID(value["attempt_id"]): key for key, value in courses.items() if value.get("attempt_id")}
    photos = dict((await session.execute(select(LearnAttempt.id, LearnAttempt.thumbnail_data).where(LearnAttempt.id.in_(list(letters_from))))).all()) if letters_from else {}

    def course_view(course: dict[str, Any]) -> dict[str, Any]:
        entry = courses.get(course["key"])
        own = by_course.get(course["key"], [])
        status_ = "open" if entry is None else "done" if entry.get("done") else entry.get("phase", "planning") if entry.get("phase") != "ready" else "active"
        view: dict[str, Any] = {
            "key": course["key"], "title": course["title"], "pitch": course["pitch"], "price": price_of(profile, course), "dish": bool(course.get("dish")),
            "format": course.get("format"), "skills": [reise.SKILLS[key] for key in course["skills"] if key in reise.SKILLS], "status": status_,
            "error": (entry or {}).get("error") if status_ == "failed" else None, "score": (entry or {}).get("score"),
        }
        if own:
            view["stations"] = [{
                "id": str(stage.id), "title": reise.SEALED_TITLE if reise.is_sealed(stage) else (stage.recipe or {}).get("title", stage.title), "emoji": stage.emoji, "teaser": stage.teaser,
                "part": int((stage.special or {}).get("part", 0)), "masterpiece": stage.role == reise.MASTERPIECE_ROLE, "state": stage.state, "phase": stage.phase,
                "best": best.get(stage.id), "stars": reise.stars_for(int(best[stage.id])) if best.get(stage.id) is not None else 0,
                "image": None if reise.is_sealed(stage) else stage.thumbnail_data,
            } for stage in own]
        return view

    floors = []
    for floor in FLOORS:
        masters = []
        for master in [item for item in MASTERS if item["floor"] == floor["key"]]:
            views = [course_view(course | {"master": master["key"]}) for course in master["courses"]]
            masters.append({
                "key": master["key"], "name": master["name"], "title": master["title"], "picture": master["picture"], "color": master["color"],
                "shout": master["shout"], "country": master["title"] if master["floor"] == "welt" else None,
                "gear": {"name": master["gear"]["name"], "picture": f"meister/gear/{master['key']}", "owned": master["key"] in gear},
                "done": sum(view["status"] == "done" for view in views), "courses": views,
            })
        floors.append({**floor, "masters": masters})
    letters = sorted(({
        "course": key, "title": COURSES[key]["title"], "master": COURSES[key]["master"], "name": MASTERS_BY_KEY[COURSES[key]["master"]]["name"],
        "picture": MASTERS_BY_KEY[COURSES[key]["master"]]["picture"], "color": MASTERS_BY_KEY[COURSES[key]["master"]]["color"],
        "date": value["done"], "score": value.get("score"), "photo": photos.get(UUID(value["attempt_id"])) if value.get("attempt_id") else None,
        "stage_id": value.get("stage_id"),
    } for key, value in courses.items() if value.get("done") and key in COURSES), key=lambda item: item["date"], reverse=True)
    return {
        "open": school_open(profile), "euro": int((profile.restaurant or {}).get("euro", 0)), "world_id": str(world.id) if world else None,
        "floors": floors, "letters": letters, "pass_score": MASTER_PASS,
        "planning": any(value.get("phase") == "planning" for value in courses.values()),
        "gear_count": len(gear), "masters": len(MASTERS),
    }


@router.get("")
async def get_school(session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    view = await school_view(session, user)
    await session.commit()
    return view


@router.post("/courses/{key}")
async def buy_course(key: str, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """Books a course with the street's money; the master prepares it in the background (two lessons, the Meisterstück)."""
    course = COURSES.get(key)
    if course is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Diesen Kurs gibt es nicht.")
    profile = await reise.locked_profile(session, user.id)
    if not school_open(profile):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Die Kochschule öffnet mit deiner Straße.")
    if key in ((profile.school or {}).get("courses") or {}):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Diesen Kurs hast du schon gebucht.")
    price = price_of(profile, course)
    street.pay_euro(profile, price)
    master = MASTERS_BY_KEY[course["master"]]
    world = await school_world(session, user.id)
    region = LearnRegion(world_id=world.id, number=course_level(profile, master), branch=f"kurs:{key}"[:40], name=course["title"][:80], emoji="🎓",
                         theme=f"Meisterkurs bei {master['name']}: {course['pitch']}", tone=master["color"], decor=[], landmark_phase="skip")
    session.add(region)
    await session.flush()
    set_course(profile, key, bought=datetime.now(UTC).isoformat(), phase="planning", error=None, region_id=str(region.id))
    await session.commit()
    background.add_task(plan_course, user.id, key)
    return {**await school_view(session, user), "spent": price}


@router.post("/courses/{key}/plan")
async def replan_course(key: str, background: BackgroundTasks, session: AsyncSession = Depends(get_session), user: User = Depends(get_current_user)) -> dict[str, Any]:
    """A course whose planning failed is prepared again (it was paid already)."""
    profile = await reise.locked_profile(session, user.id)
    entry = ((profile.school or {}).get("courses") or {}).get(key)
    if not entry or entry.get("phase") != "failed":
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Dieser Kurs wird nicht gerade vorbereitet.")
    set_course(profile, key, phase="planning", error=None)
    await session.commit()
    background.add_task(plan_course, user.id, key)
    return await school_view(session, user)
