"""Database models for Crave."""

from datetime import date, datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, CheckConstraint, Column, Date, DateTime, Enum, Float, ForeignKey, Index, Integer, String, Table, Text, Uuid, func, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.recipe_enums import Difficulty, RecipeType


class Base(DeclarativeBase):
    pass


recipe_tags = Table(
    "recipe_tags",
    Base.metadata,
    Column("recipe_id", Uuid, ForeignKey("recipes.id", ondelete="CASCADE"), primary_key=True),
    Column("tag_id", Uuid, ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True),
)


class Tag(Base):
    __tablename__ = "tags"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    recipes: Mapped[list["Recipe"]] = relationship(secondary=recipe_tags, back_populates="tags")


class Recipe(Base):
    __tablename__ = "recipes"
    __table_args__ = (
        CheckConstraint("total_time_minutes >= 0", name="ck_recipes_total_time_nonnegative"),
        CheckConstraint("calories >= 0", name="ck_recipes_calories_nonnegative"),
        CheckConstraint("protein_g >= 0 AND carbs_g >= 0 AND fat_g >= 0", name="ck_recipes_macros_nonnegative"),
        Index("ix_recipes_type_difficulty_time", "recipe_type", "difficulty", "total_time_minutes"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    # Every recipe belongs to exactly one account. Nullable only so the column can be added to
    # existing databases; rows without an owner are invisible to every user.
    owner_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    recipe_type: Mapped[RecipeType] = mapped_column(Enum(RecipeType, name="recipe_type"), nullable=False, index=True)
    # image-1 output is stored as a data URL until object storage is introduced.
    image_data: Mapped[str | None] = mapped_column(Text)
    # Downscaled JPEG data URL derived from image_data; used by list views (see app.thumbnails).
    thumbnail_data: Mapped[str | None] = mapped_column(Text)
    servings: Mapped[int] = mapped_column(Integer, nullable=False)
    total_time_minutes: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    difficulty: Mapped[Difficulty] = mapped_column(Enum(Difficulty, name="difficulty"), nullable=False, index=True)
    calories: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    protein_g: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    carbs_g: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    fat_g: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    # recipe_schemas.RecipeNutrition: the breakdown behind the numbers above; null when they are typed or guessed.
    nutrition: Mapped[dict[str, object] | None] = mapped_column(JSONB(none_as_null=True))
    # recipe_schemas.CookedWeight: the weight of the finished dish; null until it could be estimated.
    cooked_weight: Mapped[dict[str, object] | None] = mapped_column(JSONB(none_as_null=True))
    ingredients: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False)
    instructions: Mapped[list[str]] = mapped_column(JSONB, nullable=False)
    details: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false", index=True)
    # Values from app.recipe_enums.Appliance; plain string so new machines need no enum migration.
    appliance: Mapped[str] = mapped_column(String(20), nullable=False, default="none", server_default="none")
    # recipe_schemas.RecipeChatLine list: the recipe's chat with Crave; deferred, only /recipes/{id}/chat reads it.
    chat: Mapped[list[dict[str, object]] | None] = mapped_column(JSONB(none_as_null=True), deferred=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    tags: Mapped[list[Tag]] = relationship(secondary=recipe_tags, back_populates="recipes", lazy="selectin")


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    email: Mapped[str] = mapped_column(String(320), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    # New accounts require manual approval and cannot authenticate until enabled.
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class ShoppingListItem(Base):
    """One open entry on a user's shopping list. IDs are generated by the client so offline edits sync idempotently."""

    __tablename__ = "shopping_list_items"
    __table_args__ = (
        Index("ix_shopping_list_items_user_added", "user_id", "added_at"),
        CheckConstraint("amount IS NULL OR amount >= 0", name="ck_shopping_list_items_amount_nonnegative"),
        CheckConstraint(
            "section IN ('produce', 'chilled', 'meat_fish', 'bakery', 'pantry', 'frozen', 'drinks', 'other')",
            name="ck_shopping_list_items_section",
        ),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    amount: Mapped[float | None] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(32), nullable=False, default="", server_default="")
    section: Mapped[str] = mapped_column(String(16), nullable=False)
    sources: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    added_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


class RecipeSuggestionHistory(Base):
    __tablename__ = "recipe_suggestion_histories"
    __table_args__ = (Index("ix_recipe_suggestion_histories_user_updated", "user_id", "updated_at"),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    iterations: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())


# --- Cooking events ("Adventskalender"): daily ingredient reveals, then a joint cook day. ---

event_participants = Table(
    "event_participants",
    Base.metadata,
    Column("event_id", Uuid, ForeignKey("events.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
)


class Event(Base):
    __tablename__ = "events"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    creator_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    theme: Mapped[str] = mapped_column(Text, nullable=False)
    # Optional binding wishes per dish category for this one event, e.g. {"mittagessen": "bitte etwas Warmes"}.
    dish_wishes: Mapped[dict[str, str]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    categories: Mapped[list[str]] = mapped_column(JSONB, nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False)
    cook_date: Mapped[date] = mapped_column(Date, nullable=False)
    # generating -> active, or failed. Images are produced afterwards (images_pending).
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="generating")
    progress: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    images_pending: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Basics everyone is expected to have (salt, oil …); never part of a daily drop.
    pantry: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    tip_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    # After the cook day: cooking -> judging -> judged -> finished.
    phase: Mapped[str] = mapped_column(String(16), nullable=False, default="cooking", server_default="cooking")
    verdict: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    jury_error: Mapped[str | None] = mapped_column(Text)
    # Penalty points (tips + jury) are banked when the event is finished; later spent on handicaps.
    penalty_earned: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    penalty_spent: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # Sorted participant ids: every distinct group of players has its own penalty account.
    team_key: Mapped[str | None] = mapped_column(Text, index=True)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # [{handicap, title, ingredient}] actually applied to this event (penalty_spent points).
    handicaps: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Cook-day state of interactive handicaps, e.g. {"blind_revealed": true, "memory_started_at": "…"}.
    game_state: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    participants: Mapped[list[User]] = relationship(secondary=event_participants, lazy="selectin")


class EventOpener(Base):
    """What the daily ingredients of an event are hidden in (event_opener.py). A table of its own, because the picture is
    big and only the event page needs it. No row: the event uses the parcel."""
    __tablename__ = "event_openers"

    event_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("events.id", ondelete="CASCADE"), primary_key=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    data: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False)


class EventRecipe(Base):
    __tablename__ = "event_recipes"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    event_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    # Full RecipeCreate JSON (without image). Instructions are stored but never sent to players.
    recipe: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False)
    image_data: Mapped[str | None] = mapped_column(Text)
    # Small version for the list of past events; made when it is first needed.
    thumbnail_data: Mapped[str | None] = mapped_column(Text)
    # What the dish hides behind until it is revealed: pot, oven, cloche … (zutaten.choose_scene).
    scene: Mapped[str | None] = mapped_column(String(16))
    # Every dish has its own jury: cooking -> judging -> judged, with its own verdict and penalty points.
    jury_phase: Mapped[str] = mapped_column(String(16), nullable=False, default="cooking", server_default="cooking")
    verdict: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    jury_error: Mapped[str | None] = mapped_column(Text)


class EventDrop(Base):
    """One player's package for one day: zero or more whole ingredients, or a teaser if empty."""

    __tablename__ = "event_drops"
    __table_args__ = (Index("ix_event_drops_event_user_day", "event_id", "user_id", "day_index", unique=True),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    event_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("events.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    day_index: Mapped[int] = mapped_column(Integer, nullable=False)
    # [{name, amount, unit, image_key}]
    items: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list)
    teaser: Mapped[str | None] = mapped_column(Text)
    revealed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class EventTip(Base):
    __tablename__ = "event_tips"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    event_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    # The dish the question was asked at. Older tips belong to the whole event.
    event_recipe_id: Mapped[UUID | None] = mapped_column(Uuid, ForeignKey("event_recipes.id", ondelete="CASCADE"))
    question: Mapped[str] = mapped_column(Text, nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    # Good Cop, Bad Cop: {"truth": 1|2}, revealed after the event.
    meta: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class IngredientImage(Base):
    """Global, reusable "ingredient on a pedestal" pictures keyed by a normalised ingredient name."""

    __tablename__ = "ingredient_images"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    image_data: Mapped[str] = mapped_column(Text, nullable=False)
    # Small version for the shelves of the ingredient book (Reise).
    thumbnail_data: Mapped[str | None] = mapped_column(Text)


class Ingredient(Base):
    """The ingredient catalogue of the Reise, shared by everybody (app/zutaten.py); the picture is in ingredient_images."""

    __tablename__ = "learn_ingredients"

    key: Mapped[str] = mapped_column(String(120), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    group: Mapped[str] = mapped_column("group_key", String(20), nullable=False, default="sonstiges", server_default="sonstiges")
    # Empty until they are written (and written again if that failed).
    description: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    why: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    fact: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class IngredientAlias(Base):
    """A spelling from a recipe ("Knoblauchzehen") and its catalogue entry: every spelling is matched once."""

    __tablename__ = "learn_ingredient_aliases"

    spelling: Mapped[str] = mapped_column(String(160), primary_key=True)
    key: Mapped[str] = mapped_column(String(120), ForeignKey("learn_ingredients.key", ondelete="CASCADE"), nullable=False)


class LearnPantry(Base):
    """The ingredients a person was introduced to, over all worlds. Starts empty."""

    __tablename__ = "learn_pantry"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(String(120), ForeignKey("learn_ingredients.key", ondelete="CASCADE"), primary_key=True)
    learned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class EventSubmission(Base):
    """A player's photo of the finished dish plus their own taste rating, judged by the AI jury."""

    __tablename__ = "event_submissions"
    __table_args__ = (Index("ix_event_submissions_unique", "event_id", "user_id", "event_recipe_id", unique=True),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    event_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    event_recipe_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("event_recipes.id", ondelete="CASCADE"), nullable=False)
    image_data: Mapped[str] = mapped_column(Text, nullable=False)
    taste_rating: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class HandicapIconImage(Base):
    """AI-generated icon per handicap. The style sample is stored under id "__preview__" (handicap in `source`)."""

    __tablename__ = "handicap_icons"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    image_data: Mapped[str] = mapped_column(Text, nullable=False)
    approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    style_hint: Mapped[str] = mapped_column(Text, nullable=False, default="")
    source: Mapped[str] = mapped_column(String(40), nullable=False, default="")


class EventGuess(Base):
    """A player's guess which dish is hidden behind a recipe, made on the cook day before the reveal."""

    __tablename__ = "event_guesses"
    __table_args__ = (Index("ix_event_guesses_unique", "event_id", "user_id", "event_recipe_id", unique=True),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    event_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    event_recipe_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("event_recipes.id", ondelete="CASCADE"), nullable=False)
    guess: Mapped[str] = mapped_column(String(200), nullable=False)
    correct: Mapped[bool | None] = mapped_column(Boolean)
    reason: Mapped[str | None] = mapped_column(Text)


class TeamSetting(Base):
    """Settings shared by one group of players, e.g. ingredients they must never get (allergies)."""

    __tablename__ = "team_settings"

    team_key: Mapped[str] = mapped_column(Text, primary_key=True)
    exclusions: Mapped[str] = mapped_column(Text, nullable=False, default="")


# --- Reise: Kochen lernen als Spiel (docs/reise.md). Welt → Regionen → Stationen, ein Profil pro Person. ---


class LearnProfile(Base):
    """Global per person: XP/rank and the kitchen profile every world respects (allergies, dislikes, equipment)."""

    __tablename__ = "learn_profiles"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # False until the person has looked at the kitchen profile once (shown during the first world creation).
    configured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    allergies: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    dislikes: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    equipment: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    missing_equipment: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # The chef figure the person picked: "m" or "f" (fixed pictures per rank in frontend/public/reise/avatars/<chef>/).
    chef: Mapped[str] = mapped_column(String(1), nullable=False, default="m", server_default="m")
    # Per skill key: {"xp": int, "ratings": [the last three jury ratings 0–10]} → level (only rises) and form (can fall).
    skills: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Rank indices whose big exam was passed (Gesellen-, Meisterprüfung, Inspektor); those titles need it on top of the XP.
    cleared_ranks: Mapped[list[int]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Earned equipment (GEAR in backend/app/reise.py): key → ISO date. Stays even if the world it came from is deleted.
    gear: Mapped[dict[str, str]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Gesellen- and Meisterbrief: rank, date, score, the exam photo (thumbnail), world and region – kept here for good.
    certificates: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Visits (phase 5): cooldown (stations until the next visit may come), since_inspector (stations since the inspector's
    # last visit) and passes (inspections with 85+, one per star rank).
    visits: Mapped[dict[str, int]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Safran (phase 7): the currency of the Reise, earned with stars, exams, seals, perfect regions and visits, spent in the shop.
    saffron: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    # Shop state: {"skins": [owned map styles], "invite": a guest invited to the next station, "credited": progress from
    # before phase 7 paid out}.
    shop: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Phase 8, the rival: {"since": stations since his last duel, "wins", "losses", "draws"} – the record counts every
    # station once, with its best result.
    rival: Mapped[dict[str, int]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Phase 9, the restaurants: {"euro": the street's own money, "started": start capital paid, "total": euro ever collected,
    # "milestones": [reached], "candidates": {"day", "by": {restaurant id: [keys]}}} (docs/reise.md → Dein Restaurant).
    restaurant: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # The Kochschule (Meisterkurse): {"courses": {course key: {"bought", "phase": planning | ready | failed, "error",
    # "region_id", "done", "score", "attempt_id", "stage_id"}}, "gear": {master key: date}} (app/kochschule.py).
    school: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Phase 11, the empire: name, districts (managers, wishes, crowns), trucks, festival, projects, show, fame, titles,
    # cookbooks, Günther Gastro GmbH (app/imperium.py).
    empire: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Muskat, the kitchen cat: {"seen": {tutorial key: date}, "visit": last day the Reise was opened} (docs/reise.md → Muskat).
    tutorials: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class LearnWorld(Base):
    __tablename__ = "learn_worlds"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)
    # What every station delivers, e.g. "Mittagessen" – always a whole meal of this kind.
    meal: Mapped[str] = mapped_column(String(60), nullable=False)
    recipe_type: Mapped[str] = mapped_column(String(16), nullable=False)
    tagline: Mapped[str] = mapped_column(String(200), nullable=False)
    # The person's own words when creating the world.
    brief: Mapped[str] = mapped_column(Text, nullable=False)
    rules: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # Machine-checkable limits: {"max_kcal": 600, "min_protein_g": 40, "max_minutes": 30}.
    limits: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict)
    # Answers to the world-specific questions: [{"question": "...", "answer": "..."}].
    preferences: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list)
    accent: Mapped[str] = mapped_column(String(16), nullable=False)
    icon_motif: Mapped[str] = mapped_column(Text, nullable=False, default="")
    icon_data: Mapped[str | None] = mapped_column(Text)
    icon_pending: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    # Region planning runs in the background; the map shows the fog meanwhile.
    planning: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    plan_error: Mapped[str | None] = mapped_column(Text)
    # Phase 6: a theme the person switched on ({"label", "emoji", "note", "text", "since"}); new dishes fit it until it is removed.
    theme: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # Holiday dishes this world already had: {"weihnachten-2026": "<stage id>"} – one dish per holiday and year.
    holidays: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    # Archived worlds leave the world picker; stars, XP and progress stay and the world can come back any time.
    archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    # Phase 7: the map style bought in the shop (SKINS in backend/app/reise.py); None is the normal map.
    skin: Mapped[str | None] = mapped_column(String(20))
    # The world's own curriculum, written by the AI when the world is created, and its branches after it (docs/reise.md →
    # Lehrplan der Welt): {"idea", "stages": [{"region", "branch", "part", "title", "focus", "techniques", "angle"}],
    # "completed": [...], "fork": last region of the curriculum, "branches": [{"key", "title", "emoji", "text", "start"}],
    # "active": the branch on the map (None: the main path), "suggestions": [...], "planning_for": paths being planned}.
    curriculum: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # The person's circumstances in their own words (e.g. "viel Protein, wenig Kalorien" or "Comfort Food"): they shape the
    # dishes through rules and limits and can change any time; the curriculum does not depend on them.
    circumstances: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class LearnRegion(Base):
    __tablename__ = "learn_regions"
    # Region numbers count per path: the main path and every branch (specialization) after the fork have their own.
    __table_args__ = (Index("ix_learn_regions_world_branch_number", "world_id", text("coalesce(branch, '')"), "number", unique=True),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    world_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("learn_worlds.id", ondelete="CASCADE"), nullable=False)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    # None: the main path (the curriculum and, after it, the free journey). A key: a branch the person opened after the
    # curriculum, e.g. a specialization in pasta (LearnWorld.curriculum["branches"]).
    branch: Mapped[str | None] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)
    theme: Mapped[str] = mapped_column(Text, nullable=False)
    tone: Mapped[str] = mapped_column(String(16), nullable=False)
    decor: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # Teaser emoji for the region after this one (shown in the fog).
    next_emoji: Mapped[str] = mapped_column(String(16), nullable=False, default="❓")
    exam_quote: Mapped[str] = mapped_column(Text, nullable=False, default="")
    exam_passed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    # Best score of a passed exam: the seal of the region, golden from 90 ("mit Auszeichnung").
    exam_score: Mapped[int | None] = mapped_column(Integer)
    # The landmark of the region: German name, English motif for the picture, the picture (clay diorama on the banner).
    landmark: Mapped[str] = mapped_column(String(80), nullable=False, default="", server_default="")
    landmark_motif: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default="")
    landmark_data: Mapped[str | None] = mapped_column(Text)
    # none (not started; regions from before phase 4 get theirs when the world is opened) -> pending -> ready, or failed
    landmark_phase: Mapped[str] = mapped_column(String(8), nullable=False, default="none", server_default="none")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class LearnStage(Base):
    """One station (or the region's exam): planned with the region, generated when the person opens it."""

    __tablename__ = "learn_stages"
    __table_args__ = (Index("ix_learn_stages_world_number", "world_id", "number", unique=True),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    world_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("learn_worlds.id", ondelete="CASCADE"), nullable=False)
    region_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("learn_regions.id", ondelete="CASCADE"), nullable=False, index=True)
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(String(8), nullable=False, default="station")
    # Stations: None, "nachhilfe" (after a failed exam) or "wunsch" (a dish the person asked for, from the Gesellenprüfung on). Exams: "region", "geselle" or "meister" – decided when the
    # exam is generated (a big exam takes the place of the next region exam once the XP reach its rank).
    role: Mapped[str | None] = mapped_column(String(12))
    # An exam after a failed one (Nachprüfung).
    retake: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    # Exams only: task, hints, required photos, time limit, basket, theory questions with the answers given, the plan.
    exam: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    teaser: Mapped[str] = mapped_column(String(60), nullable=False)
    emoji: Mapped[str] = mapped_column(String(16), nullable=False)
    skills: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # Learning goal from the region plan, the guide for generation.
    focus: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # Key ingredients as emoji, floating next to the station on the map.
    floating: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list)
    # locked -> current -> done
    state: Mapped[str] = mapped_column(String(8), nullable=False, default="locked")
    # planned -> generating -> ready, or failed
    phase: Mapped[str] = mapped_column(String(12), nullable=False, default="planned")
    progress: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    error: Mapped[str | None] = mapped_column(Text)
    # Plain RecipeCreate JSON (what gets saved) and the learning layer on top of it.
    recipe: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    lesson: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    image_data: Mapped[str | None] = mapped_column(Text)
    thumbnail_data: Mapped[str | None] = mapped_column(Text)
    saved_recipe_id: Mapped[UUID | None] = mapped_column(Uuid)
    # Visit (phase 5), rolled when the station is generated: {"key": None} for nobody, otherwise the visitor's key, whether
    # it is announced, its task (photos, request, question …) and "done" with the attempt it came to.
    visit: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # Phase 6: the world theme or holiday this dish was made for ({"kind": "theme" | "holiday", "key", "label", "emoji", "note"}),
    # fixed when the station is generated.
    special: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # Phase 7: the planned dish this station replaced (Station tauschen, once per region), and the station chat
    # ([{"role": "user" | "chef", "text", "photo", "at"}]).
    swapped: Mapped[str | None] = mapped_column(String(200))
    chat: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Phase 8: the rival, rolled when the station is first opened ({"key": None} for nobody). If he comes, his dish is made
    # with the recipe (score, level, lines, flaws, picture) and stays hidden until the tasting; "best" is the best duel
    # result so far (loss → draw → win), and after a win he doesn't come back to this station.
    rival: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class LearnRestaurant(Base):
    """Phase 9: a restaurant in the person's street, born from one of their three-star stations; it sells only that dish.
    The economy is settled lazily (computed_at): every read or change first books the hours since then."""

    __tablename__ = "learn_restaurants"
    # One restaurant per dish – its branches (Filialen, phase 11) share the dish.
    __table_args__ = (Index("ix_learn_restaurants_user_stage_main", "user_id", "stage_id", unique=True, postgresql_where=text("branch_of IS NULL")),)

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    stage_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("learn_stages.id", ondelete="CASCADE"), nullable=False)
    world_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("learn_worlds.id", ondelete="CASCADE"), nullable=False)
    slot: Mapped[int] = mapped_column(Integer, nullable=False)
    # pending (the concept is being written) -> ready, or failed
    phase: Mapped[str] = mapped_column(String(8), nullable=False, default="pending")
    name: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    style: Mapped[str] = mapped_column(String(80), nullable=False, default="")
    slogan: Mapped[str] = mapped_column(Text, nullable=False, default="")
    emoji: Mapped[str] = mapped_column(String(16), nullable=False, default="🍽️")
    dish: Mapped[str] = mapped_column(String(200), nullable=False)
    motif: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # The storefront as a clay diorama, painted again with every level: none -> pending -> ready, or failed.
    image_data: Mapped[str | None] = mapped_column(Text)
    image_phase: Mapped[str] = mapped_column(String(8), nullable=False, default="none")
    level: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    price: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    best: Mapped[int] = mapped_column(Integer, nullable=False)
    standard: Mapped[int] = mapped_column(Integer, nullable=False)
    standard_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cash: Mapped[float] = mapped_column(Float, nullable=False, default=0)
    earned: Mapped[float] = mapped_column(Float, nullable=False, default=0)
    reputation: Mapped[float] = mapped_column(Float, nullable=False, default=3.0)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    boost_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # A rebuild to the next level: {"to", "ready_at"}.
    upgrade: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # The team: [{"key", "hired_at"}] – keys from STAFF in backend/app/restaurant.py; hires counts every hiring.
    staff: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    hires: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reviews: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    reviews_day: Mapped[str | None] = mapped_column(String(10))
    # The latest Zeitungskritik of its dish, framed on the wall: {headline, line, text, rating, date, until, factor, effect, attempt_id}.
    press: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # Passing effects of events and Günther across the street: [{key, kind, value, until, label}] (phase 9b).
    effects: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Phase 9c: Michelin stars (0–3) from the inspector, and his last visit {date, passed, before, after, plate, wait, text, seen}
    # or the next one, unannounced {next}.
    michelin: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    inspection: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # Phase 9d: the room ({item key: level or count}), the supplier tier, and notices about the team (warnings, notice given).
    equipment: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    supplier: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    notices: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Phase 9e: the menu around the signature dish ([{stage_id, title, emoji, course, best, cooked_at, veggie}]) and the
    # menu jury's last verdict ({headline, chemistry, categories, judges, date, pending}).
    menu: Mapped[list[dict[str, object]]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    menu_review: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    # Phase 11, the empire: the district it stands in (backend/app/stadt.py), the restaurant it is a branch of, what the
    # empire adds to it ({"demand", "kitchen", "ingredients", "revenue"} from projects, fame and the finale, kept fresh
    # by imperium.sync_perks) and whether it is the flagship.
    district: Mapped[str] = mapped_column(String(16), nullable=False, default="altstadt", server_default="altstadt")
    branch_of: Mapped[UUID | None] = mapped_column(Uuid)
    perks: Mapped[dict[str, object]] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    flagship: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())


class LearnAttempt(Base):
    """One time the person cooked a station: photos and self-check go in, the jury's verdict, score and XP come back."""

    __tablename__ = "learn_attempts"

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    stage_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("learn_stages.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    # judging -> judged, or failed (the jury runs in the background)
    phase: Mapped[str] = mapped_column(String(10), nullable=False, default="judging", server_default="judged")
    score: Mapped[int | None] = mapped_column(Integer)
    # XP this attempt added: only the improvement over the station's best attempt so far.
    xp: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    verdict: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    error: Mapped[str | None] = mapped_column(Text)
    # What the person told the jury: minutes and a note (what they did differently or what went wrong). Older rows also
    # hold taste 1–10 and the scales (Würzung, Garpunkt …), which the jury no longer uses.
    self_check: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    image_data: Mapped[str | None] = mapped_column(Text)
    thumbnail_data: Mapped[str | None] = mapped_column(Text)
    # Up to two step photos (each +10 % XP).
    extra_images: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Meisterprüfung: the photo of the second course.
    second_image: Mapped[str | None] = mapped_column(Text)
    # Photos an announced visit asked for (Lebensmittelkontrolle, Tellerwäscher).
    visit_images: Mapped[list[str]] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    # Phase 7: Safran this attempt earned, an objection against the verdict (Einspruch) and a commissioned review (Zeitungskritik).
    saffron: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    objection: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    review: Mapped[dict[str, object] | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
