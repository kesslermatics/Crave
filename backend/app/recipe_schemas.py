"""Validation contracts for common recipe content and recipe-type details."""

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.recipe_enums import (
    Appliance,
    BowlPrepStyle,
    BrewMethod,
    CaffeineLevel,
    CocktailTechnique,
    Difficulty,
    DrinkPreparationMethod,
    FlavorNote,
    GrindSize,
    IceType,
    MilkStyle,
    OvenMode,
    RecipeType,
    ServingTemperature,
    StorageMethod,
    VolumeIndex,
)


VOLUME_INDEX_CANONICAL: dict[str, VolumeIndex] = {
    "low": VolumeIndex.LOW, "gering": VolumeIndex.LOW,
    "medium": VolumeIndex.MEDIUM, "mittel": VolumeIndex.MEDIUM,
    "high": VolumeIndex.HIGH, "hoch": VolumeIndex.HIGH,
}

MEAL_TEMPERATURE_CANONICAL: dict[str, ServingTemperature] = {
    "hot": ServingTemperature.HOT, "heiss": ServingTemperature.HOT, "heiß": ServingTemperature.HOT,
    "warm": ServingTemperature.WARM,
    "cold": ServingTemperature.COLD, "kalt": ServingTemperature.COLD,
    "eiskalt": ServingTemperature.COLD, "iced": ServingTemperature.COLD,
    "gekuehlt": ServingTemperature.COLD, "gekühlt": ServingTemperature.COLD, "chilled": ServingTemperature.COLD,
    "zimmertemperatur": ServingTemperature.COLD, "room_temperature": ServingTemperature.COLD,
}

OVEN_MODE_CANONICAL: dict[str, OvenMode] = {
    "conventional": OvenMode.CONVENTIONAL, "ober_unterhitze": OvenMode.CONVENTIONAL,
    "fan": OvenMode.FAN, "umluft": OvenMode.FAN,
    "hot_air": OvenMode.HOT_AIR, "heissluft": OvenMode.HOT_AIR, "heißluft": OvenMode.HOT_AIR,
}

DRINK_PREP_METHOD_CANONICAL: dict[str, DrinkPreparationMethod] = {
    "blended": DrinkPreparationMethod.BLENDED, "pueriert": DrinkPreparationMethod.BLENDED, "püriert": DrinkPreparationMethod.BLENDED,
    "shaken": DrinkPreparationMethod.SHAKEN, "geschuettelt": DrinkPreparationMethod.SHAKEN, "geschüttelt": DrinkPreparationMethod.SHAKEN,
    "stirred": DrinkPreparationMethod.STIRRED, "geruehrt": DrinkPreparationMethod.STIRRED, "gerührt": DrinkPreparationMethod.STIRRED,
    "brewed": DrinkPreparationMethod.BREWED, "gebrueht": DrinkPreparationMethod.BREWED, "gebrüht": DrinkPreparationMethod.BREWED,
    "steeped": DrinkPreparationMethod.STEEPED, "gezogen": DrinkPreparationMethod.STEEPED,
    "built_in_glass": DrinkPreparationMethod.BUILT_IN_GLASS, "im_glas": DrinkPreparationMethod.BUILT_IN_GLASS,
}

DRINK_TEMPERATURE_CANONICAL: dict[str, ServingTemperature] = {
    "hot": ServingTemperature.HOT, "heiss": ServingTemperature.HOT, "heiß": ServingTemperature.HOT, "warm": ServingTemperature.HOT,
    "iced": ServingTemperature.ICED, "eiskalt": ServingTemperature.ICED,
    "chilled": ServingTemperature.CHILLED, "gekuehlt": ServingTemperature.CHILLED, "gekühlt": ServingTemperature.CHILLED,
    "cold": ServingTemperature.CHILLED, "kalt": ServingTemperature.CHILLED,
    "room_temperature": ServingTemperature.ROOM_TEMPERATURE, "zimmertemperatur": ServingTemperature.ROOM_TEMPERATURE,
}

ICE_TYPE_CANONICAL: dict[str, IceType] = {
    "none": IceType.NONE, "ohne": IceType.NONE, "kein": IceType.NONE,
    "cubes": IceType.CUBES, "wuerfel": IceType.CUBES, "würfel": IceType.CUBES, "eiswürfel": IceType.CUBES, "eiswuerfel": IceType.CUBES, "cube": IceType.CUBES,
    "crushed": IceType.CRUSHED, "crushed_ice": IceType.CRUSHED,
    "large_cube": IceType.LARGE_CUBE, "großer eiswürfel": IceType.LARGE_CUBE, "grosser eiswuerfel": IceType.LARGE_CUBE, "eisblock": IceType.LARGE_CUBE, "eiskugel": IceType.LARGE_CUBE,
}

BREW_METHOD_CANONICAL: dict[str, BrewMethod] = {
    "espresso": BrewMethod.ESPRESSO, "siebträger": BrewMethod.ESPRESSO, "siebtraeger": BrewMethod.ESPRESSO, "espressomaschine": BrewMethod.ESPRESSO,
    "fully_automatic": BrewMethod.FULLY_AUTOMATIC, "vollautomat": BrewMethod.FULLY_AUTOMATIC, "kaffeevollautomat": BrewMethod.FULLY_AUTOMATIC,
    "kapsel": BrewMethod.FULLY_AUTOMATIC, "kapselmaschine": BrewMethod.FULLY_AUTOMATIC, "capsule": BrewMethod.FULLY_AUTOMATIC,
    "filter": BrewMethod.FILTER, "filterkaffee": BrewMethod.FILTER, "handfilter": BrewMethod.FILTER, "pour_over": BrewMethod.FILTER, "v60": BrewMethod.FILTER,
    "french_press": BrewMethod.FRENCH_PRESS, "french press": BrewMethod.FRENCH_PRESS, "stempelkanne": BrewMethod.FRENCH_PRESS,
    "aeropress": BrewMethod.AEROPRESS,
    "moka": BrewMethod.MOKA, "bialetti": BrewMethod.MOKA, "herdkanne": BrewMethod.MOKA, "espressokocher": BrewMethod.MOKA,
    "cold_brew": BrewMethod.COLD_BREW, "cold brew": BrewMethod.COLD_BREW, "kaltbrühen": BrewMethod.COLD_BREW, "kaltbruehen": BrewMethod.COLD_BREW,
    "instant": BrewMethod.INSTANT, "löslich": BrewMethod.INSTANT, "loeslich": BrewMethod.INSTANT, "instantkaffee": BrewMethod.INSTANT,
}

GRIND_SIZE_CANONICAL: dict[str, GrindSize] = {
    "none": GrindSize.NONE, "ohne": GrindSize.NONE, "keiner": GrindSize.NONE,
    "extra_fine": GrindSize.EXTRA_FINE, "extrafein": GrindSize.EXTRA_FINE, "sehr fein": GrindSize.EXTRA_FINE,
    "fine": GrindSize.FINE, "fein": GrindSize.FINE,
    "medium": GrindSize.MEDIUM, "mittel": GrindSize.MEDIUM, "mittelfein": GrindSize.MEDIUM,
    "coarse": GrindSize.COARSE, "grob": GrindSize.COARSE,
}

MILK_STYLE_CANONICAL: dict[str, MilkStyle] = {
    "none": MilkStyle.NONE, "ohne": MilkStyle.NONE, "keine": MilkStyle.NONE,
    "warm": MilkStyle.WARM, "hot": MilkStyle.WARM, "heiß": MilkStyle.WARM, "heiss": MilkStyle.WARM, "steamed": MilkStyle.WARM,
    "foamed": MilkStyle.FOAMED, "milchschaum": MilkStyle.FOAMED, "aufgeschäumt": MilkStyle.FOAMED, "aufgeschaeumt": MilkStyle.FOAMED,
    "cold_foam": MilkStyle.COLD_FOAM, "cold foam": MilkStyle.COLD_FOAM,
    "cold": MilkStyle.COLD, "kalt": MilkStyle.COLD,
}

BOWL_PREP_STYLE_CANONICAL: dict[str, BowlPrepStyle] = {
    "cooked": BowlPrepStyle.COOKED, "gekocht": BowlPrepStyle.COOKED, "porridge": BowlPrepStyle.COOKED,
    "overnight": BowlPrepStyle.OVERNIGHT, "über nacht": BowlPrepStyle.OVERNIGHT, "ueber nacht": BowlPrepStyle.OVERNIGHT, "eingeweicht": BowlPrepStyle.OVERNIGHT,
    "baked": BowlPrepStyle.BAKED, "gebacken": BowlPrepStyle.BAKED,
    "blended": BowlPrepStyle.BLENDED, "gemixt": BowlPrepStyle.BLENDED, "püriert": BowlPrepStyle.BLENDED, "pueriert": BowlPrepStyle.BLENDED,
    "raw": BowlPrepStyle.RAW, "roh": BowlPrepStyle.RAW, "ohne kochen": BowlPrepStyle.RAW, "angerührt": BowlPrepStyle.RAW,
}

COCKTAIL_TECHNIQUE_CANONICAL: dict[str, CocktailTechnique] = {
    "shaken": CocktailTechnique.SHAKEN, "geschüttelt": CocktailTechnique.SHAKEN, "geschuettelt": CocktailTechnique.SHAKEN,
    "stirred": CocktailTechnique.STIRRED, "gerührt": CocktailTechnique.STIRRED, "geruehrt": CocktailTechnique.STIRRED,
    "built": CocktailTechnique.BUILT, "built_in_glass": CocktailTechnique.BUILT, "im glas": CocktailTechnique.BUILT, "gebaut": CocktailTechnique.BUILT,
    "blended": CocktailTechnique.BLENDED, "gemixt": CocktailTechnique.BLENDED, "püriert": CocktailTechnique.BLENDED, "frozen": CocktailTechnique.BLENDED,
    "layered": CocktailTechnique.LAYERED, "geschichtet": CocktailTechnique.LAYERED,
}

FLAVOR_NOTE_CANONICAL: dict[str, FlavorNote] = {
    "fruity": FlavorNote.FRUITY, "fruchtig": FlavorNote.FRUITY,
    "sour": FlavorNote.SOUR, "sauer": FlavorNote.SOUR, "säuerlich": FlavorNote.SOUR, "frisch": FlavorNote.SOUR,
    "sweet": FlavorNote.SWEET, "süß": FlavorNote.SWEET, "suess": FlavorNote.SWEET, "süss": FlavorNote.SWEET,
    "bitter": FlavorNote.BITTER, "herb": FlavorNote.BITTER,
    "herbal": FlavorNote.HERBAL, "kräuterig": FlavorNote.HERBAL, "kräutrig": FlavorNote.HERBAL, "kraeuterig": FlavorNote.HERBAL,
    "spicy": FlavorNote.SPICY, "würzig": FlavorNote.SPICY, "wuerzig": FlavorNote.SPICY, "scharf": FlavorNote.SPICY,
    "creamy": FlavorNote.CREAMY, "cremig": FlavorNote.CREAMY,
    "strong": FlavorNote.STRONG, "kräftig": FlavorNote.STRONG, "kraeftig": FlavorNote.STRONG, "stark": FlavorNote.STRONG,
}

# Kaffee: heiß, mit Eis oder kalt ohne Eis. Bowls: warm oder kalt.
CAFE_TEMPERATURE_CANONICAL: dict[str, str] = {
    "hot": "hot", "heiß": "hot", "heiss": "hot", "warm": "hot",
    "iced": "iced", "eiskalt": "iced", "auf eis": "iced",
    "chilled": "chilled", "cold": "chilled", "kalt": "chilled", "gekühlt": "chilled", "gekuehlt": "chilled",
}
BOWL_TEMPERATURE_CANONICAL: dict[str, str] = {
    "warm": "warm", "hot": "warm", "heiß": "warm", "heiss": "warm",
    "cold": "cold", "kalt": "cold", "chilled": "cold", "gekühlt": "cold", "gekuehlt": "cold", "room_temperature": "cold", "zimmertemperatur": "cold",
}


def _canonical(mapping: dict[str, Any], value: Any) -> Any:
    return mapping.get(str(value).strip().lower(), value)

CAFFEINE_LEVEL_CANONICAL: dict[str, CaffeineLevel] = {
    "none": CaffeineLevel.NONE, "ohne": CaffeineLevel.NONE, "kein": CaffeineLevel.NONE,
    "low": CaffeineLevel.LOW, "wenig": CaffeineLevel.LOW, "gering": CaffeineLevel.LOW,
    "high": CaffeineLevel.HIGH, "viel": CaffeineLevel.HIGH, "hoch": CaffeineLevel.HIGH, "stark": CaffeineLevel.HIGH,
}

STORAGE_METHOD_CANONICAL: dict[str, StorageMethod] = {
    "fridge": StorageMethod.FRIDGE, "kuehlschrank": StorageMethod.FRIDGE, "kühlschrank": StorageMethod.FRIDGE,
    "pantry": StorageMethod.PANTRY, "vorratsschrank": StorageMethod.PANTRY,
    "freezer": StorageMethod.FREEZER, "tiefkuehler": StorageMethod.FREEZER, "tiefkühler": StorageMethod.FREEZER,
}


class Ingredient(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    amount: float = Field(ge=0, le=100_000)
    unit: str = Field(min_length=1, max_length=32)


class MealDetails(BaseModel):
    cooking_method: str = Field(min_length=1, max_length=80)
    required_equipment: list[str] = Field(default_factory=list, max_length=20)
    prep_time_minutes: int = Field(ge=0, le=1_440)
    cook_time_minutes: int = Field(ge=0, le=1_440)
    meal_prep_friendly: bool = False
    fridge_life_days: int = Field(default=0, ge=0, le=365)
    freezable: bool = False
    spiciness_level: int = Field(default=1, ge=1, le=5)
    volume_index: VolumeIndex = VolumeIndex.MEDIUM
    served_temperature: ServingTemperature = ServingTemperature.HOT

    @field_validator("volume_index", mode="before")
    @classmethod
    def canonicalize_volume_index(cls, value: Any) -> Any:
        return VOLUME_INDEX_CANONICAL.get(str(value).strip().lower(), value)

    @field_validator("served_temperature", mode="before")
    @classmethod
    def canonicalize_served_temperature(cls, value: Any) -> Any:
        return MEAL_TEMPERATURE_CANONICAL.get(str(value).strip().lower(), value)


class BakingDetails(BaseModel):
    oven_temperature_c: int = Field(ge=0, le=350)
    oven_mode: OvenMode
    preheat_required: bool = True
    pan_type: str = Field(min_length=1, max_length=80)
    pan_size_cm: float = Field(gt=0, le=200)
    resting_time_minutes: int = Field(default=0, ge=0, le=10_080)
    cooling_time_minutes: int = Field(default=0, ge=0, le=10_080)
    dough_type: str = Field(min_length=1, max_length=80)
    special_techniques: list[str] = Field(default_factory=list, max_length=20)

    @field_validator("oven_mode", mode="before")
    @classmethod
    def canonicalize_oven_mode(cls, value: Any) -> Any:
        return OVEN_MODE_CANONICAL.get(str(value).strip().lower(), value)


class DrinkDetails(BaseModel):
    prep_method: DrinkPreparationMethod
    required_equipment: list[str] = Field(default_factory=list, max_length=20)
    served_temperature: ServingTemperature
    ice_type: IceType = IceType.NONE
    abv_percent: float = Field(default=0, ge=0, le=100)
    caffeine_level: CaffeineLevel = CaffeineLevel.NONE
    glass_type: str = Field(min_length=1, max_length=80)
    volume_ml: int = Field(gt=0, le=10_000)

    @field_validator("prep_method", mode="before")
    @classmethod
    def canonicalize_prep_method(cls, value: Any) -> Any:
        return DRINK_PREP_METHOD_CANONICAL.get(str(value).strip().lower(), value)

    @field_validator("served_temperature", mode="before")
    @classmethod
    def canonicalize_served_temperature(cls, value: Any) -> Any:
        return DRINK_TEMPERATURE_CANONICAL.get(str(value).strip().lower(), value)

    @field_validator("ice_type", mode="before")
    @classmethod
    def canonicalize_ice_type(cls, value: Any) -> Any:
        return ICE_TYPE_CANONICAL.get(str(value).strip().lower(), value)

    @field_validator("caffeine_level", mode="before")
    @classmethod
    def canonicalize_caffeine_level(cls, value: Any) -> Any:
        return CAFFEINE_LEVEL_CANONICAL.get(str(value).strip().lower(), value)

    @model_validator(mode="after")
    def refine_drink_details(self) -> "DrinkDetails":
        # If drink has ice cubes or crushed ice, it is served iced
        if self.ice_type in (IceType.CUBES, IceType.CRUSHED) and self.served_temperature in (ServingTemperature.CHILLED, ServingTemperature.ROOM_TEMPERATURE):
            self.served_temperature = ServingTemperature.ICED
        return self


class BasicDetails(BaseModel):
    yield_amount: float = Field(gt=0, le=100_000)
    yield_unit: str = Field(min_length=1, max_length=32)
    serving_size_amount: float = Field(gt=0, le=100_000)
    serving_size_unit: str = Field(min_length=1, max_length=32)
    storage_method: StorageMethod
    shelf_life_days: int = Field(ge=0, le=3_650)
    storage_tips: list[str] = Field(default_factory=list, max_length=20)
    component_type: str = Field(min_length=1, max_length=80)
    pairs_well_with: list[str] = Field(default_factory=list, max_length=50)
    resting_time_minutes: int = Field(default=0, ge=0, le=10_080)

    @field_validator("storage_method", mode="before")
    @classmethod
    def canonicalize_storage_method(cls, value: Any) -> Any:
        return STORAGE_METHOD_CANONICAL.get(str(value).strip().lower(), value)


class PreservingDetails(BaseModel):
    preservation_method: str = Field(min_length=1, max_length=80)
    storage_method: StorageMethod
    shelf_life_days: int = Field(ge=1, le=3_650)
    processing_time_minutes: int = Field(ge=0, le=10_080)

    @field_validator("storage_method", mode="before")
    @classmethod
    def canonicalize_storage_method(cls, value: Any) -> Any:
        return STORAGE_METHOD_CANONICAL.get(str(value).strip().lower(), value)


class CafeDetails(BaseModel):
    brew_method: BrewMethod = BrewMethod.ESPRESSO
    coffee_g: float = Field(default=0, ge=0, le=500)
    grind_size: GrindSize = GrindSize.NONE
    water_temperature_c: int = Field(default=0, ge=0, le=100)
    # Sekunden: 28 für Espresso, 240 für French Press, 50 400 für Cold Brew.
    brew_time_seconds: int = Field(default=0, ge=0, le=172_800)
    shots: int = Field(default=0, ge=0, le=6)
    milk_style: MilkStyle = MilkStyle.NONE
    served_temperature: Literal["hot", "iced", "chilled"] = "hot"
    ice_type: IceType = IceType.NONE
    glass_type: str = Field(default="Tasse", min_length=1, max_length=80)
    volume_ml: int = Field(default=200, gt=0, le=2_000)
    required_equipment: list[str] = Field(default_factory=list, max_length=20)

    _brew_method = field_validator("brew_method", mode="before")(lambda value: _canonical(BREW_METHOD_CANONICAL, value))
    _grind_size = field_validator("grind_size", mode="before")(lambda value: _canonical(GRIND_SIZE_CANONICAL, value))
    _milk_style = field_validator("milk_style", mode="before")(lambda value: _canonical(MILK_STYLE_CANONICAL, value))
    _served = field_validator("served_temperature", mode="before")(lambda value: _canonical(CAFE_TEMPERATURE_CANONICAL, value))
    _ice_type = field_validator("ice_type", mode="before")(lambda value: _canonical(ICE_TYPE_CANONICAL, value))

    @model_validator(mode="after")
    def iced_when_ice(self) -> "CafeDetails":
        if self.ice_type != IceType.NONE:
            self.served_temperature = "iced"
        return self


class BowlDetails(BaseModel):
    prep_style: BowlPrepStyle
    base: str = Field(min_length=1, max_length=80)
    liquid: str = Field(default="", max_length=80)
    soak_time_minutes: int = Field(default=0, ge=0, le=2_880)
    cook_time_minutes: int = Field(default=0, ge=0, le=240)
    oven_temperature_c: int = Field(default=0, ge=0, le=300)
    sweetness_level: int = Field(default=2, ge=1, le=3)
    served_temperature: Literal["warm", "cold"] = "cold"
    toppings: list[str] = Field(default_factory=list, max_length=20)
    container: str = Field(default="", max_length=80)
    meal_prep_friendly: bool = False
    fridge_life_days: int = Field(default=0, ge=0, le=14)

    _prep_style = field_validator("prep_style", mode="before")(lambda value: _canonical(BOWL_PREP_STYLE_CANONICAL, value))
    _served = field_validator("served_temperature", mode="before")(lambda value: _canonical(BOWL_TEMPERATURE_CANONICAL, value))

    @model_validator(mode="after")
    def overnight_needs_soaking(self) -> "BowlDetails":
        # „Über Nacht“ ohne Zeitangabe: übliche 8 Stunden, damit „Am Vorabend ansetzen“ korrekt erscheint.
        if self.prep_style == BowlPrepStyle.OVERNIGHT and self.soak_time_minutes == 0:
            self.soak_time_minutes = 480
        return self


class CocktailDetails(BaseModel):
    technique: CocktailTechnique
    base_spirit: str = Field(default="", max_length=80)
    abv_percent: float = Field(default=0, ge=0, le=80)
    glass_type: str = Field(default="Glas", min_length=1, max_length=80)
    volume_ml: int = Field(default=200, gt=0, le=2_000)
    ice_type: IceType = IceType.CUBES
    chill_glass: bool = False
    garnish: list[str] = Field(default_factory=list, max_length=10)
    flavor_notes: list[FlavorNote] = Field(default_factory=list, max_length=4)
    required_equipment: list[str] = Field(default_factory=list, max_length=20)

    _technique = field_validator("technique", mode="before")(lambda value: _canonical(COCKTAIL_TECHNIQUE_CANONICAL, value))
    _ice_type = field_validator("ice_type", mode="before")(lambda value: _canonical(ICE_TYPE_CANONICAL, value))

    @field_validator("flavor_notes", mode="before")
    @classmethod
    def canonicalize_flavor_notes(cls, value: Any) -> Any:
        # Unbekannte Noten fallen weg statt das ganze Rezept abzulehnen; höchstens vier, ohne Doppelte.
        if not isinstance(value, list):
            return value
        notes = [FLAVOR_NOTE_CANONICAL.get(str(item).strip().lower()) for item in value]
        return list(dict.fromkeys(note for note in notes if note is not None))[:4]


DETAIL_MODELS = {
    RecipeType.MEAL: MealDetails,
    RecipeType.BAKING: BakingDetails,
    RecipeType.DRINK: DrinkDetails,
    RecipeType.BASIC: BasicDetails,
    RecipeType.PRESERVING: PreservingDetails,
    RecipeType.CAFE: CafeDetails,
    RecipeType.BOWL: BowlDetails,
    RecipeType.COCKTAIL: CocktailDetails,
}


class NutritionItem(BaseModel):
    """One ingredient of the calculated breakdown, for the whole recipe. ``source``: "bls" or "off" (a food of the
    database), "estimate" (no fitting food, the values are estimated) or "none" (no energy, e.g. water and salt)."""

    name: str = Field(max_length=200)
    food: str | None = Field(default=None, max_length=300)
    source: str = Field(max_length=12)
    amount: float = Field(ge=0)
    unit: str = Field(max_length=4)
    kcal: float = Field(ge=0)
    protein: float = Field(ge=0)
    carbs: float = Field(ge=0)
    fat: float = Field(ge=0)


class RecipeNutrition(BaseModel):
    """Calculated by Forge (app.nutrition), per portion; a value is null when too many foods do not state it."""

    basis: str = Field(max_length=32)
    kcal: int = Field(ge=0, le=100_000)
    protein: float = Field(ge=0, le=10_000)
    carbs: float = Field(ge=0, le=10_000)
    fat: float = Field(ge=0, le=10_000)
    sugar: float | None = Field(default=None, ge=0)
    fiber: float | None = Field(default=None, ge=0)
    saturated: float | None = Field(default=None, ge=0)
    salt: float | None = Field(default=None, ge=0)
    items: list[NutritionItem] = Field(max_length=100)


class CookedWeight(BaseModel):
    """What the whole recipe weighs when it is cooked (app.cooked_weight), so a plate on the scale becomes portions."""

    basis: str = Field(max_length=32)
    grams: int = Field(gt=0, le=1_000_000)


class RecipeCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=2_000)
    recipe_type: RecipeType
    image_data: str | None = Field(default=None, max_length=15_000_000)
    servings: int = Field(gt=0, le=100)
    total_time_minutes: int = Field(ge=0, le=10_080)
    difficulty: Difficulty
    calories: int = Field(ge=0, le=100_000)
    protein_g: float = Field(ge=0, le=10_000)
    carbs_g: float = Field(ge=0, le=10_000)
    fat_g: float = Field(ge=0, le=10_000)
    ingredients: list[Ingredient] = Field(min_length=1, max_length=100)
    instructions: list[str] = Field(min_length=1, max_length=100)
    details: dict[str, Any]
    is_ai_generated: bool = False
    tags: list[str] = Field(default_factory=list, max_length=30)
    appliance: Appliance = Appliance.NONE
    nutrition: RecipeNutrition | None = None
    cooked_weight: CookedWeight | None = None

    @model_validator(mode="after")
    def validate_details_for_recipe_type(self):
        # Normalize German difficulty values to canonical DB values
        difficulty_map = {
            Difficulty.EINFACH: Difficulty.EASY,
            Difficulty.MITTEL: Difficulty.MEDIUM,
            Difficulty.SCHWER: Difficulty.HARD,
        }
        if self.difficulty in difficulty_map:
            self.difficulty = difficulty_map[self.difficulty]

        detail_model = DETAIL_MODELS[self.recipe_type]
        self.details = detail_model.model_validate(self.details).model_dump(mode="json")
        self.tags = sorted({tag.strip().lower() for tag in self.tags if tag.strip()})
        self.instructions = [step.strip() for step in self.instructions]
        if any(not step for step in self.instructions):
            raise ValueError("instructions cannot contain empty steps")
        return self


class RecipeSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str
    recipe_type: RecipeType
    image_data: str | None
    total_time_minutes: int
    difficulty: Difficulty
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    tags: list[str]
    appliance: Appliance = Appliance.NONE


class RecipeChatLine(BaseModel):
    """One message of a recipe's chat with Crave."""

    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=8000)


class RecipeChat(BaseModel):
    messages: list[RecipeChatLine] = Field(default_factory=list, max_length=400)


class RecipeListItem(BaseModel):
    """Lightweight list entry: carries a small thumbnail instead of the full-size image."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    description: str
    recipe_type: RecipeType
    thumbnail_data: str | None
    total_time_minutes: int
    difficulty: Difficulty
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    tags: list[str]
    appliance: Appliance = Appliance.NONE
    details: dict[str, Any] = Field(default_factory=dict)


class RecipeRead(RecipeSummary):
    servings: int
    nutrition: RecipeNutrition | None = None
    cooked_weight: CookedWeight | None = None
    ingredients: list[Ingredient]
    instructions: list[str]
    details: dict[str, Any]
    is_ai_generated: bool
    created_at: datetime