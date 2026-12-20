"use client";
/* eslint-disable @next/next/no-img-element -- feste, freigestellte Figur, generierte Data-URLs und das eigene Foto */

import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Crown, Swords } from "lucide-react";

import { celebrate, pop, thud, tick, warn } from "@/lib/haptics";
import { DuelOutcome, RivalDuel, RivalRecord, rivalSrc } from "@/lib/reise";
import { Burst, CountUp, Notice, SectionTitle, ease } from "@/components/reise-ui";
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
            <span className="mb-2 font-display text-xl font-semibold drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]" style={{ color: side.color }}>{side.label}</span>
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
            initial={reduceMotion ? false : { scale: 0.5, opacity: 0, rotate: -90 }} animate={{ scale: decided ? 0.8 : 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 14, delay: 0.25 }}>VS</motion.span>
    </div>;
}

const HEADLINE: Record<DuelOutcome, string> = { win: "gewonnen", loss: "verloren", draw: "unentschieden" };

/** Das Duell in der Verkostung (auch beim Nachschauen): das Ergebnis als Satz, beide Teller wie Fotos auf dem Tisch,
 *  die Krone fällt auf den Sieger, dann der Vergleich der Jury und seine Antwort als Sprechblase. */
export function RivalCard({ duel, score, photo }: { duel: RivalDuel; score: number; photo?: string | null }) {
    const reduceMotion = useReducedMotion();
    const comparison = duel.comparison.trim() || fallbackComparison(duel, score);
    const color = OUTCOME_COLOR[duel.outcome];
    const sides = [
        { key: "you", label: "Du", image: photo, points: score, won: duel.outcome === "win", tilt: -4 },
        { key: "rival", label: duel.name, image: duel.image, points: duel.score, won: duel.outcome === "loss", tilt: 4 },
    ];
    return <section aria-label={`Duell gegen ${duel.name}`}>
        <div className="flex items-start gap-3.5">
            <img src={rivalSrc(duel.figure)} alt="" className="mt-0.5 h-12 w-12 shrink-0 rounded-full object-cover shadow-[0_0_0_2px_#120c08,0_0_0_4px_rgba(226,81,58,0.7)]" draggable={false} />
            <div className="min-w-0">
                <p className="font-display text-[1.45rem] leading-tight font-semibold text-r-ink">{duel.rematch ? "Revanche" : "Duell"} gegen {duel.name}: <span style={{ color }}>{HEADLINE[duel.outcome]}</span></p>
                <p className="mt-0.5 text-sm text-r-muted">Dein Rivale, heute als {duel.level}</p>
            </div>
        </div>

        {/* Zwei Teller wie Fotos auf dem Tisch; die Krone fällt auf den Sieger. */}
        <div className="relative mt-9 grid grid-cols-2 gap-5 px-2">
            {sides.map((side, index) => <motion.div key={side.key} className="relative text-center"
                initial={reduceMotion ? false : { opacity: 0, x: index ? 40 : -40, rotate: 0 }}
                animate={{ opacity: !side.won && duel.outcome !== "draw" ? 0.62 : 1, x: 0, rotate: side.tilt, scale: side.won ? 1.04 : 1 }}
                transition={{ type: "spring", stiffness: 220, damping: 20, delay: index * 0.08 }}>
                {side.won && <motion.span aria-hidden="true" className="absolute -top-6 left-1/2 z-10 -translate-x-1/2 text-r-gold drop-shadow-[0_4px_10px_rgba(240,180,41,0.6)]"
                    initial={reduceMotion ? false : { y: -40, opacity: 0, rotate: -30 }} animate={{ y: 0, opacity: 1, rotate: side.tilt * -1 }} transition={{ delay: 0.55, type: "spring", stiffness: 420, damping: 12 }}>
                    <Crown size={30} fill="currentColor" />
                </motion.span>}
                <span className="relative block overflow-hidden rounded-xl bg-[#f3ece0] p-1.5 pb-7 shadow-[0_18px_30px_-14px_rgba(0,0,0,0.85)]">
                    <span className="relative block aspect-square overflow-hidden rounded-md bg-r-surface">
                        {side.image ? <img src={side.image} alt={index ? `Der Teller von ${duel.name}` : "Dein Teller"} className={`h-full w-full object-cover ${!side.won && duel.outcome !== "draw" ? "grayscale-[0.6]" : ""}`} draggable={false} />
                            : <span className="grid h-full w-full place-items-center text-3xl" aria-hidden="true">🍽️</span>}
                    </span>
                    <span className="absolute inset-x-0 bottom-1.5 text-[13px] font-semibold text-[#3b2c20]">{side.label}</span>
                </span>
                <p className={`mt-3 font-display text-[2.1rem] leading-none font-semibold tabular-nums ${side.won ? "text-r-gold" : "text-r-ink"}`}>{side.points}</p>
            </motion.div>)}
            <motion.span aria-hidden="true" className="absolute top-[36%] left-1/2 z-20 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-[#f3ece0] bg-[#1a120d] font-display text-lg font-black text-[#f3ece0] italic shadow-[0_0_0_4px_rgba(26,18,13,0.6),0_10px_24px_rgba(0,0,0,0.6)]"
                initial={reduceMotion ? false : { scale: 0.5, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ delay: 0.3, type: "spring", stiffness: 500, damping: 14 }}>VS</motion.span>
        </div>

        <p className="mt-6 text-[15px] leading-7 text-r-ink">{comparison}</p>
        {duel.line && <div className="mt-4 flex items-start gap-3">
            <img src={rivalSrc(duel.figure)} alt="" className="mt-1 h-8 w-8 shrink-0 rounded-full object-cover" draggable={false} />
            <p className="relative rounded-2xl rounded-tl-md bg-r-raised px-4 py-2.5 text-[15px] leading-6 text-r-ink">
                <span className="sr-only">{duel.name}: </span>„{duel.line}“
            </p>
        </div>}
        <p className="mt-4 text-sm leading-6 text-r-muted">
            Bilanz gegen {duel.name}: <span className="font-semibold text-r-ink tabular-nums">{recordText(duel.record)}</span>.
            {duel.outcome !== "win" ? ` Er wartet an dieser Station auf deine Revanche – koch sie nochmal.` : duel.rematch ? " Revanche geglückt." : ""}
            {duel.flaws.length > 0 && <span className="block text-r-muted/80">Seine Schwächen heute: {duel.flaws.join(", ")}.</span>}
        </p>
    </section>;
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

/** Die Bilanz im Profil wie ein Spielstand: Günther, dein Ergebnis gegen seins in großen Ziffern, ein Satz darunter. */
export function RivalProfile({ rival }: { rival: RivalRecord & { name: string; figure: number } }) {
    const reduceMotion = useReducedMotion();
    const total = rival.wins + rival.losses + rival.draws;
    const lead = rival.wins - rival.losses;
    return <section className="mt-9">
        <SectionTitle icon={<Swords size={19} style={{ color: RIVAL_COLOR }} aria-hidden="true" />} aside={`${total} ${total === 1 ? "Duell" : "Duelle"}`}>Dein Rivale</SectionTitle>
        <div className="relative mt-3 flex items-end gap-4">
            <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(226,81,58,0.35),transparent_70%)] blur-xl" />
            <motion.img src={rivalSrc(rival.figure, true)} alt="" className="relative h-32 w-28 shrink-0 object-contain object-bottom" draggable={false}
                initial={reduceMotion ? false : { x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 20 }} />
            <div className="min-w-0 flex-1 pb-2">
                <p className="font-display text-2xl leading-tight font-semibold text-r-ink">{rival.name}</p>
                <div className="mt-1 flex items-end gap-3">
                    <span className="text-center"><span className="block font-display text-[2.6rem] leading-none font-semibold text-r-gold tabular-nums">{rival.wins}</span><span className="text-xs text-r-muted">du</span></span>
                    <span className="pb-5 font-display text-2xl text-r-muted">:</span>
                    <span className="text-center"><span className="block font-display text-[2.6rem] leading-none font-semibold tabular-nums" style={{ color: RIVAL_COLOR }}>{rival.losses}</span><span className="text-xs text-r-muted">{rival.name}</span></span>
                </div>
            </div>
        </div>
        <p className="mt-3 text-sm leading-6 text-r-muted">
            {lead > 0 ? "Du liegst vorn. " : lead < 0 ? "Er liegt vorn – Zeit für Revanchen. " : "Gleichstand. "}
            {rival.draws ? `${rival.draws}× unentschieden. ` : ""}Er taucht unangekündigt auf, kocht dein Gericht nach und wird mit dir besser. Jede Station zählt einmal, mit deinem besten Ergebnis.
        </p>
    </section>;
}

/** In der Station, solange die Revanche offen ist: Er wartet hier auf dich. */
export function RivalRematch({ best }: { best: DuelOutcome }) {
    if (best === "win") return null;
    return <Notice className="mt-6" color={RIVAL_COLOR} icon={<Swords size={20} aria-hidden="true" />} title="Revanche offen"
        text={`${best === "loss" ? "Dein Rivale hat dich hier geschlagen" : "Gegen deinen Rivalen stand es hier unentschieden"} – koch die Station nochmal, dann tritt er wieder an.`} />;
}
