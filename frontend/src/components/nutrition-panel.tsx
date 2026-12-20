"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { LoadingIndicator } from "@/components/loading-indicator";
import { Roll } from "@/components/roll";
import { success, tick, warn } from "@/lib/haptics";
import type { NutritionItem, RecipeNutrition } from "@/lib/nutrition";

type Tone = "light" | "dark";
type Macro = "protein" | "carbs" | "fat";
type Metric = "kcal" | Macro;

const ease = [0.22, 1, 0.36, 1] as const;
const ENERGY: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 };
const MACROS: { key: Macro; label: string }[] = [{ key: "protein", label: "Protein" }, { key: "carbs", label: "Kohlenhydrate" }, { key: "fat", label: "Fett" }];
const METRICS: { key: Metric; label: string }[] = [{ key: "kcal", label: "Kalorien" }, { key: "protein", label: "Protein" }, { key: "carbs", label: "Kohlenhydrate" }, { key: "fat", label: "Fett" }];
const FIRST_ITEMS = 5;
/** Darunter lohnt keine eigene Zeile: Salz, Wasser, ein Lorbeerblatt. */
const MINOR_SHARE = 0.01;

/** Crave ist hell, die Reise dunkel: gleiche Ansicht, eigene Farben. */
const THEMES = {
    light: {
        heading: "text-xl font-semibold tracking-[-0.03em] text-espresso sm:text-2xl", ink: "text-espresso", muted: "text-bark/75", soft: "text-bark", line: "border-espresso/10",
        track: "bg-espresso/[0.05]", switch: "bg-cream/70", thumb: "bg-white shadow-sm", link: "text-caramel hover:text-espresso", underline: "bg-caramel", error: "text-red-700",
        protein: "bg-caramel", carbs: "bg-saffron", fat: "bg-espresso/70",
    },
    dark: {
        heading: "font-display text-2xl font-semibold text-r-ink", ink: "text-r-ink", muted: "text-r-muted", soft: "text-r-ink/80", line: "border-r-line",
        track: "bg-r-surface", switch: "bg-r-surface", thumb: "bg-white/[0.12]", link: "text-r-accent hover:text-r-ink", underline: "bg-r-accent", error: "text-r-exam",
        protein: "bg-[#e08a4f]", carbs: "bg-r-gold", fat: "bg-[#b9a88c]",
    },
} as const;

const number = (value: number, digits = 0) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: digits }).format(value);

/** Ganze Prozente, die zusammen genau 100 ergeben (größte Reste zuerst aufrunden). */
function percentShares(values: number[]) {
    const total = values.reduce((sum, value) => sum + value, 0);
    if (total <= 0) return values.map(() => 0);
    const exact = values.map((value) => (value / total) * 100);
    const shares = exact.map(Math.floor);
    const order = exact.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
    let missing = 100 - shares.reduce((sum, value) => sum + value, 0);
    for (const { index } of order) {
        if (missing <= 0) break;
        shares[index] += 1;
        missing -= 1;
    }
    return shares;
}

/** „842 kcal  45 g Protein“ – die zwei Zahlen, nach denen man ein Rezept aussucht. */
export function NutritionLine({ calories, protein, className = "" }: { calories: number; protein: number; className?: string }) {
    return <p className={`flex flex-wrap gap-x-3 text-bark tabular-nums ${className}`}>
        <span className="whitespace-nowrap"><span className="font-semibold text-espresso">{number(calories)}</span> kcal</span>
        <span className="whitespace-nowrap"><span className="font-semibold text-espresso">{number(protein)} g</span> Protein</span>
    </p>;
}

/**
 * Nährwerte eines Rezepts: Kalorien groß, die Makros als Anteile und – wenn Forge gerechnet hat – was jede Zutat beiträgt.
 * `values` gelten pro Portion, `servings` ist die gewählte Portionenzahl, `recipeServings` die des Rezepts.
 */
export function NutritionPanel({ values, nutrition, servings, recipeServings, tone = "light", onCalculate }: {
    values: { kcal: number } & Record<Macro, number>; nutrition?: RecipeNutrition | null; servings: number; recipeServings: number; tone?: Tone; onCalculate?: () => Promise<void>;
}) {
    const theme = THEMES[tone];
    const switchId = useId();
    const [mode, setMode] = useState<"portion" | "total">("portion");
    const portions = mode === "total" ? servings : 1;
    const energy = MACROS.map((macro) => values[macro.key] * ENERGY[macro.key]);
    const hasMacros = energy.some((value) => value > 0);
    const shares = percentShares(energy);
    const extras = nutrition ? [
        { label: "Zucker", value: nutrition.sugar }, { label: "Ballaststoffe", value: nutrition.fiber },
        { label: "Gesättigtes Fett", value: nutrition.saturated }, { label: "Salz", value: nutrition.salt },
    ].flatMap((extra) => extra.value === null ? [] : [{ label: extra.label, value: extra.value }]) : [];

    const modeButton = (value: "total" | "portion", label: string) => <button type="button" onClick={() => { if (mode !== value) tick(); setMode(value); }} aria-pressed={mode === value}
        className={`relative rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors active:scale-95 ${mode === value ? theme.ink : theme.muted} hit`}>
        {mode === value && <motion.span layoutId={switchId} className={`absolute inset-0 rounded-full ${theme.thumb}`} transition={{ type: "spring", stiffness: 500, damping: 38 }} aria-hidden="true" />}
        <span className="relative">{label}</span>
    </button>;

    return <section>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <h2 className={theme.heading}>Nährwerte</h2>
            {servings > 1
                ? <div className={`inline-flex rounded-full p-0.5 ${theme.switch}`} role="group" aria-label="Nährwerte anzeigen">{modeButton("portion", "Pro Portion")}{modeButton("total", `Alle ${servings}`)}</div>
                : <span className={`text-xs font-medium ${theme.muted}`}>pro Portion</span>}
        </div>

        <p className="mt-4 flex items-baseline gap-1.5">
            <span className={`text-[2.75rem] leading-none font-semibold tracking-[-0.05em] tabular-nums ${theme.ink}`}><Roll value={number(values.kcal * portions)} from="below" /></span>
            <span className={`text-sm font-medium ${theme.soft}`}>kcal</span>
        </p>
        {hasMacros && <div className="mt-4 flex h-2.5 gap-1" aria-hidden="true">
            {MACROS.map((macro, index) => energy[index] > 0 && <motion.span key={macro.key} className={`h-full origin-left rounded-full ${theme[macro.key]}`} style={{ flexGrow: energy[index] }}
                initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.6, ease, delay: 0.1 + index * 0.1 }} />)}
        </div>}
        <dl className="mt-4 grid grid-cols-3 gap-3">
            {MACROS.map((macro, index) => <div key={macro.key} className="min-w-0">
                <dt className={`flex items-center gap-1.5 text-[11px] ${theme.muted}`}><span className={`h-2 w-2 shrink-0 rounded-full ${theme[macro.key]}`} aria-hidden="true" />{macro.label}</dt>
                <dd className={`mt-1 text-lg font-semibold tracking-[-0.02em] tabular-nums ${theme.ink}`}><Roll value={number(values[macro.key] * portions)} from="below" /><span className={`ml-0.5 text-sm font-medium ${theme.soft}`}>g</span></dd>
                {hasMacros && <dd className={`text-[11px] tabular-nums ${theme.muted}`}>{shares[index]} % der kcal</dd>}
            </div>)}
        </dl>

        {extras.length > 0 && <dl className={`mt-5 grid grid-cols-2 gap-x-6 gap-y-1.5 border-t pt-4 text-[13px] ${theme.line}`}>
            {extras.map((extra) => <div key={extra.label} className="flex items-baseline justify-between gap-2">
                <dt className={`truncate ${theme.muted}`}>{extra.label}</dt>
                <dd className={`shrink-0 font-medium tabular-nums ${theme.ink}`}>{number(extra.value * portions, 1)} g</dd>
            </div>)}
        </dl>}

        {nutrition
            ? <Sources items={nutrition.items} factor={portions / Math.max(1, recipeServings)} tone={tone} />
            : onCalculate && <CalculateButton onCalculate={onCalculate} tone={tone} />}
    </section>;
}

/** Woher die Kalorien (oder ein Makro) kommen: die Zutaten nach ihrem Beitrag, die Balken im Vergleich zur größten. */
function Sources({ items, factor, tone }: { items: NutritionItem[]; factor: number; tone: Tone }) {
    const theme = THEMES[tone];
    const tabId = useId();
    const [metric, setMetric] = useState<Metric>("kcal");
    const [all, setAll] = useState(false);
    const total = items.reduce((sum, item) => sum + item[metric], 0);
    const ranked = items.map((item, index) => ({ ...item, key: `${index}-${item.name}` })).sort((a, b) => b[metric] - a[metric]);
    const major = ranked.filter((item) => item[metric] > 0 && item[metric] >= total * MINOR_SHARE);
    const minor = ranked.filter((item) => !major.includes(item));
    // Für eine einzige weitere Zutat lohnt kein Knopf.
    const shown = all || major.length <= FIRST_ITEMS + 1 ? major : major.slice(0, FIRST_ITEMS);
    const biggest = major[0]?.[metric] ?? 1;
    const hidden = major.length - shown.length;

    return <div className="mt-7">
        <div className={`flex gap-4 border-b ${theme.line}`} role="group" aria-label="Zutaten sortieren nach">
            {METRICS.map((option) => <button key={option.key} type="button" onClick={() => { if (metric !== option.key) tick(); setMetric(option.key); }} aria-pressed={metric === option.key}
                className={`relative -mb-px pb-2.5 text-[13px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${metric === option.key ? theme.ink : theme.muted}`}>
                {option.label}
                {metric === option.key && <motion.span layoutId={tabId} className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full ${theme.underline}`} transition={{ type: "spring", stiffness: 500, damping: 38 }} aria-hidden="true" />}
            </button>)}
        </div>

        <ul className="mt-4 space-y-4">
            <AnimatePresence initial={false} mode="popLayout">
                {shown.map((item) => {
                    const grams = item.amount * factor;
                    const parts = metric === "kcal" ? MACROS.map((macro) => ({ key: macro.key, size: item[macro.key] * ENERGY[macro.key] })).filter((part) => part.size > item.kcal * 0.03) : [{ key: metric, size: 1 }];
                    const asFood = item.food && item.food.toLowerCase() !== item.name.toLowerCase() ? item.food : null;
                    return <motion.li key={item.key} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: "spring", stiffness: 420, damping: 40 }}>
                        <div className="flex items-baseline justify-between gap-4 text-sm">
                            <span className={`min-w-0 font-medium ${theme.ink}`}>{item.name}</span>
                            <span className={`shrink-0 font-semibold tabular-nums ${theme.ink}`}>{item.source === "estimate" && <span className={`font-normal ${theme.muted}`}>≈ </span>}{number(item[metric] * factor, metric === "kcal" || item[metric] * factor >= 10 ? 0 : 1)}
                                <span className={`font-normal ${theme.muted}`}> {metric === "kcal" ? "kcal" : "g"}</span></span>
                        </div>
                        <div className={`mt-1.5 h-1.5 overflow-hidden rounded-full ${theme.track}`} aria-hidden="true">
                            <motion.div className="flex h-full gap-px overflow-hidden rounded-full" initial={{ width: 0 }} animate={{ width: `${Math.max(1.5, (item[metric] / biggest) * 100)}%` }} transition={{ duration: 0.55, ease }}>
                                {parts.map((part) => <span key={part.key} className={`h-full ${theme[part.key as Macro]}`} style={{ flexGrow: part.size }} />)}
                            </motion.div>
                        </div>
                        <p className={`mt-1 text-xs leading-5 tabular-nums ${theme.muted}`}>{number(grams, grams < 10 ? 1 : 0)} {item.unit}{asFood && ` · ${asFood}`}</p>
                    </motion.li>;
                })}
            </AnimatePresence>
        </ul>

        {(hidden > 0 || all) && <button type="button" onClick={() => { tick(); setAll(!all); }} aria-expanded={all}
            className={`mt-3 inline-flex items-center gap-1 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${theme.link} relative hit`}>
            {all ? "Weniger zeigen" : `Noch ${hidden} Zutaten`}<ChevronDown size={16} strokeWidth={2.25} className={`transition-transform ${all ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>}
        {(all || hidden === 0) && <p className={`mt-3 text-xs leading-5 ${theme.muted}`}>
            {minor.length > 0 && `Fällt kaum ins Gewicht: ${minor.map((item) => item.name).join(", ")}. `}
            {major.some((item) => item.source === "estimate") && "≈ ist geschätzt, dafür gab es kein passendes Lebensmittel. "}
            Gezählt wird, was auf dem Teller landet – Frittieröl zum Beispiel nur zum Teil.
        </p>}
    </div>;
}

/** Ältere und selbst eingetragene Rezepte: die Nährwerte auf Wunsch aus den Zutaten berechnen. */
function CalculateButton({ onCalculate, tone }: { onCalculate: () => Promise<void>; tone: Tone }) {
    const theme = THEMES[tone];
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function calculate() {
        tick();
        setError(""); setBusy(true);
        try { await onCalculate(); success(); }
        catch (caught) { warn(); setError(caught instanceof Error ? caught.message : "Die Nährwerte konnten gerade nicht berechnet werden."); }
        finally { setBusy(false); }
    }
    return <div className={`mt-5 border-t pt-4 ${theme.line}`}>
        <p className={`text-[13px] leading-5 ${theme.muted}`}>Diese Werte sind geschätzt oder von Hand eingetragen.</p>
        <button type="button" onClick={calculate} disabled={busy} aria-busy={busy} className={`mt-1 py-1.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${theme.link} relative hit`}>
            {busy ? <LoadingIndicator label="Zutaten werden berechnet…" /> : "Aus den Zutaten berechnen"}
        </button>
        {error && <p role="alert" className={`mt-1 text-sm font-medium ${theme.error}`}>{error}</p>}
    </div>;
}
