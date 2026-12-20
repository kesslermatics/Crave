"use client";

import { ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ChevronDown, RotateCcw, SunMedium } from "lucide-react";

import { CartButton } from "@/components/ingredient-cart";
import { Roll } from "@/components/roll";
import { formatQuantity, stepParts } from "@/lib/amount";
import { pop, success, tick } from "@/lib/haptics";

/*
 * Der Kochmodus, geteilt von den Rezepten und der Reise: Zutaten abhaken, Schritte abhaken (der nächste offene
 * leuchtet, die Mengen im Schritt rechnen mit den Portionen um), Fortschrittsleiste, der Bildschirm bleibt an, der
 * Fortschritt überlebt ein Neuladen. Zwei Looks: hell (Rezepte, Kochbuch) und dunkel (Reise). Die Haptik ist überall
 * gleich: Abhaken tickt, ein erledigter Schritt poppt, das Ende ist ein Erfolg.
 */

export type CookingTone = "light" | "dark";

const THEMES = {
    light: {
        line: "border-espresso/[0.07]", ink: "text-espresso", stepInk: "text-espresso/90", muted: "text-bark", hint: "text-bark/80",
        checkedText: "text-bark/50", checkedAmount: "text-bark/40", doneStep: "text-bark/45",
        accent: "text-caramel", accentSoft: "text-caramel/70", fill: "bg-caramel", check: "text-white",
        ringOn: "ring-caramel", ringNear: "ring-caramel/50", ringOff: "ring-espresso/20 group-hover:ring-caramel/60",
        track: "bg-espresso/[0.06]", bar: "bg-caramel",
        current: "bg-white shadow-[0_1px_2px_rgba(66,52,33,0.05),0_14px_32px_-22px_rgba(66,52,33,0.45)] ring-1 ring-espresso/[0.06]",
        cartOn: "bg-saffron/30 text-espresso", cartOff: "text-bark/70 hover:bg-cream hover:text-espresso",
        reset: "text-bark hover:bg-espresso/[0.05] hover:text-espresso active:bg-espresso/[0.07]",
        done: "bg-espresso text-white", doneSub: "text-white/70", doneBadge: "bg-saffron", doneCheck: "text-espresso",
        note: "border-caramel/60 text-bark", newDot: "bg-caramel", toggle: "text-bark/70 hover:bg-cream",
        focus: "focus-visible:ring-caramel/40",
    },
    dark: {
        line: "border-r-line/70", ink: "text-r-ink", stepInk: "text-r-ink", muted: "text-r-muted", hint: "text-r-muted",
        checkedText: "text-r-muted/60", checkedAmount: "text-r-muted/50", doneStep: "text-r-muted/60",
        accent: "text-r-accent", accentSoft: "text-r-accent/70", fill: "bg-r-accent", check: "text-r-on-accent",
        ringOn: "ring-r-accent", ringNear: "ring-r-accent/50", ringOff: "ring-r-line group-hover:ring-r-accent/60",
        track: "bg-r-line/60", bar: "bg-r-accent shadow-[0_0_10px_var(--r-accent)]",
        current: "bg-r-raised shadow-[0_16px_34px_-22px_rgba(0,0,0,0.9)] ring-1 ring-r-line",
        cartOn: "bg-r-accent/20 text-r-accent", cartOff: "text-r-muted",
        reset: "text-r-muted active:bg-r-line/40",
        done: "bg-r-raised text-r-ink ring-1 ring-r-accent/40", doneSub: "text-r-muted", doneBadge: "bg-r-accent", doneCheck: "text-r-on-accent",
        note: "border-r-accent/70 text-r-muted", newDot: "bg-r-accent shadow-[0_0_6px_var(--r-accent)]", toggle: "text-r-muted",
        focus: "focus-visible:ring-r-accent/40",
    },
} as const;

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
        const checking = !doneSteps.has(index);
        if (checking && doneSteps.size === stepCount - 1) success(); else if (checking) pop(); else tick();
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

/** Eine Zutat: Menge als Zahl (rechnet mit den Portionen um) oder schon als Text (die Reise). note: eine neue Zutat, kurz erklärt. */
export type CookingIngredient = { name: string; amount: number | string; unit?: string; note?: string | null };

/** cart: rechts neben jeder Zutat das Wagen-Symbol für die Einkaufsliste (has: steht schon drauf). Ohne onToggle nur zum Lesen. */
export function IngredientChecklist({ ingredients, checked, onToggle, cart, info, tone = "light", className = "mt-3" }: {
    ingredients: CookingIngredient[]; checked?: Set<number>; onToggle?: (index: number) => void;
    cart?: { has: (index: number) => boolean; add: (index: number) => void };
    /** Öffnet die Seite der Zutat im Zutatenbuch (Reise); undefined: diese Zutat hat keine. */
    info?: (index: number) => (() => void) | undefined; tone?: CookingTone; className?: string;
}) {
    const t = THEMES[tone];
    const [notes, setNotes] = useState<number[]>([]);
    return <ul className={className}>
        {ingredients.map((ingredient, index) => {
            const isChecked = checked?.has(index) ?? false;
            const noteOpen = notes.includes(index);
            const open = info?.(index);
            const amount = typeof ingredient.amount === "number" ? <Roll value={formatQuantity(ingredient.amount, ingredient.unit ?? "")} from="below" /> : ingredient.amount;
            const label = <>
                <span className="min-w-0 flex-1 leading-snug">
                    <span className={`strike ${isChecked ? t.checkedText : t.ink}`} data-checked={isChecked}>{ingredient.name}</span>
                    {ingredient.note && <span className={`ml-2 inline-flex items-center gap-1 align-middle text-xs font-semibold ${t.accent}`}><span className={`h-1.5 w-1.5 rounded-full ${t.newDot}`} aria-hidden="true" />neu</span>}
                </span>
                <span className={`shrink-0 text-sm font-medium tabular-nums transition-colors duration-200 ${isChecked ? t.checkedAmount : t.muted}`}>{amount}</span>
            </>;
            return <li key={`${ingredient.name}-${index}`} className={`border-b ${t.line} last:border-0`}>
                <div className="flex items-center gap-1">
                    {onToggle
                        ? <button type="button" role="checkbox" aria-checked={isChecked} onClick={() => onToggle(index)}
                            className="group flex min-w-0 flex-1 items-center gap-3 py-3 text-left text-[15px] select-none [-webkit-touch-callout:none] focus-visible:outline-none">
                            <CheckCircle checked={isChecked} tone={tone} />{label}
                        </button>
                        : <span className="flex min-w-0 flex-1 items-center gap-3 py-3 text-[15px]">{label}</span>}
                    {ingredient.note && <button type="button" onClick={() => { tick(); setNotes((list) => noteOpen ? list.filter((item) => item !== index) : [...list, index]); }}
                        aria-expanded={noteOpen} aria-label={`${ingredient.name}: ${noteOpen ? "Erklärung zuklappen" : "Was ist das?"}`}
                        className={`grid h-10 w-8 shrink-0 place-items-center rounded-full transition active:scale-90 ${t.toggle} relative hit`}>
                        <ChevronDown size={16} className={`transition-transform duration-300 ${noteOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                    </button>}
                    {open && <button type="button" onClick={() => { tick(); open(); }} aria-label={`${ingredient.name} im Zutatenbuch`}
                        className={`grid h-10 w-9 shrink-0 place-items-center rounded-full transition active:scale-90 ${t.toggle} relative hit`}><BookOpen size={16} aria-hidden="true" /></button>}
                    {cart && <CartButton name={ingredient.name} active={cart.has(index)} onClick={() => cart.add(index)}
                        className={`-mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${cart.has(index) ? t.cartOn : t.cartOff}`} />}
                </div>
                <AnimatePresence initial={false}>
                    {ingredient.note && noteOpen && <motion.p key="note" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease }}
                        className="overflow-hidden"><span className={`mb-3 ml-8 block border-l-[3px] pl-3 text-sm leading-6 ${t.note}`}>{ingredient.note}</span></motion.p>}
                </AnimatePresence>
            </li>;
        })}
    </ul>;
}

/**
 * below: was unter einem Schritt steht (Lernkarten der Reise, die Erklärung auf Wunsch); aside: ein Knopf rechts daneben.
 * finished: Überschrift und Satz, wenn alle Schritte erledigt sind.
 */
export function StepChecklist({ steps, factor, units, done, current, started, finished, onToggle, onReset, tone = "light", below, aside, finishedText }: {
    steps: string[]; factor: number; units: string[]; done: Set<number>; current: number; started: boolean; finished: boolean; onToggle: (index: number) => void; onReset: () => void;
    tone?: CookingTone; below?: (index: number) => ReactNode; aside?: (index: number) => ReactNode; finishedText?: { title: string; text: string };
}) {
    const t = THEMES[tone];
    const wakeLockSupported = typeof navigator !== "undefined" && "wakeLock" in navigator;
    const end = finishedText ?? { title: "Fertig gekocht!", text: "Guten Appetit – lass es dir schmecken." };
    return <>
        <div className={`mt-3 h-1 overflow-hidden rounded-full ${t.track}`} aria-hidden="true">
            <motion.div className={`h-full rounded-full ${t.bar}`} initial={false} animate={{ width: `${steps.length ? (done.size / steps.length) * 100 : 0}%` }} transition={{ duration: 0.5, ease }} />
        </div>
        <div className={`mt-3 flex min-h-8 items-center justify-between gap-3 text-xs ${t.hint}`}>
            <AnimatePresence mode="wait" initial={false}>
                <motion.p key={started ? "cooking" : "idle"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }} className="flex items-center gap-1.5">
                    {!started ? "Tippe Zutaten und Schritte an, sobald sie erledigt sind."
                        : wakeLockSupported && !finished ? <><SunMedium size={14} strokeWidth={2.25} className={t.accent} aria-hidden="true" />Bildschirm bleibt beim Kochen an</>
                            : "Dein Fortschritt bleibt gespeichert."}
                </motion.p>
            </AnimatePresence>
            <AnimatePresence initial={false}>
                {started && <motion.button key="reset" type="button" onClick={onReset} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.16 }}
                    className={`-mr-2 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition-colors ${t.reset} relative hit`}>
                    <RotateCcw size={12} strokeWidth={2.25} aria-hidden="true" />Zurücksetzen
                </motion.button>}
            </AnimatePresence>
        </div>

        <ol className="mt-2 space-y-1">
            {steps.map((instruction, index) => {
                const isDone = done.has(index);
                const isCurrent = index === current;
                return <li key={`${instruction}-${index}`} className="relative -mx-3 rounded-2xl px-3">
                    {/* Die Hervorhebung gleitet beim Abhaken zum nächsten offenen Schritt. */}
                    {isCurrent && <motion.span layoutId={`current-step-${tone}`} transition={{ type: "spring", stiffness: 420, damping: 38 }} aria-hidden="true"
                        className={`absolute inset-0 rounded-2xl ${t.current}`} />}
                    <div className="relative flex items-start gap-1">
                        <button type="button" role="checkbox" aria-checked={isDone} aria-current={isCurrent ? "step" : undefined} onClick={() => onToggle(index)}
                            className={`group grid min-w-0 flex-1 grid-cols-[2rem_minmax(0,1fr)] gap-3 py-4 text-left transition-transform select-none [-webkit-touch-callout:none] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 rounded-2xl ${t.focus}`}>
                            <StepMarker number={index + 1} done={isDone} current={isCurrent} tone={tone} />
                            <span className={`block text-[15px] leading-7 transition-colors duration-300 ${isDone ? t.doneStep : t.stepInk}`}>
                                {/* Mengen stehen direkt im Schritt und rechnen sich mit den Portionen um – kein Hochscrollen zur Zutatenliste. */}
                                {stepParts(instruction, factor, units).map((part, partIndex) => part.amount
                                    ? <span key={partIndex} className={`font-semibold whitespace-nowrap tabular-nums transition-colors duration-300 ${isDone ? "" : t.accent}`}>{part.text}</span>
                                    : part.text)}
                            </span>
                        </button>
                        {aside && <span className="shrink-0 pt-3">{aside(index)}</span>}
                    </div>
                    {below && <div className="relative">{below(index)}</div>}
                </li>;
            })}
        </ol>

        <AnimatePresence initial={false}>
            {finished && <motion.div key="done" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.4, ease }}
                className={`mt-5 flex items-center gap-4 rounded-[1.75rem] p-5 ${t.done}`} role="status">
                <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 16, delay: 0.1 }}
                    className={`grid h-12 w-12 shrink-0 place-items-center rounded-full ${t.doneBadge}`}>
                    <CheckMark checked drawOnMount delay={0.25} className={`h-6 w-6 ${t.doneCheck}`} />
                </motion.span>
                <span>
                    <span className="block font-semibold">{end.title}</span>
                    <span className={`block text-sm ${t.doneSub}`}>{end.text}</span>
                </span>
            </motion.div>}
        </AnimatePresence>
    </>;
}

function StepMarker({ number, done, current, tone }: { number: number; done: boolean; current: boolean; tone: CookingTone }) {
    const t = THEMES[tone];
    return <span className="relative -mt-0.5 grid h-8 w-8 place-items-center" aria-hidden="true">
        <span className={`absolute inset-0 rounded-full ring-2 transition-colors duration-300 ring-inset ${done ? t.ringOn : current ? t.ringNear : "ring-transparent"}`} />
        <motion.span className={`absolute inset-0 rounded-full ${t.fill}`} initial={false} animate={{ scale: done ? 1 : 0.3, opacity: done ? 1 : 0 }} transition={spring} />
        <AnimatePresence initial={false}>
            {!done && <motion.span key="number" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.15 }}
                className={`absolute text-sm font-semibold tabular-nums ${current ? t.accent : t.accentSoft}`}>{String(number).padStart(2, "0")}</motion.span>}
        </AnimatePresence>
        <CheckMark checked={done} className={`relative h-4 w-4 ${t.check}`} />
    </span>;
}

function CheckCircle({ checked, tone }: { checked: boolean; tone: CookingTone }) {
    const t = THEMES[tone];
    return <motion.span aria-hidden="true" initial={false} animate={{ scale: checked ? [1, 0.82, 1.08, 1] : 1 }} transition={{ duration: 0.38, ease: "easeOut" }}
        className={`relative grid h-5 w-5 shrink-0 place-items-center rounded-full ring-2 transition-colors duration-200 ring-inset ${checked ? t.ringOn : t.ringOff}`}>
        <motion.span className={`absolute inset-0 rounded-full ${t.fill}`} initial={false} animate={{ scale: checked ? 1 : 0.3, opacity: checked ? 1 : 0 }} transition={spring} />
        <CheckMark checked={checked} className={`relative h-3 w-3 ${t.check}`} />
    </motion.span>;
}

/** Haken, der sich zeichnet (in der Textfarbe). `drawOnMount`: auch beim ersten Erscheinen zeichnen. */
function CheckMark({ checked, className, delay = 0.06, drawOnMount = false }: { checked: boolean; className: string; delay?: number; drawOnMount?: boolean }) {
    return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <motion.path d="M4.5 12.5l5 5L19.5 7" initial={drawOnMount ? { pathLength: 0, opacity: 0 } : false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ duration: 0.24, delay: checked ? delay : 0, ease: "easeOut" }} />
    </svg>;
}
