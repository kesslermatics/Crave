"""Die Stadt des Imperiums (Reise, Phase 11): Viertel, Foodtruck-Stopps, große Projekte, Ruhm und Titel. Nur Daten und
reine Rechnungen ohne Datenbank, damit restaurant.py (die Simulation) und imperium.py (die Routen) sie beide nutzen
können, ohne sich gegenseitig zu importieren. Die Bilder malt backend/scripts/reise_stadt.py (liest diese Datei als
Literal).

Ein Viertel verändert, wie die Simulation eines Lokals rechnet (`district_demand`, `district_patience`): wie viele Gäste
kommen (volume), wie sie auf die Preisstufe reagieren (price), welche Küchen und Gerichte sie mögen (cuisines,
keywords: Treffer zählen über die Speisekarte, das Signature-Gericht doppelt), ob Vegetarisches, Desserts oder die Bar
ziehen (likes) und wie lange sie warten (patience: höher heißt ungeduldiger).
"""

from typing import Any

ALTSTADT = "altstadt"

DISTRICTS: list[dict[str, Any]] = [
    {"key": "altstadt", "name": "Altstadt", "short": "Altstadt", "price": 0, "lots": None, "color": "#f0b429",
     "guests": "Gemischt: Nachbarn, Touristen, Stammgäste.", "tip": "Hier läuft alles, was gut gekocht ist.",
     "volume": 1.0, "prices": [1.0, 1.0, 1.0], "patience": 1.0, "cuisines": [], "keywords": [], "match": 1.0, "miss": 1.0, "likes": {},
     "voice": "gemischte Gäste aus der Nachbarschaft und Touristen",
     "look": "a cosy old town street corner with half-timbered houses, cobblestones, a small fountain and warm lanterns"},
    {"key": "uni", "name": "Uni-Viertel", "short": "Uni", "price": 15_000, "lots": 3, "color": "#38bdf8",
     "guests": "Viele Studierende: wenig Geld, großer Hunger, mittags Ansturm.", "tip": "Günstig, schnell und gern vegetarisch.",
     "volume": 1.35, "prices": [1.3, 0.95, 0.55], "patience": 1.2, "cuisines": [], "keywords": [], "match": 1.0, "miss": 1.0,
     "likes": {"veggie": 0.15, "snack": 0.1},
     "voice": "Studierende mit wenig Geld und viel Hunger, locker im Ton",
     "look": "a lively university quarter with a red-brick lecture hall, bicycles leaning on a railing, a small kiosk and students with backpacks"},
    {"key": "hafen", "name": "Hafen", "short": "Hafen", "price": 25_000, "lots": 3, "color": "#0ea5e9",
     "guests": "Hafenarbeiter, Fischer und Ausflügler: rau, ehrlich, hungrig.", "tip": "Fisch und Deftiges, gern mit Aussicht.",
     "volume": 1.05, "prices": [1.1, 1.0, 0.8], "patience": 1.0, "cuisines": ["norddeutsch", "spanisch", "portugiesisch"],
     "keywords": ["fisch", "lachs", "garnele", "muschel", "matjes", "thunfisch", "kabeljau", "dorsch", "scholle", "hering", "calamari", "tintenfisch",
                  "forelle", "zander", "krabbe", "sushi", "ceviche", "moqueca", "paella"],
     "match": 1.35, "miss": 0.9, "likes": {},
     "voice": "raue, ehrliche Leute vom Hafen, Fischer und Ausflügler, norddeutsch knapp",
     "look": "a harbour quarter with red-brick warehouses, a crane, fishing boats at a wooden pier and a lighthouse in the distance"},
    {"key": "italien", "name": "Klein-Italien", "short": "Italien", "price": 35_000, "lots": 2, "color": "#16a34a",
     "guests": "Italienische Familien und alle, die Italien vermissen. Sie kennen das Original.", "tip": "Nur echte italienische Küche läuft hier richtig.",
     "volume": 1.0, "prices": [1.0, 1.05, 0.9], "patience": 1.0, "cuisines": ["italienisch"], "keywords": ["pasta", "risotto", "pizza", "tiramisu", "gnocchi", "ravioli"],
     "match": 1.45, "miss": 0.7, "likes": {"dessert": 0.05},
     "voice": "italienische Familien, die das Original kennen und streng sind, mit italienischen Ausrufen",
     "look": "a little Italy street with laundry lines between pastel houses, a red Vespa, green shutters and a tiny espresso bar"},
    {"key": "basar", "name": "Basarviertel", "short": "Basar", "price": 50_000, "lots": 2, "color": "#c2410c",
     "guests": "Händler, Familien, Nachtschwärmer – Gewürze liegen in der Luft.", "tip": "Orient, Levante und Indien laufen hier am besten.",
     "volume": 1.1, "prices": [1.15, 1.0, 0.8], "patience": 0.9,
     "cuisines": ["türkisch", "libanesisch", "levantinisch", "arabisch", "persisch", "iranisch", "marokkanisch", "nordafrikanisch", "indisch", "äthiopisch", "georgisch", "orientalisch"],
     "keywords": ["falafel", "hummus", "curry", "kebab", "tajine", "shakshuka", "baklava", "dal"], "match": 1.4, "miss": 0.8, "likes": {},
     "voice": "Händler, Familien und Nachtschwärmer aus dem Basarviertel, herzlich und laut",
     "look": "a bustling bazaar street with colourful awnings, sacks of spices, hanging brass lanterns and a small dome"},
    {"key": "fernost", "name": "Fernost-Viertel", "short": "Fernost", "price": 70_000, "lots": 2, "color": "#dc2626",
     "guests": "Kenner aus Japan, China, Korea, Vietnam und Thailand – und viele Fans.", "tip": "Asiatische Küchen mit Echtheit.",
     "volume": 1.1, "prices": [1.05, 1.0, 0.9], "patience": 1.1,
     "cuisines": ["japanisch", "chinesisch", "sichuanesisch", "kantonesisch", "koreanisch", "vietnamesisch", "thailändisch", "thai", "asiatisch"],
     "keywords": ["ramen", "sushi", "pho", "bibimbap", "dumpling", "wok", "curry", "tempura", "jiaozi", "bao"], "match": 1.4, "miss": 0.8, "likes": {},
     "voice": "Kenner asiatischer Küchen und begeisterte Fans, präzise im Urteil",
     "look": "an East Asian quarter with a red gate, paper lanterns over the street, a small noodle bar and neon-free warm lights"},
    {"key": "latino", "name": "Barrio Latino", "short": "Latino", "price": 90_000, "lots": 2, "color": "#f97316",
     "guests": "Musik auf der Straße, Familien aus Mexiko bis Argentinien, lange Abende.", "tip": "Lateinamerika und Spanien, gern zum Teilen.",
     "volume": 1.1, "prices": [1.1, 1.0, 0.85], "patience": 0.9,
     "cuisines": ["mexikanisch", "peruanisch", "brasilianisch", "argentinisch", "spanisch", "kubanisch", "kolumbianisch", "lateinamerikanisch"],
     "keywords": ["taco", "empanada", "ceviche", "churro", "paella", "asado", "feijoada", "tortilla"], "match": 1.4, "miss": 0.8, "likes": {"getraenk": 0.1},
     "voice": "Familien und Nachtschwärmer aus Lateinamerika und Spanien, warm und laut, mit spanischen Ausrufen",
     "look": "a colourful latin quarter with bright painted facades, a guitar player on a corner, string lights and a small plaza"},
    {"key": "szene", "name": "Szeneviertel", "short": "Szene", "price": 120_000, "lots": 3, "color": "#ec4899",
     "guests": "Kreative, Foodies, Influencer. Neu und mutig schlägt sicher und brav.", "tip": "Kreative Karten, Bar und Desserts ziehen.",
     "volume": 1.15, "prices": [0.9, 1.0, 1.1], "patience": 1.0, "cuisines": ["fusion"], "keywords": ["fusion", "bowl", "tonic", "matcha"],
     "match": 1.15, "miss": 1.0, "likes": {"getraenk": 0.12, "dessert": 0.08, "chemistry": 0.04},
     "voice": "Kreative, Foodies und Influencer, trendbewusst und mit Social-Media-Sprache",
     "look": "a hip creative quarter with graffiti murals, a converted factory with big windows, a rooftop bar and plants in crates"},
    {"key": "banken", "name": "Bankenviertel", "short": "Banken", "price": 180_000, "lots": 3, "color": "#64748b",
     "guests": "Business-Lunch zwischen zwei Meetings: zahlen viel, warten nie.", "tip": "Tempo und Qualität, die Preisstufe darf hoch sein.",
     "volume": 1.25, "prices": [0.7, 1.0, 1.35], "patience": 2.0, "cuisines": [], "keywords": [], "match": 1.0, "miss": 1.0, "likes": {},
     "voice": "Leute aus dem Bankenviertel beim Business-Lunch, knapp, kritisch und in Eile",
     "look": "a financial district with glass skyscrapers, a neat plaza with trimmed trees and a small elegant lunch spot at street level"},
    {"key": "villen", "name": "Villenviertel", "short": "Villen", "price": 300_000, "lots": 2, "color": "#d4a72c", "needs_rank": 10,
     "guests": "Wenige, aber sehr anspruchsvolle Gäste. Hier zählen nur Gourmet und Sterne.", "tip": "Nur Spitzenqualität lohnt sich – dann aber richtig.",
     "volume": 0.65, "prices": [0.5, 0.85, 1.6], "patience": 1.2, "cuisines": [], "keywords": [], "match": 1.0, "miss": 1.0, "likes": {"gourmet": 0.35},
     "voice": "anspruchsvolle Gäste aus dem Villenviertel, höflich, verwöhnt und sehr genau",
     "look": "an elegant villa quarter with white mansions behind wrought-iron gates, tall hedges, a gravel drive and a small fountain"},
]
DISTRICT_BY_KEY: dict[str, dict[str, Any]] = {district["key"]: district for district in DISTRICTS}

# A new restaurant in a district costs euro instead of Safran; a branch (Filiale) copies a running restaurant.
DISTRICT_OPEN_PRICE = 4_000
BRANCH_PRICE = 2_500           # plus 1.500 € for every level of the original above Imbiss (the branch starts one level lower)
BRANCH_REPUTATION = 0.8        # a branch starts with this share of the original's reputation

# Geschäftsführung: one per district, a person promoted from the team; empties the registers, decides events, hires.
MANAGER_FEE = 0.08
MANAGER_POLICIES = {"sicher": "Sicher – lieber kein Risiko", "mutig": "Mutig – große Chancen nutzen", "sparsam": "Sparsam – so wenig ausgeben wie möglich"}

# The food truck: a stop for every day of the week (or a driver who picks the best one), 2–4 dishes from the collection.
TRUCK_PRICE = 2_000
TRUCK_LEVELS = [
    {"name": "Kleiner Truck", "dishes": 2, "guests": 40, "cost": 0},
    {"name": "Truck mit Grill", "dishes": 3, "guests": 70, "cost": 6_000},
    {"name": "Großer Truck mit Bar", "dishes": 4, "guests": 110, "cost": 18_000},
]
TRUCK_MAX = 3
DRIVER_WAGE = 60               # euro a day for a driver who picks the best stop himself
TRUCK_PLATE = 9                # euro per plate at the truck
TRUCK_COSTS = 0.4              # share for ingredients and fuel
TRUCK_STOPS: list[dict[str, Any]] = [
    {"key": "wochenmarkt", "name": "Wochenmarkt", "days": [1, 4, 5], "crowd": 1.0, "likes": ["snack", "vorspeise"], "text": "Dienstag, Freitag, Samstag: Leute mit Zeit und Appetit."},
    {"key": "campus", "name": "Uni-Campus", "days": [0, 1, 2, 3, 4], "crowd": 1.2, "likes": ["snack", "hauptgang"], "veggie": True, "text": "Werktags: viele, schnell, günstig, gern vegetarisch."},
    {"key": "buero", "name": "Bürohöfe", "days": [0, 1, 2, 3, 4], "crowd": 0.9, "likes": ["hauptgang"], "rich": True, "text": "Werktags mittags: zahlen gut, haben keine Zeit."},
    {"key": "stadion", "name": "Stadion", "days": [5], "crowd": 1.8, "likes": ["snack"], "text": "Samstag, Spieltag: Massen, die etwas auf die Hand wollen."},
    {"key": "park", "name": "Stadtpark", "days": [5, 6], "crowd": 1.2, "likes": ["dessert", "getraenk", "snack"], "text": "Am Wochenende: Familien, Eis und Limo."},
    {"key": "hafenfest", "name": "Hafenpromenade", "days": [4, 5, 6], "crowd": 1.1, "likes": ["snack", "hauptgang"], "keywords": ["fisch", "garnele", "lachs"], "text": "Freitag bis Sonntag: Spaziergänger und Fischliebhaber."},
    {"key": "feierabend", "name": "Feierabendmarkt", "days": [2, 3], "crowd": 1.0, "likes": ["getraenk", "snack", "vorspeise"], "text": "Mittwoch und Donnerstag abends: ein Glas und etwas dazu."},
    {"key": "weihnachtsmarkt", "name": "Weihnachtsmarkt", "days": [0, 1, 2, 3, 4, 5, 6], "months": [11, 12], "crowd": 2.0, "likes": ["getraenk", "dessert", "snack"], "text": "Im Advent jeden Tag: Glühwein-Laune, alle wollen etwas Warmes."},
]
STOP_BY_KEY = {stop["key"]: stop for stop in TRUCK_STOPS}
WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]

# Street-Food-Festival: once a month a real cooking contest with a theme, for everyone with a truck.
FESTIVAL_THEMES = [
    "Etwas Warmes für kalte Hände", "Liebe geht durch den Magen", "Grün, frisch, knackig", "Alles aus einer Pfanne",
    "Street-Food aus aller Welt", "Feuer und Rauch", "Sommer auf die Hand", "Süßes zum Mitnehmen",
    "Herbst im Brötchen", "Schärfe mit Tiefe", "Wohlfühlessen", "Festlich, aber auf die Hand",
]
FESTIVAL_RIVALS = [
    {"name": "Die Taco-Brüder", "emoji": "🌮"}, {"name": "Wok'n'Roll", "emoji": "🥡"}, {"name": "Günthers Grillmobil", "emoji": "🔥", "guenther": True},
]
FESTIVAL_PRIZES = [(3_000, 80, "gold"), (1_500, 50, "silber"), (800, 30, "bronze"), (200, 10, None)]

# Great projects: landmarks on the city map, built in real hours, each working on the whole empire.
PROJECTS: list[dict[str, Any]] = [
    {"key": "markthalle", "name": "Markthalle", "price": 40_000, "hours": 24, "text": "Deine eigene Lieferkette: 5 Prozentpunkte weniger Wareneinsatz in allen Lokalen.",
     "look": "a grand old market hall with a glass roof, arched iron windows and crates of vegetables at the entrance"},
    {"key": "zentralkueche", "name": "Zentralküche", "price": 60_000, "hours": 36, "text": "Vorbereitung für alle: Jede Küche schafft 15 % mehr.",
     "look": "a modern central kitchen building with big steaming vents, a loading dock and a delivery van"},
    {"key": "manufaktur", "name": "Manufaktur", "price": 50_000, "hours": 24, "text": "Eigene Rösterei und Bäckerei: 6 % mehr Umsatz in allen Lokalen.",
     "look": "a charming brick manufactory with a coffee roaster chimney, a bakery window with loaves and sacks of coffee beans"},
    {"key": "akademie", "name": "Akademie", "price": 80_000, "hours": 48, "text": "Neue Leute fangen eine Stufe höher an, und die Kochschule kostet 20 % weniger.",
     "look": "a stately academy building with columns, a bell tower and a small herb garden in front"},
    {"key": "studio", "name": "Fernsehstudio", "price": 100_000, "hours": 48, "text": "Deine eigene Kochshow: jede Woche eine Folge, live mit Chat.",
     "look": "a television studio building with a big ON AIR lamp without letters, satellite dishes on the roof and a red carpet entrance"},
    {"key": "flaggschiff", "name": "Das Flaggschiff", "price": 750_000, "hours": 96, "needs": "villen",
     "text": "Ein Haus nur für deine Goldkarten im Villenviertel. Drei Sterne hier sind der höchste Titel im Spiel.",
     "look": "a magnificent glass-and-stone fine-dining palace with a golden roof, tall arched windows glowing warmly, a long stair and torches"},
]
PROJECT_BY_KEY = {project["key"]: project for project in PROJECTS}
SCHOOL_DISCOUNT = 0.8          # Akademie: Kochschule courses cost this share

# Ruhm: grows with wishes, festivals, the show, crowns and the finale; every level brings guests everywhere.
FAME_LEVELS = [(0, "Unbekannt"), (100, "Lokal bekannt"), (300, "Stadtgespräch"), (700, "Überregional"), (1_500, "Berühmt"), (3_000, "Legende der Stadt")]
FAME_DEMAND = 0.04

# A district's wish: a real station; cooked well it brings the whole district a week of more guests.
WISHES: dict[str, list[str]] = {
    "altstadt": ["ein Gericht wie bei Oma, nur besser", "etwas Festliches für den Sonntag", "ein Klassiker der deutschen Küche"],
    "uni": ["ein sattmachendes vegetarisches Hauptgericht unter 4 € Wareneinsatz", "etwas Schnelles in 20 Minuten", "ein Gericht, das man aus einer Schüssel isst"],
    "hafen": ["ein richtig gutes Fischgericht", "etwas Deftiges nach der Schicht", "Meeresfrüchte, wie man sie am Hafen erwartet"],
    "italien": ["eine Pasta, wie Nonna sie machen würde", "ein Risotto ohne Abkürzung", "ein italienisches Dessert"],
    "basar": ["ein Gericht mit selbst gerösteten Gewürzen", "Mezze zum Teilen", "ein Curry mit Tiefe"],
    "fernost": ["eine Brühe, die man nicht vergisst", "etwas aus dem Wok mit Wok-Hei", "Teigtaschen von Hand"],
    "latino": ["etwas zum Teilen für einen langen Abend", "ein Gericht mit selbst gemachter Salsa", "ein Gericht vom Grill"],
    "szene": ["ein Gericht, das es so noch nicht gab", "ein Teller, der auf jedem Foto knallt", "ein alkoholfreier Drink mit Wow"],
    "banken": ["ein Business-Lunch, der in 10 Minuten am Tisch ist", "etwas Leichtes, das trotzdem satt macht", "ein Teller wie im Sternehaus"],
    "villen": ["ein Vorspeisenteller auf Sterneniveau", "ein Dessert, das man nie vergisst", "ein Hauptgang mit einer klassischen Sauce"],
}
WISH_DAYS = 7
WISH_PASS = 70
WISH_BOOST = 1.2
WISH_FAME = 25

# Die Kochshow: a weekly episode once the studio stands; a live chat runs while you cook.
SHOW_FAME = 0.02               # fame per viewer
SHOW_BOOST = 1.1               # guests everywhere for two days after an episode
SHOW_BOOST_HOURS = 48

# Das Kochbuch: the best dishes of the Reise as a printable book, for euro.
COOKBOOK_PRICE = 2_500
COOKBOOK_RECIPES = 20

# Günther Gastro GmbH: crowns per district, his chain grows with yours, a three-course finale.
GUENTHER_EXTRA_SHOPS_PER_DISTRICT = 1
GUENTHER_SHOPS_MAX = 8
CROWN_FAME = 50
FINALE_CROWNS = 4
FINALE_COURSES = [("vorspeise", "Vorspeise"), ("hauptgang", "Hauptgang"), ("dessert", "Dessert")]
FINALE_RETRY_DAYS = 7
FINALE_FAME = 300
FINALE_DEMAND = 0.1            # his former guests come to you, everywhere

TITLES = [
    {"key": "gastronom", "name": "Gastronom", "text": "Ein zweites Viertel gehört dir."},
    {"key": "baron", "name": "Gastro-Baron", "text": "In jedem Viertel steht ein Lokal von dir."},
    {"key": "bezwinger", "name": "Bezwinger Günthers", "text": "Das große Menü-Duell gewonnen."},
    {"key": "koenig", "name": "König der Stadt", "text": "Alle Kronen der Stadt gehören dir."},
    {"key": "legende", "name": "Legende", "text": "Das Flaggschiff hat drei Sterne."},
]
EXTRA_MILESTONES = [(1_000_000, 150), (10_000_000, 200)]


def fame_level(fame: float) -> tuple[int, str, int | None]:
    """The fame level (index, name) and the fame needed for the next one."""
    index = max(position for position, (needed, _) in enumerate(FAME_LEVELS) if fame >= needed)
    following = FAME_LEVELS[index + 1][0] if index + 1 < len(FAME_LEVELS) else None
    return index, FAME_LEVELS[index][1], following


def matches(district: dict[str, Any], dish: dict[str, Any]) -> bool:
    """Does a dish (title, cuisine) fit the district's taste?"""
    cuisine = str(dish.get("cuisine") or "").lower()
    title = str(dish.get("title") or "").lower()
    return (bool(cuisine) and any(word in cuisine for word in district["cuisines"])) or any(word in title for word in district["keywords"])


def district_demand(district_key: str, price_tier: int, level: int, dishes: list[dict[str, Any]], chemistry: float | None) -> float:
    """How the district's guests take to this restaurant: volume, price, cuisine (share of matching dishes, the
    signature twice) and what they especially like on a menu."""
    district = DISTRICT_BY_KEY.get(district_key) or DISTRICT_BY_KEY[ALTSTADT]
    factor = district["volume"] * district["prices"][max(0, min(2, price_tier))]
    if district["cuisines"] or district["keywords"]:
        weights = [2 if dish.get("signature") else 1 for dish in dishes] or [1]
        hits = sum(weight for dish, weight in zip(dishes, weights) if matches(district, dish))
        share = hits / sum(weights)
        factor *= district["miss"] + (district["match"] - district["miss"]) * share
    likes = district["likes"]
    if likes.get("veggie") and any(dish.get("veggie") for dish in dishes):
        factor *= 1 + likes["veggie"]
    for course in ("snack", "dessert", "getraenk"):
        if likes.get(course) and any(dish.get("course") == course for dish in dishes):
            factor *= 1 + likes[course]
    if likes.get("chemistry") and chemistry is not None:
        factor *= 1 + likes["chemistry"] * (chemistry - 5)
    if likes.get("gourmet"):
        factor *= 1 + likes["gourmet"] * (1 if level >= 4 else -1)
    return max(0.2, factor)


def district_patience(district_key: str) -> float:
    return (DISTRICT_BY_KEY.get(district_key) or DISTRICT_BY_KEY[ALTSTADT])["patience"]
