"""Stable vocabulary used by recipe records and API payloads."""

from enum import StrEnum
from typing import Literal, get_args

# Supermarket sections for shopping list entries (shared by AI parsing and persistence).
ShoppingSection = Literal["produce", "chilled", "meat_fish", "bakery", "pantry", "frozen", "drinks", "other"]
SHOPPING_SECTIONS: tuple[str, ...] = get_args(ShoppingSection)


class RecipeType(StrEnum):
    MEAL = "meal"
    BAKING = "baking"
    DRINK = "drink"
    BASIC = "basic"
    PRESERVING = "preserving"
    # Kaffee- und Espressogetränke (ohne Alkohol).
    CAFE = "cafe"
    # Porridge, Overnight Oats, Bircher, Chia Pudding, Smoothie- und Joghurt-Bowls.
    BOWL = "bowl"
    # Alkoholische Mixgetränke und alkoholfreie Mocktails.
    COCKTAIL = "cocktail"


class Appliance(StrEnum):
    """Kitchen machine a recipe is written for (steps then contain machine settings like "10 Sek./Stufe 5")."""

    NONE = "none"
    THERMOMIX = "thermomix"
    MONSIEUR_CUISINE = "monsieur_cuisine"


class Difficulty(StrEnum):
    EASY = "easy"
    MEDIUM = "medium"
    HARD = "hard"
    EINFACH = "einfach"
    MITTEL = "mittel"
    SCHWER = "schwer"


class VolumeIndex(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    GERING = "gering"
    MITTEL = "mittel"
    HOCH = "hoch"


class ServingTemperature(StrEnum):
    HOT = "hot"
    WARM = "warm"
    COLD = "cold"
    ICED = "iced"
    CHILLED = "chilled"
    ROOM_TEMPERATURE = "room_temperature"
    HEISS = "heiss"
    KALT = "kalt"
    EISKALT = "eiskalt"
    GEKUEHLT = "gekuehlt"
    ZIMMERTEMPERATUR = "zimmertemperatur"


class OvenMode(StrEnum):
    CONVENTIONAL = "conventional"
    FAN = "fan"
    HOT_AIR = "hot_air"
    OBER_UNTERHITZE = "ober_unterhitze"
    UMLUFT = "umluft"
    HEISSLUFT = "heissluft"


class DrinkPreparationMethod(StrEnum):
    BLENDED = "blended"
    SHAKEN = "shaken"
    STIRRED = "stirred"
    BREWED = "brewed"
    STEEPED = "steeped"
    BUILT_IN_GLASS = "built_in_glass"
    PUERIERT = "pueriert"
    GESCHUETTELT = "geschuettelt"
    GERUEHRT = "geruehrt"
    GEBRUEHT = "gebrueht"
    GEZOGEN = "gezogen"
    IM_GLAS = "im_glas"


class IceType(StrEnum):
    NONE = "none"
    CUBES = "cubes"
    CRUSHED = "crushed"
    LARGE_CUBE = "large_cube"
    OHNE = "ohne"
    WUERFEL = "wuerfel"


class CaffeineLevel(StrEnum):
    NONE = "none"
    LOW = "low"
    HIGH = "high"
    KEIN = "kein"
    WENIG = "wenig"
    VIEL = "viel"


class StorageMethod(StrEnum):
    FRIDGE = "fridge"
    PANTRY = "pantry"
    FREEZER = "freezer"
    KUEHLSCHRANK = "kuehlschrank"
    VORRATSSCHRANK = "vorratsschrank"
    TIEFKUEHLER = "tiefkuehler"


class BrewMethod(StrEnum):
    ESPRESSO = "espresso"  # Siebträger
    FULLY_AUTOMATIC = "fully_automatic"  # Vollautomat oder Kapselmaschine
    FILTER = "filter"
    FRENCH_PRESS = "french_press"
    AEROPRESS = "aeropress"
    MOKA = "moka"
    COLD_BREW = "cold_brew"
    INSTANT = "instant"


class GrindSize(StrEnum):
    NONE = "none"  # Vollautomat, Kapseln, Instant
    EXTRA_FINE = "extra_fine"
    FINE = "fine"
    MEDIUM = "medium"
    COARSE = "coarse"


class MilkStyle(StrEnum):
    NONE = "none"
    WARM = "warm"
    FOAMED = "foamed"
    COLD_FOAM = "cold_foam"
    COLD = "cold"


class BowlPrepStyle(StrEnum):
    COOKED = "cooked"  # Porridge
    OVERNIGHT = "overnight"
    BAKED = "baked"
    BLENDED = "blended"  # Smoothie-Bowl
    RAW = "raw"  # Bircher, Granola-, Joghurt-Bowls


class CocktailTechnique(StrEnum):
    SHAKEN = "shaken"
    STIRRED = "stirred"
    BUILT = "built"  # direkt im Glas
    BLENDED = "blended"
    LAYERED = "layered"


class FlavorNote(StrEnum):
    FRUITY = "fruity"
    SOUR = "sour"
    SWEET = "sweet"
    BITTER = "bitter"
    HERBAL = "herbal"
    SPICY = "spicy"
    CREAMY = "creamy"
    STRONG = "strong"
