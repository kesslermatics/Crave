"use client";
/* eslint-disable @next/next/no-img-element -- feste, freigestellte Figuren und generierte Data-URLs */

import { ChangeEvent, KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, Clock, Heart, LoaderCircle, Newspaper, ShieldCheck, SkipForward, Sparkles, Star, Users, Wine } from "lucide-react";

import { pop, thud, tick } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { GuestbookEntry, RANKS, RETIRED_VISITORS, StationVisit, VISIT_KEYS, VisitKey, VisitResult, VisitTask, shortDate, visitor, visitorSrc } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { BackButton, Burst, CountUp, ease } from "@/components/reise-ui";

/** Bonus-XP eines Besuchs und wofür (gleiche Werte wie VISIT_BONUS in backend/app/reise.py). */
export const VISIT_BONUS: Partial<Record<VisitKey, { xp: number; when: string }>> = {
    ramsay: { xp: 30, when: "fürs Überleben" },
    ansturm: { xp: 30, when: "wenn du in der Zeit bleibst" },
    schueler: { xp: 20, when: "für eine gute Erklärung (ab 7/10)" },
    lebensmittelkontrolle: { xp: 20, when: "für die grüne Plakette" },
    mystery: { xp: 20, when: "wenn die Zutat gut eingebaut ist (ab 6/10)" },
    kuehlschrank: { xp: 20, when: "fürs Kochen aus dem Kühlschrank" },
    wissenschaftler: { xp: 15, when: "für die Chemiestunde" },
    frueher: { xp: 15, when: "für den Vergleich mit früher" },
    stromausfall: { xp: 15, when: "fürs Kochen ohne Strom" },
    bauer: { xp: 15, when: "wenn die Saisonzutat glänzt (ab 6/10)" },
    stammgast: { xp: 15, when: "wenn sein Wunsch erfüllt ist (ab 7/10)" },
    tellerwaescher: { xp: 10, when: "für wenig Abwasch (ab 7/10)" },
};

/* ---------------------------------------------------------------- Vollbild-Auftritt */

/** Gezackte Comic-Sprechblase mit dem Ausruf (feste Zacken, keine Zufallswerte im Render). */
export function ShoutBurst({ text, color }: { text: string; color: string }) {
    const points = useMemo(() => {
        const spikes = 22;
        return Array.from({ length: spikes * 2 }, (_, index) => {
            const angle = (index / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
            const outer = index % 2 === 0;
            const radius = outer ? 1 - ((index * 37) % 9) / 40 : 0.7 + ((index * 13) % 5) / 50;
            return `${(Math.cos(angle) * 100 * radius).toFixed(1)},${(Math.sin(angle) * 62 * radius).toFixed(1)}`;
        }).join(" ");
    }, []);
    const long = text.length > 12;
    return <div className="relative aspect-[100/62] w-full">
        <svg viewBox="-104 -66 208 132" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
            <polygon points={points} transform="translate(7 7)" style={{ fill: color }} />
            <polygon points={points} fill="#fffdf6" stroke="#15100c" strokeWidth="5" strokeLinejoin="round" />
        </svg>
        <span className={`absolute inset-0 grid place-items-center px-[17%] text-center leading-[0.95] font-black tracking-tight uppercase italic ${long ? "text-[clamp(1.5rem,7.5vw,2.6rem)]" : "text-[clamp(2.1rem,11vw,3.6rem)]"}`}
            style={{ color, WebkitTextStroke: "1.5px #15100c", textShadow: "3px 3px 0 #15100c" }}>{text}</span>
    </div>;
}

/** Konzentrationslinien wie im Manga: von außen zur Mitte, die Mitte bleibt frei. */
export function SpeedLines({ live }: { live: boolean }) {
    const lines = useMemo(() => Array.from({ length: 56 }, (_, index) => {
        const angle = (index / 56) * Math.PI * 2 + ((index * 17) % 7) / 40;
        const inner = 58 + ((index * 29) % 34);
        const width = 0.012 + ((index * 11) % 5) / 260;
        const at = (radius: number, offset: number) => `${(Math.cos(angle + offset) * radius).toFixed(1)},${(Math.sin(angle + offset) * radius).toFixed(1)}`;
        return { d: `M${at(170, -width)} L${at(inner, 0)} L${at(170, width)} Z`, opacity: 0.1 + ((index * 7) % 5) / 22 };
    }), []);
    return <motion.svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true"
        animate={live ? { rotate: [0, 2, -1, 0], scale: [1, 1.03, 1] } : undefined} transition={{ duration: 0.5, repeat: Infinity, ease: "linear" }}>
        {lines.map((line, index) => <path key={index} d={line.d} fill="#fff" opacity={line.opacity} />)}
    </motion.svg>;
}

/** Der Besuch platzt herein – wie „Objection!“: Blitz, Wackeln, Ausruf in der Zacken-Blase, die Figur rutscht ins Bild
 *  und sagt ihren Satz in der Textbox. Antippen beschleunigt, danach geht es weiter. */
export function VisitEntrance({ visitKey, shout, line, onDone }: { visitKey: VisitKey; shout?: string; line: string; onDone: () => void }) {
    const reduceMotion = useReducedMotion();
    const who = visitor(visitKey);
    const text = shout?.trim() || who.shout;
    const [loaded, setLoaded] = useState(false);
    const [phase, setPhase] = useState(reduceMotion ? 3 : 0);  // 0 warten, 1 Ausruf, 2 Figur, 3 Text
    const [chars, setChars] = useState(reduceMotion ? line.length : 0);
    const root = useRef<HTMLDivElement>(null);

    // Erst loslegen, wenn die Figur geladen ist (höchstens 700 ms warten).
    useEffect(() => {
        const image = new window.Image();
        image.onload = () => setLoaded(true);
        image.src = visitorSrc(visitKey, true);
        const timer = window.setTimeout(() => setLoaded(true), 700);
        root.current?.focus();
        return () => window.clearTimeout(timer);
    }, [visitKey]);
    useEffect(() => {
        if (!loaded || reduceMotion || phase >= 3) return;
        const timer = window.setTimeout(() => {
            if (phase === 0) thud();
            if (phase === 1) pop();
            setPhase(phase + 1);
        }, [80, 820, 650][phase]);
        return () => window.clearTimeout(timer);
    }, [loaded, phase, reduceMotion]);
    useEffect(() => {
        if (phase < 3 || chars >= line.length) return;
        const timer = window.setTimeout(() => setChars((value) => Math.min(line.length, value + 2)), 28);
        return () => window.clearTimeout(timer);
    }, [phase, chars, line.length]);

    function next() {
        if (phase < 3) { setPhase(3); return; }
        if (chars < line.length) { setChars(line.length); return; }
        tick();
        onDone();
    }
    function onKey(event: KeyboardEvent) {
        if (event.key === "Enter" || event.key === " " || event.key === "Escape") { event.preventDefault(); next(); }
    }

    return <motion.div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${who.name} kommt zu Besuch`} onClick={next} onKeyDown={onKey}
        className="fixed inset-0 z-[95] cursor-pointer overflow-hidden outline-none select-none"
        style={{ background: `radial-gradient(circle at 50% 38%, color-mix(in oklab, ${who.color} 58%, #120c08) 0%, #0d0806 78%)` }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
        <motion.div className="absolute inset-0" animate={phase >= 1 && !reduceMotion ? { x: [0, -14, 12, -9, 6, -3, 0], y: [0, 8, -6, 5, -3, 0] } : undefined} transition={{ duration: 0.45 }}>
            <SpeedLines live={phase >= 1 && !reduceMotion} />

            {/* Figur und Textbox als Spalte: Die Figur steht auf der Textbox, die Box hält ihren Platz schon vorher frei. */}
            <div className="absolute inset-0 flex flex-col items-center px-3" style={{ paddingTop: "calc(env(safe-area-inset-top) + 12vh)", paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
                <div className="relative min-h-0 w-full max-w-[480px] flex-1">
                    <AnimatePresence>
                        {phase >= 2 && <motion.div key="figure" className="absolute inset-x-0 top-0 -bottom-10"
                            initial={reduceMotion ? false : { y: "70%", opacity: 0, scale: 0.92 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 20 }}>
                            <motion.img src={visitorSrc(visitKey, true)} alt="" draggable={false} className="h-full w-full object-contain object-bottom"
                                style={{ filter: `drop-shadow(0 0 28px color-mix(in oklab, ${who.color} 70%, transparent)) drop-shadow(0 18px 24px rgba(0,0,0,0.6))`, transformOrigin: "50% 100%" }}
                                animate={reduceMotion ? undefined : { y: [0, -6, 0], rotate: [0, -1, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut", delay: 0.6 }} />
                        </motion.div>}
                    </AnimatePresence>
                </div>

                {/* Textbox mit Namensschild, der Satz tippt sich hinein */}
                <motion.div className="relative z-10 w-full max-w-xl" style={{ visibility: phase >= 3 ? "visible" : "hidden" }}
                    initial={false} animate={phase >= 3 ? { y: 0, opacity: 1 } : { y: reduceMotion ? 0 : 40, opacity: 0 }} transition={{ duration: 0.3, ease }}>
                    <div className="relative rounded-[1.4rem] border-2 bg-[#0e0a08]/90 px-5 pt-6 pb-4 shadow-[0_-10px_40px_rgba(0,0,0,0.5)] backdrop-blur-md" style={{ borderColor: who.color }}>
                        <span className="absolute -top-4 left-4 flex max-w-[calc(100%-2rem)] items-baseline gap-2 rounded-xl px-3 py-1 shadow-lg" style={{ background: who.color }}>
                            <span className="truncate text-sm font-black tracking-wide text-[#15100c] uppercase">{who.name}</span>
                            <span className="shrink-0 text-[11px] font-semibold text-[#15100c]/75">{who.title}</span>
                        </span>
                        <p className="text-[17px] leading-7 text-white" aria-hidden="true">{line.slice(0, chars)}<span className="opacity-0">{line.slice(chars)}</span></p>
                        <p className="sr-only" aria-live="polite">{phase >= 3 ? line : ""}</p>
                        <span className="mt-1 flex items-center justify-end gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-white/55 uppercase">
                            {chars >= line.length ? "Weiter" : "Antippen"}
                            <motion.span aria-hidden="true" animate={reduceMotion ? undefined : { y: [0, 3, 0] }} transition={{ duration: 0.8, repeat: Infinity }} className="text-white/80">▼</motion.span>
                        </span>
                    </div>
                </motion.div>
            </div>

            {/* Der Ausruf knallt von groß auf normal und setzt sich, sobald die Figur da ist – immer vor der Figur. */}
            {phase >= 1 && <motion.div className="absolute left-1/2 z-20 w-[min(88vw,420px)] -translate-x-1/2" style={{ top: "calc(env(safe-area-inset-top) + 2.5vh)" }}
                initial={reduceMotion ? false : { scale: 3.2, opacity: 0, rotate: -22 }}
                animate={{ scale: phase >= 2 ? 0.8 : 1, opacity: 1, rotate: -6, y: phase >= 2 ? -14 : 0 }}
                transition={{ type: "spring", stiffness: 520, damping: 17 }}>
                <ShoutBurst text={text} color={who.color} />
            </motion.div>}
        </motion.div>

        {/* Blitz beim Hereinplatzen */}
        {phase >= 1 && !reduceMotion && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.45, ease: "easeOut" }} />}
    </motion.div>;
}

/* ---------------------------------------------------------------- Karten */

/** Rundes Icon eines Besuchs. Unbekannt: die freigestellte Figur als schwarze Silhouette. */
export function VisitorIcon({ visitKey, size = 48, unknown = false, className = "" }: { visitKey: VisitKey; size?: number; unknown?: boolean; className?: string }) {
    if (unknown) return <span className={`grid shrink-0 place-items-center overflow-hidden rounded-full bg-r-line/60 ${className}`} style={{ width: size, height: size }}>
        <img src={visitorSrc(visitKey, true)} alt="" draggable={false} className="h-[92%] w-[92%] object-contain opacity-70" style={{ filter: "brightness(0)" }} />
    </span>;
    return <img src={visitorSrc(visitKey)} alt="" width={size} height={size} draggable={false} style={{ width: size, height: size }}
        className={`shrink-0 rounded-full object-cover ${className}`} />;
}

const BADGES = { gruen: { label: "Grün", color: "#22c55e", text: "Alles sauber." }, gelb: { label: "Gelb", color: "#eab308", text: "Mit Auflagen." }, rot: { label: "Rot", color: "#ef4444", text: "Nachkontrolle!" } } as const;

/** Was ein Besuch zur Verkostung sagt: sein Urteil, seine Note und das Besondere (Likes, Plakette, Gäste, Getränk …). */
export function VisitCard({ visit, compact = false }: { visit: VisitResult; compact?: boolean }) {
    const reduceMotion = useReducedMotion();
    const who = visitor(visit.key);
    const bonus = VISIT_BONUS[visit.key];
    const body = visit.text || visit.line;
    return <div className="overflow-hidden rounded-[1.5rem] border p-4" style={{ borderColor: `color-mix(in oklab, ${who.color} 45%, transparent)`, background: `color-mix(in oklab, ${who.color} 9%, var(--r-surface))` }}>
        <div className="flex items-center gap-3">
            <VisitorIcon visitKey={visit.key} size={compact ? 40 : 52} className="ring-2" />
            <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold tracking-[0.2em] uppercase" style={{ color: `color-mix(in oklab, ${who.color} 75%, var(--r-ink))` }}>{visit.commissioned ? "Bestellte Kritik" : visit.invited ? "Von dir eingeladen" : visit.announced ? "Besuch" : "Überraschungsbesuch"}</p>
                <p className="font-display text-lg leading-tight font-semibold text-r-ink">{who.name}</p>
            </div>
            {visit.rating !== null && <span className="shrink-0 text-right">
                <span className="block text-xl font-bold text-r-ink tabular-nums">{visit.rating}<span className="text-xs text-r-muted">/10</span></span>
                <span className="block text-[10px] font-semibold text-r-muted">{who.rating}</span>
            </span>}
        </div>

        {visit.headline && <div className="mt-3 rounded-xl bg-[#f4ecdc] px-4 py-3 text-[#2a1f14] shadow-inner">
            <p className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.24em] uppercase opacity-70"><Newspaper size={12} aria-hidden="true" />Feuilleton</p>
            <p className="mt-1 font-display text-xl leading-snug font-bold">{visit.headline}</p>
        </div>}

        {body && <p className={`mt-3 text-sm leading-6 text-r-ink ${visit.key === "ramsay" ? "font-semibold" : ""}`}>„{body}“</p>}

        {visit.likes !== undefined && <p className="mt-3 flex items-center gap-2 text-sm font-bold text-r-ink">
            <Heart size={16} className="fill-[#ec4899] text-[#ec4899]" aria-hidden="true" /><CountUp to={visit.likes} duration={1.6} /> Likes
        </p>}
        {visit.badge && <div className="mt-3 flex items-center gap-3">
            <motion.span initial={reduceMotion ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 14, delay: 0.2 }}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-full border-4 border-white/70 shadow-lg" style={{ background: BADGES[visit.badge].color }}>
                <ShieldCheck size={22} className="text-white" aria-hidden="true" />
            </motion.span>
            <span className="text-sm leading-5 text-r-ink"><span className="font-semibold">Hygiene-Plakette: {BADGES[visit.badge].label}</span><span className="block text-r-muted">{BADGES[visit.badge].text}</span></span>
        </div>}
        {visit.guests && visit.guests.length > 0 && <ul className="mt-3 space-y-2">
            {visit.guests.map((guest, index) => <motion.li key={guest.name} initial={reduceMotion ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + index * 0.18 }}
                className="flex items-start gap-3 rounded-xl bg-r-bg/40 px-3 py-2">
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#fffdf6] text-sm font-black text-[#15100c] tabular-nums shadow">{guest.score}</span>
                <span className="text-sm leading-5 text-r-ink"><span className="font-semibold">{guest.name}</span><span className="block text-r-muted">{guest.text}</span></span>
            </motion.li>)}
        </ul>}
        {visit.pairing && <p className="mt-3 flex items-start gap-2 rounded-xl bg-r-bg/40 px-3 py-2 text-sm leading-5 text-r-ink"><Wine size={16} className="mt-0.5 shrink-0 text-[#be123c]" aria-hidden="true" /><span><span className="font-semibold">Dazu: </span>{visit.pairing}</span></p>}
        {visit.key === "ansturm" && visit.minutes && <p className={`mt-3 flex items-center gap-2 text-sm font-semibold ${visit.in_time ? "text-emerald-500" : "text-r-exam"}`}>
            <Clock size={15} aria-hidden="true" />{visit.in_time ? `In der Zeit – Vorgabe ${visit.minutes} Min.` : `Zu langsam – Vorgabe ${visit.minutes} Min.`}
        </p>}
        {visit.task && <p className="mt-3 text-xs text-r-muted">Aufgabe: <span className="font-semibold text-r-ink">{visit.task}</span></p>}
        {visit.question && <p className="mt-3 text-xs leading-5 text-r-muted">Die Frage: <span className="text-r-ink">{visit.question}</span></p>}

        {compact && (visit.points ?? 0) > 0 && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-r-accent/15 px-3 py-1 text-xs font-bold text-r-accent">+{visit.points} Punkte aufs Urteil</p>}
        {!compact && bonus && <p className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${visit.bonus_xp > 0 ? "bg-r-accent text-r-on-accent" : "bg-r-line text-r-muted"}`}>
            <Sparkles size={13} aria-hidden="true" />{visit.bonus_xp > 0 ? `+${visit.bonus_xp} Bonus-XP` : `Kein Bonus – den gibt es ${bonus.when}`}
        </p>}
    </div>;
}

/** Der Inspektor hat selbst bewertet: bestanden oder nicht, und wie viele Sterne-Inspektionen geschafft sind. */
export function InspectionCard({ visit }: { visit: VisitResult }) {
    const reduceMotion = useReducedMotion();
    const needed = visit.needed ?? 3;
    const passes = visit.passes ?? 0;
    const rank = visit.star_rank != null ? RANKS[visit.star_rank] : null;
    return <div className={`relative overflow-hidden rounded-[1.5rem] border p-5 text-center ${visit.passed ? "border-r-gold/60 bg-[radial-gradient(circle_at_50%_0%,color-mix(in_oklab,var(--r-gold)_24%,transparent),transparent_70%)]" : "border-r-line bg-r-surface"}`}>
        <VisitorIcon visitKey="inspektor" size={64} className="mx-auto ring-2 ring-r-gold/60" />
        <p className="mt-3 text-[11px] font-semibold tracking-[0.24em] text-r-gold uppercase">Sterne-Inspektion</p>
        <p className="font-display text-2xl font-semibold text-r-ink">{visit.passed ? "Bestanden!" : "Nicht bestanden"}</p>
        <div className="relative mx-auto mt-3 flex w-fit gap-2" aria-label={`${passes} von ${needed} Inspektionen bestanden`}>
            {Array.from({ length: needed }, (_, index) => {
                const earned = index < passes;
                const fresh = visit.passed && index === passes - 1;
                return <motion.span key={index} className="relative" initial={fresh && !reduceMotion ? { scale: 0, rotate: -90 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 12, delay: 0.3 }}>
                    <Star size={34} strokeWidth={1.6} className={earned ? "fill-r-gold text-r-gold drop-shadow-[0_3px_8px_var(--r-gold)]" : "fill-r-line text-r-muted/40"} aria-hidden="true" />
                    {fresh && !reduceMotion && <Burst colors={["var(--r-gold)", "#ffffff"]} count={16} distance={90} delay={0.3} />}
                </motion.span>;
            })}
        </div>
        <p className="mt-3 text-sm leading-6 text-r-muted">{visit.passed
            ? rank ? `Der Weg zum Rang „${rank.title}“ ist frei (ab ${rank.xp.toLocaleString("de-DE")} XP).` : "Alle Sterne sind vergeben."
            : `Für einen Stern brauchst du mindestens ${visit.pass_score ?? 85} Punkte. Er kommt wieder – unangekündigt.`}</p>
    </div>;
}

/** Angekündigter Besuch in der Lektion: wer kommt, was er sagt und was er verlangt. Antippen spielt den Auftritt nochmal. */
export function VisitBanner({ visit, onReplay }: { visit: StationVisit; onReplay: () => void }) {
    const who = visitor(visit.key);
    const bonus = VISIT_BONUS[visit.key];
    return <div className="mt-6 overflow-hidden rounded-[1.75rem] border-2 p-4" style={{ borderColor: `color-mix(in oklab, ${who.color} 60%, transparent)`, background: `linear-gradient(135deg, color-mix(in oklab, ${who.color} 16%, var(--r-surface)), var(--r-surface))` }}>
        <div className="flex items-start gap-3">
            <button type="button" onClick={onReplay} aria-label={`Auftritt von ${who.name} nochmal ansehen`} className="shrink-0 rounded-full transition active:scale-90">
                <VisitorIcon visitKey={visit.key} size={60} className="ring-2" />
            </button>
            <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-[0.2em] uppercase" style={{ color: `color-mix(in oklab, ${who.color} 75%, var(--r-ink))` }}>{visit.invited ? "Von dir eingeladen" : "Besuch angekündigt"}</p>
                <p className="font-display text-xl leading-tight font-semibold text-r-ink">{who.name}</p>
                <p className="mt-1 text-sm leading-6 text-r-ink">„{visit.intro}“</p>
            </div>
        </div>
        <TaskList visitKey={visit.key} task={visit.task} />
        {bonus && <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-r-muted"><Sparkles size={13} className="text-r-accent" aria-hidden="true" />+{bonus.xp} Bonus-XP {bonus.when}</p>}
    </div>;
}

function TaskList({ visitKey, task }: { visitKey: VisitKey; task: VisitTask }) {
    const rows: { icon?: ReactNode; text: ReactNode }[] = [];
    task.photos?.forEach((photo) => rows.push({ icon: <Camera size={15} aria-hidden="true" />, text: <>Foto nach dem Kochen: <span className="font-semibold">{photo}</span></> }));
    if (task.request) rows.push({ text: <>Sonderwunsch: <span className="font-semibold">{task.request}</span></> });
    if (task.ingredient) rows.push({ text: <>{visitKey === "bauer" ? `Saisonzutat${task.month ? ` im ${task.month}` : ""}` : "Pflichtzutat"}: <span className="font-semibold">{task.ingredient}</span> – steht schon im Rezept.</> });
    if (task.minutes) rows.push({ icon: <Clock size={15} aria-hidden="true" />, text: <>Zeitlimit: <span className="font-semibold">{task.minutes} Minuten</span> – bei der Abgabe trägst du deine Zeit ein.</> });
    if (task.question) rows.push({ text: <>Bei der Abgabe erklärst du dem Schüler das Warum.</> });
    if (visitKey === "stromausfall") rows.push({ text: <>Kein Ofen, keine Geräte: Das Rezept kommt mit einer Pfanne aus.</> });
    if (visitKey === "kuehlschrank") rows.push({ text: <>Das Rezept ist aus deinem Kühlschrank gebaut.</> });
    return <>
        {visitKey === "frueher" && task.photo && <div className="mt-3 flex items-center gap-3 rounded-2xl bg-r-bg/40 p-2.5">
            <img src={task.photo} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover sepia-[0.35]" />
            <span className="text-sm leading-5 text-r-ink"><span className="font-semibold">{task.title}</span><span className="block text-xs text-r-muted">{task.date ? new Date(task.date).toLocaleDateString("de-DE") : "damals"}</span></span>
        </div>}
        {rows.length > 0 && <ul className="mt-3 space-y-1.5">{rows.map((row, index) => <li key={index} className="flex items-start gap-2 rounded-xl bg-r-bg/40 px-3 py-2 text-sm leading-5 text-r-ink">
            {row.icon && <span className="mt-0.5 shrink-0 text-r-muted">{row.icon}</span>}<span>{row.text}</span>
        </li>)}</ul>}
    </>;
}

/** Kühlschrank-Check: Bevor gekocht wird, ein Foto vom Kühlschrank – oder ohne ihn weiter. */
export function FridgeCheck({ visit, onClose, onFridge, onSkip }: {
    visit: StationVisit; onClose: () => void; onFridge: (photo: string) => Promise<void>; onSkip: () => Promise<void>;
}) {
    const who = visitor(visit.key);
    const [photo, setPhoto] = useState<string | null>(null);
    const [busy, setBusy] = useState<"photo" | "skip" | null>(null);
    const [error, setError] = useState("");

    async function pick(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try { tick(); setPhoto(await compressImage(file, 1280)); setError(""); } catch (caught) { setError((caught as Error).message); }
    }
    async function run(kind: "photo" | "skip") {
        setBusy(kind);
        setError("");
        try { if (kind === "photo" && photo) await onFridge(photo); else await onSkip(); } catch (caught) { setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt."); setBusy(null); }
    }

    return <motion.div exit={{ opacity: 0, transition: { duration: 0.2 } }} className="mx-auto flex min-h-full max-w-xl flex-col px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
        <BackButton onClose={onClose} />
        <div className="mt-4 text-center">
            <VisitorIcon visitKey={visit.key} size={96} className="mx-auto ring-4" />
            <p className="mt-4 text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: who.color }}>{who.name}</p>
            <p className="mt-1 font-display text-2xl leading-snug text-r-ink">„{visit.intro}“</p>
            <p className="mt-2 text-sm leading-6 text-r-muted">Fotografiere den offenen Kühlschrank (gern auch die Vorratsschublade). Der Koch baut das Rezept aus dem, was er erkennt – Basics wie Salz, Öl und Gewürze darf er voraussetzen.</p>
        </div>
        <label className="relative mt-6 flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-r-line bg-r-surface text-sm font-semibold text-r-muted transition active:scale-[0.99] focus-within:ring-4 focus-within:ring-r-accent/30">
            {photo
                ? <><img src={photo} alt="Dein Kühlschrank" className="absolute inset-0 h-full w-full object-cover" /><span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur"><Camera size={13} aria-hidden="true" />Foto ändern</span></>
                : <span className="flex flex-col items-center gap-3"><span className="grid h-16 w-16 place-items-center rounded-full bg-r-accent text-r-on-accent shadow-[0_12px_28px_-10px_var(--r-accent)]"><Camera size={28} aria-hidden="true" /></span>Kühlschrank fotografieren</span>}
            <input type="file" accept="image/*" onChange={pick} className="sr-only" aria-label="Foto vom Kühlschrank" />
        </label>
        {error && <p role="alert" className="mt-4 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>}
        <button type="button" onClick={() => run("photo")} disabled={!photo || busy !== null}
            className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent px-6 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.98] disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none">
            {busy === "photo" ? <LoaderCircle size={19} className="animate-spin" aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}Daraus kochen
        </button>
        <button type="button" onClick={() => run("skip")} disabled={busy !== null} className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-r-muted transition active:scale-95">
            {busy === "skip" ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <SkipForward size={16} aria-hidden="true" />}Lieber ein normales Rezept
        </button>
    </motion.div>;
}

/* ---------------------------------------------------------------- Gästebuch */

const shortName = (name: string) => name.replace(/^(Der|Die|Dein|Das) /, "");
const NEWS: Partial<Record<VisitKey, (entry: GuestbookEntry) => string>> = {
    kritiker: (entry) => entry.headline || `Kritik: „${entry.station}“`,
    ramsay: (entry) => `Ramsay zerlegt „${entry.station}“`,
    inspektor: (entry) => entry.passed ? `Stern für deine Küche! Inspektion Nr. ${entry.passes ?? 1} bestanden` : "Inspektor reist unzufrieden ab",
    lebensmittelkontrolle: (entry) => `Hygiene-Plakette ${entry.badge ? BADGES[entry.badge].label : ""} für deine Küche`,
};

/** Alle Gäste, die schon da waren (unbekannte als Silhouette), dazu das Zeitungsarchiv mit Kritiken, Roasts und Plaketten. */
export function Guestbook({ inspections, showInspections }: { inspections: number; showInspections: boolean }) {
    const [visits, setVisits] = useState<GuestbookEntry[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState<VisitKey | null>(null);
    useEffect(() => {
        reiseApi.guestbook().then((data) => setVisits(data.visits)).catch((caught) => setError(caught instanceof Error ? caught.message : "Das Gästebuch konnte nicht geladen werden."));
    }, []);
    const byKey = useMemo(() => {
        const map = new Map<VisitKey, GuestbookEntry[]>();
        for (const entry of visits ?? []) map.set(entry.key, [...(map.get(entry.key) ?? []), entry]);
        return map;
    }, [visits]);
    const news = (visits ?? []).filter((entry) => NEWS[entry.key]);
    // Abgeschaffte Gäste (Kühlschrank-Check) stehen nur im Gästebuch, wenn sie schon da waren.
    const keys = VISIT_KEYS.filter((key) => !RETIRED_VISITORS.includes(key) || byKey.has(key));
    const opened = open ? byKey.get(open) ?? [] : [];

    return <section className="mt-7">
        <div className="flex items-baseline justify-between gap-3">
            <h3 className="flex items-center gap-2 font-display text-xl font-semibold"><Users size={18} className="text-r-accent" aria-hidden="true" />Gästebuch</h3>
            {visits && <span className="text-xs font-semibold text-r-muted">{byKey.size} von {keys.length} Gästen</span>}
        </div>
        {showInspections && <p className="mt-2 flex items-center gap-3 rounded-2xl border border-r-gold/40 bg-r-gold/10 px-4 py-3 text-sm leading-6 text-r-ink">
            <span className="flex shrink-0 gap-0.5">{[0, 1, 2].map((index) => <Star key={index} size={16} className={index < inspections ? "fill-r-gold text-r-gold" : "fill-r-line text-r-muted/40"} aria-hidden="true" />)}</span>
            <span>{inspections >= 3 ? "Alle drei Sterne-Inspektionen bestanden." : `${inspections} von 3 Sterne-Inspektionen bestanden. Der Inspektor kommt unangekündigt zu einer deiner nächsten fünf Stationen.`}</span>
        </p>}
        {error && <p className="mt-2 text-sm text-r-muted">{error}</p>}
        {!visits && !error && <p className="mt-3 flex items-center gap-2 text-sm text-r-muted"><LoaderCircle size={15} className="animate-spin" aria-hidden="true" />Wird geladen …</p>}
        {visits && <>
            {visits.length === 0 && <p className="mt-2 text-sm leading-6 text-r-muted">Noch war niemand da. Besuche kommen selten und unangekündigt – manche kündigen sich an, wenn du eine Station öffnest.</p>}
            <ul className="mt-3 grid grid-cols-4 gap-2">
                {keys.map((key) => {
                    const seen = byKey.get(key);
                    return <li key={key}>
                        <button type="button" disabled={!seen} onClick={() => { tick(); setOpen(open === key ? null : key); }} aria-expanded={open === key}
                            aria-label={seen ? `${visitor(key).name}, ${seen.length}× zu Besuch` : "Noch unbekannter Gast"}
                            className={`relative flex w-full flex-col items-center gap-1 rounded-2xl border p-2 transition ${open === key ? "border-r-accent bg-r-accent/10" : "border-r-line bg-r-surface"} ${seen ? "active:scale-95" : ""}`}>
                            <VisitorIcon visitKey={key} size={52} unknown={!seen} />
                            <span className={`w-full truncate text-center text-[10px] leading-tight font-semibold ${seen ? "text-r-ink" : "text-r-muted/60"}`}>{seen ? shortName(visitor(key).name) : "???"}</span>
                            {seen && seen.length > 1 && <span className="absolute top-1 right-1 rounded-full bg-r-accent px-1.5 text-[10px] font-bold text-r-on-accent tabular-nums">{seen.length}×</span>}
                        </button>
                    </li>;
                })}
            </ul>
            <AnimatePresence initial={false}>
                {open && <motion.ul key={open} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="mt-3 space-y-2 overflow-hidden">
                    {opened.map((entry) => <li key={`${entry.attempt_id}-${entry.commissioned ? "kritik" : "besuch"}`}>
                        <p className="mb-1.5 flex items-center gap-2 text-xs text-r-muted">
                            {entry.photo && <img src={entry.photo} alt="" className="h-7 w-7 rounded-lg object-cover" />}
                            <span className="min-w-0 truncate">{shortDate(entry.date)} · {entry.emoji} {entry.station} · {entry.world}</span>
                        </p>
                        {entry.key === "inspektor" ? <InspectionCard visit={entry} /> : <VisitCard visit={entry} compact />}
                    </li>)}
                </motion.ul>}
            </AnimatePresence>
            {news.length > 0 && <>
                <h3 className="mt-7 flex items-center gap-2 font-display text-xl font-semibold"><Newspaper size={18} className="text-r-accent" aria-hidden="true" />Zeitungsarchiv</h3>
                <ul className="mt-3 space-y-3">
                    {news.map((entry, index) => <li key={`${entry.attempt_id}-${entry.commissioned ? "kritik" : "besuch"}`} className={`rounded-md bg-[#f4ecdc] px-4 py-3 text-[#2a1f14] shadow-[0_8px_18px_-10px_rgba(0,0,0,0.7)] ${index % 2 ? "rotate-[0.6deg]" : "-rotate-[0.5deg]"}`}>
                        <p className="flex items-center justify-between gap-2 border-b border-[#2a1f14]/20 pb-1 text-[10px] font-bold tracking-[0.2em] uppercase opacity-70">
                            <span>Crave Kurier</span><span>{new Date(entry.date).toLocaleDateString("de-DE")}</span>
                        </p>
                        <p className="mt-1.5 font-display text-lg leading-snug font-bold">{NEWS[entry.key]?.(entry)}</p>
                        <p className="mt-1 line-clamp-3 text-sm leading-5 opacity-80">{entry.key === "inspektor" ? entry.line : entry.text || entry.line}</p>
                        <p className="mt-1.5 text-[11px] font-semibold opacity-60">{visitor(entry.key).name}{entry.commissioned ? " (bestellt)" : ""} · {entry.station}{entry.score !== null ? ` · ${entry.score} Punkte` : ""}</p>
                    </li>)}
                </ul>
            </>}
        </>}
    </section>;
}
