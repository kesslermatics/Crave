"use client";
/* eslint-disable @next/next/no-img-element -- feste, freigestellte Figur, generierte Data-URLs und das eigene Foto */

import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Swords } from "lucide-react";

import { celebrate, pop, thud, tick, warn } from "@/lib/haptics";
import { DUEL_LABELS, DuelOutcome, RivalDuel, RivalRecord, rivalSrc } from "@/lib/reise";
import { Burst, CountUp, ease } from "@/components/reise-ui";
import { ShoutBurst, SpeedLines } from "@/components/reise-visit";

/**
 * Der Rivale (Phase 8): Günther taucht unangekündigt bei der Verkostung auf, fordert dich heraus wie ein Rivale im
 * Videospiel, und die Jury stellt beide Teller nebeneinander. Er ändert dein Urteil nie; ein Sieg bringt Safran, nach
 * einer Niederlage oder einem Unentschieden wartet er an der Station auf die Revanche.
 */

/** Seine Farbe: heißes Rot-Orange aus der warmen Reise-Palette. */
export const RIVAL_COLOR = "#e2513a";
const OUTCOME_COLOR: Record<DuelOutcome, string> = { win: "var(--r-gold)", loss: RIVAL_COLOR, draw: "var(--r-muted)" };
const OUTCOME_SHOUT: Record<DuelOutcome, string> = { win: "Sieg!", loss: "Niederlage", draw: "Unentschieden" };

/** Deine Siege zu seinen, dahinter die Unentschieden. */
export const recordText = (record: RivalRecord) => `${record.wins} : ${record.losses}${record.draws ? ` · ${record.draws}× unentschieden` : ""}`;

function fallbackComparison(duel: RivalDuel, score: number) {
    return duel.outcome === "win" ? `Dein Teller hat mehr überzeugt – ${score} zu ${duel.score}.`
        : duel.outcome === "loss" ? `Diesmal war sein Teller besser – ${duel.score} zu ${score}.` : `Gleichstand – beide ${score} Punkte.`;
}

/** Das Duell im Vollbild: Herausforderung mit Spruch, beide Teller im Vergleich, das Ergebnis, das Urteil der Jury und seine Reaktion. */
export function RivalBattle({ duel, score, photo, onDone }: { duel: RivalDuel; score: number; photo?: string | null; onDone: () => void }) {
    const reduceMotion = useReducedMotion();
    // 0 laden, 1 Streifen, 2 Figur und Ausruf, 3 Spruch, 4 Teller und Punkte, 5 Ergebnis und Jury, 6 seine Reaktion
    const [phase, setPhase] = useState(reduceMotion ? 3 : 0);
    const [chars, setChars] = useState(0);
    const [loaded, setLoaded] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const comparison = duel.comparison.trim() || fallbackComparison(duel, score);
    const text = phase <= 3 ? duel.intro : phase === 5 ? comparison : phase >= 6 ? duel.line : "";
    const speaker = phase === 5 ? { name: "Jury", title: "vergleicht beide Teller", color: "var(--r-gold)" } : { name: duel.name, title: `Rivale · ${duel.level}`, color: RIVAL_COLOR };
    const typing = phase === 3 || phase >= 5;
    const typed = !typing || chars >= text.length;

    // Erst loslegen, wenn Figur und sein Teller geladen sind (höchstens 800 ms warten).
    useEffect(() => {
        let left = duel.image ? 2 : 1;
        const done = () => { left -= 1; if (left <= 0) setLoaded(true); };
        const figure = new window.Image();
        figure.onload = done;
        figure.onerror = done;
        figure.src = rivalSrc(duel.figure, true);
        if (duel.image) {
            const plate = new window.Image();
            plate.onload = done;
            plate.onerror = done;
            plate.src = duel.image;
        }
        const timer = window.setTimeout(() => setLoaded(true), 800);
        root.current?.focus();
        return () => window.clearTimeout(timer);
    }, [duel.figure, duel.image]);

    // Die Szenen laufen von selbst an; Text tippt sich, bis man antippt.
    useEffect(() => {
        if (!loaded || reduceMotion) return;
        const waits: Record<number, number> = { 0: 60, 1: 560, 2: 700, 4: 1900 };
        if (!(phase in waits)) return;
        const timer = window.setTimeout(() => {
            if (phase === 0) thud();
            if (phase === 1) pop();
            if (phase === 4) {
                if (duel.outcome === "win") celebrate(); else if (duel.outcome === "loss") warn(); else tick();
            }
            setChars(0);
            setPhase(phase + 1);
        }, waits[phase]);
        return () => window.clearTimeout(timer);
    }, [loaded, phase, reduceMotion, duel.outcome]);
    useEffect(() => {
        if (!typing || chars >= text.length) return;
        const timer = window.setTimeout(() => setChars((value) => Math.min(text.length, value + 2)), 26);
        return () => window.clearTimeout(timer);
    }, [typing, chars, text.length]);

    function next() {
        if (phase < 3) { setChars(0); setPhase(3); return; }
        if (!typed) { setChars(text.length); return; }
        tick();
        if (phase === 3) { setChars(0); setPhase(reduceMotion ? 5 : 4); return; }
        if (phase === 4) { setChars(0); setPhase(5); return; }
        if (phase === 5) { setChars(0); setPhase(6); return; }
        onDone();
    }
    function onKey(event: KeyboardEvent) {
        if (event.key === "Enter" || event.key === " " || event.key === "Escape") { event.preventDefault(); next(); }
    }

    const duelView = phase >= 4;
    const decided = phase >= 5;
    return <motion.div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${duel.name}, dein Rivale, fordert dich heraus`} onClick={next} onKeyDown={onKey}
        className="fixed inset-0 z-[95] cursor-pointer overflow-hidden outline-none select-none"
        style={{ background: `radial-gradient(circle at 50% 36%, color-mix(in oklab, ${RIVAL_COLOR} 52%, #120c08) 0%, #0d0806 80%)` }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
        <motion.div className="absolute inset-0" animate={phase === 2 && !reduceMotion ? { x: [0, -12, 10, -7, 4, 0], y: [0, 7, -5, 4, -2, 0] } : undefined} transition={{ duration: 0.45 }}>
            {!duelView && phase >= 2 && <SpeedLines live={!reduceMotion} />}
            {duelView && <DuelBackdrop decided={decided} outcome={duel.outcome} />}

            <div className="absolute inset-0 flex flex-col items-center px-3" style={{ paddingTop: "calc(env(safe-area-inset-top) + 9vh)", paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
                <div className="relative min-h-0 w-full max-w-[480px] flex-1">
                    <AnimatePresence mode="wait">
                        {phase >= 2 && !duelView && <motion.div key="figure" className="absolute inset-x-0 top-[6vh] -bottom-10"
                            initial={reduceMotion ? false : { x: "65%", opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: "-40%", opacity: 0, transition: { duration: 0.25 } }}
                            transition={{ type: "spring", stiffness: 240, damping: 22 }}>
                            <motion.img src={rivalSrc(duel.figure, true)} alt="" draggable={false} className="h-full w-full object-contain object-bottom"
                                style={{ filter: `drop-shadow(0 0 30px color-mix(in oklab, ${RIVAL_COLOR} 70%, transparent)) drop-shadow(0 18px 24px rgba(0,0,0,0.6))`, transformOrigin: "50% 100%" }}
                                animate={reduceMotion ? undefined : { y: [0, -6, 0], rotate: [0, 1, 0] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut", delay: 0.5 }} />
                        </motion.div>}
                        {duelView && <motion.div key="duel" className="absolute inset-0 flex flex-col justify-center"
                            initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.35, ease }}>
                            <Plates duel={duel} score={score} photo={photo} decided={decided} counting={phase >= 4} />
                        </motion.div>}
                    </AnimatePresence>
                </div>

                {/* Textbox mit Namensschild wie im Videospiel; der Satz tippt sich hinein. */}
                <motion.div className="relative z-10 w-full max-w-xl" style={{ visibility: typing ? "visible" : "hidden" }}
                    initial={false} animate={typing ? { y: 0, opacity: 1 } : { y: reduceMotion ? 0 : 40, opacity: 0 }} transition={{ duration: 0.3, ease }}>
                    {phase >= 6 && <motion.img src={rivalSrc(duel.figure, true)} alt="" aria-hidden="true" draggable={false}
                        className="pointer-events-none absolute -top-[5.5rem] right-2 h-28 w-28 object-contain object-bottom"
                        initial={reduceMotion ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} />}
                    <div className="relative rounded-[1.4rem] border-2 bg-[#0e0a08]/92 px-5 pt-6 pb-4 shadow-[0_-10px_40px_rgba(0,0,0,0.5)] backdrop-blur-md" style={{ borderColor: speaker.color }}>
                        <span className="absolute -top-4 left-4 flex max-w-[calc(100%-2rem)] items-baseline gap-2 rounded-xl px-3 py-1 shadow-lg" style={{ background: speaker.color }}>
                            <span className="truncate text-sm font-black tracking-wide text-[#15100c] uppercase">{speaker.name}</span>
                            <span className="shrink-0 text-[11px] font-semibold text-[#15100c]/75">{speaker.title}</span>
                        </span>
                        <p className="min-h-14 text-[17px] leading-7 text-white" aria-hidden="true">{text.slice(0, chars)}<span className="opacity-0">{text.slice(chars)}</span></p>
                        <p className="sr-only" aria-live="polite">{typing ? text : ""}</p>
                        <span className="mt-1 flex items-center justify-between gap-2 text-[11px] font-semibold tracking-[0.18em] text-white/55 uppercase">
                            {phase >= 6 ? <span className="flex items-center gap-1.5 normal-case tracking-normal text-white/80"><Swords size={13} aria-hidden="true" />Bilanz gegen {duel.name}: <b className="text-white tabular-nums">{recordText(duel.record)}</b></span> : <span />}
                            <span className="flex items-center gap-1.5">{typed ? "Weiter" : "Antippen"}
                                <motion.span aria-hidden="true" animate={reduceMotion ? undefined : { y: [0, 3, 0] }} transition={{ duration: 0.8, repeat: Infinity }} className="text-white/80">▼</motion.span>
                            </span>
                        </span>
                    </div>
                </motion.div>
            </div>

            {/* Die Herausforderung knallt herein und setzt sich über die Figur. */}
            {phase >= 2 && !duelView && <motion.div className="absolute left-1/2 z-20 w-[min(88vw,420px)] -translate-x-1/2" style={{ top: "calc(env(safe-area-inset-top) + 2vh)" }}
                initial={reduceMotion ? false : { scale: 3, opacity: 0, rotate: 18 }} animate={{ scale: phase >= 3 ? 0.78 : 1, opacity: 1, rotate: 5, y: phase >= 3 ? -16 : 0 }}
                transition={{ type: "spring", stiffness: 520, damping: 17 }}>
                <ShoutBurst text={duel.rematch ? "Revanche!" : "Rivale!"} color={RIVAL_COLOR} />
            </motion.div>}
            {/* Ergebnis */}
            {decided && <motion.div className="pointer-events-none absolute left-1/2 z-20 -translate-x-1/2" style={{ top: "calc(env(safe-area-inset-top) + 2.5vh)" }}
                initial={reduceMotion ? false : { scale: 2.6, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ type: "spring", stiffness: 480, damping: 16 }}>
                <span className="block rounded-2xl border-[5px] border-double px-5 py-1.5 font-display text-4xl font-bold tracking-wide uppercase shadow-[0_14px_40px_rgba(0,0,0,0.55)]"
                    style={{ borderColor: OUTCOME_COLOR[duel.outcome], color: OUTCOME_COLOR[duel.outcome], background: "rgba(14,10,8,0.82)" }}>{OUTCOME_SHOUT[duel.outcome]}</span>
                {duel.outcome === "win" && !reduceMotion && <span className="absolute top-1/2 left-1/2"><Burst colors={["var(--r-gold)", "#ffffff", RIVAL_COLOR]} count={30} distance={180} /></span>}
            </motion.div>}
        </motion.div>

        {/* Kampf-Übergang: Streifen schieben sich von beiden Seiten über das Bild und wieder hinaus. */}
        {phase >= 1 && phase <= 2 && !reduceMotion && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30">
            {Array.from({ length: 7 }, (_, index) => <motion.span key={index} className="absolute inset-x-0 block"
                style={{ top: `${(index * 100) / 7}%`, height: `${100 / 7 + 0.4}%`, background: index % 2 ? "#0d0806" : RIVAL_COLOR }}
                initial={{ x: index % 2 ? "-102%" : "102%" }} animate={{ x: [index % 2 ? "-102%" : "102%", "0%", "0%", index % 2 ? "102%" : "-102%"] }}
                transition={{ duration: 1.05, times: [0, 0.42, 0.58, 1], ease: "easeInOut", delay: index * 0.025 }} />)}
        </div>}
    </motion.div>;
}

/** Zwei Hälften hinter dem Duell: links deine Farbe, rechts seine, dazwischen ein schräger Schnitt. */
function DuelBackdrop({ decided, outcome }: { decided: boolean; outcome: DuelOutcome }) {
    return <div aria-hidden="true" className="absolute inset-0">
        <div className="absolute inset-0" style={{ background: "linear-gradient(115deg, color-mix(in oklab, var(--r-accent) 42%, #120c08) 0%, #120c08 49.6%, transparent 50%)" }} />
        <div className="absolute inset-0" style={{ background: `linear-gradient(115deg, transparent 50%, #120c08 50.4%, color-mix(in oklab, ${RIVAL_COLOR} 46%, #120c08) 100%)` }} />
        <motion.div className="absolute inset-0" animate={{ opacity: decided ? 1 : 0 }} transition={{ duration: 0.5 }}
            style={{ background: `radial-gradient(circle at ${outcome === "win" ? "28%" : outcome === "loss" ? "72%" : "50%"} 45%, color-mix(in oklab, ${OUTCOME_COLOR[outcome]} 30%, transparent), transparent 55%)` }} />
    </div>;
}

/** Beide Teller nebeneinander, darunter die Punkte, die hochzählen. Der Sieger leuchtet, der andere tritt zurück. */
function Plates({ duel, score, photo, decided, counting }: { duel: RivalDuel; score: number; photo?: string | null; decided: boolean; counting: boolean }) {
    const reduceMotion = useReducedMotion();
    const sides = [
        { key: "you", label: "Du", image: photo, points: score, won: duel.outcome === "win", color: "var(--r-accent)" },
        { key: "rival", label: duel.name, image: duel.image, points: duel.score, won: duel.outcome === "loss", color: RIVAL_COLOR },
    ];
    return <div className="relative grid grid-cols-2 items-center gap-3 px-1">
        {sides.map((side, index) => <motion.div key={side.key} className="flex flex-col items-center"
            initial={reduceMotion ? false : { x: index ? 80 : -80, opacity: 0 }}
            animate={{ x: 0, opacity: decided && !side.won && duel.outcome !== "draw" ? 0.5 : 1, scale: decided && side.won ? 1.06 : decided && duel.outcome !== "draw" ? 0.94 : 1,
                filter: decided && !side.won && duel.outcome !== "draw" ? "grayscale(0.7)" : "grayscale(0)" }}
            transition={{ type: "spring", stiffness: 260, damping: 22, delay: reduceMotion ? 0 : index * 0.08 }}>
            <span className="mb-2 rounded-full px-3 py-0.5 text-xs font-black tracking-[0.16em] text-[#15100c] uppercase" style={{ background: side.color }}>{side.label}</span>
            <span className="relative block aspect-square w-full overflow-hidden rounded-[1.4rem] border-4 bg-r-surface shadow-[0_18px_40px_-16px_rgba(0,0,0,0.8)]"
                style={{ borderColor: decided && side.won ? "var(--r-gold)" : "rgba(255,255,255,0.12)", boxShadow: decided && side.won ? "0 0 36px -6px var(--r-gold)" : undefined }}>
                {side.image ? <img src={side.image} alt={index ? `Der Teller von ${duel.name}` : "Dein Teller"} className="h-full w-full object-cover" draggable={false} />
                    : <span className="grid h-full w-full place-items-center text-4xl" aria-hidden="true">🍽️</span>}
            </span>
            <span className="mt-2 font-display text-5xl leading-none font-semibold text-white tabular-nums">
                {counting ? <CountUp to={side.points} from={0} duration={reduceMotion ? 0 : 1.5} /> : 0}
            </span>
        </motion.div>)}
        <motion.span aria-hidden="true" className="absolute top-[42%] left-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white/80 bg-[#120c08] font-display text-xl font-black text-white shadow-[0_0_30px_rgba(226,81,58,0.6)]"
            initial={reduceMotion ? false : { scale: 0, rotate: -90 }} animate={{ scale: decided ? 0.8 : 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 14, delay: 0.25 }}>VS</motion.span>
    </div>;
}

/** Das Duell als Karte in der Verkostung (auch beim Nachschauen eines alten Versuchs). */
export function RivalCard({ duel, score, photo }: { duel: RivalDuel; score: number; photo?: string | null }) {
    const color = OUTCOME_COLOR[duel.outcome];
    const comparison = duel.comparison.trim() || fallbackComparison(duel, score);
    return <div className="overflow-hidden rounded-[1.5rem] border bg-r-surface" style={{ borderColor: `color-mix(in oklab, ${RIVAL_COLOR} 45%, transparent)` }}>
        <div className="flex items-center gap-3 border-b border-r-line px-4 py-3" style={{ background: `linear-gradient(110deg, color-mix(in oklab, ${RIVAL_COLOR} 18%, transparent), transparent 70%)` }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border-2 bg-r-bg" style={{ borderColor: RIVAL_COLOR }}>
                <img src={rivalSrc(duel.figure)} alt="" className="h-full w-full object-cover" draggable={false} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-r-ink">{duel.rematch ? `Revanche gegen ${duel.name}` : `Duell gegen ${duel.name}`}</span>
                <span className="block text-xs text-r-muted">Dein Rivale · {duel.level}</span>
            </span>
            <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-black uppercase" style={{ color: duel.outcome === "draw" ? "var(--r-ink)" : "#15100c", background: color }}>{DUEL_LABELS[duel.outcome]}</span>
        </div>
        <div className="grid grid-cols-2 gap-3 px-4 pt-4">
            {[{ label: "Du", image: photo, points: score, won: duel.outcome === "win" }, { label: duel.name, image: duel.image, points: duel.score, won: duel.outcome === "loss" }].map((side) =>
                <div key={side.label} className="text-center">
                    <span className={`relative block aspect-square overflow-hidden rounded-2xl border-2 ${side.won ? "border-r-gold" : "border-r-line"}`}>
                        {side.image ? <img src={side.image} alt={side.label === "Du" ? "Dein Teller" : `Der Teller von ${duel.name}`} className="h-full w-full object-cover" draggable={false} />
                            : <span className="grid h-full w-full place-items-center text-3xl" aria-hidden="true">🍽️</span>}
                    </span>
                    <span className="mt-1.5 block text-xs font-semibold text-r-muted">{side.label} · <b className={`text-base tabular-nums ${side.won ? "text-r-gold" : "text-r-ink"}`}>{side.points}</b></span>
                </div>)}
        </div>
        <div className="space-y-2.5 px-4 pt-3 pb-4">
            <p className="text-sm leading-6 text-r-ink">{comparison}</p>
            {duel.line && <p className="relative rounded-2xl rounded-tl-sm border border-r-line bg-r-raised px-3.5 py-2.5 text-sm leading-6 text-r-ink">
                <span className="mr-1.5 text-xs font-black uppercase" style={{ color: RIVAL_COLOR }}>{duel.name}:</span>„{duel.line}“
            </p>}
            {duel.flaws.length > 0 && <p className="text-xs leading-5 text-r-muted">Seine Schwächen heute: {duel.flaws.join(" · ")}</p>}
            <p className="flex items-center gap-1.5 text-xs text-r-muted"><Swords size={13} aria-hidden="true" />Bilanz gegen {duel.name}: <b className="text-r-ink tabular-nums">{recordText(duel.record)}</b></p>
            {duel.outcome !== "win" && <p className="rounded-xl bg-r-bg/50 px-3 py-2 text-xs leading-5 text-r-muted">
                {duel.name} wartet an dieser Station auf deine Revanche – koch sie nochmal, dann tritt er wieder an.
            </p>}
            {duel.outcome === "win" && duel.rematch && <p className="text-xs font-semibold text-r-gold">Revanche geglückt.</p>}
        </div>
    </div>;
}

/** Kleines Abzeichen an der Station auf der Karte, sobald er dort war: gekreuzte Klingen, golden nach einem Sieg. */
export function RivalBadge({ best, className = "" }: { best: DuelOutcome; className?: string }) {
    const color = OUTCOME_COLOR[best];
    return <span title={best === "win" ? "Rivale geschlagen" : "Revanche offen"} aria-hidden="true"
        className={`pointer-events-none grid h-9 w-9 place-items-center rounded-full border-2 bg-r-raised shadow-[0_6px_14px_-4px_rgba(0,0,0,0.6)] ${className}`}
        style={{ borderColor: color, color: best === "draw" ? "var(--r-ink)" : color }}>
        <Swords size={16} />
    </span>;
}

/** Die Bilanz im Profil. */
export function RivalProfile({ rival }: { rival: RivalRecord & { name: string; figure: number } }) {
    const total = rival.wins + rival.losses + rival.draws;
    return <section className="mt-7">
        <h3 className="flex items-center gap-2 font-display text-xl font-semibold"><Swords size={18} style={{ color: RIVAL_COLOR }} aria-hidden="true" />Dein Rivale</h3>
        <div className="mt-3 flex items-center gap-4 overflow-hidden rounded-[1.5rem] border p-4" style={{ borderColor: `color-mix(in oklab, ${RIVAL_COLOR} 40%, transparent)`, background: `linear-gradient(110deg, color-mix(in oklab, ${RIVAL_COLOR} 16%, transparent), transparent 75%)` }}>
            <img src={rivalSrc(rival.figure, true)} alt="" className="h-24 w-20 shrink-0 object-contain object-bottom" draggable={false} />
            <span className="min-w-0 flex-1">
                <span className="block font-display text-2xl font-semibold text-r-ink">{rival.name}</span>
                <span className="block text-xs leading-5 text-r-muted">Taucht unangekündigt auf und kocht dein Gericht nach. Er wird mit dir besser.</span>
                <span className="mt-2 flex gap-2 text-center">
                    {[["Siege", rival.wins, "var(--r-gold)"], ["Niederlagen", rival.losses, RIVAL_COLOR], ["Unentschieden", rival.draws, "var(--r-muted)"]].map(([label, value, color]) =>
                        <span key={label as string} className="flex-1 rounded-xl bg-r-bg/50 px-1.5 py-1.5">
                            <span className="block font-display text-xl leading-none font-semibold tabular-nums" style={{ color: color as string }}>{value as number}</span>
                            <span className="mt-0.5 block text-[10px] text-r-muted">{label as string}</span>
                        </span>)}
                </span>
            </span>
        </div>
        <p className="mt-2 text-xs text-r-muted">{total} {total === 1 ? "Duell" : "Duelle"} – jede Station zählt einmal, mit deinem besten Ergebnis.</p>
    </section>;
}

/** In der Station, solange die Revanche offen ist: Er wartet hier auf dich. */
export function RivalRematch({ best }: { best: DuelOutcome }) {
    if (best === "win") return null;
    return <div className="flex items-center gap-3 rounded-2xl border px-4 py-3" style={{ borderColor: `color-mix(in oklab, ${RIVAL_COLOR} 45%, transparent)`, background: `color-mix(in oklab, ${RIVAL_COLOR} 10%, transparent)` }}>
        <Swords size={18} className="shrink-0" style={{ color: RIVAL_COLOR }} aria-hidden="true" />
        <span className="min-w-0 text-sm leading-5 text-r-ink">
            <b>Revanche offen.</b> {best === "loss" ? "Dein Rivale hat dich hier geschlagen" : "Gegen deinen Rivalen stand es hier unentschieden"} – koch die Station nochmal, dann tritt er wieder an.
        </span>
    </div>;
}
