"""Lazy async Postgres engine configured from DATABASE_URL."""

from functools import lru_cache

from collections.abc import AsyncGenerator
from functools import lru_cache

from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from app.config import get_settings


@lru_cache
def get_engine() -> AsyncEngine:
    url = get_settings().sqlalchemy_database_url
    if url is None:
        raise RuntimeError("DATABASE_URL is not set")
    return create_async_engine(url, pool_pre_ping=True, pool_size=5, max_overflow=5)


@lru_cache
def get_session_factory() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with get_session_factory()() as session:
        yield session


async def initialize_database() -> None:
    """Create the initial schema; use migration tooling before schema changes."""
    from app.models import Base

    async with get_engine().begin() as connection:
        await connection.run_sync(Base.metadata.create_all)
        # Transitional migration for databases created before generated images
        # replaced user-supplied image URLs. Use Alembic for future migrations.
        from sqlalchemy import text

        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS image_data TEXT"))
        # Kitchen-machine flag (Thermomix / Monsieur Cuisine); existing recipes default to "none".
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS appliance VARCHAR(20) NOT NULL DEFAULT 'none'"))
        # Recipe ownership; existing rows stay unowned (and hidden) until assigned via app.admin.
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS owner_id VARCHAR(36) REFERENCES users(id) ON DELETE CASCADE"))
        await connection.execute(text("CREATE INDEX IF NOT EXISTS ix_recipes_owner_id ON recipes (owner_id)"))
        # Downscaled preview for list views; backfilled below for rows that predate it.
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS thumbnail_data TEXT"))
        # Calculated nutrition with its breakdown per ingredient (app.nutrition).
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS nutrition JSONB"))
        # The weight of the finished dish (app.cooked_weight); older recipes get it in the background.
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS cooked_weight JSONB"))
        # The chat with Crave per saved recipe (app.recipes /chat).
        await connection.execute(text("ALTER TABLE recipes ADD COLUMN IF NOT EXISTS chat JSONB"))
        # Event jury + penalty bank (events table predates these columns).
        for column in (
            "phase VARCHAR(16) NOT NULL DEFAULT 'cooking'",
            "verdict JSONB",
            "jury_error TEXT",
            "penalty_earned INTEGER NOT NULL DEFAULT 0",
            "penalty_spent INTEGER NOT NULL DEFAULT 0",
            "finished_at TIMESTAMPTZ",
            "handicaps JSONB NOT NULL DEFAULT '[]'::jsonb",
            "game_state JSONB NOT NULL DEFAULT '{}'::jsonb",
            "dish_wishes JSONB NOT NULL DEFAULT '{}'::jsonb",
        ):
            await connection.execute(text(f"ALTER TABLE events ADD COLUMN IF NOT EXISTS {column}"))
        await connection.execute(text("ALTER TABLE event_tips ADD COLUMN IF NOT EXISTS meta JSONB"))
        # Every dish has its own page: its own questions, its own cover before the reveal.
        await connection.execute(text("ALTER TABLE event_tips ADD COLUMN IF NOT EXISTS event_recipe_id UUID REFERENCES event_recipes(id) ON DELETE CASCADE"))
        # Per-dish jury (the jury used to judge all dishes of an event at once).
        for column in ("jury_phase VARCHAR(16) NOT NULL DEFAULT 'cooking'", "verdict JSONB", "jury_error TEXT", "scene VARCHAR(16)", "thumbnail_data TEXT"):
            await connection.execute(text(f"ALTER TABLE event_recipes ADD COLUMN IF NOT EXISTS {column}"))
        # Events judged the old way: copy each dish's part of the event verdict onto the dish.
        await connection.execute(text(
            "UPDATE event_recipes r SET jury_phase = 'judged', verdict = v.elem || jsonb_build_object('reveal_at', e.verdict->'reveal_at')"
            " FROM events e, jsonb_array_elements(e.verdict->'recipes') AS v(elem)"
            " WHERE r.event_id = e.id AND e.verdict IS NOT NULL AND r.verdict IS NULL AND v.elem->>'recipe_id' = r.id::text"
        ))
        await connection.execute(text("ALTER TABLE events ADD COLUMN IF NOT EXISTS team_key TEXT"))
        await connection.execute(text("CREATE INDEX IF NOT EXISTS ix_events_team_key ON events (team_key)"))
        # Events from before team accounts: derive the team from the participants.
        await connection.execute(text(
            "UPDATE events e SET team_key = t.key FROM ("
            " SELECT event_id, string_agg(user_id, ',' ORDER BY user_id) AS key FROM event_participants GROUP BY event_id"
            ") t WHERE e.id = t.event_id AND e.team_key IS NULL"
        ))
        # Reise phase 2: jury, XP and skills (the learn_* tables came with phase 1).
        for column in ("skills JSONB NOT NULL DEFAULT '{}'::jsonb", "cleared_ranks JSONB NOT NULL DEFAULT '[]'::jsonb", "chef VARCHAR(1) NOT NULL DEFAULT 'm'"):
            await connection.execute(text(f"ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS {column}"))
        for column in (
            "phase VARCHAR(10) NOT NULL DEFAULT 'judged'",
            "xp INTEGER NOT NULL DEFAULT 0",
            "self_check JSONB",
            "extra_images JSONB NOT NULL DEFAULT '[]'::jsonb",
            "thumbnail_data TEXT",
            "error TEXT",
        ):
            await connection.execute(text(f"ALTER TABLE learn_attempts ADD COLUMN IF NOT EXISTS {column}"))
        # Reise phase 3: exams (theory, basket, seals, Nachhilfe and Nachprüfung).
        for column in ("role VARCHAR(12)", "retake BOOLEAN NOT NULL DEFAULT false", "exam JSONB"):
            await connection.execute(text(f"ALTER TABLE learn_stages ADD COLUMN IF NOT EXISTS {column}"))
        await connection.execute(text("ALTER TABLE learn_regions ADD COLUMN IF NOT EXISTS exam_score INTEGER"))
        await connection.execute(text("ALTER TABLE learn_attempts ADD COLUMN IF NOT EXISTS second_image TEXT"))
        # Reise phase 4: equipment, certificates and landmarks.
        for column in ("gear JSONB NOT NULL DEFAULT '{}'::jsonb", "certificates JSONB NOT NULL DEFAULT '[]'::jsonb"):
            await connection.execute(text(f"ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS {column}"))
        for column in ("landmark VARCHAR(80) NOT NULL DEFAULT ''", "landmark_motif TEXT NOT NULL DEFAULT ''", "landmark_data TEXT",
                       "landmark_phase VARCHAR(8) NOT NULL DEFAULT 'none'"):
            await connection.execute(text(f"ALTER TABLE learn_regions ADD COLUMN IF NOT EXISTS {column}"))
        # Reise phase 5: visits.
        await connection.execute(text("ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS visits JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_stages ADD COLUMN IF NOT EXISTS visit JSONB"))
        await connection.execute(text("ALTER TABLE learn_attempts ADD COLUMN IF NOT EXISTS visit_images JSONB NOT NULL DEFAULT '[]'::jsonb"))
        # Reise phase 6: world themes, holiday dishes and archived worlds.
        for column in ("theme JSONB", "holidays JSONB NOT NULL DEFAULT '{}'::jsonb", "archived BOOLEAN NOT NULL DEFAULT false"):
            await connection.execute(text(f"ALTER TABLE learn_worlds ADD COLUMN IF NOT EXISTS {column}"))
        await connection.execute(text("ALTER TABLE learn_stages ADD COLUMN IF NOT EXISTS special JSONB"))
        # Reise phase 7: Safran, shop, map styles, swapped stations, station chat, objections and reviews.
        for column in ("saffron INTEGER NOT NULL DEFAULT 0", "shop JSONB NOT NULL DEFAULT '{}'::jsonb"):
            await connection.execute(text(f"ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS {column}"))
        await connection.execute(text("ALTER TABLE learn_worlds ADD COLUMN IF NOT EXISTS skin VARCHAR(20)"))
        await connection.execute(text("ALTER TABLE learn_worlds ADD COLUMN IF NOT EXISTS curriculum JSONB"))
        for column in ("swapped VARCHAR(200)", "chat JSONB NOT NULL DEFAULT '[]'::jsonb"):
            await connection.execute(text(f"ALTER TABLE learn_stages ADD COLUMN IF NOT EXISTS {column}"))
        for column in ("saffron INTEGER NOT NULL DEFAULT 0", "objection JSONB", "review JSONB"):
            await connection.execute(text(f"ALTER TABLE learn_attempts ADD COLUMN IF NOT EXISTS {column}"))
        # Reise phase 9: the restaurants (their table comes with create_all).
        await connection.execute(text("ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS restaurant JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS press JSONB"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS effects JSONB NOT NULL DEFAULT '[]'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS michelin INTEGER NOT NULL DEFAULT 0"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS inspection JSONB"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS equipment JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS supplier INTEGER NOT NULL DEFAULT 0"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS notices JSONB NOT NULL DEFAULT '[]'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS menu JSONB NOT NULL DEFAULT '[]'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS menu_review JSONB"))
        # Phase 11, the empire: districts, branches (one restaurant per dish only for originals), perks, the flagship.
        await connection.execute(text("ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS empire JSONB NOT NULL DEFAULT '{}'::jsonb"))
        # Circumstances of a world (editable, not part of the curriculum).
        await connection.execute(text("ALTER TABLE learn_worlds ADD COLUMN IF NOT EXISTS circumstances TEXT NOT NULL DEFAULT ''"))
        # Muskat's tutorials.
        await connection.execute(text("ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS tutorials JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS district VARCHAR(16) NOT NULL DEFAULT 'altstadt'"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS branch_of UUID"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS perks JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_restaurants ADD COLUMN IF NOT EXISTS flagship BOOLEAN NOT NULL DEFAULT false"))
        await connection.execute(text("DROP INDEX IF EXISTS ix_learn_restaurants_user_stage"))
        await connection.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_learn_restaurants_user_stage_main ON learn_restaurants (user_id, stage_id) WHERE branch_of IS NULL"))
        # The Kochschule (Meisterkurse).
        await connection.execute(text("ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS school JSONB NOT NULL DEFAULT '{}'::jsonb"))
        # The ingredient book of the Reise (its tables come with create_all).
        await connection.execute(text("ALTER TABLE ingredient_images ADD COLUMN IF NOT EXISTS thumbnail_data TEXT"))
        # Reise phase 8: the rival.
        await connection.execute(text("ALTER TABLE learn_profiles ADD COLUMN IF NOT EXISTS rival JSONB NOT NULL DEFAULT '{}'::jsonb"))
        await connection.execute(text("ALTER TABLE learn_stages ADD COLUMN IF NOT EXISTS rival JSONB"))
        # Branches after the curriculum: region numbers count per path (main path or branch).
        await connection.execute(text("ALTER TABLE learn_regions ADD COLUMN IF NOT EXISTS branch VARCHAR(40)"))
        await connection.execute(text("DROP INDEX IF EXISTS ix_learn_regions_world_number"))
        await connection.execute(text(
            "CREATE UNIQUE INDEX IF NOT EXISTS ix_learn_regions_world_branch_number ON learn_regions (world_id, coalesce(branch, ''), number)"))

    await extend_recipe_type_enum()
    await backfill_thumbnails()


async def extend_recipe_type_enum() -> None:
    """Add new recipe categories to the Postgres enum of existing databases.

    SQLAlchemy stores the member *names* (e.g. "CAFE"). ALTER TYPE … ADD VALUE gets its own
    autocommit connection: the new value must not be used in the transaction that adds it.
    """
    from sqlalchemy import Enum, text

    from app.recipe_enums import RecipeType

    async with get_engine().execution_options(isolation_level="AUTOCOMMIT").connect() as connection:
        existing = set((await connection.execute(text(
            "SELECT e.enumlabel FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'recipe_type'"
        ))).scalars())
        for label in Enum(RecipeType, name="recipe_type").enums:
            if label not in existing:
                await connection.execute(text(f"ALTER TYPE recipe_type ADD VALUE IF NOT EXISTS '{label}'"))


async def backfill_thumbnails() -> None:
    """Generate thumbnails for recipes that have an image but no thumbnail yet (one-off after the migration)."""
    import asyncio

    from sqlalchemy import select, update

    from app.models import Recipe
    from app.thumbnails import make_thumbnail

    async with get_session_factory()() as session:
        pending = (await session.execute(select(Recipe.id).where(Recipe.image_data.is_not(None), Recipe.thumbnail_data.is_(None)))).scalars().all()
        for recipe_id in pending:
            image_data = await session.scalar(select(Recipe.image_data).where(Recipe.id == recipe_id))
            thumbnail = await asyncio.to_thread(make_thumbnail, image_data)
            if thumbnail is not None:
                await session.execute(update(Recipe).where(Recipe.id == recipe_id).values(thumbnail_data=thumbnail))
                await session.commit()
