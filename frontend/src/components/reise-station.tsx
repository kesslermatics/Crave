"use client";
/* eslint-disable @next/next/no-img-element -- Fotos sind generierte Data-URLs */

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    BookMarked, BookmarkPlus, Camera, Check, ChefHat, ChevronLeft, Clock, CookingPot, Dumbbell, Eye, Flame, FlaskConical, GraduationCap,
    History, Lightbulb, LoaderCircle, LucideIcon, RotateCcw, Sparkles, TriangleAlert,
} from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { Attempt, Chef, Lesson as LessonData, LessonCard, LessonCardKind, Region, SKILLS, Station, StageDetail, TastingResult, lastTip, shortDate, starsFor, stationStars } from "@/lib/reise";
import { SubmissionInput, reiseApi } from "@/lib/reise-api";
import { Point } from "@/components/reise-map";
import { Submit } from "@/components/reise-submit";
import { TastingLoader } from "@/components/reise-tasting";
import { Stars, ease, tint } from "@/components/reise-ui";

/** Was die Station von der Reise-Ansicht braucht, um Abgabe und Verkostung zu zeigen. */
export type StationContext = {
    recipeType: string; cleared: number[]; chef: Chef;
    /** Abgabe hochladen; danach übernimmt die Reise-Ansicht mit der Verkostung. Wirft bei Fehlern. */
    onSubmit: (stage: StageDetail, input: SubmissionInput) => Promise<void>;
    onJudged: (result: TastingResult) => void;
};

const CARDS: Record<LessonCardKind, { label: string; icon: LucideIcon; color: string }> = {
    warum: { label: "Warum?", icon: Lightbulb, color: "#f0b429" },
    tipp: { label: "Profi-Tipp", icon: Sparkles, color: "var(--r-accent)" },
    fehler: { label: "Typischer Fehler", icon: TriangleAlert, color: "#ef5350" },
    erkennen: { label: "Woran erkennst du's?", icon: Eye, color: "#4fb3e8" },
    wissen: { label: "Küchenwissen", icon: FlaskConical, color: "#a78bfa" },
    zusatz: { label: "Lernschritt", icon: GraduationCap, color: "var(--r-accent)" },
    foto: { label: "Zwischenfoto", icon: Camera, color: "#f472b6" },
    letztes: { label: "Aus deinem letzten Versuch", icon: History, color: "#f59e0b" },
};

/** Kleine Zeilen unter dem echten Fortschritt, damit das Warten nicht still ist. */
const SIDE_LINES = [
    "Deine bisherigen Stationen werden geprüft …",
    "Nichts darf sich wiederholen …",
    "Die Regeln deiner Welt werden eingehalten …",
    "Die Zutaten werden bereitgelegt …",
    "Dein Ausbilder spitzt den Bleistift …",
];

/** Kreis, der sich von der angetippten Station aus über den Bildschirm legt – und beim Schließen dorthin zurückzieht. */
export function DiveLayer({ origin, radius, background }: { origin: Point; radius: number; background: string }) {
    const at = `at ${origin.x}px ${origin.y}px`;
    return <motion.div aria-hidden="true" className="absolute inset-0" style={{ background }}
        initial={{ clipPath: `circle(0px ${at})` }} animate={{ clipPath: `circle(${radius}px ${at})` }}
        exit={{ clipPath: `circle(0px ${at})`, transition: { duration: 0.42, ease: [0.4, 0, 0.7, 0.2] } }}
        transition={{ duration: 0.62, ease }} />;
}

/**
 * Eine Station: Beim ersten Öffnen erzeugt die KI das Gericht (Fortschritt kommt vom Backend), danach zeigt sie
 * die Lektion. Beim Zurückkehren ist alles sofort da.
 */
export function StationView({ station, region, origin, radius, context, onClose, onSave }: {
    station: Station; region: Region; origin: Point; radius: number; context: StationContext;
    onClose: () => void; onSave: (stage: StageDetail) => Promise<boolean>;
}) {
    const [scrolled, setScrolled] = useState(false);
    const [detail, setDetail] = useState<StageDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [round, setRound] = useState(0);
    const [watching, setWatching] = useState<{ attempt: Attempt; replay: boolean } | null>(null);
    const lastPhase = useRef<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        let timer = 0;
        async function load(first: boolean) {
            try {
                let stage = await reiseApi.stage(station.id);
                if (first && stage.phase === "planned" && stage.state !== "locked") {
                    await reiseApi.generate(station.id);
                    stage = await reiseApi.stage(station.id);
                }
                if (cancelled) return;
                if (lastPhase.current === "generating" && stage.phase === "ready") success();
                if (stage.phase === "failed" && lastPhase.current !== "failed") warn();
                lastPhase.current = stage.phase;
                setDetail(stage);
                setError(null);
                if (stage.phase === "generating") timer = window.setTimeout(() => load(false), 1800);
            } catch (caught) {
                if (!cancelled) setError(caught instanceof Error ? caught.message : "Die Station konnte nicht geladen werden.");
            }
        }
        load(true);
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [station.id, round]);

    async function retry() {
        tick();
        try {
            await reiseApi.generate(station.id);
            setDetail(null);
            setRound((value) => value + 1);
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
        }
    }

    const ready = detail?.phase === "ready" && detail.lesson ? detail : null;
    return <motion.div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={station.title}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${tint(region.tone, 40)}, var(--r-bg) 55%)`} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.28, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <AnimatePresence mode="wait">
                {ready && ready.lesson
                    ? <Lesson key="lesson" stage={ready} lesson={ready.lesson} region={region} scrolled={scrolled} context={context} onClose={onClose} onSave={onSave}
                        onWatch={(attempt) => { tick(); setWatching({ attempt, replay: attempt.phase === "judged" }); }} />
                    : <Kitchen key="kitchen" station={station} detail={detail} error={error ?? (detail?.phase === "failed" ? detail.error : null)} onRetry={retry} onClose={onClose} />}
            </AnimatePresence>
        </motion.div>
        {/* Alte Verkostungen nochmal ansehen – oder einer laufenden Jury zusehen. */}
        <AnimatePresence>
            {watching && <TastingLoader key={watching.attempt.id} attemptId={watching.attempt.id} photo={watching.attempt.photo} tone={region.tone} cleared={context.cleared} chef={context.chef}
                replay={watching.replay} onJudged={watching.replay ? undefined : context.onJudged}
                onDone={() => { setWatching(null); reiseApi.stage(station.id).then(setDetail).catch(() => {}); }} />}
        </AnimatePresence>
    </motion.div>;
}

function BackButton({ onClose }: { onClose: () => void }) {
    return <button type="button" onClick={onClose} aria-label="Zurück zur Karte"
        className="grid h-11 w-11 place-items-center rounded-full border border-r-line bg-r-raised/80 text-r-ink shadow-md backdrop-blur transition active:scale-90">
        <ChevronLeft size={22} aria-hidden="true" />
    </button>;
}

/** Ladebildschirm, solange die KI das Gericht erzeugt – oder der Fehlerfall mit „Erneut versuchen“. */
function Kitchen({ station, detail, error, onRetry, onClose }: { station: Station; detail: StageDetail | null; error: string | null; onRetry: () => void; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const [line, setLine] = useState(0);
    useEffect(() => {
        const lines = window.setInterval(() => setLine((value) => (value + 1) % SIDE_LINES.length), 2600);
        return () => window.clearInterval(lines);
    }, []);
    const progress = detail?.progress || (detail ? "Die Küche wird vorbereitet …" : "Die Station wird geöffnet …");

    return <motion.div exit={{ opacity: 0, scale: 1.04, transition: { duration: 0.3 } }} className="flex min-h-full flex-col px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-10">
        <BackButton onClose={onClose} />
        <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="relative grid h-40 w-40 place-items-center">
                <motion.span aria-hidden="true" className={`absolute inset-0 rounded-full blur-2xl ${error ? "bg-r-exam/20" : "bg-r-accent/25"}`} animate={reduceMotion || error ? undefined : { scale: [1, 1.15, 1] }} transition={{ duration: 2, repeat: Infinity }} />
                <span className="relative grid h-28 w-28 place-items-center rounded-full border border-r-line bg-r-raised shadow-xl">
                    <CookingPot size={52} strokeWidth={1.6} className={error ? "text-r-exam" : "text-r-accent"} aria-hidden="true" />
                </span>
                {!reduceMotion && !error && [0, 1, 2].map((index) => <motion.span key={index} aria-hidden="true" className="absolute top-2 h-8 w-1.5 rounded-full bg-r-ink/30"
                    style={{ left: `${40 + index * 10}%` }} animate={{ y: [10, -26], opacity: [0, 0.8, 0], scaleY: [0.6, 1.2] }}
                    transition={{ duration: 1.6, repeat: Infinity, delay: index * 0.45, ease: "easeOut" }} />)}
            </div>
            <p className="mt-8 text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">{station.kind === "exam" ? "Prüfung" : `Station ${station.number}`} · {station.teaser}</p>
            {error
                ? <>
                    <p className="mt-3 font-display text-2xl leading-snug text-r-ink">Da ist etwas angebrannt.</p>
                    <p className="mt-2 max-w-xs text-sm leading-6 text-r-muted">{error}</p>
                    <button type="button" onClick={onRetry} className="mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-r-accent px-6 text-sm font-bold text-r-on-accent shadow-lg transition active:scale-95">
                        <RotateCcw size={16} aria-hidden="true" />Erneut versuchen
                    </button>
                </>
                : <>
                    <div className="mt-3 min-h-16" aria-live="polite">
                        <AnimatePresence mode="wait">
                            <motion.p key={progress} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}
                                className="max-w-xs font-display text-2xl leading-snug text-r-ink">{progress}</motion.p>
                        </AnimatePresence>
                    </div>
                    <div className="mt-5 h-1.5 w-48 overflow-hidden rounded-full bg-r-line">
                        <motion.div className="h-full w-1/3 rounded-full bg-r-accent" animate={reduceMotion ? undefined : { x: ["-100%", "300%"] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
                    </div>
                    <AnimatePresence mode="wait">
                        <motion.p key={line} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-4 text-xs text-r-muted">{SIDE_LINES[line]}</motion.p>
                    </AnimatePresence>
                    <p className="mt-8 max-w-xs text-xs leading-5 text-r-muted/80">Das dauert etwa eine Minute. Du kannst zur Karte zurück – die Küche arbeitet weiter.</p>
                </>}
        </div>
    </motion.div>;
}

function Lesson({ stage, lesson, region, scrolled, context, onClose, onSave, onWatch }: {
    stage: StageDetail; lesson: LessonData; region: Region; scrolled: boolean; context: StationContext;
    onClose: () => void; onSave: (stage: StageDetail) => Promise<boolean>; onWatch: (attempt: Attempt) => void;
}) {
    const station = stage;
    const [cardsOn, setCardsOn] = useState(true);
    const [busy, setBusy] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [saved, setSaved] = useState(stage.saved);
    const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
    const [term, setTerm] = useState<string | null>(null);
    const stars = stationStars(station);
    const isDone = station.state === "done";
    const tip = lastTip(station);
    const judging = station.attempts.find((attempt) => attempt.phase === "judging") ?? null;

    function toggleStep(index: number) {
        tick();
        setDoneSteps((current) => { const next = new Set(current); if (next.has(index)) next.delete(index); else next.add(index); return next; });
    }

    function cook() {
        tick();
        if (judging) onWatch(judging);
        else setSubmitting(true);
    }

    async function save() {
        setBusy(true);
        try { if (await onSave(stage)) setSaved(true); } finally { setBusy(false); }
    }

    const reveal = (delay: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.5, ease } });

    return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto w-full max-w-2xl">
        <div className={`sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
            <BackButton onClose={onClose} />
            <span className="truncate rounded-full border border-r-line bg-r-raised/80 px-3 py-1.5 text-xs font-semibold text-r-ink backdrop-blur">Region {region.number} · {station.kind === "exam" ? "Prüfung" : `Station ${station.number}`}</span>
            <button type="button" onClick={() => { tick(); setCardsOn((on) => !on); }} aria-pressed={cardsOn}
                className={`flex h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold backdrop-blur transition active:scale-95 ${cardsOn ? "border-transparent bg-r-accent text-r-on-accent" : "border-r-line bg-r-raised/80 text-r-muted"}`}>
                <Lightbulb size={15} aria-hidden="true" />Lernkarten
            </button>
        </div>

        <div className="px-5 pb-40">
            {/* Titelbild: das generierte Foto; fehlt es (Bild-KI nicht erreichbar), ein Teller mit Emoji */}
            <motion.div {...reveal(0.05)} className="relative mt-1 grid aspect-[4/3] place-items-center overflow-hidden rounded-[2rem] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]"
                style={{ background: `radial-gradient(circle at 50% 40%, color-mix(in oklab, ${region.tone} 55%, white), color-mix(in oklab, ${region.tone} 55%, black))` }}>
                {stage.photo
                    ? <img src={stage.photo} alt={lesson.title} className="absolute inset-0 h-full w-full object-cover" />
                    : <span className="grid h-[62%] place-items-center rounded-full bg-[radial-gradient(circle_at_50%_42%,#ffffff_0%,#f3efe6_58%,#d9d0bd_100%)] shadow-[0_20px_40px_-14px_rgba(0,0,0,0.55)]" style={{ aspectRatio: "1" }}>
                        <span className="text-[5.5rem] leading-none drop-shadow-[0_6px_6px_rgba(0,0,0,0.2)]">{lesson.emoji}</span>
                    </span>}
                {isDone && stars > 0 && <span className="absolute top-4 right-4 rounded-full bg-black/35 px-2.5 py-1.5 backdrop-blur"><Stars count={stars} size={16} /></span>}
            </motion.div>

            <motion.div {...reveal(0.12)}>
                <p className="mt-6 text-[11px] font-semibold tracking-[0.2em] text-r-accent uppercase">{station.kind === "exam" ? "Prüfung" : station.teaser}</p>
                <h1 className="mt-1 font-display text-[2.3rem] leading-[1.05] font-semibold tracking-[-0.01em] text-r-ink">{lesson.title}</h1>
                <p className="mt-3 text-[15px] leading-7 text-r-muted">{lesson.description}</p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-r-ink">
                    {[[Clock, `${lesson.minutes} Min.`], [Flame, `${lesson.kcal} kcal`], [Dumbbell, `${lesson.protein} g Protein`], [ChefHat, lesson.difficulty]].map(([Icon, label]) => {
                        const ChipIcon = Icon as LucideIcon;
                        return <span key={label as string} className="flex items-center gap-1.5 rounded-full border border-r-line bg-r-surface px-3 py-1.5"><ChipIcon size={13} className="text-r-accent" aria-hidden="true" />{label as string}</span>;
                    })}
                </div>
            </motion.div>

            {station.attempts.length > 0 && <motion.div {...reveal(0.18)}><Attempts attempts={station.attempts} tone={region.tone} emoji={station.emoji} image={station.image} onWatch={onWatch} /></motion.div>}

            <motion.section {...reveal(0.22)} className="mt-6 rounded-[1.75rem] border border-r-line bg-r-surface p-5">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">{isDone ? "Hier hast du gelernt" : "Heute lernst du"}</p>
                <ul className="mt-3 space-y-3">
                    {lesson.goals.map((goal) => <li key={goal.text} className="flex gap-3">
                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-r-accent/15 text-r-accent"><GraduationCap size={15} aria-hidden="true" /></span>
                        <span><span className="block text-[15px] leading-6 font-semibold text-r-ink">{goal.text}</span><span className="text-xs text-r-muted">{SKILLS[goal.skill]}</span></span>
                    </li>)}
                </ul>
            </motion.section>

            <>
                <section className="mt-8">
                    <h2 className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Zutaten{lesson.servings && <span className="font-sans text-xs font-semibold text-r-muted">{lesson.servings === 1 ? "1 Portion" : `${lesson.servings} Portionen`}</span>}</h2>
                    <ul className="mt-3 divide-y divide-r-line rounded-[1.5rem] border border-r-line bg-r-surface px-4">
                        {lesson.ingredients.map((ingredient) => <li key={ingredient.name} className="py-3">
                            {ingredient.note
                                ? <details className="group">
                                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                                        <span className="flex items-center gap-2 text-[15px] text-r-ink">{ingredient.name}<span className="rounded-full bg-r-accent px-2 py-0.5 text-[10px] font-bold text-r-on-accent">NEU</span></span>
                                        <span className="text-sm text-r-muted tabular-nums">{ingredient.amount}</span>
                                    </summary>
                                    <p className="mt-2 rounded-xl bg-r-accent/10 px-3 py-2.5 text-sm leading-6 text-r-ink">{ingredient.note}</p>
                                </details>
                                : <span className="flex items-center justify-between gap-3"><span className="text-[15px] text-r-ink">{ingredient.name}</span><span className="text-sm text-r-muted tabular-nums">{ingredient.amount}</span></span>}
                        </li>)}
                    </ul>
                </section>

                {tip && <section className="mt-8"><LessonCardView card={{ kind: "letztes", text: tip }} /></section>}

                <section className="mt-8">
                    <h2 className="font-display text-2xl font-semibold text-r-ink">Zubereitung</h2>
                    <ol className="mt-4 space-y-5">
                        {lesson.steps.map((step, index) => {
                            const done = doneSteps.has(index);
                            return <li key={index}>
                                <div className="flex gap-3">
                                    <button type="button" onClick={() => toggleStep(index)} aria-pressed={done} aria-label={`Schritt ${index + 1} ${done ? "offen" : "erledigt"}`}
                                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums transition active:scale-90 ${done ? "bg-r-accent text-r-on-accent" : "border border-r-line bg-r-raised text-r-ink"}`}>
                                        <AnimatePresence mode="popLayout" initial={false}>
                                            <motion.span key={String(done)} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.3, opacity: 0 }} transition={{ type: "spring", stiffness: 600, damping: 24 }}>
                                                {done ? <Check size={16} strokeWidth={3} /> : index + 1}
                                            </motion.span>
                                        </AnimatePresence>
                                    </button>
                                    <p className={`pt-1.5 text-[15px] leading-7 transition-colors ${done ? "text-r-muted line-through decoration-r-muted/50" : "text-r-ink"}`}>{step.text}</p>
                                </div>
                                <AnimatePresence initial={false}>
                                    {cardsOn && step.cards.length > 0 && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                                        <div className="mt-3 ml-12 space-y-2.5">{step.cards.map((card, cardIndex) => <LessonCardView key={cardIndex} card={card} />)}</div>
                                    </motion.div>}
                                </AnimatePresence>
                            </li>;
                        })}
                    </ol>
                </section>

                {lesson.glossary.length > 0 && <section className="mt-10">
                    <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-r-ink"><BookMarked size={20} className="text-r-accent" aria-hidden="true" />Neu im Lexikon</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {lesson.glossary.map((entry) => <button key={entry.term} type="button" onClick={() => { tick(); setTerm(term === entry.term ? null : entry.term); }} aria-expanded={term === entry.term}
                            className={`rounded-full px-3.5 py-2 text-sm font-semibold transition active:scale-95 ${term === entry.term ? "bg-r-accent text-r-on-accent" : "border border-r-line bg-r-surface text-r-ink"}`}>{entry.term}</button>)}
                    </div>
                    <AnimatePresence mode="wait">
                        {term && <motion.p key={term} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 rounded-2xl bg-r-accent/10 px-4 py-3 text-sm leading-6 text-r-ink">
                            {lesson.glossary.find((entry) => entry.term === term)?.text}
                        </motion.p>}
                    </AnimatePresence>
                </section>}
            </>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,var(--r-bg)_60%,transparent)] px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-2xl gap-2">
                <button type="button" onClick={save} disabled={busy || saved} aria-label={saved ? "Im Kochbuch gespeichert" : "Rezept ins Kochbuch"}
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90 disabled:text-r-muted">
                    {busy ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> : saved ? <Check size={20} aria-hidden="true" /> : <BookmarkPlus size={20} aria-hidden="true" />}
                </button>
                <motion.button type="button" whileTap={{ scale: 0.97 }} onClick={cook}
                    className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition ${isDone && !judging ? "border border-r-accent/60 bg-r-raised text-r-ink" : "bg-r-accent text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]"}`}>
                    {judging ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Die Jury probiert …</>
                        : isDone ? <><RotateCcw size={18} aria-hidden="true" />Nochmal kochen</>
                            : <><ChefHat size={19} aria-hidden="true" />Fertig gekocht</>}
                </motion.button>
            </div>
        </div>

        <AnimatePresence>
            {submitting && <Submit key="submit" lesson={lesson} recipeType={context.recipeType} onClose={() => setSubmitting(false)}
                onSubmit={async (input) => { await context.onSubmit(stage, input); setSubmitting(false); }} />}
        </AnimatePresence>
    </motion.div>;
}

function LessonCardView({ card }: { card: LessonCard }) {
    const style = CARDS[card.kind];
    const Icon = style.icon;
    return <motion.div initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.4, ease }}
        className={`rounded-2xl p-3.5 ${card.kind === "zusatz" ? "border-2 border-dashed" : ""}`}
        style={{ background: `color-mix(in oklab, ${style.color} 12%, transparent)`, borderColor: card.kind === "zusatz" ? `color-mix(in oklab, ${style.color} 55%, transparent)` : undefined }}>
        <p className="flex items-center gap-2 text-xs font-bold" style={{ color: `color-mix(in oklab, ${style.color} 72%, var(--r-ink))` }}>
            <span className="grid h-6 w-6 place-items-center rounded-full" style={{ background: `color-mix(in oklab, ${style.color} 22%, transparent)` }}><Icon size={13} aria-hidden="true" /></span>
            {style.label}{card.title ? `: ${card.title}` : ""}
        </p>
        <p className="mt-1.5 text-sm leading-6 text-r-ink">{card.text}</p>
    </motion.div>;
}

/** Jede Abgabe einer Station – für Vervollständiger: Wie bin ich besser geworden? Antippen zeigt die Verkostung nochmal. */
function Attempts({ attempts, tone, emoji, image, onWatch }: { attempts: Attempt[]; tone: string; emoji: string; image: string | null; onWatch: (attempt: Attempt) => void }) {
    const scored = attempts.flatMap((attempt, index) => attempt.score === null ? [] : [{ index, score: attempt.score }]);
    const best = scored.reduce((top, attempt) => Math.max(top, attempt.score), 0);
    const points = scored.map((attempt, position) => ({ x: scored.length === 1 ? 50 : 8 + (position / (scored.length - 1)) * 84, y: 44 - (attempt.score / 100) * 38 }));
    return <section className="mt-6">
        <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold text-r-ink">Deine Versuche</h2>
            {scored.length > 0 && <span className="flex items-center gap-2 text-xs font-semibold text-r-muted">Bestwert <span className="text-base text-r-ink tabular-nums">{best}</span><Stars count={starsFor(best)} size={12} /></span>}
        </div>
        {scored.length > 1 && <div className="relative mt-3 h-12" aria-hidden="true">
            <svg viewBox="0 0 100 48" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
                {[50, 70, 88].map((threshold) => <line key={threshold} x1="0" x2="100" y1={44 - (threshold / 100) * 38} y2={44 - (threshold / 100) * 38} stroke="var(--r-line)" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
                <motion.polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--r-accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.3 }} />
            </svg>
            {points.map((point, index) => <motion.span key={index} className="absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-r-accent bg-r-bg"
                style={{ left: `${point.x}%`, top: `${(point.y / 48) * 100}%` }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.4 + index * 0.15, type: "spring", stiffness: 500, damping: 18 }} />)}
        </div>}
        <div className="-mx-5 mt-3 flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {attempts.map((attempt, index) => {
                const isBest = attempt.score !== null && attempt.score === best;
                const picture = attempt.photo ?? image;
                return <button key={attempt.id} type="button" onClick={() => onWatch(attempt)} aria-label={`Versuch ${index + 1} ansehen`}
                    className={`w-44 shrink-0 snap-start rounded-[1.4rem] border p-2.5 text-left transition active:scale-[0.97] ${isBest ? "border-r-gold/60 bg-r-gold/10" : attempt.phase === "failed" ? "border-r-exam/40 bg-r-surface" : "border-r-line bg-r-surface"}`}>
                    <span className="relative grid aspect-square place-items-center overflow-hidden rounded-2xl" style={{ background: tint(tone, 30) }}>
                        {picture ? <img src={picture} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="text-5xl">{emoji}</span>}
                        {isBest && <span className="absolute top-2 left-2 rounded-full bg-r-gold px-2 py-0.5 text-[10px] font-bold text-[#3a2a00]">BESTWERT</span>}
                        {attempt.phase === "judging" && <span className="absolute inset-0 grid place-items-center bg-black/45"><LoaderCircle size={26} className="animate-spin text-white" aria-hidden="true" /></span>}
                    </span>
                    <span className="mt-2 block text-[11px] font-semibold text-r-muted">Versuch {index + 1} · {shortDate(attempt.date)}</span>
                    {attempt.phase === "judging"
                        ? <span className="block text-sm font-semibold text-r-ink">Die Jury probiert …</span>
                        : attempt.phase === "failed"
                            ? <span className="flex items-center gap-1.5 text-sm font-semibold text-r-exam"><RotateCcw size={14} aria-hidden="true" />Erneut bewerten</span>
                            : attempt.score === null
                                ? <span className="flex items-center gap-1.5 text-sm font-semibold text-r-ink"><Check size={14} className="text-r-accent" aria-hidden="true" />Gekocht</span>
                                : <span className="flex items-center justify-between"><span className="text-xl font-bold text-r-ink tabular-nums">{attempt.score}</span><Stars count={starsFor(attempt.score)} size={12} /></span>}
                    {(attempt.tip ?? attempt.note) && <span className="mt-1 line-clamp-3 block text-xs leading-5 text-r-muted">{attempt.tip ?? attempt.note}</span>}
                </button>;
            })}
        </div>
    </section>;
}
