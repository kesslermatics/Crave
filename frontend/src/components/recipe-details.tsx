"use client";

import { motion } from "framer-motion";
import {
    Bean, Blender, Boxes, Cake, Candy, Check, Citrus, Coffee, Container, CookingPot, Droplets, Flame, GlassWater, Hourglass, Layers, Leaf, LucideIcon, Martini,
    Milk, Moon, Refrigerator, Scale, Snowflake, Sparkles, Thermometer, ThermometerSnowflake, ThermometerSun, Timer, Utensils, Wheat, Wine, WineOff,
} from "lucide-react";

import { formatQuantity } from "@/lib/amount";
import { formatDuration } from "@/lib/duration";
import { ENUM_LABELS, SPICINESS_LABELS, STORAGE_PLACE, SWEETNESS_LABELS, formatBrewTime, formatNumber, needsOvernight, shelfLife } from "@/lib/recipe-details";

type RecipeLike = { recipe_type: string; details: Record<string, unknown> };

type PrepItem = { icon: LucideIcon; title: string; detail?: string; value?: string };
type Fact = { icon: LucideIcon; label: string; value: string; note?: string; scale?: { level: number; max: number; kind: "flames" | "bars" } };
type Badge = { icon: LucideIcon; label: string };
type Phase = { label: string; minutes: number };
type FactList = { icon: LucideIcon; title: string; items: string[]; style: "chips" | "bullets" };
type FactSet = { facts: Fact[]; badges: Badge[]; phases: Phase[]; lists: FactList[] };

const ease = [0.22, 1, 0.36, 1] as const;
const label = (value: string) => ENUM_LABELS[value] ?? value;

/** Liest das lose typisierte `details`-Objekt mit sicheren Standardwerten. */
function reader(details: Record<string, unknown>) {
    return {
        num: (key: string) => { const value = Number(details[key]); return Number.isFinite(value) ? value : 0; },
        str: (key: string) => typeof details[key] === "string" ? (details[key] as string).trim() : "",
        bool: (key: string) => details[key] === true,
        list: (key: string) => Array.isArray(details[key]) ? (details[key] as unknown[]).map((item) => String(item).trim()).filter(Boolean) : [],
    };
}

/** Was man vor dem ersten Schritt bereitstellen sollte: Ofen, Form, Glas, Eis und Geräte. */
function prepFor(recipe: RecipeLike) {
    const d = reader(recipe.details);
    const items: PrepItem[] = [];
    // Glas und Eis – gleich für alle Getränkearten.
    const drinkware = (icon: LucideIcon, detail: string) => {
        const glass = d.str("glass_type");
        const volume = d.num("volume_ml");
        if (glass || volume) items.push({ icon, title: glass || "Glas", detail, value: volume ? `${formatNumber(volume)} ml` : undefined });
        const ice = d.str("ice_type");
        if (ice && ice !== "none") items.push({ icon: Snowflake, title: label(ice), detail: "bereitlegen" });
    };
    if (recipe.recipe_type === "baking") {
        const temperature = d.num("oven_temperature_c");
        if (temperature > 0) items.push({ icon: ThermometerSun, title: d.bool("preheat_required") ? "Ofen vorheizen" : "Ofen", detail: label(d.str("oven_mode")) || undefined, value: `${temperature} °C` });
        const pan = d.str("pan_type");
        const size = d.num("pan_size_cm");
        if (pan || size) items.push({ icon: Cake, title: pan || "Backform", detail: "Form vorbereiten", value: size ? `${formatNumber(size)} cm` : undefined });
    }
    if (recipe.recipe_type === "drink") drinkware(d.num("abv_percent") > 0 ? Martini : GlassWater, "pro Glas");
    if (recipe.recipe_type === "cafe") {
        const brewSeconds = d.num("brew_time_seconds");
        if (brewSeconds >= 6 * 3600) items.push({ icon: Moon, title: "Am Vorabend ansetzen", detail: label(d.str("brew_method")) || undefined, value: formatBrewTime(brewSeconds) });
        const coffee = d.num("coffee_g");
        const grind = d.str("grind_size");
        if (coffee > 0) items.push({ icon: Bean, title: "Kaffee abwiegen", detail: grind && grind !== "none" ? `${label(grind)} gemahlen` : undefined, value: `${formatNumber(coffee)} g` });
        const water = d.num("water_temperature_c");
        if (water > 0) items.push({ icon: Thermometer, title: "Wasser erhitzen", value: `${water} °C` });
        const milkStep: Record<string, string> = { warm: "Milch erwärmen", foamed: "Milch aufschäumen", cold_foam: "Cold Foam aufschlagen" };
        if (milkStep[d.str("milk_style")]) items.push({ icon: Milk, title: milkStep[d.str("milk_style")] });
        drinkware(Coffee, "pro Getränk");
    }
    if (recipe.recipe_type === "bowl") {
        const soak = d.num("soak_time_minutes");
        const base = d.str("base");
        const liquid = d.str("liquid");
        // Der wichtigste Hinweis: Overnight Oats muss man am Abend vorher ansetzen.
        if (d.str("prep_style") === "overnight" || soak >= 360) items.push({ icon: Moon, title: "Am Vorabend ansetzen", detail: base && liquid ? `${base} in ${liquid} einweichen` : "über Nacht im Kühlschrank ziehen lassen", value: soak ? formatDuration(soak) : undefined });
        else if (soak > 0) items.push({ icon: Hourglass, title: "Quellen lassen", detail: base || undefined, value: formatDuration(soak) });
        const oven = d.num("oven_temperature_c");
        if (oven > 0) items.push({ icon: ThermometerSun, title: "Ofen vorheizen", value: `${oven} °C` });
        if (d.str("container")) items.push({ icon: GlassWater, title: d.str("container"), detail: "bereitstellen" });
    }
    if (recipe.recipe_type === "cocktail") drinkware(Martini, d.bool("chill_glass") ? "im Gefrierfach vorkühlen" : "pro Drink");
    return { items, equipment: d.list("required_equipment") };
}

/** Die Eigenschaften je Rezepttyp – ausgewählt und zusammengefasst statt aller Felder untereinander. */
function factsFor(recipe: RecipeLike): FactSet {
    const d = reader(recipe.details);
    const set: FactSet = { facts: [], badges: [], phases: [], lists: [] };
    const storage = (daysKey: string, place: string) => {
        const days = d.num(daysKey);
        if (days > 0) set.facts.push({ icon: place === "im Tiefkühler" ? Snowflake : Refrigerator, label: "Haltbarkeit", value: shelfLife(days), note: place });
    };
    const wait = (key: string, title: string, icon: LucideIcon) => {
        const minutes = d.num(key);
        if (minutes > 0) set.facts.push({ icon, label: title, value: formatDuration(minutes) });
    };

    switch (recipe.recipe_type) {
        case "meal": {
            set.phases = [{ label: "Vorbereitung", minutes: d.num("prep_time_minutes") }, { label: "Kochen", minutes: d.num("cook_time_minutes") }].filter((phase) => phase.minutes > 0);
            if (d.str("cooking_method")) set.facts.push({ icon: CookingPot, label: "Zubereitung", value: d.str("cooking_method") });
            const spice = Math.min(5, Math.max(1, Math.round(d.num("spiciness_level") || 1)));
            set.facts.push({ icon: Flame, label: "Schärfe", value: SPICINESS_LABELS[spice - 1], scale: { level: spice, max: 5, kind: "flames" } });
            const volume = d.str("volume_index");
            const level = volume === "low" ? 1 : volume === "high" ? 3 : 2;
            set.facts.push({ icon: Scale, label: "Sättigung", value: ["Leicht", "Mittel", "Sehr sättigend"][level - 1], scale: { level, max: 3, kind: "bars" } });
            const served = d.str("served_temperature");
            if (served) set.facts.push({ icon: served === "cold" ? ThermometerSnowflake : Thermometer, label: "Serviert", value: label(served) });
            storage("fridge_life_days", STORAGE_PLACE.fridge);
            if (d.bool("meal_prep_friendly")) set.badges.push({ icon: Boxes, label: "Meal-Prep-geeignet" });
            if (d.bool("freezable")) set.badges.push({ icon: Snowflake, label: "Einfrierbar" });
            break;
        }
        case "baking":
            if (d.str("dough_type")) set.facts.push({ icon: Layers, label: "Teig / Basis", value: d.str("dough_type") });
            wait("resting_time_minutes", "Ruhezeit", Hourglass);
            wait("cooling_time_minutes", "Abkühlen", Timer);
            if (d.list("special_techniques").length) set.lists.push({ icon: Sparkles, title: "Techniken", items: d.list("special_techniques"), style: "chips" });
            break;
        case "drink": {
            if (d.str("prep_method")) set.facts.push({ icon: Blender, label: "Zubereitung", value: label(d.str("prep_method")) });
            const served = d.str("served_temperature");
            if (served) set.facts.push({ icon: served === "hot" ? ThermometerSun : ThermometerSnowflake, label: "Serviert", value: label(served) });
            const abv = d.num("abv_percent");
            if (abv > 0) set.facts.push({ icon: Wine, label: "Alkohol", value: `${formatNumber(abv)} % vol` });
            const caffeine = d.str("caffeine_level");
            if (caffeine === "low" || caffeine === "high") set.facts.push({ icon: Coffee, label: "Koffein", value: caffeine === "low" ? "Wenig" : "Viel", scale: { level: caffeine === "low" ? 1 : 3, max: 3, kind: "bars" } });
            break;
        }
        case "basic": {
            const yieldAmount = d.num("yield_amount");
            if (yieldAmount > 0) set.facts.push({ icon: Scale, label: "Ergibt", value: formatQuantity(yieldAmount, d.str("yield_unit")) });
            const portion = d.num("serving_size_amount");
            if (portion > 0) set.facts.push({ icon: Utensils, label: "Pro Portion", value: formatQuantity(portion, d.str("serving_size_unit")) });
            if (d.str("component_type")) set.facts.push({ icon: Layers, label: "Art", value: d.str("component_type") });
            storage("shelf_life_days", STORAGE_PLACE[d.str("storage_method")] ?? "");
            wait("resting_time_minutes", "Ruhezeit", Hourglass);
            if (d.list("storage_tips").length) set.lists.push({ icon: Refrigerator, title: "Aufbewahrung", items: d.list("storage_tips"), style: "bullets" });
            if (d.list("pairs_well_with").length) set.lists.push({ icon: Sparkles, title: "Passt gut zu", items: d.list("pairs_well_with"), style: "chips" });
            break;
        }
        case "cafe": {
            if (d.str("brew_method")) set.facts.push({ icon: Coffee, label: "Zubereitung", value: label(d.str("brew_method")) });
            const seconds = d.num("brew_time_seconds");
            if (seconds > 0) set.facts.push({ icon: Timer, label: "Brühzeit", value: formatBrewTime(seconds) });
            const shots = d.num("shots");
            if (shots > 0) set.facts.push({ icon: Bean, label: "Espresso", value: `${shots} ${shots === 1 ? "Shot" : "Shots"}` });
            const milk = d.str("milk_style");
            if (milk && milk !== "none") set.facts.push({ icon: Milk, label: "Milch", value: label(milk) });
            const served = d.str("served_temperature");
            if (served) set.facts.push({ icon: served === "hot" ? ThermometerSun : ThermometerSnowflake, label: "Serviert", value: label(served) });
            if (seconds >= 6 * 3600) set.badges.push({ icon: Moon, label: "Über Nacht" });
            break;
        }
        case "bowl": {
            const style = d.str("prep_style");
            if (style) set.facts.push({ icon: Wheat, label: "Zubereitung", value: label(style) });
            if (d.str("base")) set.facts.push({ icon: Layers, label: "Basis", value: d.str("base"), note: d.str("liquid") ? `mit ${d.str("liquid")}` : undefined });
            const cook = d.num("cook_time_minutes");
            if (cook > 0) set.facts.push({ icon: style === "baked" ? ThermometerSun : CookingPot, label: style === "baked" ? "Backzeit" : "Kochzeit", value: formatDuration(cook) });
            const sweetness = Math.min(3, Math.max(1, Math.round(d.num("sweetness_level") || 2)));
            set.facts.push({ icon: Candy, label: "Süße", value: SWEETNESS_LABELS[sweetness - 1], scale: { level: sweetness, max: 3, kind: "bars" } });
            const served = d.str("served_temperature");
            if (served) set.facts.push({ icon: served === "warm" ? Thermometer : ThermometerSnowflake, label: "Serviert", value: label(served) });
            storage("fridge_life_days", STORAGE_PLACE.fridge);
            if (needsOvernight(recipe.details)) set.badges.push({ icon: Moon, label: "Über Nacht" });
            if (d.bool("meal_prep_friendly")) set.badges.push({ icon: Boxes, label: "Meal-Prep-geeignet" });
            if (d.list("toppings").length) set.lists.push({ icon: Sparkles, title: "Toppings", items: d.list("toppings"), style: "chips" });
            break;
        }
        case "cocktail": {
            if (d.str("technique")) set.facts.push({ icon: Martini, label: "Technik", value: label(d.str("technique")) });
            if (d.str("base_spirit")) set.facts.push({ icon: Droplets, label: "Basis", value: d.str("base_spirit") });
            const abv = d.num("abv_percent");
            if (abv > 0) set.facts.push({ icon: Wine, label: "Alkohol", value: `${formatNumber(abv)} % vol` });
            else set.badges.push({ icon: WineOff, label: "Alkoholfrei" });
            if (d.list("flavor_notes").length) set.lists.push({ icon: Citrus, title: "Geschmack", items: d.list("flavor_notes").map(label), style: "chips" });
            if (d.list("garnish").length) set.lists.push({ icon: Leaf, title: "Garnitur", items: d.list("garnish"), style: "chips" });
            break;
        }
        case "preserving":
            if (d.str("preservation_method")) set.facts.push({ icon: Container, label: "Methode", value: d.str("preservation_method") });
            wait("processing_time_minutes", "Verarbeitung", Timer);
            storage("shelf_life_days", STORAGE_PLACE[d.str("storage_method")] ?? "");
            break;
    }
    return set;
}

const reveal = (index: number) => ({
    initial: { opacity: 0, y: 10 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: "-30px" },
    transition: { duration: 0.4, ease, delay: Math.min(index, 8) * 0.04 },
});

/** „Bevor du loslegst“: steht über der Zubereitung, damit der Ofen nicht erst bei Schritt 4 vorgeheizt wird. */
export function PrepCard({ recipe }: { recipe: RecipeLike }) {
    const { items, equipment } = prepFor(recipe);
    if (!items.length && !equipment.length) return null;
    return <motion.section {...reveal(0)} aria-labelledby="prep-title" className="rounded-[1.75rem] bg-cream/60 p-5 sm:p-6">
        <h2 id="prep-title" className="text-[11px] font-semibold tracking-[0.16em] text-caramel uppercase">Bevor du loslegst</h2>
        {items.length > 0 && <ul className="mt-4 space-y-3">
            {items.map((item) => <li key={item.title} className="flex items-center gap-3.5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white text-caramel shadow-[0_1px_2px_rgba(66,52,33,0.06)]" aria-hidden="true"><item.icon size={20} strokeWidth={2} /></span>
                <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-snug font-semibold text-espresso">{item.title}</span>
                    {item.detail && <span className="block text-sm text-bark">{item.detail}</span>}
                </span>
                {item.value && <span className="shrink-0 text-xl font-semibold tracking-[-0.03em] text-espresso tabular-nums">{item.value}</span>}
            </li>)}
        </ul>}
        {equipment.length > 0 && <div className={items.length ? "mt-5 border-t border-espresso/[0.08] pt-4" : "mt-3"}>
            <p className="flex items-center gap-1.5 text-xs font-medium text-bark"><Utensils size={13} strokeWidth={2.25} className="text-caramel" aria-hidden="true" />Du brauchst</p>
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {equipment.map((tool) => <li key={tool} className="rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-espresso shadow-[0_1px_2px_rgba(66,52,33,0.05)]">{tool}</li>)}
            </ul>
        </div>}
    </motion.section>;
}

export function RecipeFacts({ recipe }: { recipe: RecipeLike }) {
    const { facts, badges, phases, lists } = factsFor(recipe);
    if (!facts.length && !badges.length && !phases.length && !lists.length) return null;
    return <section aria-labelledby="facts-title">
        <h2 id="facts-title" className="text-xl font-semibold tracking-[-0.03em] text-espresso sm:text-2xl">Eigenschaften</h2>

        {badges.length > 0 && <ul className="mt-5 flex flex-wrap gap-2">
            {badges.map((badge, index) => <motion.li key={badge.label} initial={{ opacity: 0, scale: 0.85 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }} transition={{ type: "spring", stiffness: 480, damping: 26, delay: index * 0.06 }}
                className="inline-flex items-center gap-1.5 rounded-full bg-saffron/25 py-1.5 pr-3.5 pl-3 text-sm font-semibold text-espresso">
                <badge.icon size={15} strokeWidth={2.25} className="text-caramel" aria-hidden="true" />{badge.label}
            </motion.li>)}
        </ul>}

        {(phases.length > 0 || facts.length > 0) && <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {phases.length > 0 && <TimeSplit phases={phases} />}
            {facts.map((fact, index) => <motion.li key={fact.label} {...reveal(index + 1)}
                // Ungerade letzte Kachel am Handy über die volle Breite – keine Lücke im Raster.
                className={`flex min-h-28 flex-col rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(66,52,33,0.04)] ring-1 ring-espresso/[0.06] ${index === facts.length - 1 && facts.length % 2 === 1 ? "max-sm:col-span-2" : ""}`}>
                {/* Mit Skala ersetzt diese das Symbol – Flamme neben Flammen wäre doppelt. */}
                {fact.scale ? <ScaleMeter {...fact.scale} /> : <fact.icon size={18} strokeWidth={2} className="shrink-0 text-caramel" aria-hidden="true" />}
                <span className="mt-auto pt-3 text-[11px] font-medium text-bark/75">{fact.label}</span>
                <span className="mt-0.5 text-[15px] leading-snug font-semibold text-espresso">{fact.value}</span>
                {fact.note && <span className="text-xs text-bark">{fact.note}</span>}
            </motion.li>)}
        </ul>}

        {lists.map((list) => <div key={list.title} className="mt-6">
            <h3 className="flex items-center gap-1.5 text-xs font-medium text-bark"><list.icon size={13} strokeWidth={2.25} className="text-caramel" aria-hidden="true" />{list.title}</h3>
            {list.style === "chips"
                ? <ul className="mt-2.5 flex flex-wrap gap-1.5">{list.items.map((item) => <li key={item} className="rounded-full bg-white px-3 py-1.5 text-[13px] font-medium text-espresso ring-1 ring-espresso/[0.07]">{item}</li>)}</ul>
                : <ul className="mt-2.5 space-y-2">{list.items.map((item) => <li key={item} className="flex gap-2.5 text-[15px] leading-6 text-espresso/90">
                    <Check size={16} strokeWidth={2.5} className="mt-1 shrink-0 text-caramel" aria-hidden="true" />{item}
                </li>)}</ul>}
        </div>)}
    </section>;
}

/** Vorbereitung vs. Kochzeit als geteilter Balken. */
function TimeSplit({ phases }: { phases: Phase[] }) {
    const total = phases.reduce((sum, phase) => sum + phase.minutes, 0);
    const colors = ["bg-caramel", "bg-saffron"];
    return <motion.li {...reveal(0)} className="col-span-2 rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(66,52,33,0.04)] ring-1 ring-espresso/[0.06] sm:col-span-3">
        <span className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-[11px] font-medium text-bark/75"><Timer size={18} strokeWidth={2} className="text-caramel" aria-hidden="true" />Zeitaufteilung</span>
            <span className="text-[15px] font-semibold text-espresso tabular-nums">{formatDuration(total)}</span>
        </span>
        <span className="mt-3.5 flex h-2.5 gap-1" aria-hidden="true">
            {phases.map((phase, index) => <motion.span key={phase.label} className={`h-full origin-left rounded-full ${colors[index]}`} style={{ flexGrow: phase.minutes }}
                initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.6, ease, delay: 0.15 + index * 0.12 }} />)}
        </span>
        <span className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-bark">
            {phases.map((phase, index) => <span key={phase.label} className="flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${colors[index]}`} aria-hidden="true" />{phase.label}<span className="font-semibold text-espresso tabular-nums">{formatDuration(phase.minutes)}</span>
            </span>)}
        </span>
    </motion.li>;
}

function ScaleMeter({ level, max, kind }: { level: number; max: number; kind: "flames" | "bars" }) {
    return <span className="flex h-[18px] items-end gap-0.5" role="img" aria-label={`${level} von ${max}`}>
        {Array.from({ length: max }, (_, index) => {
            const on = index < level;
            const delay = 0.2 + index * 0.06;
            return kind === "flames"
                ? <motion.span key={index} initial={{ scale: 0.4, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ type: "spring", stiffness: 520, damping: 20, delay }} aria-hidden="true">
                    <Flame size={16} strokeWidth={2.25} className={on ? "text-caramel" : "text-espresso/15"} fill={on ? "currentColor" : "none"} />
                </motion.span>
                : <motion.span key={index} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: true }} transition={{ duration: 0.35, ease, delay }} aria-hidden="true"
                    className={`w-1.5 origin-bottom rounded-full ${on ? "bg-caramel" : "bg-espresso/10"}`} style={{ height: 8 + index * 5 }} />;
        })}
    </span>;
}

/** Kleines Badge für Rezepte, die man am Vortag beginnen muss – auf Karten und im Rezeptkopf. */
export function OvernightBadge({ details, className = "" }: { details?: Record<string, unknown>; className?: string }) {
    if (!needsOvernight(details)) return null;
    return <span className={`inline-flex items-center gap-1 rounded-full bg-espresso/85 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur ${className}`} title="Am Vortag beginnen">
        <Moon size={12} strokeWidth={2.5} className="text-saffron" aria-hidden="true" />Über Nacht
    </span>;
}
