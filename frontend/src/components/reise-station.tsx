"use client";
/* eslint-disable @next/next/no-img-element -- Fotos sind generierte Data-URLs */

import { ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    BookMarked, BookmarkPlus, Camera, Check, ChefHat, ChevronDown, Clock, CookingPot, Dumbbell, Eye, Flame, FlaskConical, GraduationCap,
    History, Lightbulb, LoaderCircle, LucideIcon, RotateCcw, Shuffle, Sparkles, Trash2, TriangleAlert,
} from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { Attempt, ChatMessage, Chef, EXAM_JURY, Lesson as LessonData, LessonCard, LessonCardKind, PRICES, Region, SKILLS, Station, StageDetail, StationVisit, TastingResult, World, juryName, lastTip, masterFigure, specialLabel, stationLabel, stationStars } from "@/lib/reise";
import { SubmissionInput, reiseApi } from "@/lib/reise-api";
import { ExamView } from "@/components/reise-exam";
import { Submit } from "@/components/reise-submit";
import { TastingLoader } from "@/components/reise-tasting";
import { FridgeCheck, VisitBanner, VisitEntrance } from "@/components/reise-visit";
import { IngredientOverlay } from "@/components/reise-ingredients";
import { RevealShow } from "@/components/reise-reveal";
import { RivalRematch } from "@/components/reise-rival";
import { Attempts, BackButton, CyclingLine, DiveLayer, IngredientList, MetaLine, Point, Stars, ease, tint } from "@/components/reise-ui";
import { ChatButton, ChatSheet } from "@/components/reise-chat";
import { NutritionPanel } from "@/components/nutrition-panel";
import { StepChecklist, useCookingProgress, useWakeLock } from "@/components/recipe-cooking";
import { Price, useSaffron } from "@/components/reise-saffron";
import { ShowChatOverlay } from "@/components/reise-city";

/** Was die Station von der Reise-Ansicht braucht, um Abgabe und Verkostung zu zeigen. */
export type StationContext = {
    recipeType: string; cleared: number[]; chef: Chef;
    /** Rang der Person (für den Koch beim Einspruch). */
    rank: number;
    /** Phase 7: Die Welt hat sich geändert (Station getauscht), das Profil muss nachladen (Safran). */
    onWorld: (world: World) => void; onProfile: () => void;
    /** Abgabe hochladen; danach übernimmt die Reise-Ansicht mit der Verkostung. Wirft bei Fehlern. */
    onSubmit: (stage: StageDetail, input: SubmissionInput) => Promise<void>;
    onJudged: (result: TastingResult) => void;
    /** Kurze Rückmeldung als Toast der Reise (z. B. „Auf der Einkaufsliste“). */
    notify: (message: string, action?: ReactNode) => void;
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

/** Dasselbe für eine Prüfung: Aufgabe, Theorie und Bild entstehen gleichzeitig. */
const EXAM_LINES = [
    "Der Prüfungsausschuss tritt zusammen …",
    "Die Theorie-Fragen werden gestellt …",
    "Die Zeitvorgabe wird festgelegt …",
    "Die Hinweise werden knapp gehalten …",
    "Nichts wird verraten …",
];

/** Ein angekündigter Besuch tritt einmal pro Station im Vollbild auf (danach nur noch über das Banner). */
const seenKey = (stageId: string) => `reise-visit-seen-${stageId}`;
function firstSight(stage: StageDetail): StationVisit | null {
    const visit = stage.visit;
    if (!visit || !(stage.phase === "ready" || visit.task.waiting)) return null;
    if (stage.reveal && !stage.reveal.done) return null;  // erst die Enthüllung, dann der Besuch
    try {
        if (window.localStorage.getItem(seenKey(stage.id))) return null;
        window.localStorage.setItem(seenKey(stage.id), "1");
    } catch {
        return null;
    }
    return visit;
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
    const [entrance, setEntrance] = useState<StationVisit | null>(null);
    const lastPhase = useRef<string | null>(null);
    // Die Enthüllung läuft vom Laden bis „Zum Rezept“. Einmal begonnen, bleibt sie stehen, auch wenn der Server sie schon abhakt.
    const [revealing, setRevealing] = useState(station.kind === "station" && (station.phase !== "ready" || station.sealed === true) && !station.visit?.task.waiting);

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
                const { reveal } = stage;
                if (reveal && !reveal.done && reveal.opened && reveal.new.every((item) => item.learned) && first) {
                    // Beim letzten Mal kurz vor dem Ende abgebrochen: nichts mehr zu zeigen.
                    reiseApi.reveal(station.id, "done").catch(() => {});
                    stage = { ...stage, reveal: { ...reveal, done: true } };
                }
                if (stage.kind === "station" && (stage.phase === "generating" || stage.phase === "failed" || (stage.reveal && !stage.reveal.done))) setRevealing(true);
                else if (first) setRevealing(false);  // z. B. der Kühlschrank-Check wartet noch auf sein Foto
                if (stage.phase === "failed" && lastPhase.current !== "failed") warn();
                lastPhase.current = stage.phase;
                setDetail(stage);
                setError(null);
                const visit = firstSight(stage);
                if (visit) setEntrance(visit);
                if (stage.phase === "generating" || stage.reveal?.new.some((item) => item.painting)) timer = window.setTimeout(() => load(false), 1800);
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

    /** Kühlschrank-Check: erst das Foto (oder überspringen), dann kocht die KI. */
    async function fridge(body: { fridge?: string; skip?: boolean }) {
        await reiseApi.generate(station.id, body);
        tick();
        setDetail(null);
        setRound((value) => value + 1);
    }

    /** Die Enthüllung ist durch (oder übersprungen): jetzt kommt das Rezept – und ein angekündigter Besuch. */
    function revealed() {
        setRevealing(false);
        reiseApi.reveal(station.id, "done").catch(() => {}).finally(() => setRound((value) => value + 1));
    }

    const ready = !revealing && detail?.phase === "ready" && (detail.lesson || detail.exam) ? detail : null;
    const dish = detail?.phase === "ready" && detail.lesson ? { title: detail.lesson.title, description: detail.lesson.dish ?? detail.lesson.description, minutes: detail.lesson.minutes,
        servings: detail.lesson.servings ?? 1, kcal: detail.lesson.kcal, image: detail.photo } : null;
    const waiting = detail?.phase === "planned" && detail.visit?.task.waiting ? detail.visit : null;
    const exam = station.kind === "exam";
    // Das Meisterstück eines Kochschul-Kurses bewertet der Meister selbst.
    const masterJudge = station.role === "meisterwerk" && station.special?.kind === "kurs" ? station.special : null;
    return <motion.div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={station.title}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${exam ? tint("var(--r-exam)", 34) : tint(region.tone, 40)}, var(--r-bg) 55%)`} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.28, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <AnimatePresence mode="wait">
                {ready && ready.exam
                    ? <ExamView key="exam" stage={ready} exam={ready.exam} region={region} scrolled={scrolled} context={context} onClose={onClose} onSave={onSave}
                        onWatch={(attempt) => { tick(); setWatching({ attempt, replay: attempt.phase === "judged" }); }}
                        onChanged={(next) => setDetail((current) => current ? { ...current, exam: next } : current)}
                        onChat={(chat) => setDetail((current) => current ? { ...current, chat } : current)} />
                    : ready && ready.lesson
                    ? <Lesson key="lesson" stage={ready} lesson={ready.lesson} region={region} scrolled={scrolled} context={context} onClose={onClose} onSave={onSave}
                        onWatch={(attempt) => { tick(); setWatching({ attempt, replay: attempt.phase === "judged" }); }}
                        onReplayVisit={(visit) => { tick(); setEntrance(visit); }}
                        onChat={(chat) => setDetail((current) => current ? { ...current, chat } : current)}
                        onSwapped={() => { setDetail(null); setRound((value) => value + 1); }} />
                    : waiting
                    ? <FridgeCheck key="fridge" visit={waiting} onClose={onClose} onFridge={(photo) => fridge({ fridge: photo })} onSkip={() => fridge({ skip: true })} />
                    : <Kitchen key="kitchen" station={station} detail={detail} error={error ?? (detail?.phase === "failed" ? detail.error : null)} onRetry={retry} onClose={onClose} />}
            </AnimatePresence>
            {/* In der fertigen Station steht das Entfernen oben (unten liegt die feste Kochen-Leiste); hier, solange das Rezept entsteht. */}
            {station.special?.kind === "extra" && station.state !== "done" && !revealing && !(ready && ready.lesson)
                && <div className="mx-auto max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]"><RemoveExtra stageId={station.id} context={context} onRemoved={onClose} /></div>}
        </motion.div>
        <AnimatePresence>
            {revealing && <RevealShow key={`reveal-${round}`} making={detail?.making ?? null} dish={dish} reveal={detail?.reveal ?? null} tone={region.tone}
                error={dish ? null : error ?? (detail?.phase === "failed" ? detail.error ?? "Das Gericht konnte nicht erstellt werden." : null)}
                footer={station.special?.kind === "extra" && station.state !== "done" ? <RemoveExtra stageId={station.id} context={context} onRemoved={onClose} /> : null}
                onOpened={() => { reiseApi.reveal(station.id, "open").catch(() => {}); }} onLearned={(key) => { reiseApi.reveal(station.id, "learn", key).catch(() => {}); }}
                onDone={revealed} onClose={onClose} onRetry={retry} />}
        </AnimatePresence>
        {/* Alte Verkostungen nochmal ansehen – oder einer laufenden Jury zusehen. */}
        <AnimatePresence>
            {watching && <TastingLoader key={watching.attempt.id} attemptId={watching.attempt.id} photo={watching.attempt.photo} tone={exam ? "var(--r-exam)" : region.tone}
                jury={exam ? EXAM_JURY : masterJudge ? masterJudge.name ?? juryName(context.cleared) : juryName(context.cleared)} master={masterJudge?.master ?? null}
                exam={exam} cleared={context.cleared} chef={context.chef}
                objectable={!exam && detail?.attempts[detail.attempts.length - 1]?.id === watching.attempt.id}
                replay={watching.replay} onJudged={watching.replay ? undefined : context.onJudged}
                onDone={() => { setWatching(null); reiseApi.stage(station.id).then(setDetail).catch(() => {}); }} />}
        </AnimatePresence>
        <AnimatePresence>
            {entrance && <VisitEntrance key="visit" visitKey={entrance.key} line={entrance.intro} onDone={() => setEntrance(null)} />}
        </AnimatePresence>
    </motion.div>;
}

/** Ladebildschirm, solange die KI das Gericht erzeugt – oder der Fehlerfall mit „Erneut versuchen“. */
function Kitchen({ station, detail, error, onRetry, onClose }: { station: Station; detail: StageDetail | null; error: string | null; onRetry: () => void; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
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
            <p className="mt-8 text-sm font-medium text-r-muted">{stationLabel(station)} · {station.teaser}</p>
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
                    <CyclingLine lines={station.kind === "exam" ? EXAM_LINES : SIDE_LINES} every={2600} className="mt-4 text-xs text-r-muted" />
                    <p className="mt-8 max-w-xs text-xs leading-5 text-r-muted/80">Das dauert etwa eine Minute. Du kannst zur Karte zurück – die Küche arbeitet weiter.</p>
                </>}
        </div>
    </motion.div>;
}

function Lesson({ stage, lesson, region, scrolled, context, onClose, onSave, onWatch, onReplayVisit, onChat, onSwapped }: {
    stage: StageDetail; lesson: LessonData; region: Region; scrolled: boolean; context: StationContext;
    onClose: () => void; onSave: (stage: StageDetail) => Promise<boolean>; onWatch: (attempt: Attempt) => void; onReplayVisit: (visit: StationVisit) => void;
    onChat: (chat: ChatMessage[]) => void; onSwapped: () => void;
}) {
    const [chatOpen, setChatOpen] = useState(false);
    // Station tauschen (Phase 7): eine normale Station, noch nicht gekocht, einmal pro Region.
    const swappable = stage.kind === "station" && stage.role === null && stage.state === "current" && stage.attempts.length === 0 && !region.swapped && region.name !== "Testküche" && stage.special?.kind !== "kurs";
    const station = stage;
    const [cardsOn, setCardsOn] = useState(true);
    const [busy, setBusy] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [saved, setSaved] = useState(stage.saved);
    // Der Kochmodus wie bei den Rezepten: Zutaten und Schritte abhaken, der Bildschirm bleibt an, der Fortschritt bleibt.
    const cooking = useCookingProgress(`reise-${stage.id}`, lesson.steps.length);
    useWakeLock(cooking.started && !cooking.finished);
    const [term, setTerm] = useState<string | null>(null);
    const [ingredient, setIngredient] = useState<string | null>(null);
    const stars = stationStars(station);
    const isDone = station.state === "done";
    const tip = lastTip(station);
    const judging = station.attempts.find((attempt) => attempt.phase === "judging") ?? null;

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
            <span className="truncate text-sm font-semibold text-r-muted">{station.special?.kind === "imperium" || station.special?.kind === "extra" ? station.special.label : station.special?.kind === "kurs" ? `${station.special.label} · ${stationLabel(station)}`
                : region.name === "Testküche" ? "Testküche" : `Region ${region.number} · ${stationLabel(station)}`}</span>
            <button type="button" data-tut="lernkarten" onClick={() => { tick(); setCardsOn((on) => !on); }} aria-pressed={cardsOn}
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
                {isDone && stars > 0 && <span className="absolute top-4 right-4 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"><Stars count={stars} size={20} /></span>}
            </motion.div>

            <motion.div {...reveal(0.12)}>
                <p className="mt-6 text-sm font-semibold text-r-accent">{station.teaser}</p>
                <h1 className="mt-1 font-display text-[2.3rem] leading-[1.05] font-semibold tracking-[-0.01em] text-r-ink">{lesson.title}</h1>
                <p className="mt-3 text-[15px] leading-7 text-r-muted">{lesson.description}</p>
                {station.special && <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-r-gold"><span aria-hidden="true">{station.special.emoji}</span>{specialLabel(station.special)}</p>}
                {station.special?.kind === "kurs" && station.special.quote && station.special.master && <div className="mt-4 flex items-start gap-3">
                    <img src={masterFigure(station.special.master, false)} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />
                    <p className="min-w-0 font-display text-[1.15rem] leading-snug text-r-ink">„{station.special.quote}“<span className="mt-0.5 block font-sans text-sm text-r-muted">{station.special.name} vor deinem Meisterstück</span></p>
                </div>}
                <MetaLine className="mt-3 text-r-ink/85" items={[
                    <><Clock size={14} className="text-r-accent" aria-hidden="true" />{lesson.minutes} Min.</>,
                    <><Flame size={14} className="text-r-accent" aria-hidden="true" />{lesson.kcal} kcal</>,
                    <><Dumbbell size={14} className="text-r-accent" aria-hidden="true" />{lesson.protein} g Protein</>,
                    <><ChefHat size={14} className="text-r-accent" aria-hidden="true" />{lesson.difficulty}</>,
                ]} />
            </motion.div>

            {stage.visit && <motion.div {...reveal(0.16)} data-tut="besuch"><VisitBanner visit={stage.visit} onReplay={() => stage.visit && onReplayVisit(stage.visit)} /></motion.div>}
            {stage.rival && stage.rival.best !== "win" && <motion.div {...reveal(0.16)}><RivalRematch best={stage.rival.best} /></motion.div>}

            {swappable && <motion.div {...reveal(0.17)}><SwapOffer stageId={stage.id} onSwapped={(world) => { context.onWorld(world); context.onProfile(); onSwapped(); }} notify={context.notify} /></motion.div>}

            {station.special?.kind === "extra" && station.state !== "done" && <motion.div {...reveal(0.17)} className="mt-3"><RemoveExtra stageId={stage.id} context={context} onRemoved={onClose} /></motion.div>}

            {station.attempts.length > 0 && <motion.div {...reveal(0.18)}><Attempts attempts={station.attempts} tone={region.tone} emoji={station.emoji} image={station.image} onWatch={onWatch} /></motion.div>}

            <motion.section {...reveal(0.22)} className="mt-8" data-tut="lernziele">
                <h2 className="font-display text-2xl font-semibold text-r-ink">{isDone ? "Hier hast du gelernt" : "Heute lernst du"}</h2>
                <ul className="mt-2">
                    {lesson.goals.map((goal, index) => <motion.li key={goal.text} className="flex gap-3 border-b border-r-line/70 py-3 last:border-b-0"
                        initial={{ opacity: 0, x: -8 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: index * 0.08, duration: 0.35, ease }}>
                        <GraduationCap size={19} className="mt-0.5 shrink-0 text-r-accent" aria-hidden="true" />
                        <span><span className="block text-[15px] leading-6 font-semibold text-r-ink">{goal.text}</span><span className="text-sm text-r-muted">{SKILLS[goal.skill]}</span></span>
                    </motion.li>)}
                </ul>
            </motion.section>

            <>
                <section className="mt-8" data-tut="zutaten">
                    <h2 className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Zutaten{lesson.servings && <span className="font-sans text-xs font-semibold text-r-muted">{lesson.servings === 1 ? "1 Portion" : `${lesson.servings} Portionen`}</span>}</h2>
                    <IngredientList items={lesson.ingredients} source={lesson.title} notify={context.notify} checked={cooking.checkedIngredients} onToggle={cooking.toggleIngredient}
                        servings={lesson.servings} steps={lesson.steps.map((step) => step.text)} onOpen={setIngredient} />
                </section>

                {tip && <section className="mt-8"><LessonCardView card={{ kind: "letztes", text: tip }} /></section>}

                <section className="mt-8" data-tut="zubereitung">
                    <h2 className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Zubereitung
                        <span className="font-sans text-xs font-semibold text-r-muted tabular-nums">{cooking.started ? `${cooking.doneSteps.size} von ${lesson.steps.length} erledigt` : `${lesson.steps.length} ${lesson.steps.length === 1 ? "Schritt" : "Schritte"}`}</span></h2>
                    {/* Der Kochmodus der Rezepte im Reise-Look; die Lernkarten hängen unter ihrem Schritt. */}
                    <StepChecklist tone="dark" steps={lesson.steps.map((step) => step.text)} factor={1} units={lesson.units ?? []}
                        done={cooking.doneSteps} current={cooking.current} started={cooking.started} finished={cooking.finished} onToggle={cooking.toggleStep} onReset={cooking.reset}
                        finishedText={{ title: "Alles gekocht!", text: "Jetzt ein Foto vom Teller – und ab zur Jury." }}
                        below={(index) => <AnimatePresence initial={false}>
                            {cardsOn && lesson.steps[index].cards.length > 0 && <motion.div key="cards" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease }} className="overflow-hidden">
                                <div className="mb-3 ml-11 space-y-2.5">{lesson.steps[index].cards.map((card, cardIndex) => <LessonCardView key={cardIndex} card={card} done={cooking.doneSteps.has(index)} />)}</div>
                            </motion.div>}
                        </AnimatePresence>} />
                </section>

                {lesson.nutrition && <div className="mt-10"><NutritionPanel tone="dark" values={lesson.nutrition} nutrition={lesson.nutrition} servings={lesson.servings ?? 1} recipeServings={lesson.servings ?? 1} /></div>}

                {lesson.glossary.length > 0 && <section className="mt-10">
                    <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-r-ink"><BookMarked size={20} className="text-r-accent" aria-hidden="true" />Neu im Lexikon</h2>
                    <ul className="mt-2">
                        {lesson.glossary.map((entry) => {
                            const opened = term === entry.term;
                            return <li key={entry.term} className="border-b border-r-line/70 last:border-b-0">
                                <button type="button" onClick={() => { tick(); setTerm(opened ? null : entry.term); }} aria-expanded={opened}
                                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition active:opacity-60">
                                    <span className={`text-[15px] font-semibold ${opened ? "text-r-accent" : "text-r-ink"}`}>{entry.term}</span>
                                    <ChevronDown size={17} className={`shrink-0 text-r-muted transition-transform duration-300 ${opened ? "rotate-180" : ""}`} aria-hidden="true" />
                                </button>
                                <AnimatePresence initial={false}>
                                    {opened && <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease }}
                                        className="overflow-hidden text-sm leading-6 text-r-muted"><span className="block pb-3">{entry.text}</span></motion.p>}
                                </AnimatePresence>
                            </li>;
                        })}
                    </ul>
                </section>}
            </>
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,var(--r-bg)_60%,transparent)] px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-2xl gap-2">
                <button type="button" onClick={save} disabled={busy || saved} aria-label={saved ? "Im Kochbuch gespeichert" : "Rezept ins Kochbuch"}
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90 disabled:text-r-muted">
                    {busy ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> : saved ? <Check size={20} aria-hidden="true" /> : <BookmarkPlus size={20} aria-hidden="true" />}
                </button>
                <ChatButton count={stage.chat?.length ?? 0} onClick={() => setChatOpen(true)} />
                <motion.button type="button" data-tut="fertig-gekocht" whileTap={{ scale: 0.97 }} onClick={cook}
                    className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition ${isDone && !judging ? "border border-r-accent/60 bg-r-raised text-r-ink" : "bg-r-accent text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]"}`}>
                    {judging ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Die Jury probiert …</>
                        : isDone ? <><RotateCcw size={18} aria-hidden="true" />Nochmal kochen</>
                            : <><ChefHat size={19} aria-hidden="true" />Fertig gekocht</>}
                </motion.button>
            </div>
        </div>

        <AnimatePresence>
            {stage.special?.kind === "imperium" && stage.special.type === "show" && stage.phase === "ready" && <ShowChatOverlay key="show-chat" stageId={stage.id} />}
            {chatOpen && <ChatSheet key="chat" stageId={stage.id} jury={station.special?.kind === "kurs" && station.special.name ? station.special.name : juryName(context.cleared)} master={station.special?.kind === "kurs" ? station.special.master ?? null : null} dish={lesson.title} messages={stage.chat ?? []} onMessages={onChat} onClose={() => setChatOpen(false)} />}
        </AnimatePresence>

        <IngredientOverlay open={ingredient} onClose={() => setIngredient(null)} />

        <AnimatePresence>
            {submitting && <Submit key="submit" title={lesson.title} minutesHint={lesson.minutes} visit={stage.visit ?? null} onClose={() => setSubmitting(false)}
                photoHints={lesson.steps.flatMap((step) => step.cards.filter((card) => card.kind === "foto").map((card) => card.text))}
                onSubmit={async (input) => { await context.onSubmit(stage, input); setSubmitting(false); }} />}
        </AnimatePresence>
    </motion.div>;
}

/** „Gefällt dir das Gericht nicht?“ – gegen ein anderes mit demselben Lernziel tauschen, einmal pro Region. */
function SwapOffer({ stageId, onSwapped, notify }: { stageId: string; onSwapped: (world: World) => void; notify: (message: string) => void }) {
    const saffron = useSaffron();
    const [state, setState] = useState<"idle" | "confirm" | "busy">("idle");
    const missing = Math.max(0, PRICES.tausch - (saffron.shown ?? 0));
    async function press() {
        if (missing || state === "busy") return;
        if (state === "idle") { tick(); setState("confirm"); return; }
        setState("busy");
        try {
            const world = await reiseApi.swap(stageId);
            success();
            saffron.spend(PRICES.tausch, (saffron.shown ?? PRICES.tausch) - PRICES.tausch);
            notify("Getauscht – der Koch stellt ein neues Gericht zusammen.");
            onSwapped(world);
        } catch (error) {
            warn();
            notify(error instanceof Error ? error.message : "Das hat nicht geklappt.");
            setState("idle");
        }
    }
    return <div className="mt-6 flex items-center gap-3 border-y border-r-line/70 py-3">
        <Shuffle size={19} className="shrink-0 text-r-muted" aria-hidden="true" />
        <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-r-ink">Gefällt dir das Gericht nicht?</span>
            <span className="block text-sm leading-5 text-r-muted">Einmal pro Region tauschen – das Lernziel bleibt.</span>
        </span>
        <button type="button" onClick={press} disabled={missing > 0 || state === "busy"} data-buy="Tauschen"
            className={`flex min-h-10 shrink-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap transition active:opacity-60 disabled:opacity-45 ${state === "confirm" ? "text-r-gold" : "text-r-accent"}`}>
            {state === "busy" ? <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> : state === "confirm" ? <>Wirklich? <Price amount={PRICES.tausch} /></> : missing ? <span className="text-r-muted">Fehlen <Price amount={missing} /></span> : <>Tauschen <Price amount={PRICES.tausch} /></>}
        </button>
    </div>;
}

function LessonCardView({ card, done = false }: { card: LessonCard; done?: boolean }) {
    const style = CARDS[card.kind];
    const Icon = style.icon;
    // Offen, bis ihr Schritt abgehakt ist; dann grau wie der Schritt und eingeklappt. Antippen klappt sie jederzeit auf
    // oder zu – das gilt, bis der Schritt wieder umgeschaltet wird.
    const [manual, setManual] = useState<{ done: boolean; open: boolean } | null>(null);
    const open = manual && manual.done === done ? manual.open : !done;
    const color = done ? "var(--r-muted)" : style.color;
    // Eine Randnotiz: farbige Linie links (beim Lernschritt gestrichelt), Symbol und Etikett in der Farbe, dann der Text.
    return <motion.div initial={{ opacity: 0, x: -10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true, margin: "-30px" }} transition={{ duration: 0.4, ease }}
        className="relative pl-4">
        <span aria-hidden="true" className={`absolute top-0.5 bottom-0.5 left-0 w-[3px] rounded-full transition-[opacity,box-shadow] duration-300 ${done ? "opacity-45" : ""}`}
            style={card.kind === "zusatz" ? { backgroundImage: `repeating-linear-gradient(to bottom, ${color} 0 6px, transparent 6px 10px)` }
                : { background: color, boxShadow: done ? "none" : `0 0 10px color-mix(in oklab, ${style.color} 55%, transparent)` }} />
        <button type="button" onClick={() => { tick(); setManual({ done, open: !open }); }} aria-expanded={open}
            className="flex min-h-8 w-full items-center gap-1.5 text-left text-[13px] font-semibold transition-colors duration-300 active:opacity-70"
            style={{ color: done ? "var(--r-muted)" : `color-mix(in oklab, ${style.color} 80%, var(--r-ink))` }}>
            <Icon size={15} className="shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{style.label}{card.title ? `: ${card.title}` : ""}</span>
            <ChevronDown size={15} aria-hidden="true" className={`shrink-0 opacity-70 transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
        </button>
        <AnimatePresence initial={false}>
            {open && <motion.div key="text" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.28, ease }} className="overflow-hidden">
                <p className={`pb-0.5 text-[15px] leading-7 transition-colors duration-300 ${done ? "text-r-muted/60" : "text-r-ink"}`}>{card.text}</p>
            </motion.div>}
        </AnimatePresence>
    </motion.div>;
}

/** Eine offene Extra-Station wieder entfernen: erst antippen, dann bestätigen. */
function RemoveExtra({ stageId, context, onRemoved }: { stageId: string; context: StationContext; onRemoved: () => void }) {
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);

    async function remove() {
        if (!asking) { tick(); setAsking(true); return; }
        setBusy(true);
        try {
            context.onWorld(await reiseApi.removeExtra(stageId));
            success();
            context.notify("Extra-Station entfernt.");
            onRemoved();
        } catch (caught) {
            warn();
            context.notify(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
            setBusy(false);
            setAsking(false);
        }
    }

    return <div className="text-center">
        {asking && <p className="mb-2 text-sm text-r-muted">Die Station verschwindet von der Karte. Wirklich?</p>}
        <div className="flex items-center justify-center gap-3">
            {asking && <button type="button" onClick={() => { tick(); setAsking(false); }} disabled={busy}
                className="min-h-11 rounded-full px-5 text-sm font-semibold text-r-ink transition active:opacity-60">Behalten</button>}
            <button type="button" onClick={remove} disabled={busy}
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition active:opacity-60 disabled:opacity-50 ${asking ? "bg-r-exam/15 text-r-exam" : "text-r-muted"}`}>
                <Trash2 size={15} aria-hidden="true" />{asking ? "Ja, entfernen" : "Extra-Station entfernen"}
            </button>
        </div>
    </div>;
}
