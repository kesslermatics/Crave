"use client";
/* eslint-disable @next/next/no-img-element -- generierte Data-URLs und die kleinen, festen Koch-Porträts */

import { CSSProperties, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, Crown, LoaderCircle, RotateCcw, Send, ShoppingBasket, Star } from "lucide-react";

import { useIngredientCart } from "@/components/ingredient-cart";
import { IngredientChecklist } from "@/components/recipe-cooking";
import { tick } from "@/lib/haptics";
import { forgeAvailable, sendToForge } from "@/lib/forge";
import { parseAmountText } from "@/lib/shopping-list";
import { Attempt, Chef, STAR_THRESHOLDS, avatarSrc, shortDate, starsFor } from "@/lib/reise";

/** Punkt auf dem Bildschirm, von dem aus sich eine Ebene öffnet (z. B. die angetippte Station). */
export type Point = { x: number; y: number };

export const ease = [0.22, 1, 0.36, 1] as const;

/** Inline-Style mit CSS-Variablen (z. B. die Akzentfarbe einer Welt). */
export const cssVars = (vars: Record<string, string>) => vars as CSSProperties;

/** Getönter Hintergrund aus einer Regionsfarbe, der in hell und dunkel funktioniert. */
export const tint = (tone: string, percent: number) => `color-mix(in oklab, ${tone} ${percent}%, var(--r-bg))`;

export function Stars({ count, size = 14, gap = "gap-0.5", className = "" }: { count: number; size?: number; gap?: string; className?: string }) {
    return <span className={`flex ${gap} ${className}`} aria-label={`${count} von 3 Sternen`}>
        {[0, 1, 2].map((index) => <Star key={index} size={size} strokeWidth={2} aria-hidden="true"
            className={index < count ? "fill-r-gold text-r-gold drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]" : "fill-r-line text-r-muted/40"} />)}
    </span>;
}

/* ---------------------------------------------------------------- Gestaltungs-Bausteine (keine Chips, keine Kacheln)
 * Informationen tragen Schrift und Anordnung: Überschriften in der Schmuckschrift, ruhige Angaben-Zeilen mit Punkten,
 * Listenzeilen mit Trennlinien, Hinweise mit einer Leuchtlinie. */

/** Überschrift eines Abschnitts: Schmuckschrift, links ein Symbol, rechts ein ruhiger Zähler oder eine Aktion. */
export function SectionTitle({ icon, children, aside, className = "" }: { icon?: ReactNode; children: ReactNode; aside?: ReactNode; className?: string }) {
    return <div className={`flex items-baseline justify-between gap-3 ${className}`}>
        <h3 className="flex min-w-0 items-center gap-2 font-display text-[1.35rem] leading-tight font-semibold text-r-ink">{icon}{children}</h3>
        {aside !== undefined && <span className="shrink-0 text-sm text-r-muted tabular-nums">{aside}</span>}
    </div>;
}

/** Angaben in einer ruhigen Zeile, durch Punkte getrennt – statt einer Reihe Chips. Bricht die Zeile um, verschwindet der
 *  Punkt am Zeilenanfang: Er steht links im Abstand vor jeder Angabe, und der Rand schneidet ihn bei der ersten einer Zeile ab. */
export function MetaLine({ items, className = "" }: { items: ReactNode[]; className?: string }) {
    const shown = items.filter((item) => item !== null && item !== false && item !== undefined && item !== "");
    const tone = /\btext-r-/.test(className) ? "" : "text-r-muted";
    return <div className={`overflow-hidden text-sm leading-6 ${tone} ${className}`}>
        <p className="-ml-5 flex flex-wrap items-center gap-y-0.5">
            {shown.map((item, index) => <span key={index} className="relative ml-5 inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="absolute -left-[0.8rem] opacity-45">·</span>{item}
            </span>)}
        </p>
    </div>;
}

/** Regeln einer Welt für eine Zeile: „pro Portion“ steht nur einmal am Ende statt an jeder Regel. */
export function compactRules(rules: string[]): string[] {
    const suffix = /\s+pro Portion$/i;
    if (rules.filter((rule) => suffix.test(rule)).length < 2) return rules;
    const trimmed = rules.map((rule) => rule.replace(suffix, ""));
    const last = rules.reduce((found, rule, index) => suffix.test(rule) ? index : found, -1);
    return trimmed.map((rule, index) => index === last ? `${rule} pro Portion` : rule);
}

/** Ein Hinweis (Feiertag, Wunsch-Station, Revanche …): eine Leuchtlinie links, Symbol und Text; antippbar mit Pfeil. */
export function Notice({ icon, title, text, color = "var(--r-gold)", onClick, className = "" }: {
    icon: ReactNode; title: ReactNode; text?: ReactNode; color?: string; onClick?: () => void; className?: string;
}) {
    const reduceMotion = useReducedMotion();
    const body = <>
        <motion.span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-[3px] origin-top rounded-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }}
            initial={reduceMotion ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.45, ease }} />
        <span className="shrink-0 leading-none" style={{ color }}>{icon}</span>
        <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-r-ink">{title}</span>
            {text && <span className="block text-sm leading-5 text-r-muted">{text}</span>}
        </span>
        {onClick && <ChevronRight size={18} className="shrink-0" style={{ color }} aria-hidden="true" />}
    </>;
    const style = { background: `linear-gradient(90deg, color-mix(in oklab, ${color} 13%, transparent), transparent 75%)` };
    const classes = `relative flex w-full items-center gap-3 rounded-r-2xl py-2.5 pr-3 pl-4 text-left ${className}`;
    return onClick
        ? <motion.button type="button" onClick={() => { tick(); onClick(); }} whileTap={{ scale: 0.98 }} className={classes} style={style}
            initial={reduceMotion ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease }}>{body}</motion.button>
        : <motion.div className={classes} style={style} initial={reduceMotion ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, ease }}>{body}</motion.div>;
}

/** Eine Zeile, die beim Warten durch kleine Sätze wechselt, damit lange KI-Aufrufe nicht still stehen. Das „…“ am Ende bleibt am letzten Wort. */
export function CyclingLine({ lines, every = 2800, className = "" }: { lines: readonly string[]; every?: number; className?: string }) {
    const [index, setIndex] = useState(0);
    useEffect(() => {
        const timer = window.setInterval(() => setIndex((value) => (value + 1) % lines.length), every);
        return () => window.clearInterval(timer);
    }, [lines.length, every]);
    return <AnimatePresence mode="wait" initial={false}>
        <motion.p key={index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}
            className={className}>{lines[index % lines.length].replace(/ …$/, "\u00a0…")}</motion.p>
    </AnimatePresence>;
}

/** Der Koch: ein festes Porträt pro Rang, immer dieselbe Figur, nur das Outfit wächst mit. */
export function ChefPortrait({ rank, chef, size = 56, className = "" }: { rank: number; chef?: Chef; size?: number; className?: string }) {
    return <img src={avatarSrc(rank, chef)} alt="" width={size} height={size} draggable={false} style={{ width: size, height: size }}
        className={`shrink-0 rounded-full bg-r-raised object-cover ${className}`} />;
}

/** Zahl, die hochzählt (Score, XP). */
export function CountUp({ to, from = 0, duration = 1.1, className }: { to: number; from?: number; duration?: number; className?: string }) {
    const reduceMotion = useReducedMotion();
    const [value, setValue] = useState(from);
    useEffect(() => {
        const controls = animate(from, to, { duration: reduceMotion ? 0 : duration, ease, onUpdate: (latest) => setValue(Math.round(latest)) });
        return () => controls.stop();
    }, [from, to, duration, reduceMotion]);
    return <span className={className}>{value.toLocaleString("de-DE")}</span>;
}

export function XpBar({ ratio, className = "h-2" }: { ratio: number; className?: string }) {
    return <div className={`overflow-hidden rounded-full bg-r-line ${className}`}>
        <motion.div className="h-full rounded-full bg-r-accent shadow-[0_0_12px_var(--r-accent)]" initial={false} animate={{ width: `${Math.max(3, ratio * 100)}%` }} transition={{ duration: 0.9, ease }} />
    </div>;
}

/**
 * Gedrückt halten statt tippen – für Aktionen mit Gewicht (Prüfung beginnen). Der Ring füllt sich, die Haptik
 * tickt immer schneller; loslassen bricht ab.
 */
export function HoldButton({ children, onComplete, duration = 1.5, className = "" }: { children: ReactNode; onComplete: () => void; duration?: number; className?: string }) {
    const progress = useMotionValue(0);
    const width = useTransform(progress, (value) => `${value * 100}%`);
    const holding = useRef(false);
    const timer = useRef<number | null>(null);
    const controls = useRef<ReturnType<typeof animate> | null>(null);
    const [active, setActive] = useState(false);

    const stopTicks = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
    useEffect(() => () => { stopTicks(); controls.current?.stop(); }, []);

    function scheduleTick() {
        // Je voller der Balken, desto dichter die Ticks: 170 ms → 50 ms.
        timer.current = window.setTimeout(() => { tick(); scheduleTick(); }, 170 - progress.get() * 120);
    }

    function start() {
        if (holding.current) return;
        holding.current = true;
        setActive(true);
        tick();
        scheduleTick();
        controls.current = animate(progress, 1, {
            duration: duration * (1 - progress.get()), ease: "linear",
            onComplete: () => { stopTicks(); holding.current = false; setActive(false); onComplete(); },
        });
    }

    function cancel() {
        if (!holding.current) return;
        holding.current = false;
        setActive(false);
        stopTicks();
        controls.current?.stop();
        animate(progress, 0, { duration: 0.35, ease });
    }

    const onKey = (event: KeyboardEvent<HTMLButtonElement>, down: boolean) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (down) start(); else cancel();
    };

    return <motion.button type="button" animate={{ scale: active ? 0.97 : 1 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}
        onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
        onKeyDown={(event) => onKey(event, true)} onKeyUp={(event) => onKey(event, false)} onContextMenu={(event) => event.preventDefault()}
        className={`relative isolate overflow-hidden select-none [-webkit-touch-callout:none] touch-none ${className}`}>
        <motion.span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 bg-white/25" style={{ width }} />
        {children}
    </motion.button>;
}

/** Konfetti aus festen Winkeln (keine Zufallswerte im Render). */
export function Burst({ colors, count = 22, distance = 160, delay = 0 }: { colors: string[]; count?: number; distance?: number; delay?: number }) {
    return <span className="pointer-events-none absolute top-1/2 left-1/2" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => {
            const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.2;
            const reach = distance * (0.55 + ((index * 37) % 10) / 22);
            return <motion.span key={index} className={`absolute block ${index % 2 ? "h-2.5 w-1.5 rounded-sm" : "h-2 w-2 rounded-full"}`}
                style={{ background: colors[index % colors.length] }}
                initial={{ x: 0, y: 0, opacity: delay ? 0 : 1, rotate: 0, scale: 0.6 }}
                animate={{ x: Math.cos(angle) * reach, y: Math.sin(angle) * reach + 40, opacity: delay ? [0, 1, 0] : 0, rotate: index * 40, scale: 1 }}
                transition={{ duration: 1.3, delay, ease: [0.15, 0.7, 0.3, 1] }} />;
        })}
    </span>;
}

/** Teller-Thumbnail. Im Mockup ein Emoji, ab Phase 1 das generierte Bild. */
/** Teller auf der Karte: das generierte Foto, solange es keins gibt das Emoji des Gerichts. */
export function Plate({ emoji, image, size, dim = false }: { emoji: string; image?: string | null; size: number; dim?: boolean }) {
    if (image) return <img src={image} alt="" className={`h-full w-full rounded-full object-cover ${dim ? "grayscale" : ""}`} />;
    return <span className={`grid h-full w-full place-items-center rounded-full bg-[radial-gradient(circle_at_50%_42%,#ffffff_0%,#f3efe6_58%,#ddd5c4_100%)] ${dim ? "grayscale" : ""}`}>
        <span style={{ fontSize: size * 0.46 }} className="leading-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.18)]">{emoji}</span>
    </span>;
}

/** Kreis, der sich von der angetippten Station aus über den Bildschirm legt – und beim Schließen dorthin zurückzieht. */
export function DiveLayer({ origin, radius, background }: { origin: Point; radius: number; background: string }) {
    const at = `at ${origin.x}px ${origin.y}px`;
    return <motion.div aria-hidden="true" className="absolute inset-0" style={{ background }}
        initial={{ clipPath: `circle(0px ${at})` }} animate={{ clipPath: `circle(${radius}px ${at})` }}
        exit={{ clipPath: `circle(0px ${at})`, transition: { duration: 0.42, ease: [0.4, 0, 0.7, 0.2] } }}
        transition={{ duration: 0.62, ease }} />;
}

export function BackButton({ onClose, label = "Zurück zur Karte" }: { onClose: () => void; label?: string }) {
    return <button type="button" onClick={onClose} aria-label={label}
        className="grid h-11 w-11 place-items-center rounded-full border border-r-line bg-r-raised/80 text-r-ink shadow-md backdrop-blur transition active:scale-90">
        <ChevronLeft size={22} aria-hidden="true" />
    </button>;
}

/** Jede Abgabe einer Station – für Vervollständiger: Wie bin ich besser geworden? Antippen zeigt die Verkostung nochmal. */
export function Attempts({ attempts, tone, emoji, image, exam = false, onWatch }: { attempts: Attempt[]; tone: string; emoji: string; image: string | null; exam?: boolean; onWatch: (attempt: Attempt) => void }) {
    const scored = attempts.flatMap((attempt, index) => attempt.score === null ? [] : [{ index, score: attempt.score }]);
    const best = scored.reduce((top, attempt) => Math.max(top, attempt.score), 0);
    const points = scored.map((attempt, position) => ({ x: scored.length === 1 ? 50 : 8 + (position / (scored.length - 1)) * 84, y: 44 - (attempt.score / 100) * 38 }));
    return <section className="mt-6">
        <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-r-ink">Deine Versuche</h2>
            {scored.length > 0 && <span className="flex items-center gap-2 text-sm text-r-muted">Bestwert <span className="font-display text-lg font-semibold text-r-gold tabular-nums">{best}</span>{!exam && <Stars count={starsFor(best)} size={13} />}</span>}
        </div>
        {scored.length > 1 && <div className="relative mt-3 h-12" aria-hidden="true">
            <svg viewBox="0 0 100 48" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                {STAR_THRESHOLDS.map((threshold) => <line key={threshold} x1="0" x2="100" y1={44 - (threshold / 100) * 38} y2={44 - (threshold / 100) * 38} stroke="var(--r-line)" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
                <motion.polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--r-accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.3 }} />
            </svg>
            {points.map((point, index) => <motion.span key={index} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-r-accent bg-r-bg"
                style={{ left: `${point.x}%`, top: `${(point.y / 48) * 100}%` }} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.4 + index * 0.15, type: "spring", stiffness: 500, damping: 18 }} />)}
        </div>}
        <div className="-mx-5 mt-3 flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {attempts.map((attempt, index) => {
                const isBest = attempt.score !== null && attempt.score === best;
                const picture = attempt.photo ?? image;
                return <button key={attempt.id} type="button" onClick={() => onWatch(attempt)} aria-label={`Versuch ${index + 1} ansehen`}
                    className="relative w-40 shrink-0 snap-start pt-2 text-left transition active:scale-[0.97]">
                    {isBest && <Crown size={22} fill="currentColor" aria-label="Bestwert" className="absolute top-0 left-3 z-10 -rotate-12 text-r-gold drop-shadow-[0_3px_8px_rgba(240,180,41,0.6)]" />}
                    <span className={`relative grid aspect-square place-items-center overflow-hidden rounded-[1.25rem] ${isBest ? "shadow-[0_0_0_2px_var(--r-gold),0_12px_28px_-12px_var(--r-gold)]" : attempt.phase === "failed" ? "shadow-[0_0_0_2px_color-mix(in_oklab,var(--r-exam)_60%,transparent)]" : ""}`} style={{ background: tint(tone, 30) }}>
                        {picture ? <img loading="lazy" decoding="async" src={picture} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="text-5xl">{emoji}</span>}
                        {attempt.phase === "judging" && <span className="absolute inset-0 grid place-items-center bg-black/45"><LoaderCircle size={26} className="animate-spin text-white" aria-hidden="true" /></span>}
                    </span>
                    <span className="mt-2.5 block text-xs text-r-muted">Versuch {index + 1} · {shortDate(attempt.date)}</span>
                    {attempt.phase === "judging"
                        ? <span className="block text-sm font-semibold text-r-ink">Die Jury probiert …</span>
                        : attempt.phase === "failed"
                            ? <span className="flex items-center gap-1.5 text-sm font-semibold text-r-exam"><RotateCcw size={14} aria-hidden="true" />Erneut bewerten</span>
                            : attempt.score === null
                                ? <span className="flex items-center gap-1.5 text-sm font-semibold text-r-ink"><Check size={14} className="text-r-accent" aria-hidden="true" />Gekocht</span>
                                : <span className="flex items-center justify-between"><span className={`font-display text-2xl leading-tight font-semibold tabular-nums ${isBest ? "text-r-gold" : "text-r-ink"}`}>{attempt.score}</span>
                                    {exam ? <span className={`text-[11px] font-bold ${attempt.passed ? "text-emerald-500" : "text-r-exam"}`}>{attempt.passed ? "Bestanden" : "Nicht bestanden"}</span> : <Stars count={starsFor(attempt.score)} size={12} />}
                                </span>}
                    {(attempt.tip ?? attempt.note) && <span className="mt-1 line-clamp-3 block text-xs leading-5 text-r-muted">{attempt.tip ?? attempt.note}</span>}
                </button>;
            })}
        </div>
    </section>;
}

/** Wachssiegel einer Region: rot, ab GOLD_SEAL Punkten golden. */
export function Seal({ emoji, gold, size }: { emoji: string; gold: boolean; size: number }) {
    return <span className={`relative grid shrink-0 place-items-center rounded-full ring-4 ${gold ? "bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#c98a12_70%)] ring-[#c98a12]/35 shadow-[0_8px_22px_-6px_rgba(201,138,18,0.9)]" : "bg-[radial-gradient(circle_at_35%_30%,#e0525a,#8e1a22_72%)] ring-[#8e1a22]/30 shadow-[0_8px_20px_-6px_rgba(142,26,34,0.8)]"}`}
        style={{ width: size, height: size, fontSize: size * 0.46 }}>
        <span aria-hidden="true" className={`absolute inset-[12%] rounded-full border-2 border-dashed ${gold ? "border-[#fff3c4]/60" : "border-white/25"}`} />
        <span className="relative leading-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]">{emoji}</span>
    </span>;
}

/** Die Zutaten einer Station oder Prüfung im Kochmodus der Reise: abhaken (wenn onToggle), neue Zutaten (note) tragen „neu“
 *  und klappen ihre Erklärung auf, der Wagen pro Zutat und „Alle auf die Einkaufsliste“. source: Name des Gerichts auf der Liste. */
/**
 * "An Forge": the dish waits on Forge's Home, where the portions eaten and the meal are picked and the
 * ingredients become the list to track. Shown only with a Forge account under the same e-mail.
 */
function ForgeButton({ dish, items, notify }: { dish: { title: string; servings?: number | null }; items: { name: string; amount: string }[]; notify: (message: string) => void }) {
    const [available, setAvailable] = useState(false);
    const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
    useEffect(() => {
        let active = true;
        void forgeAvailable().then((value) => { if (active) setAvailable(value); });
        return () => { active = false; };
    }, []);
    if (!available) return <span />;

    const send = async () => {
        tick();
        setState("busy");
        // "200 g" → 200 + "g"; "etwas" or "nach Geschmack" stays as it is.
        const ingredients = items.map((item) => {
            const parsed = parseAmountText(item.amount);
            return { name: item.name, amount: parsed.amount, unit: parsed.amount === null ? item.amount.trim() : parsed.unit };
        });
        const servings = dish.servings && dish.servings > 0 ? dish.servings : 1;
        try {
            await sendToForge({ title: dish.title, servings, portions: Math.min(1, servings), ingredients });
            setState("sent");
            notify("Wartet in Forge oben auf Home. Dort wählst du Portionen und Mahlzeit.");
        } catch (caught) {
            setState("idle");
            notify(caught instanceof Error ? caught.message : "Senden an Forge hat nicht geklappt.");
        }
    };

    return <button type="button" onClick={() => void send()} disabled={state !== "idle"}
        className="-ml-1 flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-r-accent transition active:scale-95 active:bg-r-accent/10 relative hit">
        {state === "sent" ? <Check size={14} aria-hidden="true" /> : state === "busy" ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <Send size={13} aria-hidden="true" />}
        {state === "sent" ? "In Forge" : state === "busy" ? "Sende…" : "An Forge"}
    </button>;
}

export function IngredientList({ items, source, notify, checked, onToggle, forge, onOpen }: {
    items: { name: string; amount: string; note?: string | null; key?: string | null }[]; source: string; notify: (message: string, action?: ReactNode) => void;
    checked?: Set<number>; onToggle?: (index: number) => void;
    /** Eine Zutat im Zutatenbuch aufschlagen. */
    onOpen?: (key: string) => void;
    /** The dish is eaten (a station): "An Forge" sends it to Forge's Home to track. */
    forge?: { title: string; servings?: number | null };
}) {
    const cart = useIngredientCart(source, notify);
    const draft = (item: { name: string; amount: string }) => ({ name: item.name, ...parseAmountText(item.amount) });
    const all = items.length > 0 && items.every((item) => cart.has(item.name));
    return <>
        <IngredientChecklist tone="dark" className="mt-2" ingredients={items.map((item) => ({ name: item.name, amount: item.amount, note: item.note }))}
            checked={checked} onToggle={onToggle} info={(index) => { const key = items[index]?.key; return onOpen && key ? () => onOpen(key) : undefined; }}
            cart={{ has: (index) => cart.has(items[index]?.name ?? ""), add: (index) => { const item = items[index]; if (item) cart.add([draft(item)]); } }} />
        {(items.length > 1 || forge) && <div className="mt-1.5 flex items-center justify-between gap-2">
            {forge ? <ForgeButton dish={forge} items={items} notify={notify} /> : <span />}
            {items.length > 1 && <button type="button" onClick={() => cart.add(items.map(draft))}
                className="-mr-1 flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-r-accent transition active:scale-95 active:bg-r-accent/10 relative hit">
                {all ? <Check size={14} aria-hidden="true" /> : <ShoppingBasket size={14} aria-hidden="true" />}{all ? "Alles auf der Einkaufsliste" : "Alle auf die Einkaufsliste"}
            </button>}
        </div>}
    </>;
}
