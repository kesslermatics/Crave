/**
 * Deutsche Bezeichnungen für die typabhängigen Rezept-Details (`details` aus dem Backend, siehe
 * backend/app/recipe_schemas.py). Einzige Quelle für Rezeptseite, Editor und Änderungsvergleich.
 */

export const DIFFICULTY_LABELS: Record<string, string> = { easy: "Einfach", medium: "Mittel", hard: "Anspruchsvoll" };

/** Werte der Auswahlfelder – das Backend speichert die englischen Schlüssel. */
export const ENUM_LABELS: Record<string, string> = {
    ...DIFFICULTY_LABELS, low: "Gering", high: "Hoch",
    hot: "Heiß", warm: "Warm", cold: "Kalt", iced: "Eiskalt", chilled: "Gekühlt", room_temperature: "Zimmertemperatur",
    conventional: "Ober-/Unterhitze", fan: "Umluft", hot_air: "Heißluft",
    blended: "Gemixt", shaken: "Geschüttelt", stirred: "Gerührt", brewed: "Gebrüht", steeped: "Ziehen lassen", built_in_glass: "Direkt im Glas",
    none: "Ohne", cubes: "Eiswürfel", crushed: "Crushed Ice", large_cube: "Großer Eiswürfel", fridge: "Kühlschrank", pantry: "Vorratsschrank", freezer: "Tiefkühler",
    // Café
    espresso: "Espresso (Siebträger)", fully_automatic: "Vollautomat / Kapsel", filter: "Filterkaffee", french_press: "French Press", aeropress: "AeroPress",
    moka: "Mokkakanne", cold_brew: "Cold Brew", instant: "Instant",
    extra_fine: "Extrafein", fine: "Fein", coarse: "Grob",
    foamed: "Milchschaum", cold_foam: "Cold Foam",
    // Oats & Bowls
    cooked: "Gekocht", overnight: "Über Nacht", baked: "Gebacken", raw: "Ohne Kochen",
    // Cocktails
    built: "Im Glas gebaut", layered: "Geschichtet",
    fruity: "Fruchtig", sour: "Sauer", sweet: "Süß", bitter: "Bitter", herbal: "Kräuterig", spicy: "Würzig", creamy: "Cremig", strong: "Kräftig",
};

export const DETAIL_LABELS: Record<string, string> = {
    // Mahlzeit
    cooking_method: "Zubereitungsart", required_equipment: "Geräte", prep_time_minutes: "Vorbereitung", cook_time_minutes: "Kochzeit",
    meal_prep_friendly: "Meal-Prep-geeignet", fridge_life_days: "Haltbarkeit (Kühlschrank)", freezable: "Einfrierbar", spiciness_level: "Schärfe",
    volume_index: "Sättigung", served_temperature: "Serviertemperatur",
    // Backen
    oven_temperature_c: "Ofentemperatur", oven_mode: "Ofenmodus", preheat_required: "Vorheizen", pan_type: "Form", pan_size_cm: "Formgröße",
    resting_time_minutes: "Ruhezeit", cooling_time_minutes: "Abkühlzeit", dough_type: "Teig / Basis", special_techniques: "Techniken",
    // Getränk
    prep_method: "Zubereitung", ice_type: "Eis", abv_percent: "Alkohol", caffeine_level: "Koffein", glass_type: "Glas", volume_ml: "Menge",
    // Grundrezept
    yield_amount: "Ergibt", yield_unit: "Einheit (Ergibt)", serving_size_amount: "Portionsgröße", serving_size_unit: "Einheit (Portion)",
    storage_method: "Aufbewahrung", shelf_life_days: "Haltbarkeit", storage_tips: "Aufbewahrungstipps", component_type: "Art", pairs_well_with: "Passt zu",
    // Einmachen
    preservation_method: "Methode", processing_time_minutes: "Verarbeitungszeit",
    // Café
    brew_method: "Zubereitung", coffee_g: "Kaffee", grind_size: "Mahlgrad", water_temperature_c: "Wassertemperatur", brew_time_seconds: "Brühzeit",
    shots: "Shots", milk_style: "Milch",
    // Oats & Bowls
    prep_style: "Zubereitung", base: "Basis", liquid: "Flüssigkeit", soak_time_minutes: "Einweichzeit", sweetness_level: "Süße", toppings: "Toppings", container: "Behälter",
    // Cocktails
    technique: "Technik", base_spirit: "Basis-Spirituose", chill_glass: "Glas vorkühlen", garnish: "Garnitur", flavor_notes: "Geschmack",
};

export const DETAIL_UNITS: Record<string, string> = {
    prep_time_minutes: "Min", cook_time_minutes: "Min", resting_time_minutes: "Min", cooling_time_minutes: "Min", processing_time_minutes: "Min",
    fridge_life_days: "Tage", shelf_life_days: "Tage", oven_temperature_c: "°C", pan_size_cm: "cm", volume_ml: "ml", abv_percent: "%",
    coffee_g: "g", water_temperature_c: "°C", brew_time_seconds: "Sek.", soak_time_minutes: "Min",
};

/** Wo etwas gelagert wird – passt hinter „3 Tage …“. */
export const STORAGE_PLACE: Record<string, string> = { fridge: "im Kühlschrank", pantry: "im Vorratsschrank", freezer: "im Tiefkühler" };

export const SPICINESS_LABELS = ["Mild", "Leicht scharf", "Mittelscharf", "Scharf", "Sehr scharf"];
export const SWEETNESS_LABELS = ["Kaum süß", "Leicht süß", "Süß"];
export const FLAVOR_NOTES = ["fruity", "sour", "sweet", "bitter", "herbal", "spicy", "creamy", "strong"] as const;

const numberFormat = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
export const formatNumber = (value: number) => numberFormat.format(value);

/** „3 Tage“, „2 Wochen“, „6 Monate“ – lange Haltbarkeiten in sinnvollen Einheiten. */
export function shelfLife(days: number) {
    if (days < 14) return `${days} ${days === 1 ? "Tag" : "Tage"}`;
    if (days < 60) return `${Math.round(days / 7)} Wochen`;
    if (days < 730) {
        const months = Math.round(days / 30);
        return `${months} ${months === 1 ? "Monat" : "Monate"}`;
    }
    return `${Math.round(days / 365)} Jahre`;
}

/** Brühzeit lesbar: „28 Sek.“, „4 Min.“, „14 Std.“ */
export function formatBrewTime(seconds: number) {
    if (seconds < 90) return `${Math.round(seconds)} Sek.`;
    if (seconds < 5400) return `${formatNumber(Math.round(seconds / 30) / 2)} Min.`;
    return `${formatNumber(Math.round(seconds / 1800) / 2)} Std.`;
}

/** Liest „28“, „28 s“, „4 min“, „4:30“ oder „14 h“ als Sekunden (ohne Einheit: Sekunden). */
export function parseBrewTime(raw: string) {
    const text = raw.trim().toLowerCase().replace(",", ".");
    const clock = text.match(/^(\d+):(\d{1,2})$/);
    if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
    const match = text.match(/^(\d+(?:\.\d+)?)\s*([a-zä.]*)$/);
    if (!match) return 0;
    const value = Number(match[1]);
    const unit = match[2].replace(/\.$/, "");
    if (["h", "std", "stunde", "stunden"].includes(unit)) return Math.round(value * 3600);
    if (["m", "min", "minute", "minuten"].includes(unit)) return Math.round(value * 60);
    return Math.round(value);
}

/** Muss man das Rezept am Vortag beginnen? (Overnight Oats, Cold Brew, Teig oder Kuchen, der lange ruht/kühlt) */
export function needsOvernight(details: Record<string, unknown> | undefined) {
    if (!details) return false;
    const read = (key: string) => Number(details[key]) || 0;
    return details.prep_style === "overnight"
        || read("brew_time_seconds") >= 6 * 3600
        || ["soak_time_minutes", "resting_time_minutes", "cooling_time_minutes"].some((key) => read(key) >= 360);
}
