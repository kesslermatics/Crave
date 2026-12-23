"use client";
/* eslint-disable @next/next/no-img-element -- generierte Data-URLs */

import { ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "framer-motion";
import { Check, RotateCcw, X } from "lucide-react";

import { Rays, RevealObject, RevealWave } from "@/components/reise-reveal-scenes";
import { Burst, MetaLine, ease } from "@/components/reise-ui";
import { celebrate, pop, success, thud, tick } from "@/lib/haptics";
import { Making, MakingStep, NewIngredient, Reveal, SceneKey, StepKey, makingProgress } from "@/lib/enthuellung";

/** Was die Enthüllung vom Gericht zeigt. */
export type RevealDish = { title: string; description: string; minutes: number; servings: number; kcal: number; image: string | null };

const stageLight = (tone: string) => `radial-gradient(ellipse 90% 62% at 50% 34%, color-mix(in oklab, ${tone} 46%, #150e09) 0%, #100b08 74%)`;

/** Der eine große Knopf unten. */
export function MainButton({ children, onClick, glow = false }: { children: ReactNode; onClick: () => void; glow?: boolean }) {
    const reduceMotion = useReducedMotion();
    return <motion.button type="button" onClick={onClick} whileTap={{ scale: 0.96 }} initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, transition: { duration: 0.15 } }} transition={{ type: "spring", stiffness: 320, damping: 24 }}
        className="relative min-h-14 w-full max-w-sm rounded-full bg-r-accent px-7 text-base font-bold text-r-on-accent shadow-[0_16px_40px_-14px_var(--r-accent)]">
        {glow && !reduceMotion && <motion.span aria-hidden="true" className="absolute inset-0 -z-10 rounded-full bg-r-accent" animate={{ scale: [1, 1.12], opacity: [0.5, 0], scaleY: [1, 1.5] }} transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut" }} />}
        {children}
    </motion.button>;
}

/* ---------------------------------------------------------------- Laden und Enthüllen */

const STEP_TEXT: Record<StepKey, { now: string; label: string }> = {
    recipe: { now: "Der Koch denkt sich dein Gericht aus", label: "Gericht" },
    ingredients: { now: "Kennst du alle Zutaten schon?", label: "Zutaten" },
    lesson: { now: "Dein Ausbilder schreibt die Lernkarten", label: "Lernkarten" },
    photo: { now: "Anrichten und fotografieren", label: "Foto" },
};
const NO_STEPS: MakingStep[] = (Object.keys(STEP_TEXT) as StepKey[]).map((key) => ({ key, state: "waiting", seconds: 0 }));

/** Fortschritt (läuft nie zurück) und die Sekunden seit dem Öffnen, für die wechselnde Überschrift. */
function useProgress(steps: MakingStep[], ready: boolean) {
    const [value, setValue] = useState({ progress: 0, seconds: 0 });
    useEffect(() => {
        if (ready) return;
        const since = performance.now();
        const timer = window.setInterval(() => {
            const next = makingProgress(steps, (performance.now() - since) / 1000);
            setValue((current) => ({ progress: Math.max(current.progress, next), seconds: current.seconds + 0.2 }));
        }, 200);
        return () => window.clearInterval(timer);
    }, [steps, ready]);
    return ready ? { progress: 1, seconds: 0 } : value;
}

function Waiting({ steps, progress, seconds, ready }: { steps: MakingStep[]; progress: number; seconds: number; ready: boolean }) {
    const done = (step: MakingStep) => ready || step.state === "done";
    // Laufen mehrere Schritte zugleich, wechselt die Überschrift zwischen ihnen.
    const active = steps.filter((step) => step.state === "active");
    const current = active[Math.floor(seconds / 4) % Math.max(1, active.length)];
    const headline = ready ? "Es ist angerichtet." : current ? STEP_TEXT[current.key].now : "Die Küche wird vorbereitet";
    return <div className="w-full max-w-sm">
        <div className="min-h-[4.2rem] text-center" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
                <motion.p key={headline} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.25 }} className="font-display text-[1.6rem] leading-tight font-semibold text-balance text-r-ink">{headline}</motion.p>
            </AnimatePresence>
        </div>
        <div className="mt-3 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Fortschritt">
                <div className="h-full w-full origin-left rounded-full bg-r-accent shadow-[0_0_14px_var(--r-accent)] transition-transform duration-300 ease-out" style={{ transform: `scaleX(${Math.max(0.02, progress)})` }} />
            </div>
            <span className="w-12 text-right text-sm font-semibold text-r-ink tabular-nums">{Math.round(progress * 100)} %</span>
        </div>
        <ul className="mt-4 grid grid-cols-4">
            {steps.map((step) => <li key={step.key} className={`flex flex-col items-center gap-1 text-[13px] transition-colors duration-300 ${!done(step) && step.state === "waiting" ? "text-r-muted/60" : "text-r-ink"}`}>
                <span className="grid h-5 place-items-center">
                    {done(step)
                        ? <motion.span initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}><Check size={18} strokeWidth={3} className="text-r-accent" aria-label="fertig" /></motion.span>
                        : <motion.span aria-hidden="true" className={`block h-2 w-2 rounded-full ${step.state === "active" ? "bg-r-accent" : "bg-white/20"}`} animate={step.state === "active" ? { scale: [1, 1.7, 1] } : undefined} transition={{ duration: 1, repeat: Infinity }} />}
                </span>
                {STEP_TEXT[step.key].label}
            </li>)}
        </ul>
    </div>;
}

/** Warten, öffnen, enthüllen: 0 geschlossen, 1 geht auf, 2 der Teller ist da, 3 das Gericht mit Namen und Beschreibung. */
function DishReveal({ making, dish: recipe, scene, error, tone, next, footer, onOpen, onNext, onRetry }: {
    making: Making | null; dish: RevealDish | null; scene: SceneKey | null; error: string | null; tone: string; next: string; footer?: ReactNode; onOpen: () => void; onNext: () => void; onRetry: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const [phase, setPhase] = useState(0);
    const ready = recipe !== null;
    const failed = error !== null;
    const steps = making?.steps ?? NO_STEPS;
    const { progress, seconds } = useProgress(steps, ready);

    useEffect(() => {
        if (phase === 0 || phase === 3) return;
        const timer = window.setTimeout(() => {
            if (phase === 1) celebrate();
            setPhase(phase + 1);
        }, reduceMotion ? 50 : phase === 1 ? 620 : 1350);
        return () => window.clearTimeout(timer);
    }, [phase, reduceMotion]);

    return <div className="absolute inset-0">
        {phase < 3
            ? <div className="absolute inset-0 flex flex-col items-center px-6 pt-[calc(4.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <div className="relative grid min-h-0 w-full flex-1 place-items-center">
                    {phase >= 1 && <Rays tone={tone} />}
                    <motion.div className="relative aspect-square w-[min(78vw,46svh,360px)]" initial={reduceMotion ? false : { opacity: 0, y: 40 }} animate={phase === 0 && ready && !reduceMotion ? { opacity: 1, y: [0, -9, 0] } : { opacity: 1, y: 0 }}
                        transition={phase === 0 && ready ? { y: { duration: 1.3, repeat: Infinity, ease: "easeInOut" } } : { duration: 0.6, ease }}>
                        {scene && <motion.div className="h-full w-full" initial={reduceMotion ? false : { opacity: 0, y: 30 }} animate={{ opacity: phase < 2 ? 1 : 0, y: 0 }} transition={{ duration: phase < 2 ? 0.5 : 0.35, ease }}><RevealObject scene={scene} heat={failed ? 0 : progress} open={phase >= 1} tone={tone} /></motion.div>}
                        {phase === 2 && recipe && <span className="absolute inset-0 z-10 grid place-items-center">
                            <motion.span layoutId="dish" className="relative block aspect-square w-[92%] overflow-hidden shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]" style={{ borderRadius: 400 }} initial={reduceMotion ? false : { scale: 0.25, rotate: -28 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 190, damping: 17 }}>
                                <DishPhoto recipe={recipe} tone={tone} />
                            </motion.span>
                            {!reduceMotion && <Burst colors={["#ffd458", "#fff3cf", tone, "#f0b429"]} count={26} distance={230} />}
                        </span>}
                    </motion.div>
                </div>
                <motion.div className="flex min-h-[15.5rem] w-full shrink-0 flex-col items-center justify-between" animate={{ opacity: phase === 0 ? 1 : 0 }} transition={{ duration: 0.2 }}>
                    {failed
                        ? <div className="text-center"><p className="font-display text-[1.6rem] font-semibold text-r-ink">Da ist etwas angebrannt.</p><p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-r-muted">{error}</p></div>
                        : <Waiting steps={steps} progress={progress} seconds={seconds} ready={ready} />}
                    <div className="flex min-h-14 w-full justify-center">
                        {failed && <MainButton onClick={onRetry}><span className="inline-flex items-center gap-2"><RotateCcw size={17} aria-hidden="true" />Erneut versuchen</span></MainButton>}
                        {ready && phase === 0 && <MainButton glow onClick={() => { thud(); onOpen(); setPhase(1); }}>Enthüllen</MainButton>}
                        {!failed && !ready && <p className="max-w-xs text-center text-xs leading-5 text-r-muted">Das dauert etwa eine Minute. Du kannst zur Karte zurück, die Küche arbeitet weiter.</p>}
                    </div>
                    {!ready && footer}
                </motion.div>
            </div>
            : recipe && <DishHero recipe={recipe} tone={tone} next={next} onNext={onNext} />}
        {scene && phase >= 1 && phase < 3 && <RevealWave scene={scene} />}
    </div>;
}

function DishPhoto({ recipe, tone }: { recipe: RevealDish; tone: string }) {
    return recipe.image
        ? <img src={recipe.image} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        : <span className="absolute inset-0 grid place-items-center font-display text-7xl text-white/70" style={{ background: `radial-gradient(circle, ${tone}, #2a1a10)` }}>{recipe.title.slice(0, 1)}</span>;
}

function DishHero({ recipe, tone, next, onNext }: { recipe: RevealDish; tone: string; next: string; onNext: () => void }) {
    const reduceMotion = useReducedMotion();
    const longest = Math.max(...recipe.title.split(" ").map((word) => word.length));
    const show = (delay: number) => ({ initial: reduceMotion ? false as const : { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay, ease } });
    return <div className="absolute inset-0 flex flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto max-w-xl pb-6">
                {/* Das Foto füllt oben den Schirm und läuft nach unten in die Bühne aus. */}
                <div className="relative h-[54svh] w-full">
                    <motion.div layoutId="dish" className="absolute inset-0 overflow-hidden" style={{ borderRadius: 0, maskImage: "linear-gradient(to bottom, black 52%, transparent 98%)", WebkitMaskImage: "linear-gradient(to bottom, black 52%, transparent 98%)" }} transition={{ type: "spring", stiffness: 170, damping: 24 }}><DishPhoto recipe={recipe} tone={tone} /></motion.div>
                </div>
                <div className="relative -mt-14 px-6">
                    <h2 className={`font-display ${longest > 13 ? "text-[1.95rem]" : "text-[2.35rem]"} leading-[1.08] font-semibold text-balance hyphens-auto text-r-ink`} lang="de" aria-label={recipe.title}>
                        {recipe.title.split(" ").map((word, index) => <motion.span key={index} aria-hidden="true" className="mr-[0.26em] inline-block max-w-full" initial={reduceMotion ? false : { opacity: 0, y: 26, rotate: 3 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.3 + index * 0.09, type: "spring", stiffness: 260, damping: 20 }}>{word}</motion.span>)}
                    </h2>
                    <motion.div {...show(0.75)}><MetaLine className="mt-3" items={[`${recipe.minutes} Minuten`, recipe.servings === 1 ? "1 Portion" : `${recipe.servings} Portionen`, `${recipe.kcal} kcal pro Portion`]} /></motion.div>
                    <motion.p {...show(0.9)} className="mt-3 text-[17px] leading-7 text-r-ink/90">{recipe.description}</motion.p>
                </div>
            </div>
        </div>
        <motion.div {...show(1.15)} className="flex shrink-0 justify-center px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"><MainButton onClick={() => { tick(); onNext(); }}>{next}</MainButton></motion.div>
    </div>;
}

/* ---------------------------------------------------------------- Neue Zutaten */

export const ARCH = "rounded-t-[999px] rounded-b-[10px]";

/** Die Nische: ein Bogen aus Stein, in dem die Zutat auf ihrem Podest steht. */
export function Niche({ item, lit = true, className = "" }: { item: { name: string; image: string | null }; lit?: boolean; className?: string }) {
    return <span className={`relative block overflow-hidden bg-[#2a2019] ${ARCH} ${className}`}>
        {item.image
            ? <img src={item.image} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover transition-[filter] duration-700" style={{ filter: lit ? "none" : "brightness(0.12)" }} />
            : <span className="absolute inset-0 grid place-items-center font-display text-[2.6rem] text-r-ink/35">{item.name.slice(0, 1)}</span>}
    </span>;
}

/** Inhalt läuft oben unter dem Regal und unten über dem Knopf weich aus. */
const FADE = "linear-gradient(to bottom, transparent calc(env(safe-area-inset-top) + 2.8rem), black calc(env(safe-area-inset-top) + 4.4rem), black calc(100% - 1.6rem), transparent)";

type Flight = { src: string | null; from: DOMRect; to: DOMRect };

/** Bühne für eine neue Zutat nach der anderen: dunkel → Licht an, die Zutat fährt hoch → der Name → die Erklärungen. */
function IngredientStage({ items, recipe, tone, onLearned, onDone }: { items: NewIngredient[]; recipe: RevealDish; tone: string; onLearned: (key: string) => void; onDone: () => void }) {
    const reduceMotion = useReducedMotion();
    const [index, setIndex] = useState(0);
    const [phase, setPhase] = useState(reduceMotion ? 3 : 0);  // 0 dunkel, 1 Licht und Podest, 2 Name, 3 Texte
    const [flight, setFlight] = useState<Flight | null>(null);
    const niche = useRef<HTMLDivElement>(null);
    const shelf = useRef<HTMLDivElement>(null);
    const scroller = useRef<HTMLDivElement>(null);
    const item = items[index];
    const last = index === items.length - 1;

    useEffect(() => {
        if (phase >= 3 || flight) return;
        const timer = window.setTimeout(() => {
            if (phase === 0) pop();
            if (phase === 1) thud();
            setPhase(phase + 1);
        }, [420, 950, 750][phase]);
        return () => window.clearTimeout(timer);
    }, [phase, flight]);

    function advance() {
        if (last) onDone();
        else { setIndex(index + 1); setPhase(reduceMotion ? 3 : 0); scroller.current?.scrollTo({ top: 0 }); }
    }
    /** „Weiter“: Die Zutat fliegt in ihren Platz im Regal oben, dann kommt die nächste. */
    function next() {
        tick();
        onLearned(item.key);
        const from = niche.current?.getBoundingClientRect();
        const to = shelf.current?.children[index]?.getBoundingClientRect();
        if (reduceMotion || !from || !to) { advance(); return; }
        setFlight({ src: item.image, from, to });
    }

    const text = (delay: number) => ({ initial: reduceMotion ? false as const : { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay, ease } });
    const longest = Math.max(...item.name.split(/[\s-]+/).map((word) => word.length));
    const size = longest > 10 ? "text-[1.8rem]" : longest > 7 ? "text-[2.1rem]" : item.name.length > 11 ? "text-[1.95rem]" : "text-[2.7rem]";
    return <div className="absolute inset-0 flex flex-col" onClick={() => { if (phase < 3) setPhase(3); }}>
        {/* Lichtkegel von oben */}
        <motion.span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[62svh] max-w-xl" style={{ background: `linear-gradient(to bottom, color-mix(in oklab, ${tone} 30%, rgba(255,240,205,0.62)), rgba(255,236,200,0.05) 88%, transparent)`, clipPath: "polygon(44% 0, 56% 0, 92% 100%, 8% 100%)", transformOrigin: "50% 0" }}
            initial={false} animate={{ opacity: flight || phase === 0 || phase === 3 ? 0 : 0.6 }} transition={{ duration: phase === 1 ? 0.12 : 0.5 }} />

        {/* Das Regal: füllt sich mit jeder Zutat und zeigt zugleich, wie viele noch kommen */}
        <div ref={shelf} className={`pointer-events-none absolute inset-x-0 z-10 mx-auto flex h-11 max-w-xl items-end justify-center px-16 ${items.length > 6 ? "gap-1" : "gap-2"}`} style={{ top: "calc(0.9rem + env(safe-area-inset-top))" }} aria-label={`Zutat ${index + 1} von ${items.length}`}>
            {items.map((entry, position) => <span key={entry.key} className={`relative block h-11 w-8 min-w-0 transition duration-300 ${ARCH} ${position === index ? "ring-2 ring-r-accent" : "ring-1 ring-white/20"}`}>
                {position < index && <Niche item={entry} className="h-full w-full" />}
            </span>)}
        </div>

        <div ref={scroller} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain"
            style={{ maskImage: FADE, WebkitMaskImage: FADE }}>
            <motion.div key={item.key} className="mx-auto max-w-xl px-6 pt-[calc(5.2rem+env(safe-area-inset-top))] pb-6" animate={{ opacity: flight ? 0 : 1 }} transition={{ duration: 0.2 }}>
                <div className={`flex ${phase >= 3 ? "items-center gap-5" : "flex-col items-center gap-5"}`}>
                <motion.div ref={niche} layout="position" className={`relative aspect-[5/6] shrink-0 p-[7px] ${ARCH}`} style={{ background: "linear-gradient(160deg, #f3e4c6, #a48a66 45%, #58432d)" }}
                    initial={reduceMotion ? false : { width: 272, opacity: 0.25 }} animate={{ width: phase >= 3 ? 112 : 272, opacity: phase === 0 ? 0.25 : 1, boxShadow: phase === 0 ? "0 0 0px rgba(0,0,0,0)" : `0 0 70px -8px ${tone}` }} transition={{ width: { duration: 0.6, ease }, opacity: { duration: 0.12 }, boxShadow: { duration: 0.3 }, layout: { duration: 0.6, ease } }}>
                    <span className={`relative block h-full w-full overflow-hidden bg-[#1b130d] ${ARCH}`}>
                        {/* Das Podest fährt von unten in die Nische */}
                        <motion.span className="absolute inset-0 block" initial={reduceMotion ? false : { y: "72%" }} animate={{ y: phase === 0 ? "72%" : "0%" }} transition={{ duration: 0.85, ease: [0.2, 0.9, 0.25, 1] }}>
                            <Niche item={item} lit={phase > 0} className="h-full w-full" />
                        </motion.span>
                        {!item.image && item.painting && <motion.span className="absolute inset-x-0 bottom-5 text-center text-xs text-r-muted" animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.6, repeat: Infinity }}>wird gemalt …</motion.span>}
                    </span>
                </motion.div>

                {phase >= 2 && <motion.h2 layout="position" lang="de" className={`min-w-0 max-w-full font-display leading-[1.04] font-semibold text-balance break-words hyphens-auto text-r-ink ${phase >= 3 ? "flex-1" : "text-center"} ${size}`} initial={reduceMotion ? false : { scale: 2.7, opacity: 0, rotate: -5 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 480, damping: 22, layout: { duration: 0.6, ease } }}>{item.name}</motion.h2>}
                </div>

                {phase >= 3 && <div className="mt-4 w-full">
                    <motion.p {...text(0.1)} className="text-[17px] leading-[1.6] text-pretty text-r-ink">{item.description}</motion.p>
                    {item.why && <motion.div {...text(0.45)} className="mt-4"><h3 className="font-display text-[1.2rem] font-semibold text-r-accent">Wann und wieso</h3><p className="mt-1 text-[15px] leading-6 text-r-ink/85">{item.why}</p></motion.div>}
                    {item.fact && <motion.div {...text(0.75)} className="mt-4"><h3 className="font-display text-[1.2rem] font-semibold text-r-accent">Gut zu wissen</h3><p className="mt-1 text-[15px] leading-6 text-r-ink/85">{item.fact}</p></motion.div>}
                    {item.role && <motion.div {...text(1.05)} className="mt-4 flex items-center gap-4 border-t border-white/12 pt-4">
                        <span className="relative h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-full"><DishPhoto recipe={recipe} tone={tone} /></span>
                        <div className="min-w-0 flex-1"><h3 className="font-display text-[1.2rem] font-semibold text-r-ink">In deinem Gericht</h3><p className="mt-0.5 text-[15px] leading-6 text-r-ink/85">{item.role}</p></div>
                    </motion.div>}
                </div>}
            </motion.div>
        </div>
        <div className="relative z-10 flex min-h-[6.2rem] shrink-0 justify-center px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <AnimatePresence>{phase >= 3 && !flight && <MainButton key={index} onClick={next}>{last ? "Ab ins Regal" : "Weiter"}</MainButton>}</AnimatePresence>
        </div>

        {flight && <motion.span aria-hidden="true" className={`pointer-events-none fixed z-30 block overflow-hidden ${ARCH}`} style={{ left: flight.from.left, top: flight.from.top, width: flight.from.width, height: flight.from.height, transformOrigin: "0 0" }}
            initial={{ x: 0, y: 0, scaleX: 1, scaleY: 1 }} animate={{ x: flight.to.left - flight.from.left, y: [0, 26, flight.to.top - flight.from.top], scaleX: flight.to.width / flight.from.width, scaleY: flight.to.height / flight.from.height }} transition={{ duration: 0.55, ease: [0.5, 0, 0.2, 1] }}
            onAnimationComplete={() => { pop(); setFlight(null); advance(); }}>
            <Niche item={item} className="h-full w-full" />
        </motion.span>}
    </div>;
}

/** Am Ende: alle neuen Zutaten nebeneinander im Regal. */
function ShelfEnd({ items, done, onDone }: { items: NewIngredient[]; done: string; onDone: () => void }) {
    const reduceMotion = useReducedMotion();
    const rows = Array.from({ length: Math.ceil(items.length / 3) }, (_, row) => items.slice(row * 3, row * 3 + 3));
    return <div className="absolute inset-0 flex flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center px-6 pt-[calc(4.5rem+env(safe-area-inset-top))] pb-6">
                <h2 className="text-center font-display text-[2rem] leading-tight font-semibold text-balance text-r-ink">{items.length === 1 ? "Eine neue Zutat" : `${items.length} neue Zutaten`} in deinem Regal</h2>
                <div className="mt-9 space-y-8">
                    {rows.map((row, line) => <div key={line}>
                        <div className="flex items-end justify-center gap-5 px-2">
                            {row.map((item, index) => <motion.span key={item.key} className="block w-[29%] max-w-32" initial={reduceMotion ? false : { y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15 + (line * 3 + index) * 0.13, type: "spring", stiffness: 300, damping: 17 }}><Niche item={item} className="aspect-[5/6] w-full" /></motion.span>)}
                        </div>
                        <span aria-hidden="true" className="block h-3 rounded-[3px] bg-linear-to-b from-[#b98350] to-[#5f3c1e] shadow-[0_14px_22px_-8px_rgba(0,0,0,0.8)]" />
                        <div className="mt-2.5 flex justify-center gap-5 px-2">{row.map((item) => <span key={item.key} lang="de" className="w-[29%] max-w-32 text-center text-[13px] leading-5 font-semibold break-words hyphens-auto text-r-ink">{item.name}</span>)}</div>
                    </div>)}
                </div>
            </div>
        </div>
        <div className="flex shrink-0 justify-center px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"><MainButton onClick={() => { success(); onDone(); }}>{done}</MainButton></div>
    </div>;
}

/* ---------------------------------------------------------------- Der ganze Ablauf */

/**
 * Vollbild wie ein Besuch: laden → „Enthüllen“ → das Gericht → jede neue Zutat auf der Bühne → das Regal.
 * Beim Laden kommen making und später dish und reveal laufend neu herein; die Zutatenbilder dürfen auch nach der
 * Enthüllung noch dazukommen. Wer unterbricht, macht beim nächsten Mal bei der ersten noch nicht vorgestellten Zutat weiter.
 */
export function RevealShow({ making, dish, reveal, error, tone, footer, onOpened, onLearned, onDone, onClose, onRetry }: {
    making: Making | null; dish: RevealDish | null; reveal: Reveal | null; error: string | null; tone: string;
    /** Unter dem Ladestand, z. B. „Extra-Station entfernen“. */
    footer?: ReactNode;
    onOpened: () => void; onLearned: (key: string) => void; onDone: () => void; onClose: () => void; onRetry: () => void;
}) {
    const [stage, setStage] = useState<"dish" | "ingredients" | "shelf">(reveal?.opened && reveal.new.some((item) => !item.learned) ? "ingredients" : "dish");
    // Welche Zutaten heute drankommen, steht fest, sobald die Vorstellung beginnt – auch wenn sie unterwegs als bekannt zählen.
    const [queue, setQueue] = useState<string[] | null>(stage === "ingredients" && reveal ? reveal.new.filter((item) => !item.learned).map((item) => item.key) : null);
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        root.current?.focus();
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = before; };
    }, []);
    const fresh = reveal?.new.filter((item) => !item.learned) ?? [];
    const items = queue ? queue.flatMap((key) => reveal?.new.find((item) => item.key === key) ?? []) : fresh;
    const done = "Zum Rezept";
    return <motion.div ref={root} tabIndex={-1} data-tut-busy="" role="dialog" aria-modal="true" aria-label="Enthüllung" className="fixed inset-0 z-[95] overflow-hidden bg-[#100b08] text-r-ink outline-none select-none"
        onKeyDown={(event) => { if (event.key === "Escape") onClose(); }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
        <motion.span aria-hidden="true" className="absolute inset-0" style={{ background: stageLight(tone) }} animate={{ opacity: stage === "ingredients" ? 0.35 : 1 }} transition={{ duration: 0.6 }} />
        <LayoutGroup>
            <AnimatePresence mode="wait">
                <motion.div key={stage} className="absolute inset-0" initial={{ opacity: stage === "dish" ? 1 : 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
                    {stage === "dish" && <DishReveal making={making} dish={dish} scene={reveal?.scene ?? making?.scene ?? null} error={error} tone={tone} footer={footer} onOpen={onOpened} onRetry={onRetry}
                        next={items.length === 0 ? done : items.length === 1 ? "Eine neue Zutat" : `${items.length} neue Zutaten`}
                        onNext={() => { if (!items.length) { onDone(); return; } setQueue(items.map((item) => item.key)); setStage("ingredients"); }} />}
                    {stage === "ingredients" && dish && items.length > 0 && <IngredientStage items={items} recipe={dish} tone={tone} onLearned={onLearned} onDone={() => setStage("shelf")} />}
                    {stage === "shelf" && <ShelfEnd items={items} done={done} onDone={onDone} />}
                </motion.div>
            </AnimatePresence>
        </LayoutGroup>
        <button type="button" onClick={() => { tick(); if (stage === "ingredients") setStage("shelf"); else if (stage === "shelf") onDone(); else onClose(); }} aria-label={stage === "ingredients" ? "Vorstellungen überspringen" : "Schließen"}
            className="absolute right-3 z-40 grid h-11 w-11 place-items-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition active:scale-90" style={{ top: "calc(0.9rem + env(safe-area-inset-top))" }}><X size={20} aria-hidden="true" /></button>
    </motion.div>;
}
