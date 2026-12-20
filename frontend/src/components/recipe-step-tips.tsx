"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Lightbulb, RotateCcw } from "lucide-react";

import { LoadingIndicator } from "@/components/loading-indicator";
import { apiUrl, getToken, send } from "@/lib/api";
import { pop, tick, warn } from "@/lib/haptics";

/*
 * „Erklär mir diesen Schritt“ (wie die Lernkarten der Reise, nur auf Wunsch): rechts neben jedem Schritt eine Glühbirne,
 * darunter klappt eine kurze Erklärung auf – worauf es ankommt, woran man erkennt, dass es passt, der häufigste Fehler.
 * Ein KI-Aufruf nur beim ersten Antippen; die Antwort merkt sich das Gerät, solange der Schritt gleich bleibt.
 */

// v2: Tipps vor dem Dezember 2026 kamen teils abgeschnitten an (zu knappes Token-Budget) und werden neu geholt.
const CACHE_KEY = "crave_step_tips_v2";
const OLD_CACHE_KEY = "crave_step_tips";
const CACHE_MAX = 300;
const ease = [0.22, 1, 0.36, 1] as const;

export type TipRecipe = {
    id?: string; title: string; recipe_type: string; ingredients: { name: string; amount: number; unit: string }[]; instructions: string[];
    total_time_minutes: number; calories: number; protein_g: number; carbs_g: number; fat_g: number; details: Record<string, unknown>; tags: string[];
};

type Tip = { phase: "loading" } | { phase: "done"; text: string } | { phase: "error"; text: string };

/** Kurzer, stabiler Schlüssel für einen Schritttext (djb2). */
function hash(text: string) {
    let value = 5381;
    for (let index = 0; index < text.length; index++) value = ((value << 5) + value + text.charCodeAt(index)) | 0;
    return (value >>> 0).toString(36);
}

function readCache(): Record<string, string> {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}") as Record<string, string>; } catch { return {}; }
}

function writeCache(key: string, text: string) {
    localStorage.removeItem(OLD_CACHE_KEY);
    const entries = Object.entries({ ...readCache(), [key]: text });
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-CACHE_MAX))));
}

export function useStepTips(recipe: TipRecipe) {
    const [open, setOpen] = useState<number[]>([]);
    const [tips, setTips] = useState<Record<string, Tip>>({});
    const keyOf = (index: number) => `${recipe.id ?? recipe.title}|${hash(recipe.instructions[index] ?? "")}`;

    async function load(index: number) {
        const key = keyOf(index);
        const cached = readCache()[key];
        if (cached) { setTips((state) => ({ ...state, [key]: { phase: "done", text: cached } })); return; }
        setTips((state) => ({ ...state, [key]: { phase: "loading" } }));
        try {
            // Nur was die Erklärung braucht – nicht das Bild und nicht die übrigen Felder des Rezepts.
            const { title, recipe_type, ingredients, instructions, total_time_minutes, calories, protein_g, carbs_g, fat_g, details, tags } = recipe;
            const context = { title, recipe_type, ingredients, instructions, total_time_minutes, calories, protein_g, carbs_g, fat_g, details, tags };
            const response = await send(`${apiUrl}/ai/step-tip`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
                body: JSON.stringify({ recipe: context, step: index }),
            });
            const result: { tip?: string; detail?: string } = await response.json().catch(() => ({}));
            if (!response.ok || !result.tip) throw new Error(result.detail ?? "Die Erklärung ist gerade nicht verfügbar.");
            writeCache(key, result.tip);
            pop();
            setTips((state) => ({ ...state, [key]: { phase: "done", text: result.tip ?? "" } }));
        } catch (caught) {
            warn();
            setTips((state) => ({ ...state, [key]: { phase: "error", text: caught instanceof Error ? caught.message : "Die Erklärung ist gerade nicht verfügbar." } }));
        }
    }

    function toggle(index: number) {
        tick();
        if (open.includes(index)) { setOpen((list) => list.filter((item) => item !== index)); return; }
        setOpen((list) => [...list, index]);
        const tip = tips[keyOf(index)];
        if (!tip || tip.phase === "error") void load(index);
    }

    /** Die Glühbirne rechts neben dem Schritt. */
    const aside = (index: number) => {
        const isOpen = open.includes(index);
        return <button type="button" onClick={() => toggle(index)} aria-expanded={isOpen} aria-label={isOpen ? `Erklärung zu Schritt ${index + 1} zuklappen` : `Erklär mir Schritt ${index + 1}`}
            className={`-mr-2 grid h-10 w-10 place-items-center rounded-full transition active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 relative hit ${isOpen ? "bg-saffron/30 text-espresso" : "text-bark/60 hover:bg-cream hover:text-espresso"}`}>
            <Lightbulb size={17} strokeWidth={2.1} aria-hidden="true" />
        </button>;
    };

    /** Die Erklärung unter dem Schritt. */
    const below = (index: number) => {
        const tip = tips[keyOf(index)];
        return <AnimatePresence initial={false}>
            {open.includes(index) && <motion.div key="tip" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                <div className="mb-3 ml-11 rounded-2xl bg-cream/80 px-4 py-3" aria-live="polite">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-caramel uppercase"><Lightbulb size={12} strokeWidth={2.4} aria-hidden="true" />So gelingt der Schritt</p>
                    {!tip || tip.phase === "loading"
                        ? <div className="mt-2 text-sm text-bark"><LoadingIndicator label="Crave schaut sich den Schritt an…" /></div>
                        : tip.phase === "error"
                            ? <div className="mt-1.5 flex items-center justify-between gap-3 text-sm text-red-800">{tip.text}
                                <button type="button" onClick={() => { tick(); void load(index); }} className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-bark hover:bg-white relative hit"><RotateCcw size={12} aria-hidden="true" />Nochmal</button>
                            </div>
                            : <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease }} className="mt-1.5 text-[15px] leading-7 text-espresso/90">{tip.text}</motion.p>}
                </div>
            </motion.div>}
        </AnimatePresence>;
    };

    return { aside, below };
}
