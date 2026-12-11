"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { RotateCcw, SunMedium } from "lucide-react";

import { CartButton } from "@/components/ingredient-cart";
import { Roll } from "@/components/roll";
import { formatQuantity, stepParts } from "@/lib/amount";
import { success, tick } from "@/lib/haptics";

type Progress = { ingredients: number[]; steps: number[] };
const emptyProgress: Progress = { ingredients: [], steps: [] };
const ease = [0.22, 1, 0.36, 1] as const;
const spring = { type: "spring", stiffness: 600, damping: 30 } as const;

/**
 * Abgehakte Zutaten und Schritte. Bleibt in der Sitzung erhalten (Tab-Wechsel, Neuladen),
 * damit man beim Kochen nicht wieder von vorne anfängt.
 */
export function useCookingProgress(recipeKey: string, stepCount: number) {
    const storageKey = `crave_cooking:${recipeKey}`;
    const [progress, setProgress] = useState<Progress>(() => {
        if (typeof window === "undefined") return emptyProgress;
        try {
            const saved = sessionStorage.getItem(storageKey);
            return saved ? { ...emptyProgress, ...(JSON.parse(saved) as Progress) } : emptyProgress;
        } catch {
            return emptyProgress;
        }
    });

    useEffect(() => {
        if (!progress.ingredients.length && !progress.steps.length) sessionStorage.removeItem(storageKey);
        else sessionStorage.setItem(storageKey, JSON.stringify(progress));
    }, [progress, storageKey]);

    const checkedIngredients = new Set(progress.ingredients);
    const doneSteps = new Set(progress.steps.filter((index) => index < stepCount));
    const started = checkedIngredients.size + doneSteps.size > 0;
    const finished = stepCount > 0 && doneSteps.size === stepCount;
    // Der nächste offene Schritt ist „dran“ – auch wenn man mal einen übersprungen hat.
    const current = finished ? -1 : Array.from({ length: stepCount }, (_, index) => index).find((index) => !doneSteps.has(index)) ?? -1;

    const flip = (list: number[], index: number) => list.includes(index) ? list.filter((item) => item !== index) : [...list, index];

    function toggleIngredient(index: number) {
        tick();
        setProgress((state) => ({ ...state, ingredients: flip(state.ingredients, index) }));
    }

    function toggleStep(index: number) {
        const completes = !doneSteps.has(index) && doneSteps.size === stepCount - 1;
        if (completes) success(); else tick();
        setProgress((state) => ({ ...state, steps: flip(state.steps, index) }));
    }

    function reset() {
        tick();
        setProgress(emptyProgress);
    }

    return { checkedIngredients, doneSteps, started, finished, current, toggleIngredient, toggleStep, reset };
}

/** Hält den Bildschirm an, solange gekocht wird – niemand will mit Teigfingern entsperren. */
export function useWakeLock(active: boolean) {
    useEffect(() => {
        if (!active || !("wakeLock" in navigator)) return;
        let sentinel: WakeLockSentinel | null = null;
        let cancelled = false;
        const acquire = () => navigator.wakeLock.request("screen")
            .then((lock) => { if (cancelled) void lock.release(); else sentinel = lock; })
            .catch(() => undefined);
        void acquire();
        // Der Browser gibt die Sperre beim Verlassen des Tabs frei – beim Zurückkommen neu anfordern.
        const onVisible = () => { if (document.visibilityState === "visible" && (!sentinel || sentinel.released)) void acquire(); };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            cancelled = true;
            document.removeEventListener("visibilitychange", onVisible);
            void sentinel?.release().catch(() => undefined);
        };
    }, [active]);
}

/** cart: rechts neben jeder Zutat das Wagen-Symbol für die Einkaufsliste (has: steht schon drauf). */
export function IngredientChecklist({ ingredients, checked, onToggle, cart }: {
    ingredients: { name: string; amount: number; unit: string }[]; checked: Set<number>; onToggle: (index: number) => void;
    cart?: { has: (index: number) => boolean; add: (index: number) => void };
}) {
    return <ul className="mt-3">
        {ingredients.map((ingredient, index) => {
            const isChecked = checked.has(index);
            return <li key={`${ingredient.name}-${index}`} className="flex items-center gap-1 border-b border-espresso/[0.07] last:border-0">
                <button type="button" role="checkbox" aria-checked={isChecked} onClick={() => onToggle(index)}
                    className="group flex min-w-0 flex-1 items-center gap-3 py-3 text-left text-[15px] select-none [-webkit-touch-callout:none] focus-visible:outline-none">
                    <CheckCircle checked={isChecked} />
                    <span className="min-w-0 flex-1 leading-snug">
                        <span className={`strike ${isChecked ? "text-bark/50" : "text-espresso"}`} data-checked={isChecked}>{ingredient.name}</span>
                    </span>
                    <span className={`shrink-0 text-sm font-medium tabular-nums transition-colors duration-200 ${isChecked ? "text-bark/40" : "text-bark"}`}>
                        <Roll value={formatQuantity(ingredient.amount, ingredient.unit)} from="below" />
                    </span>
                </button>
                {cart && <CartButton name={ingredient.name} active={cart.has(index)} onClick={() => cart.add(index)}
                    className={`-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${cart.has(index) ? "bg-saffron/30 text-espresso" : "text-bark/70 hover:bg-cream hover:text-espresso"}`} />}
            </li>;
        })}
    </ul>;
}

export function StepChecklist({ steps, factor, units, done, current, started, finished, onToggle, onReset }: {
    steps: string[]; factor: number; units: string[]; done: Set<number>; current: number; started: boolean; finished: boolean; onToggle: (index: number) => void; onReset: () => void;
}) {
    const wakeLockSupported = typeof navigator !== "undefined" && "wakeLock" in navigator;
    return <>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-espresso/[0.06]" aria-hidden="true">
            <motion.div className="h-full rounded-full bg-caramel" initial={false} animate={{ width: `${steps.length ? (done.size / steps.length) * 100 : 0}%` }} transition={{ duration: 0.5, ease }} />
        </div>
        <div className="mt-3 flex min-h-8 items-center justify-between gap-3 text-xs text-bark/80">
            <AnimatePresence mode="wait" initial={false}>
                <motion.p key={started ? "cooking" : "idle"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="flex items-center gap-1.5">
                    {!started ? "Tippe Zutaten und Schritte an, sobald sie erledigt sind."
                        : wakeLockSupported && !finished ? <><SunMedium size={14} strokeWidth={2.25} className="text-caramel" aria-hidden="true" />Bildschirm bleibt beim Kochen an</>
                            : "Dein Fortschritt bleibt gespeichert."}
                </motion.p>
            </AnimatePresence>
            <AnimatePresence initial={false}>
                {started && <motion.button key="reset" type="button" onClick={onReset} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.16 }}
                    className="-mr-2 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 font-medium text-bark transition-colors hover:bg-espresso/[0.05] hover:text-espresso active:bg-espresso/[0.07]">
                    <RotateCcw size={12} strokeWidth={2.25} aria-hidden="true" />Zurücksetzen
                </motion.button>}
            </AnimatePresence>
        </div>

        <ol className="mt-2 space-y-1">
            {steps.map((instruction, index) => {
                const isDone = done.has(index);
                const isCurrent = index === current;
                return <li key={`${instruction}-${index}`}>
                    <button type="button" role="checkbox" aria-checked={isDone} aria-current={isCurrent ? "step" : undefined} onClick={() => onToggle(index)}
                        className="group relative -mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[2rem_minmax(0,1fr)] gap-3 rounded-2xl px-3 py-4 text-left transition-transform select-none [-webkit-touch-callout:none] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40">
                        {/* Die Hervorhebung gleitet beim Abhaken zum nächsten offenen Schritt. */}
                        {isCurrent && <motion.span layoutId="current-step" transition={{ type: "spring", stiffness: 420, damping: 38 }} aria-hidden="true"
                            className="absolute inset-0 rounded-2xl bg-white shadow-[0_1px_2px_rgba(66,52,33,0.05),0_14px_32px_-22px_rgba(66,52,33,0.45)] ring-1 ring-espresso/[0.06]" />}
                        <StepMarker number={index + 1} done={isDone} current={isCurrent} />
                        <span className={`relative block text-[15px] leading-7 transition-colors duration-300 ${isDone ? "text-bark/45" : "text-espresso/90"}`}>
                            {/* Mengen stehen direkt im Schritt und rechnen sich mit den Portionen um – kein Hochscrollen zur Zutatenliste. */}
                            {stepParts(instruction, factor, units).map((part, partIndex) => part.amount
                                ? <span key={partIndex} className={`font-semibold whitespace-nowrap tabular-nums transition-colors duration-300 ${isDone ? "" : "text-caramel"}`}>{part.text}</span>
                                : part.text)}
                        </span>
                    </button>
                </li>;
            })}
        </ol>

        <AnimatePresence initial={false}>
            {finished && <motion.div key="done" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.4, ease }}
                className="mt-5 flex items-center gap-4 rounded-[1.75rem] bg-espresso p-5 text-white" role="status">
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 16, delay: 0.1 }}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-saffron">
                    <CheckMark checked drawOnMount delay={0.25} className="h-6 w-6" stroke="#423421" />
                </motion.span>
                <span>
                    <span className="block font-semibold">Fertig gekocht!</span>
                    <span className="block text-sm text-white/70">Guten Appetit – lass es dir schmecken.</span>
                </span>
            </motion.div>}
        </AnimatePresence>
    </>;
}

function StepMarker({ number, done, current }: { number: number; done: boolean; current: boolean }) {
    return <span className="relative -mt-0.5 grid h-8 w-8 place-items-center" aria-hidden="true">
        <span className={`absolute inset-0 rounded-full ring-2 transition-colors duration-300 ring-inset ${done ? "ring-caramel" : current ? "ring-caramel/50" : "ring-transparent"}`} />
        <motion.span className="absolute inset-0 rounded-full bg-caramel" initial={false} animate={{ scale: done ? 1 : 0.3, opacity: done ? 1 : 0 }} transition={spring} />
        <AnimatePresence initial={false}>
            {!done && <motion.span key="number" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.15 }}
                className={`absolute text-sm font-semibold tabular-nums ${current ? "text-caramel" : "text-caramel/70"}`}>{String(number).padStart(2, "0")}</motion.span>}
        </AnimatePresence>
        <CheckMark checked={done} className="relative h-4 w-4" />
    </span>;
}

function CheckCircle({ checked }: { checked: boolean }) {
    return <motion.span aria-hidden="true" initial={false} animate={{ scale: checked ? [1, 0.82, 1.08, 1] : 1 }} transition={{ duration: 0.38, ease: "easeOut" }}
        className={`relative grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 transition-colors duration-200 ring-inset ${checked ? "ring-caramel" : "ring-espresso/20 group-hover:ring-caramel/60"}`}>
        <motion.span className="absolute inset-0 rounded-full bg-caramel" initial={false} animate={{ scale: checked ? 1 : 0.3, opacity: checked ? 1 : 0 }} transition={spring} />
        <CheckMark checked={checked} className="relative h-3 w-3" />
    </motion.span>;
}

/** Haken, der sich zeichnet. `drawOnMount`: auch beim ersten Erscheinen zeichnen. */
function CheckMark({ checked, className, delay = 0.06, drawOnMount = false, stroke = "white" }: { checked: boolean; className: string; delay?: number; drawOnMount?: boolean; stroke?: string }) {
    return <svg viewBox="0 0 24 24" className={className} fill="none" stroke={stroke} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <motion.path d="M4.5 12.5l5 5L19.5 7" initial={drawOnMount ? { pathLength: 0, opacity: 0 } : false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ duration: 0.24, delay: checked ? delay : 0, ease: "easeOut" }} />
    </svg>;
}
