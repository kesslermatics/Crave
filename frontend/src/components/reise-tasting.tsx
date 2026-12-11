"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Award, GraduationCap, LoaderCircle, RotateCcw, SkipForward, Sparkles, Star, ThumbsUp, Trophy } from "lucide-react";

import { celebrate, pop, success, thud, tick, warn } from "@/lib/haptics";
import { AttemptDetail, Chef, ExamResult, GOLD_SEAL, Objection, Rank, TastingResult, VisitResult, avatarSrc, juryFigure, rankLabel, starsFor, visitor, weightedScore, xpProgress } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Burst, CountUp, CyclingLine, Seal, Stars, XpBar, ease, tint } from "@/components/reise-ui";
import { Rewards } from "@/components/reise-collection";
import { InspectionCard, ShoutBurst, VisitCard, VisitEntrance } from "@/components/reise-visit";
import { RivalBattle, RivalCard } from "@/components/reise-rival";
import { TastingExtras } from "@/components/reise-objection";
import { SaffronBar, SaffronIcon, useSaffron } from "@/components/reise-saffron";

/** Wie die Jury-Figur sich bewegt: wippt beim Probieren, springt bei drei Sternen, schüttelt den Kopf ohne Stern. */
type Mood = "tasting" | "happy" | "okay" | "sad" | "idle";
const MOODS: Record<Mood, { animate?: Record<string, number[]>; transition?: Record<string, unknown> }> = {
    tasting: { animate: { rotate: [-3, 3, -3], y: [0, -2, 0] }, transition: { duration: 1.6, repeat: Infinity, ease: "easeInOut" } },
    happy: { animate: { y: [0, -16, 0, -10, 0] }, transition: { duration: 0.9, delay: 0.3 } },
    okay: { animate: { y: [0, -6, 0] }, transition: { duration: 0.5, delay: 0.3 } },
    sad: { animate: { rotate: [0, -7, 7, -5, 3, 0] }, transition: { duration: 0.8, delay: 0.3 } },
    idle: {},
};

/** Header der Verkostung: die Jury als Figur (Ausbilder, Küchenchef, Prüfungsausschuss oder Inspektor) und ihr Zustand. */
function JuryRow({ name, exam, decided, failed = false, mood }: { name: string; exam: boolean; decided: boolean; failed?: boolean; mood?: Mood }) {
    const reduceMotion = useReducedMotion();
    const motionFor = MOODS[mood ?? (decided || failed ? "idle" : "tasting")];
    return <div className="mt-3 flex items-end gap-3">
        <span className="relative block h-24 w-24 shrink-0">
            <span aria-hidden="true" className={`absolute inset-x-1.5 bottom-0 h-[4.6rem] rounded-full shadow-lg ${exam ? "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-exam)_70%,white),var(--r-exam))]" : "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-accent)_70%,white),var(--r-accent))]"}`} />
            <motion.img key={mood ?? "base"} src={juryFigure(name, exam)} alt="" draggable={false} className="absolute inset-x-0 bottom-0 h-24 w-24 object-contain object-bottom drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]"
                style={{ transformOrigin: "50% 90%" }} animate={reduceMotion ? undefined : motionFor.animate} transition={motionFor.transition} />
        </span>
        <div className="pb-2">
            <p className="font-display text-2xl leading-tight font-semibold text-r-ink">{name}</p>
            <AnimatePresence mode="wait" initial={false}>
                {failed
                    ? <motion.p key="failed" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-r-muted">kommt gleich wieder.</motion.p>
                    : decided
                    ? <motion.p key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-sm text-r-muted">hat entschieden.</motion.p>
                    : <motion.p key="tasting" exit={{ opacity: 0 }} className="flex items-center gap-1 text-sm text-r-muted">
                        {exam ? "prüft dein Gericht" : "probiert"}
                        {[0, 1, 2].map((dot) => <motion.span key={dot} className="inline-block h-1 w-1 rounded-full bg-current" animate={reduceMotion ? undefined : { y: [0, -3, 0] }} transition={{ duration: 0.7, repeat: Infinity, delay: dot * 0.15 }} />)}
                    </motion.p>}
            </AnimatePresence>
        </div>
    </div>;
}

/** Was der Ausbilder (später der Küchenchef) gerade tut, während die Jury läuft (10–30 Sekunden). */
const JURY_LINES = [
    "Er sieht sich dein Gericht genau an …",
    "Er prüft Farbe, Textur und Anrichten …",
    "Er vergleicht es mit dem Rezept …",
    "Er liest deine Selbsteinschätzung …",
    "Er achtet auf das Lernziel der Station …",
    "Er schreibt seine Notizen …",
];

/** Dasselbe in der Prüfung: Der Ausschuss berät. */
const EXAM_JURY_LINES = [
    "Der Ausschuss sieht sich dein Gericht an …",
    "Er prüft deine Zwischenfotos …",
    "Er vergleicht mit der Zeitvorgabe …",
    "Er wertet die Theorie aus …",
    "Er berät sich …",
    "Gleich fällt die Entscheidung …",
];

/** Das Foto der Abgabe. Solange die Jury probiert, zoomt es langsam und ein Lichtstreifen fährt darüber. */
function Photo({ src, scanning = false }: { src: string; scanning?: boolean }) {
    const reduceMotion = useReducedMotion();
    const live = scanning && !reduceMotion;
    return <div className="relative mt-5 overflow-hidden rounded-[1.75rem] border border-r-line shadow-[0_24px_48px_-28px_rgba(0,0,0,0.9)]">
        <motion.img src={src} alt="Dein Gericht" className="aspect-[16/10] w-full object-cover"
            animate={{ scale: live ? [1, 1.07, 1] : 1 }} transition={live ? { duration: 10, repeat: Infinity, ease: "easeInOut" } : { duration: 0.6, ease }} />
        {live && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-2/5"
            style={{ background: "linear-gradient(to bottom, transparent, color-mix(in oklab, var(--r-accent) 22%, rgba(255,255,255,0.3)) 50%, transparent)", mixBlendMode: "soft-light" }}
            initial={{ y: "-100%" }} animate={{ y: "260%" }} transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 0.5, ease: "easeInOut" }} />}
    </div>;
}

/**
 * Lädt einen Versuch und zeigt die Verkostung, sobald die Jury fertig ist. Bis dahin probiert sie sichtbar;
 * fällt sie aus, gibt es „Erneut bewerten“. Wird auch zum Wiederansehen alter Versuche genutzt (replay).
 */
export function TastingLoader({ attemptId, photo, tone, jury, exam = false, cleared, chef, replay = false, objectable = false, onJudged, onDone }: {
    attemptId: string; photo?: string | null; tone: string;
    /** Wer bewertet, solange das Ergebnis noch nicht da ist (danach steht es im Ergebnis). exam: Prüfung. */
    jury: string; exam?: boolean;
    cleared: number[]; chef: Chef; replay?: boolean;
    /** Phase 7: Gegen dieses Urteil geht ein Einspruch (Station, letzter Versuch). */
    objectable?: boolean;
    onJudged?: (result: TastingResult) => void; onDone: () => void;
}) {
    const [detail, setDetail] = useState<AttemptDetail | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [round, setRound] = useState(0);
    const [retrying, setRetrying] = useState(false);
    const judgedRef = useRef(onJudged);
    useEffect(() => { judgedRef.current = onJudged; }, [onJudged]);

    useEffect(() => {
        let cancelled = false;
        let timer = 0;
        let announced = false;
        function load() {
            reiseApi.attempt(attemptId)
                .then((next) => {
                    if (cancelled) return;
                    setDetail(next);
                    setLoadError(null);
                    if (next.phase === "judging") timer = window.setTimeout(load, 1500);
                    else if (next.phase === "failed") warn();
                    else if (next.result && !announced) { announced = true; judgedRef.current?.(next.result); }
                })
                .catch((error) => {
                    if (cancelled) return;
                    setLoadError(error instanceof Error ? error.message : "Die Verkostung konnte nicht geladen werden.");
                    timer = window.setTimeout(load, 4000);
                });
        }
        load();
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [attemptId, round]);

    async function retry() {
        tick();
        setRetrying(true);
        try {
            setDetail(await reiseApi.rejudge(attemptId));
            setRound((value) => value + 1);
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : "Das hat nicht geklappt.");
        } finally {
            setRetrying(false);
        }
    }

    const shownPhoto = detail?.photo ?? photo ?? null;
    const failed = detail?.phase === "failed";
    if (detail?.phase === "judged" && detail.result) {
        return <Tasting result={detail.result} tone={tone} xpBefore={detail.result.xp_before ?? 0} cleared={cleared} chef={chef}
            photo={shownPhoto} warm={!replay} replay={replay} onDone={onDone}
            extras={{ attemptId: detail.id, objectable: objectable && !exam && detail.result.visit?.key !== "inspektor", objection: detail.objection ?? null, review: detail.review ?? null,
                onObjected: (next) => setDetail((current) => current ? { ...current, ...next } : next),
                onReviewed: (review) => setDetail((current) => current ? { ...current, review } : current) }} />;
    }
    return <motion.div className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="Verkostung"
        style={{ background: `linear-gradient(to bottom, ${tint(tone, 36)}, var(--r-bg) 58%)` }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <div className="mx-auto box-content flex h-12 max-w-xl items-center justify-between px-5 pt-[env(safe-area-inset-top)]">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">Verkostung</p>
            <button type="button" onClick={onDone} className="-mr-3 flex h-11 items-center rounded-full px-3 text-sm font-semibold text-r-muted transition active:scale-95">{failed ? "Schließen" : "Später ansehen"}</button>
        </div>
        <div className="mx-auto w-full max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
            <JuryRow name={jury} exam={exam} decided={false} failed={failed} />
            {shownPhoto && <Photo src={shownPhoto} scanning={!failed} />}
            {failed
                ? <div className="mt-6 rounded-[1.5rem] border border-r-exam/40 bg-r-exam/10 p-5" role="alert">
                    <p className="font-semibold text-r-ink">Die Jury hat den Löffel fallen lassen.</p>
                    <p className="mt-1 text-sm leading-6 text-r-muted">{detail?.error ?? "Bitte erneut bewerten lassen."} Deine Fotos sind gespeichert.</p>
                    <button type="button" onClick={retry} disabled={retrying} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-r-accent px-6 text-sm font-bold text-r-on-accent transition active:scale-95">
                        {retrying ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}Erneut bewerten
                    </button>
                </div>
                : <div className="mt-6 text-center" aria-live="polite">
                    <div className="flex min-h-[3.75rem] items-center justify-center">
                        <CyclingLine lines={exam ? EXAM_JURY_LINES : JURY_LINES} every={2600} className="font-display text-xl leading-snug text-r-ink" />
                    </div>
                    <p className="mt-1 text-sm leading-6 text-r-muted">{loadError ?? `Das dauert meist 10 bis 30 Sekunden. Du kannst auch später in der ${exam ? "Prüfung" : "Station"} nachsehen.`}</p>
                </div>}
        </div>
    </motion.div>;
}

/**
 * Die Verkostung als Show: Kriterium für Kriterium, dann der Score, dann Sterne (Station) oder der Stempel
 * (Prüfung), Feedback, XP – und vielleicht ein Rang-Aufstieg. Überspringen zeigt alles sofort.
 */
type Extras = {
    attemptId: string; objectable: boolean; objection: Objection | null; review: VisitResult | null;
    onObjected: (detail: AttemptDetail) => void; onReviewed: (review: VisitResult) => void;
};

export function Tasting({ result, tone, xpBefore, cleared = [], chef = "m", photo, warm = false, replay = false, extras, onDone }: {
    result: TastingResult; tone: string; xpBefore: number; cleared?: number[]; chef?: Chef;
    photo?: string | null; warm?: boolean; replay?: boolean; extras?: Extras; onDone: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const finalScore = result.score ?? weightedScore(result.criteria);
    // Phase 7: Ein Überraschungsgast legt bis zu 10 Punkte auf das Jury-Urteil. Bis er da war, zeigt die Show nur die Jury.
    const juryScore = result.jury_score ?? finalScore;
    const juryStars = starsFor(juryScore);
    const visitPoints = result.visit && result.visit.key !== "inspektor" ? result.visit.points ?? 0 : 0;
    const examResult = result.exam ?? null;
    const exam = examResult !== null;
    const passed = examResult?.passed ?? true;
    const gold = Boolean(examResult?.gold);
    // Besuch (Phase 5): Der Inspektor bewertet selbst und tritt gleich zu Beginn auf; jeder andere Gast platzt nach dem
    // Feedback herein, sagt sein eigenes Urteil und bringt vielleicht Bonus-XP mit.
    const inspection = result.visit?.key === "inspektor" ? result.visit : null;
    const guest = result.visit && !inspection ? result.visit : null;
    const gained = result.xp + (guest?.bonus_xp ?? 0);
    // Eine bestandene große Prüfung oder Inspektion gibt ihren Rang frei: vorher ohne, nachher mit – unabhängig davon, ob das Profil schon nachgeladen ist.
    const freed = examResult?.cleared_rank ?? inspection?.star_rank ?? null;
    const clearedBefore = freed === null ? cleared : cleared.filter((rank) => rank !== freed);
    const before = xpProgress(xpBefore, clearedBefore);
    const after = xpProgress(xpBefore + gained, freed === null ? cleared : [...clearedBefore, freed]);
    const rankUp = !replay && after.index > before.index;
    // Die neue Figur schon laden, damit sie beim Aufstieg ohne Verzögerung erscheint.
    useEffect(() => { if (rankUp) new window.Image().src = avatarSrc(after.index, chef, true); }, [rankUp, after.index, chef]);
    const best = result.best_before ?? null;
    const n = result.criteria.length;
    const visitSteps = guest ? 1 : 0;
    // Der Rivale (Phase 8) platzt nach dem Feedback herein; nie zusammen mit einem Besuch.
    const rivalDuel = result.rival ?? null;
    const rivalSteps = rivalDuel ? 1 : 0;
    // Safran (Phase 7): eine eigene Karte nach den XP, die Fäden fliegen in die Leiste oben.
    const saffron = result.saffron && result.saffron.total > 0 ? result.saffron : null;
    const saffronSteps = saffron ? 1 : 0;
    const extraSteps = visitSteps + rivalSteps;
    const idx = { score: n + 1, verdict: n + 2, feedback: n + 3, visit: n + 4, rival: n + 4 + visitSteps, xp: n + 4 + extraSteps, saffron: n + 5 + extraSteps, rank: n + 5 + extraSteps + saffronSteps };

    // Wartezeit nach jeder Phase, bis die nächste erscheint. Kommt das Ergebnis nach dem Warten (warm), hat die Jury schon „probiert“.
    const waits = useMemo(() => [warm ? 500 : 1600, ...result.criteria.map(() => 720), 1500, exam ? 1700 : 650 + 3 * 430, 1100, ...(guest ? [2400] : []), ...(rivalDuel ? [2400] : []), 1700, ...(saffron ? [1900] : [])],
        [result.criteria, exam, warm, guest, rivalDuel, saffron]);
    const total = rankUp ? idx.rank + 1 : idx.xp + 1 + saffronSteps;
    // Die Safran-Leiste bleibt auf dem Stand vor diesem Urteil, bis die Fäden fliegen (auch wenn das Profil vorher nachlädt).
    const { hold } = useSaffron();
    const releaseHold = useRef<(() => void) | null>(null);
    const saffronFlown = useRef(false);
    const saffronBefore = saffron?.before ?? null;
    useEffect(() => {
        if (replay || saffronBefore === null || saffronFlown.current) return;
        const release = hold(saffronBefore);
        releaseHold.current = release;
        return () => { release(); releaseHold.current = null; };
    }, [replay, saffronBefore, hold]);
    const saffronLanded = () => { saffronFlown.current = true; releaseHold.current?.(); };
    const [step, setStep] = useState(reduceMotion ? total : 0);
    // Der Auftritt im Vollbild: der Inspektor vor der Show, ein Gast vor seiner Karte (ohne Animationen gleich zu Beginn).
    const [entrance, setEntrance] = useState<"inspector" | "guest" | "rival" | null>(replay ? null : inspection ? "inspector" : reduceMotion && guest ? "guest" : reduceMotion && rivalDuel ? "rival" : null);
    const guestShown = useRef(Boolean(replay || reduceMotion));
    const rivalShown = useRef(Boolean(replay || reduceMotion));
    const [rankClosed, setRankClosed] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const shown = (index: number) => step > index;
    // Mit dem Auftritt des Gastes kommen seine Punkte dazu: Der Score zählt hoch, vielleicht ploppt ein Stern auf.
    const boosted = visitPoints > 0 && shown(idx.visit);
    const score = boosted ? finalScore : juryScore;
    const stars = starsFor(score);

    // Mitscrollen: Jedes neue Element wird ins Bild geholt – außer man hat selbst nach oben gescrollt
    // oder übersprungen. Wer wieder ganz nach unten scrollt, wird wieder mitgenommen.
    const scroller = useRef<HTMLDivElement>(null);
    const manual = useRef(false);
    const skipped = useRef(false);
    useEffect(() => {
        const element = scroller.current;
        if (!element || step === 0 || skipped.current || manual.current) return;
        const frame = requestAnimationFrame(() => {
            const blocks = element.querySelectorAll<HTMLElement>("[data-follow]");
            const last = blocks[blocks.length - 1];
            if (!last) return;
            const overflow = last.getBoundingClientRect().bottom + 24 - element.getBoundingClientRect().bottom;
            if (overflow > 2) element.scrollTo({ top: element.scrollTop + overflow, behavior: reduceMotion ? "auto" : "smooth" });
        });
        return () => cancelAnimationFrame(frame);
    }, [step, reduceMotion]);

    function onScroll() {
        const element = scroller.current;
        if (!element) return;
        setScrolled(element.scrollTop > 8);
        if (element.scrollTop + element.clientHeight >= element.scrollHeight - 48) manual.current = false;
    }

    useEffect(() => {
        if (step >= total || entrance) return;
        const timer = window.setTimeout(() => {
            if (guest && step === idx.visit && !guestShown.current) { guestShown.current = true; setEntrance("guest"); return; }
            if (rivalDuel && step === idx.rival && !rivalShown.current) { rivalShown.current = true; setEntrance("rival"); return; }
            if (step >= 1 && step <= n) tick();
            else if (step === idx.score) tick();
            else if (step === idx.xp && gained > 0) success();
            else if (step === idx.rank) celebrate();
            setStep(step + 1);
        }, step === 0 ? 250 : waits[step - 1]);
        return () => window.clearTimeout(timer);
    }, [step, total, waits, n, idx.score, idx.visit, idx.rival, idx.xp, idx.rank, gained, entrance, guest, rivalDuel]);

    function entranceDone() {
        if (entrance === "guest" && step === idx.visit) setStep(idx.visit + 1);
        if (entrance === "rival" && step === idx.rival) setStep(idx.rival + 1);
        setEntrance(null);
    }

    // Sterne einzeln mit Haptik, der Stempel mit einem schweren Schlag.
    const verdictShown = shown(idx.verdict);
    useEffect(() => {
        if (!verdictShown || reduceMotion) return;
        if (exam) {
            const timer = window.setTimeout(thud, 380);
            return () => window.clearTimeout(timer);
        }
        const timers = Array.from({ length: juryStars }, (_, index) => window.setTimeout(index === 2 ? celebrate : pop, 250 + index * 430));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [verdictShown, exam, juryStars, reduceMotion]);

    const background = `linear-gradient(to bottom, ${tint(exam ? "var(--r-exam)" : tone, 36)}, var(--r-bg) 58%)`;
    const animateIn = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease } };

    return <motion.div ref={scroller} className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain" style={{ background }} role="dialog" aria-modal="true" aria-label="Verkostung"
        initial={warm ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onScroll={onScroll} onWheel={() => { manual.current = true; }} onTouchMove={() => { manual.current = true; }}>
        <div className={`sticky top-0 z-10 border-b transition-colors duration-300 ${scrolled ? "border-r-line bg-r-bg/80 backdrop-blur-md" : "border-transparent"}`}>
            <div className="mx-auto box-content flex h-12 max-w-xl items-center justify-between px-5 pt-[env(safe-area-inset-top)]">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">{exam ? "Prüfung · Ergebnis" : "Verkostung"}</p>
                {(saffron || extras) && !replay && <SaffronBar className="ml-auto mr-1" />}
                {step < total && <button type="button" onClick={() => { skipped.current = true; setStep(total); }} className="-mr-3 flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-r-muted transition active:scale-95">
                    <SkipForward size={15} aria-hidden="true" />Überspringen
                </button>}
            </div>
        </div>
        <motion.div className="mx-auto w-full max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]"
            animate={exam && verdictShown && !reduceMotion ? { x: [0, -12, 10, -7, 4, 0] } : { x: 0 }} transition={{ duration: 0.45, delay: 0.38 }}>
            <JuryRow name={result.jury} exam={exam} decided={shown(n)}
                mood={!shown(n) ? "tasting" : !verdictShown ? "idle" : exam ? (passed ? "happy" : "sad") : juryStars === 3 ? "happy" : juryStars === 0 ? "sad" : "okay"} />
            {photo && <Photo src={photo} />}

            <ul className="mt-6 space-y-2.5">
                {result.criteria.map((criterion, index) => shown(index + 1) && <motion.li key={criterion.name} data-follow {...animateIn} className="rounded-[1.25rem] border border-r-line bg-r-surface p-4">
                    <div className="flex items-center justify-between gap-3">
                        <span className="flex items-center gap-2 text-sm font-semibold text-r-ink">{criterion.name}{criterion.weight !== 1 && <span className="rounded-full bg-r-line px-1.5 py-0.5 text-[10px] font-bold text-r-muted">×{String(criterion.weight).replace(".", ",")}</span>}</span>
                        <span className={`text-lg font-bold tabular-nums ${exam && criterion.score < 4 ? "text-r-exam" : "text-r-ink"}`}>{criterion.score}<span className="text-xs text-r-muted">/10</span></span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-r-line">
                        <motion.div className={`h-full rounded-full ${exam && criterion.score < 4 ? "bg-r-exam" : "bg-r-accent"}`} initial={{ width: 0 }} animate={{ width: `${criterion.score * 10}%` }} transition={{ duration: 0.7, delay: 0.15, ease }} />
                    </div>
                    <p className="mt-2 text-sm leading-6 text-r-muted">{criterion.comment}</p>
                </motion.li>)}
            </ul>

            {shown(idx.score) && <motion.div data-follow {...animateIn} className="relative mt-5 overflow-hidden rounded-[1.75rem] border border-r-line bg-r-raised p-6 text-center shadow-xl">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">Gesamt</p>
                <p className="mt-1 font-display text-7xl leading-none font-semibold text-r-ink"><CountUp to={score} from={boosted ? juryScore : 0} duration={boosted ? 0.9 : 1.2} /><span className="text-2xl text-r-muted">/100</span></p>
                <div className={`mt-5 flex items-center justify-center gap-3 ${!exam ? "h-16" : passed && !gold ? "h-14" : "h-20"}`}>
                    {!exam && verdictShown && [0, 1, 2].map((index) => <motion.span key={`${index}-${index < stars}`}
                        initial={reduceMotion ? false : { scale: 0, rotate: -60, opacity: 0 }} animate={{ scale: index < stars ? 1 : 0.8, rotate: 0, opacity: 1 }}
                        transition={{ delay: boosted && index >= juryStars ? 0.35 : 0.25 + index * 0.43, type: "spring", stiffness: 420, damping: 13 }} className="relative">
                        <Star size={index === 1 ? 54 : 44} strokeWidth={1.5} className={index < stars ? "fill-r-gold text-r-gold drop-shadow-[0_4px_10px_var(--r-gold)]" : "fill-r-line text-r-muted/30"} />
                        {index < stars && index === stars - 1 && !reduceMotion && <Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={stars === 3 ? 26 : 12} distance={stars === 3 ? 170 : 90} />}
                    </motion.span>)}
                </div>
                {!exam && verdictShown && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + stars * 0.43 }} className="text-sm font-semibold text-r-ink">
                    {stars === 3 ? "Drei Sterne. Perfekt." : stars === 2 ? "Zwei Sterne – stark." : stars === 1 ? "Ein Stern – geschafft." : "Noch kein Stern – aber weiter geht's trotzdem."}
                </motion.p>}
                {!exam && verdictShown && best !== null && <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 + stars * 0.43 }}
                    className={`mx-auto mt-3 flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${score > best ? "bg-r-gold/20 text-r-gold" : "bg-r-line text-r-muted"}`}>
                    {score > best ? <><Trophy size={13} aria-hidden="true" />Neuer Bestwert – vorher {best}</> : `Dein Bestwert bleibt ${best}`}
                </motion.p>}
                {exam && verdictShown && <motion.div className="pointer-events-none absolute inset-x-0 bottom-5 grid place-items-center"
                    initial={reduceMotion ? false : { scale: 2.8, opacity: 0, rotate: -22 }} animate={{ scale: 1, opacity: 1, rotate: -9 }}
                    transition={{ delay: 0.15, type: "spring", stiffness: 520, damping: 22 }}>
                    <span className={`flex flex-col items-center rounded-xl border-[5px] border-double px-4 py-1 font-display font-bold uppercase ${gold ? "border-r-gold text-r-gold" : passed ? "border-emerald-500 text-emerald-500" : "border-r-exam text-r-exam"}`}>
                        {!passed && <span className="pl-[0.42em] text-[0.95rem] leading-tight tracking-[0.42em]">Nicht</span>}
                        <span className="text-[1.7rem] leading-tight tracking-[0.08em]">Bestanden</span>
                        {gold && <span className="pl-[0.3em] text-[0.8rem] leading-tight tracking-[0.3em]">Mit Auszeichnung</span>}
                    </span>
                </motion.div>}
            </motion.div>}

            {shown(idx.feedback) && <motion.div data-follow {...animateIn} className="mt-5 space-y-2.5">
                {examResult && <ExamOutcome result={examResult} />}
                {inspection && <InspectionCard visit={inspection} />}
                <div className="rounded-[1.5rem] border border-r-line bg-r-surface p-4">
                    <p className="flex items-center gap-2 text-xs font-bold text-r-accent"><ThumbsUp size={14} aria-hidden="true" />Das war stark</p>
                    <p className="mt-1.5 text-sm leading-6 text-r-ink">{result.strong}</p>
                </div>
                <div className="rounded-[1.5rem] border border-r-line bg-r-surface p-4">
                    <p className="flex items-center gap-2 text-xs font-bold text-r-gold"><Sparkles size={14} aria-hidden="true" />Nächstes Mal</p>
                    <p className="mt-1.5 text-sm leading-6 text-r-ink">{result.next}</p>
                </div>
            </motion.div>}

            {guest && shown(idx.visit) && <motion.div data-follow {...animateIn} className="mt-5">
                <VisitCard visit={guest} />
                {visitPoints > 0 && <VisitBonus name={visitor(guest.key).name} points={visitPoints} from={juryScore} to={finalScore} replay={replay} />}
            </motion.div>}

            {rivalDuel && shown(idx.rival) && <motion.div data-follow {...animateIn} className="mt-5">
                <RivalCard duel={rivalDuel} score={finalScore} photo={photo} />
            </motion.div>}

            {shown(idx.xp) && <motion.div data-follow {...animateIn} className="mt-5 rounded-[1.75rem] border border-r-line bg-r-raised p-5">
                <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-r-ink">{rankLabel((rankUp && !rankClosed ? before : after).rank)}</span>
                    <motion.span initial={reduceMotion ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}
                        className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${gained > 0 ? "bg-r-accent text-r-on-accent" : "bg-r-line text-r-muted"}`}>+{gained} XP</motion.span>
                </div>
                <XpBar ratio={rankUp && !rankClosed ? 1 : after.ratio} className="mt-3 h-2.5" />
                <p className="mt-2 text-xs leading-5 text-r-muted">{!after.next ? "Höchster Rang erreicht."
                    : after.blocked ? after.next.exam === "Inspektor"
                        ? <>Die XP für {rankLabel(after.next)} hast du. Es fehlt nur noch der Stern vom <span className="font-semibold text-r-ink">Inspektor</span> – er kommt unangekündigt zu einer deiner nächsten fünf Stationen.</>
                        : <>Die XP für {rankLabel(after.next)} hast du. Es fehlt nur noch die <span className="font-semibold text-r-ink">{after.next.exam}</span> – deine nächste Regionsprüfung wird dazu.</>
                        : <>Noch <span className="font-semibold text-r-ink tabular-nums">{(after.next.xp - (xpBefore + gained)).toLocaleString("de-DE")} XP</span> bis {rankLabel(after.next)}</>}</p>
                {guest && guest.bonus_xp > 0 && <p className="mt-1 text-xs leading-5 text-r-muted">Davon +{guest.bonus_xp} Bonus-XP für den Besuch.</p>}
                {examResult && passed && examResult.factor > 1 && result.xp > 0 && <p className="mt-1 text-xs leading-5 text-r-muted">Bestandene Prüfung: XP ×{examResult.factor}.</p>}
                {examResult && !passed && <p className="mt-1 text-xs leading-5 text-r-muted">Nicht bestanden: die normalen XP, ohne Prüfungsbonus.</p>}
                {(result.xp === 0 && best !== null) && <p className="mt-1 text-xs leading-5 text-r-muted">Beim Nachkochen zählt nur die Verbesserung gegenüber deinem Bestwert.</p>}
                {(result.step_photos ?? 0) > 0 && result.xp > 0 && <p className="mt-1 text-xs leading-5 text-r-muted">Inklusive +{(result.step_photos ?? 0) * 10} % für {result.step_photos === 1 ? "dein Zwischenfoto" : "deine Zwischenfotos"}.</p>}
                {result.skills.length > 0 && <ul className="mt-4 flex flex-wrap gap-2">
                    {result.skills.map((skill, index) => <motion.li key={skill.skill} initial={reduceMotion ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + index * 0.15 }}
                        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${skill.to > skill.from ? "bg-r-accent/15 text-r-ink" : "bg-r-line text-r-muted"}`}>
                        {skill.to > skill.from && <ArrowUp size={12} className="text-r-accent" aria-hidden="true" />}{skill.from === 0 ? "Neu: " : ""}{skill.skill} · Stufe {skill.to}
                        {skill.rating !== undefined && <span className="text-r-muted">· {skill.rating}/10</span>}
                    </motion.li>)}
                </ul>}
            </motion.div>}

            {shown(idx.xp) && !replay && <Rewards gear={result.gear ?? []} perfectRegion={result.perfect_region ?? null} />}

            {saffron && shown(idx.saffron) && <SaffronCard saffron={saffron} replay={replay} onFlown={saffronLanded} />}

            {step >= total && extras && <TastingExtras attemptId={extras.attemptId} objectable={extras.objectable} objection={extras.objection} review={extras.review}
                jury={result.jury} chef={chef} rank={after.index} onObjected={extras.onObjected} onReviewed={extras.onReviewed} />}

            {step >= total && <motion.button data-follow {...animateIn} type="button" whileTap={{ scale: 0.97 }} onClick={onDone}
                className={`mt-6 min-h-14 w-full rounded-full text-[15px] font-bold shadow-lg ${exam && !passed ? "bg-r-exam text-white" : "bg-r-accent text-r-on-accent"}`}>
                {examResult?.nachhilfe && !replay ? "Zur Nachhilfe-Station" : replay ? "Schließen" : "Zurück zur Karte"}
            </motion.button>}
        </motion.div>

        <AnimatePresence>
            {rankUp && shown(idx.rank) && !rankClosed && <RankUp key="rank" after={after.rank} beforeIndex={before.index} afterIndex={after.index} chef={chef}
                next={after.next ? `${rankLabel(after.next)}${after.next.exam ? ` – mit ${after.next.exam === "Inspektor" ? "Stern vom Inspektor" : after.next.exam}` : ""}` : null} onClose={() => setRankClosed(true)} />}
            {entrance === "inspector" && inspection && <VisitEntrance key="inspector" visitKey="inspektor" shout={inspection.shout}
                line={`Heute probiere ich. Ab ${inspection.pass_score ?? 85} Punkten gibt es einen Stern – geschenkt wird hier nichts.`} onDone={entranceDone} />}
            {entrance === "guest" && guest && <VisitEntrance key="guest" visitKey={guest.key} shout={guest.shout} line={guest.line} onDone={entranceDone} />}
            {entrance === "rival" && rivalDuel && <RivalBattle key="rival" duel={rivalDuel} score={finalScore} photo={photo} onDone={entranceDone} />}
        </AnimatePresence>
    </motion.div>;
}

/** Was dieses Urteil an Safran bringt, Posten für Posten. Neu verdient: Die Fäden fliegen aus der Summe in die Leiste. */
function SaffronCard({ saffron, replay, onFlown }: { saffron: NonNullable<TastingResult["saffron"]>; replay: boolean; onFlown: () => void }) {
    const { fly } = useSaffron();
    const reduceMotion = useReducedMotion();
    const ref = useRef<HTMLSpanElement>(null);
    const flown = useRef(false);
    const flownRef = useRef(onFlown);
    useEffect(() => { flownRef.current = onFlown; }, [onFlown]);
    useEffect(() => {
        if (replay || flown.current) return;
        const timer = window.setTimeout(() => {
            flown.current = true;
            if (ref.current) fly(ref.current, saffron.total, saffron.before + saffron.total);
            flownRef.current();
        }, reduceMotion ? 0 : 650);
        return () => window.clearTimeout(timer);
    }, [replay, fly, saffron.before, saffron.total, reduceMotion]);
    return <motion.div data-follow data-saffron-card initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease }}
        className="relative mt-5 overflow-hidden rounded-[1.75rem] border border-[#ff6a24]/35 bg-r-raised bg-[radial-gradient(circle_at_85%_0%,rgba(255,106,36,0.22),transparent_60%)] p-5">
        <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-r-ink"><SaffronIcon size={20} />Safran</p>
            <span ref={ref} className="flex items-center gap-1 rounded-full bg-[linear-gradient(135deg,#d8341c,#ff7a2f)] px-3 py-1 text-sm font-black text-white tabular-nums shadow-[0_8px_20px_-8px_#ff6a24]">+{saffron.total}</span>
        </div>
        <ul className="mt-3 space-y-1.5">
            {saffron.items.map((item, index) => <motion.li key={item.key + item.label} initial={reduceMotion ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + index * 0.12 }}
                className="flex items-center justify-between gap-3 text-sm text-r-muted">
                <span>{item.label}</span><span className="font-semibold text-r-ink tabular-nums">+{item.amount}</span>
            </motion.li>)}
        </ul>
    </motion.div>;
}

/** Was ein Überraschungsgast auf das Urteil legt: seine Punkte, der Score vorher und nachher, ein Stern mehr? */
function VisitBonus({ name, points, from, to, replay }: { name: string; points: number; from: number; to: number; replay: boolean }) {
    const reduceMotion = useReducedMotion();
    const before = starsFor(from);
    const after = starsFor(to);
    const more = after > before;
    useEffect(() => { if (!replay && !reduceMotion) { if (more) celebrate(); else pop(); } }, [replay, reduceMotion, more]);
    return <motion.div initial={reduceMotion || replay ? false : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.25, type: "spring", stiffness: 380, damping: 20 }}
        className={`relative mt-2.5 overflow-hidden rounded-[1.5rem] border p-4 ${more ? "border-r-gold/60 bg-r-surface bg-[radial-gradient(circle_at_80%_0%,color-mix(in_oklab,var(--r-gold)_22%,transparent),transparent_65%)]" : "border-r-line bg-r-surface"}`}>
        <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-r-ink">{name} legt drauf</p>
            <span className="rounded-full bg-r-accent px-3 py-1 text-sm font-black text-r-on-accent tabular-nums">+{points} Punkte</span>
        </div>
        <div className="mt-2 flex items-center gap-3 text-r-ink">
            <span className="font-display text-2xl font-semibold tabular-nums">{from}</span>
            <span className="text-r-muted">→</span>
            <span className="font-display text-2xl font-semibold text-r-gold tabular-nums">{to}</span>
            <span className="relative ml-auto"><Stars count={after} size={18} />{more && !reduceMotion && !replay && <span className="absolute top-1/2 right-2"><Burst colors={["var(--r-gold)", "#ffffff"]} count={16} distance={80} delay={0.3} /></span>}</span>
        </div>
        <p className="mt-1 text-xs text-r-muted">{more ? (after === 3 ? "Damit sind es drei Sterne!" : "Damit gibt es einen Stern mehr!") : "Gezählt wird der Score mit den Punkten des Gastes."}</p>
    </motion.div>;
}

const CERTIFICATES: Record<number, { title: string; text: string }> = {
    4: { title: "Gesellenbrief", text: "Du bist jetzt Jungkoch. Ab sofort bewertet dich dein Küchenchef – und der ist strenger als dein Ausbilder." },
    9: { title: "Meisterbrief", text: "Du bist Küchenmeister. Als Nächstes warten die Sterne." },
};

/** Was die Prüfung bedeutet: Siegel und Tor, Gesellen- oder Meisterbrief – oder warum es nicht gereicht hat und was jetzt kommt. */
function ExamOutcome({ result }: { result: ExamResult }) {
    const reduceMotion = useReducedMotion();
    const certificate = result.cleared_rank !== null ? CERTIFICATES[result.cleared_rank] : undefined;
    const pop = { initial: reduceMotion ? false : { scale: 0, rotate: -90 }, animate: { scale: 1, rotate: 0 }, transition: { type: "spring" as const, stiffness: 300, damping: 14 } };
    if (!result.passed) return <div className="rounded-[1.5rem] border border-r-exam/40 bg-r-exam/10 p-4">
        <p className="flex items-center gap-2 font-semibold text-r-ink"><RotateCcw size={16} className="text-r-exam" aria-hidden="true" />{result.already_passed ? "Diesmal nicht bestanden" : "Nicht bestanden"}</p>
        {result.weakest && <p className="mt-1 text-sm leading-6 text-r-ink"><span className="font-semibold">Am schwächsten: {result.weakest.name}.</span> {result.weakest.comment}</p>}
        <p className="mt-1 text-sm leading-6 text-r-muted">
            {result.already_passed ? "Dein Siegel bleibt – du hast die Prüfung ja schon bestanden."
                : `Bestanden ist ab 60 Punkten, und kein Kriterium darf unter 4 liegen. ${result.nachhilfe ? `Als Nächstes kommt eine Nachhilfe-Station${result.weakest ? ` zu „${result.weakest.name}“` : ""}, danach die Nachprüfung mit einem neuen Gericht.` : ""}`}
        </p>
    </div>;
    return <>
        {result.milestone && <div className="relative overflow-hidden rounded-[1.5rem] border-4 border-double border-r-gold/70 bg-[radial-gradient(circle_at_50%_0%,color-mix(in_oklab,var(--r-gold)_22%,transparent),transparent_70%)] p-5 text-center">
            <motion.span {...pop} className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-r-gold text-[#3a2a00] shadow-[0_10px_26px_-8px_var(--r-gold)]"><GraduationCap size={32} aria-hidden="true" /></motion.span>
            <p className="mt-3 text-[11px] font-semibold tracking-[0.24em] text-r-gold uppercase">Abschluss</p>
            <p className="font-display text-2xl leading-tight font-semibold text-r-ink">{result.milestone.title}</p>
            <p className="mt-1 text-sm leading-6 text-r-muted">{result.milestone.kind === "lehrplan"
                ? "Du hast den ganzen Lehrplan dieser Welt geschafft. Ab hier gabelt sich dein Weg: Der Hauptweg geht frei weiter, und wie nach dem Studium kannst du Zweige öffnen – jeder ein eigenes Spezialgebiet. Du wechselst jederzeit."
                : "Spezialisierung gemeistert. Dieser Zweig geht jetzt immer tiefer ins Spezialgebiet – oder du öffnest einen neuen."}</p>
        </div>}
        {certificate && <div className="relative overflow-hidden rounded-[1.5rem] border-4 border-double border-r-gold/70 bg-[radial-gradient(circle_at_50%_0%,color-mix(in_oklab,var(--r-gold)_22%,transparent),transparent_70%)] p-5 text-center">
            <motion.span {...pop} className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-r-gold text-[#3a2a00] shadow-[0_10px_26px_-8px_var(--r-gold)]"><Award size={32} aria-hidden="true" /></motion.span>
            <p className="mt-3 text-[11px] font-semibold tracking-[0.24em] text-r-gold uppercase">Urkunde</p>
            <p className="font-display text-3xl font-semibold text-r-ink">{certificate.title}</p>
            <p className="mt-1 text-sm leading-6 text-r-muted">{certificate.text}</p>
        </div>}
        <div className={`flex items-center gap-4 rounded-[1.5rem] border p-4 ${result.gold ? "border-r-gold/60 bg-r-gold/15" : "border-r-gold/40 bg-r-gold/10"}`}>
            <motion.span {...pop}><Seal emoji={result.emoji} gold={result.gold} size={64} /></motion.span>
            <div>
                <p className="font-semibold text-r-ink">{result.gold ? `Gold-Siegel „${result.region}“` : result.already_passed ? `Dein Siegel „${result.region}“ bleibt` : `Siegel „${result.region}“ erhalten`}</p>
                <p className="text-sm leading-6 text-r-muted">{result.already_passed
                    ? result.gold ? "Mit Auszeichnung – besser geht es nicht." : `Für das Gold-Siegel brauchst du ${GOLD_SEAL} Punkte.`
                    : `Das Tor öffnet sich – Region ${result.next_region} kommt aus dem Nebel.${result.gold ? " Und das gleich mit Auszeichnung." : ""}`}</p>
            </div>
        </div>
    </>;
}

/** Rang-Aufstieg im Vollbild: Strahlen drehen sich, der alte Koch lädt sich auf, ein Blitz – und der neue steht da. */
function RankUp({ after, beforeIndex, afterIndex, chef, next, onClose }: {
    after: Rank; beforeIndex: number; afterIndex: number; chef: Chef; next: string | null; onClose: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const [swapped, setSwapped] = useState(Boolean(reduceMotion));
    useEffect(() => {
        if (swapped) return;
        const timer = window.setTimeout(() => { thud(); setSwapped(true); }, 1300);
        return () => window.clearTimeout(timer);
    }, [swapped]);
    return <motion.div className="fixed inset-0 z-[80] overflow-hidden" role="dialog" aria-modal="true" aria-label={`Rang-Aufstieg: ${after.title}`}
        style={{ background: "radial-gradient(circle at 50% 42%, color-mix(in oklab, var(--r-accent) 42%, #120c08) 0%, #0d0806 72%)" }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.3 } }}>
        <motion.div aria-hidden="true" className="absolute top-[42%] left-1/2 h-[200vmax] w-[200vmax] -translate-x-1/2 -translate-y-1/2"
            style={{ background: "repeating-conic-gradient(from 0deg, color-mix(in oklab, var(--r-gold) 20%, transparent) 0deg 8deg, transparent 8deg 20deg)" }}
            animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: 46, repeat: Infinity, ease: "linear" }} />
        <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,transparent_20%,#0d0806_78%)]" />

        <div className="relative mx-auto flex h-full max-w-xl flex-col items-center px-6 pt-[calc(1.25rem+env(safe-area-inset-top))] pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <div className="h-[clamp(6rem,24vw,8.5rem)] w-[min(78vw,330px)]">
                <AnimatePresence>
                    {swapped && <motion.div key="shout" initial={reduceMotion ? false : { scale: 3, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ type: "spring", stiffness: 480, damping: 16 }}>
                        <ShoutBurst text="AUFSTIEG!" color="var(--r-gold)" />
                    </motion.div>}
                </AnimatePresence>
            </div>
            <div className="relative grid w-[min(88vw,50vh,420px)] flex-1 place-items-center">
                <span aria-hidden="true" className="absolute aspect-square w-[70%] rounded-full bg-r-gold/25 blur-3xl" />
                <AnimatePresence mode="popLayout">
                    <motion.img key={swapped ? "new" : "old"} src={avatarSrc(swapped ? afterIndex : beforeIndex, chef, true)} alt="" draggable={false}
                        className="relative aspect-square w-full object-contain drop-shadow-[0_20px_30px_rgba(0,0,0,0.6)]"
                        initial={swapped && !reduceMotion ? { scale: 0.55, opacity: 0, y: 30 } : false}
                        animate={swapped ? { scale: 1, opacity: 1, y: 0 } : reduceMotion ? undefined : { scale: [1, 1.03, 1.06], filter: ["brightness(1)", "brightness(1.4)", "brightness(2.6)"] }}
                        exit={{ scale: 1.25, opacity: 0, filter: "brightness(3) blur(8px)" }}
                        transition={swapped ? { type: "spring", stiffness: 300, damping: 15 } : { duration: 1.3, ease: "easeIn" }} />
                </AnimatePresence>
                {swapped && !reduceMotion && <Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={34} distance={220} />}
            </div>
            <motion.div className="text-center" initial={{ opacity: 0, y: 12 }} animate={{ opacity: swapped ? 1 : 0, y: swapped ? 0 : 12 }} transition={{ delay: reduceMotion ? 0 : 0.25 }}>
                <p className="text-[11px] font-semibold tracking-[0.28em] text-r-gold uppercase">Neuer Rang</p>
                <p className="font-display text-[2.4rem] leading-tight font-semibold text-white">{after.title}</p>
                {after.sub && <p className="text-lg font-semibold text-r-accent">{after.sub}</p>}
                {next && <p className="mt-1 text-sm leading-6 text-white/60">Nächster Rang: {next}</p>}
            </motion.div>
            <motion.button type="button" onClick={() => { tick(); onClose(); }} initial={{ opacity: 0 }} animate={{ opacity: swapped ? 1 : 0 }} transition={{ delay: reduceMotion ? 0 : 0.6 }}
                className="mt-6 min-h-14 w-full rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-95">Weiter</motion.button>
        </div>
        {swapped && !reduceMotion && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} />}
    </motion.div>;
}
