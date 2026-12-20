"use client";

import { ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Award, GraduationCap, LoaderCircle, RotateCcw, SkipForward, Sparkles, Star, ThumbsUp, Trophy } from "lucide-react";

import { celebrate, pop, success, thud, tick, warn } from "@/lib/haptics";
import { AttemptDetail, Chef, ExamResult, GOLD_SEAL, Objection, Rank, TastingResult, VisitResult, avatarSrc, juryFigure, nextStarHint, rankLabel, starsFor, visitor, weightedScore, xpProgress, STAR_RANK_TEXT } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Burst, CountUp, CyclingLine, Seal, Stars, ease, tint } from "@/components/reise-ui";
import { Rewards } from "@/components/reise-collection";
import { InspectionCard, ShoutBurst, VisitCard, VisitEntrance } from "@/components/reise-visit";
import { RivalBattle, RivalCard } from "@/components/reise-rival";
import { ProbeCard, ScoutCard } from "@/components/reise-street";
import { SchoolCard } from "@/components/reise-school";
import { EmpireCard } from "@/components/reise-city";
import { TastingExtras } from "@/components/reise-objection";
import { SaffronBar, SaffronIcon, useSaffron } from "@/components/reise-saffron";
import { MuskatCameo, oncePerDay, useMuskat } from "@/components/reise-muskat";
import { CHEERS, MuskatPose, pick } from "@/lib/muskat";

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
function JuryRow({ name, master = null, exam, decided, failed = false, mood }: { name: string; master?: string | null; exam: boolean; decided: boolean; failed?: boolean; mood?: Mood }) {
    const reduceMotion = useReducedMotion();
    const motionFor = MOODS[mood ?? (decided || failed ? "idle" : "tasting")];
    return <div className="mt-3 flex items-end gap-3">
        <span className="relative block h-24 w-24 shrink-0">
            <span aria-hidden="true" className={`absolute inset-x-1.5 bottom-0 h-[4.6rem] rounded-full shadow-lg ${exam ? "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-exam)_70%,white),var(--r-exam))]" : "bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-accent)_70%,white),var(--r-accent))]"}`} />
            <motion.img key={mood ?? "base"} src={juryFigure(name, exam, master)} alt="" draggable={false} className="absolute inset-x-0 bottom-0 h-24 w-24 object-contain object-bottom drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]"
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
export function TastingLoader({ attemptId, photo, tone, jury, master = null, exam = false, cleared, chef, replay = false, objectable = false, onJudged, onDone }: {
    attemptId: string; photo?: string | null; tone: string;
    /** Wer bewertet, solange das Ergebnis noch nicht da ist (danach steht es im Ergebnis). exam: Prüfung. master: der Meister, der ein Meisterstück bewertet. */
    jury: string; master?: string | null; exam?: boolean;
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
            <p className="text-sm font-semibold text-r-muted">Verkostung</p>
            <button type="button" onClick={onDone} className="-mr-3 flex h-11 items-center rounded-full px-3 text-sm font-semibold text-r-muted transition active:scale-95">{failed ? "Schließen" : "Später ansehen"}</button>
        </div>
        <div className="mx-auto w-full max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
            <JuryRow name={jury} master={master} exam={exam} decided={false} failed={failed} />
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
    const hint = nextStarHint(score, result.criteria);

    // Muskat feiert mit oder tröstet, wenn die Show durch ist – erst, wenn sie die Jury schon erklärt hat, und nie neben
    // einem Rang-Aufstieg (dort jubelt sie selbst). Trost und Drei-Sterne-Jubel höchstens einmal am Tag.
    const muskat = useMuskat();
    const [cheer, setCheer] = useState<{ pose: MuskatPose; text: string } | null>(null);
    const finished = step >= total;
    const juryKnown = muskat.seen.has("jury");
    const tutorialRunning = muskat.active;
    const letter = Boolean(result.school?.letter);
    useEffect(() => {
        if (!finished || replay || !juryKnown || tutorialRunning || rankUp) return;
        const timer = window.setTimeout(() => {
            if (exam && passed) setCheer({ pose: "jubelt", text: pick(CHEERS.pruefung) });
            else if (exam) { if (oncePerDay("trost")) setCheer({ pose: "troestet", text: pick(CHEERS.trostPruefung) }); }
            else if (letter) setCheer({ pose: "jubelt", text: pick(CHEERS.meisterbrief) });
            else if (stars === 3) { if (oncePerDay("jubel")) setCheer({ pose: "jubelt", text: pick(CHEERS.sterne) }); }
            else if (stars === 0 && oncePerDay("trost")) setCheer({ pose: "troestet", text: pick(CHEERS.trost) });
        }, 900);
        return () => window.clearTimeout(timer);
    }, [finished, replay, juryKnown, tutorialRunning, rankUp, exam, passed, letter, stars]);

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

    return <motion.div ref={scroller} data-tut-busy={step < total ? "" : undefined} className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain" style={{ background }} role="dialog" aria-modal="true" aria-label="Verkostung"
        initial={warm ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onScroll={onScroll} onWheel={() => { manual.current = true; }} onTouchMove={() => { manual.current = true; }}>
        <div className={`sticky top-0 z-10 border-b transition-colors duration-300 ${scrolled ? "border-r-line bg-r-bg/80 backdrop-blur-md" : "border-transparent"}`}>
            <div className="mx-auto box-content flex h-12 max-w-xl items-center justify-between px-5 pt-[env(safe-area-inset-top)]">
                <p className="text-sm font-semibold text-r-muted">{exam ? "Prüfung · Ergebnis" : "Verkostung"}</p>
                {(saffron || extras) && !replay && <SaffronBar className="ml-auto mr-1" />}
                {step < total && <button type="button" onClick={() => { skipped.current = true; setStep(total); }} className="-mr-3 flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-r-muted transition active:scale-95">
                    <SkipForward size={15} aria-hidden="true" />Überspringen
                </button>}
            </div>
        </div>
        <motion.div className="mx-auto w-full max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]"
            animate={exam && verdictShown && !reduceMotion ? { x: [0, -12, 10, -7, 4, 0] } : { x: 0 }} transition={{ duration: 0.45, delay: 0.38 }}>
            <JuryRow name={result.jury} master={result.school?.masterpiece ? result.school.master : null} exam={exam} decided={shown(n)}
                mood={!shown(n) ? "tasting" : !verdictShown ? "idle" : exam ? (passed ? "happy" : "sad") : juryStars === 3 ? "happy" : juryStars === 0 ? "sad" : "okay"} />
            {photo && <Photo src={photo} />}

            {/* Die Wertung als eine Liste: jede Note füllt ihre Leiste Segment für Segment. */}
            <ol className="mt-7" data-tut="jury-kriterien">
                {result.criteria.map((criterion, index) => shown(index + 1) && <motion.li key={criterion.name} data-follow {...animateIn}
                    className="border-t border-r-line/70 py-4 first:border-t-0 first:pt-1">
                    <div className="flex items-baseline gap-3">
                        <span className="min-w-0 flex-1 text-[15px] font-semibold text-r-ink">{criterion.name}
                            {criterion.weight !== 1 && <span className="ml-2 text-xs font-medium text-r-muted">zählt {criterion.weight === 2 ? "doppelt" : `${String(criterion.weight).replace(".", ",")}-fach`}</span>}
                        </span>
                        <span className={`font-display text-[1.7rem] leading-none font-semibold tabular-nums ${exam && criterion.score < 4 ? "text-r-exam" : "text-r-ink"}`}>{criterion.score}<span className="ml-0.5 text-sm font-normal text-r-muted">/10</span></span>
                    </div>
                    <Segments value={criterion.score} danger={exam && criterion.score < 4} />
                    <p className="mt-2 text-sm leading-6 text-r-muted">{criterion.comment}</p>
                </motion.li>)}
            </ol>

            {shown(idx.score) && <motion.div data-follow data-tut="jury-gesamt" {...animateIn} className="relative mt-6 border-t border-r-line/70 px-2 pt-8 pb-4 text-center">
                {/* Lichtschein hinter der Zahl: blüht beim Aufdecken auf und bleibt als warmes Glühen. */}
                <motion.span aria-hidden="true" className="pointer-events-none absolute top-6 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full blur-3xl"
                    style={{ background: `radial-gradient(circle, ${exam ? (passed ? "var(--r-gold)" : "var(--r-exam)") : "var(--r-accent)"} 0%, transparent 70%)` }}
                    initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: verdictShown ? 0.32 : 0.18, scale: 1 }} transition={{ duration: 0.9, ease }} />
                <p className="relative text-sm font-medium text-r-muted">Gesamt</p>
                <p className="relative mt-1 font-display text-[5.75rem] leading-[0.95] font-semibold text-r-ink"><CountUp to={score} from={boosted ? juryScore : 0} duration={boosted ? 0.9 : 1.2} /><span className="ml-1 text-2xl font-normal text-r-muted">/100</span></p>
                <div className={`mt-5 flex items-center justify-center gap-3 ${!exam ? "h-16" : passed && !gold ? "h-14" : "h-20"}`}>
                    {!exam && verdictShown && [0, 1, 2].map((index) => <motion.span key={`${index}-${index < stars}`}
                        initial={reduceMotion ? false : { scale: 0.5, rotate: -60, opacity: 0 }} animate={{ scale: index < stars ? 1 : 0.8, rotate: 0, opacity: 1 }}
                        transition={{ delay: boosted && index >= juryStars ? 0.35 : 0.25 + index * 0.43, type: "spring", stiffness: 420, damping: 13 }} className="relative">
                        <Star size={index === 1 ? 54 : 44} strokeWidth={1.5} className={index < stars ? "fill-r-gold text-r-gold drop-shadow-[0_4px_10px_var(--r-gold)]" : "fill-r-line text-r-muted/30"} />
                        {index < stars && index === stars - 1 && !reduceMotion && <Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={stars === 3 ? 26 : 12} distance={stars === 3 ? 170 : 90} />}
                    </motion.span>)}
                </div>
                {!exam && verdictShown && <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 + stars * 0.43 }} className="relative font-display text-xl text-r-ink">
                    {stars === 3 ? "Drei Sterne. Perfekt." : stars === 2 ? "Zwei Sterne – stark." : stars === 1 ? "Ein Stern – geschafft." : "Noch kein Stern – weiter geht's trotzdem."}
                </motion.p>}
                {!exam && verdictShown && best !== null && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7 + stars * 0.43 }}
                    className={`relative mt-1.5 flex items-center justify-center gap-1.5 text-sm ${score > best ? "font-semibold text-r-gold" : "text-r-muted"}`}>
                    {score > best ? <><Trophy size={14} aria-hidden="true" />Neuer Bestwert, vorher {best}</> : `Dein Bestwert bleibt ${best}.`}
                </motion.p>}
                {/* Was zum nächsten Stern fehlt – damit eine 8 mit Lob nicht rätselhaft wirkt. */}
                {!exam && verdictShown && hint && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.95 + stars * 0.43 }}
                    className="relative mx-auto mt-2 max-w-[19rem] text-sm leading-6 text-r-muted">
                    Für den {hint.star} Stern {hint.points === 1 ? "fehlt 1 Punkt" : `fehlen ${hint.points} Punkte`}{hint.levers.length
                        ? <> – die meisten liegen <span className="font-semibold text-r-ink">{hint.levers.join(" und ")}</span>.</> : "."}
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

            {shown(idx.feedback) && <motion.div data-follow data-tut="jury-feedback" {...animateIn} className="mt-6 space-y-5">
                {examResult && <ExamOutcome result={examResult} />}
                {inspection && <InspectionCard visit={inspection} />}
                <Quote icon={<ThumbsUp size={15} aria-hidden="true" />} label="Das war stark" color="var(--r-accent)" text={result.strong} />
                <Quote icon={<Sparkles size={15} aria-hidden="true" />} label="Nächstes Mal" color="var(--r-gold)" text={result.next} delay={0.15} />
            </motion.div>}

            {guest && shown(idx.visit) && <motion.div data-follow {...animateIn} className="mt-5">
                <VisitCard visit={guest} />
                {visitPoints > 0 && <VisitBonus name={visitor(guest.key).name} points={visitPoints} from={juryScore} to={finalScore} replay={replay} />}
            </motion.div>}

            {rivalDuel && shown(idx.rival) && <motion.div data-follow data-tut="rivale-karte" {...animateIn} className="mt-9">
                <RivalCard duel={rivalDuel} score={finalScore} photo={photo} />
            </motion.div>}

            {/* Fortschritt wie nach einem Level: Rang, XP zählen hoch, die Leiste füllt sich, Fähigkeiten steigen auf. */}
            {shown(idx.xp) && <motion.section data-follow data-tut="jury-xp" {...animateIn} className="mt-9 border-t border-r-line/70 pt-7">
                <div className="flex items-end justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-r-muted">Dein Rang</p>
                        <p className="truncate font-display text-[1.7rem] leading-tight font-semibold text-r-ink">{rankLabel((rankUp && !rankClosed ? before : after).rank)}</p>
                    </div>
                    <p className={`shrink-0 font-display text-[2rem] leading-none font-semibold tabular-nums ${gained > 0 ? "text-r-accent" : "text-r-muted"}`}>
                        +<CountUp to={gained} duration={reduceMotion ? 0 : 1.1} /><span className="ml-1 text-base font-semibold">XP</span>
                    </p>
                </div>
                <ProgressBar ratio={rankUp && !rankClosed ? 1 : after.ratio} from={before.index === after.index ? before.ratio : 0} />
                <p className="mt-2.5 text-sm leading-6 text-r-muted">{!after.next ? "Höchster Rang erreicht."
                    : after.blocked ? after.next.exam === "Inspektor"
                        ? <>Die XP für {rankLabel(after.next)} hast du. Jetzt zählen deine Restaurants: Es fehlt nur noch <span className="font-semibold text-r-ink">{STAR_RANK_TEXT[after.index + 1] ?? "ein Sterne-Restaurant"}</span> – der Inspektor kommt unangekündigt in deine Straße.</>
                        : <>Die XP für {rankLabel(after.next)} hast du. Es fehlt nur noch die <span className="font-semibold text-r-ink">{after.next.exam}</span> – deine nächste Regionsprüfung wird dazu.</>
                        : <>Noch <span className="font-semibold text-r-ink tabular-nums">{(after.next.xp - (xpBefore + gained)).toLocaleString("de-DE")} XP</span> bis {rankLabel(after.next)}.</>}</p>
                {(guest && guest.bonus_xp > 0) || (examResult && passed && examResult.factor > 1 && result.xp > 0) || (examResult && !passed) || (result.xp === 0 && best !== null) || ((result.step_photos ?? 0) > 0 && result.xp > 0)
                    ? <p className="mt-1 text-xs leading-5 text-r-muted/80">{[
                        guest && guest.bonus_xp > 0 ? `Davon +${guest.bonus_xp} Bonus-XP für den Besuch.` : "",
                        examResult && passed && examResult.factor > 1 && result.xp > 0 ? `Bestandene Prüfung: XP ×${examResult.factor}.` : "",
                        examResult && !passed ? "Nicht bestanden: die normalen XP, ohne Prüfungsbonus." : "",
                        result.xp === 0 && best !== null ? "Beim Nachkochen zählt nur die Verbesserung gegenüber deinem Bestwert." : "",
                        (result.step_photos ?? 0) > 0 && result.xp > 0 ? `Inklusive +${(result.step_photos ?? 0) * 10} % für ${result.step_photos === 1 ? "dein Zwischenfoto" : "deine Zwischenfotos"}.` : "",
                    ].filter(Boolean).join(" ")}</p> : null}
                {result.skills.length > 0 && <ul className="mt-5">
                    {result.skills.map((skill, index) => <SkillRow key={skill.skill} skill={skill} delay={0.35 + index * 0.18} live={!replay} />)}
                </ul>}
            </motion.section>}

            {shown(idx.xp) && result.restaurant && <ProbeCard result={result.restaurant} />}

            {shown(idx.xp) && result.school && <SchoolCard result={result.school} replay={replay} />}

            {shown(idx.xp) && result.empire && <EmpireCard result={result.empire} replay={replay} />}

            {shown(idx.xp) && !replay && <Rewards gear={result.gear ?? []} perfectRegion={result.perfect_region ?? null} />}

            {saffron && shown(idx.saffron) && <SaffronCard saffron={saffron} replay={replay} onFlown={saffronLanded} />}

            {step >= total && !replay && result.scout && <ScoutCard offer={result.scout} />}

            {step >= total && extras && <TastingExtras attemptId={extras.attemptId} objectable={extras.objectable} objection={extras.objection} review={extras.review}
                jury={result.jury} chef={chef} rank={after.index} onObjected={extras.onObjected} onReviewed={extras.onReviewed} />}

            {step >= total && <motion.button data-follow data-tut={replay ? undefined : "verkostung-fertig"} {...animateIn} type="button" whileTap={{ scale: 0.97 }} onClick={onDone}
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
        {cheer && <MuskatCameo pose={cheer.pose} text={cheer.text} />}
    </motion.div>;
}

/** Eine Note als Leiste aus zehn Segmenten, die nacheinander aufleuchten – wie eine Kraftanzeige im Spiel. */
function Segments({ value, danger = false }: { value: number; danger?: boolean }) {
    const reduceMotion = useReducedMotion();
    const color = danger ? "var(--r-exam)" : "var(--r-accent)";
    return <div className="mt-2.5 flex gap-1" aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => {
            const lit = index < value;
            return <span key={index} className="relative h-2 flex-1 overflow-hidden rounded-[3px] bg-r-line/80">
                {lit && <motion.span className="absolute inset-0 rounded-[3px]" style={{ background: color, boxShadow: index === value - 1 ? `0 0 10px ${color}` : undefined }}
                    initial={reduceMotion ? false : { scaleY: 0.2, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }}
                    transition={{ delay: 0.12 + index * 0.045, type: "spring", stiffness: 520, damping: 24 }} />}
            </span>;
        })}
    </div>;
}

/** Ein Satz der Jury als Zitat: farbige Linie, kleines Etikett, der Satz selbst trägt. */
function Quote({ icon, label, color, text, delay = 0 }: { icon: ReactNode; label: string; color: string; text: string; delay?: number }) {
    const reduceMotion = useReducedMotion();
    return <motion.figure className="relative pl-4" initial={reduceMotion ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay, duration: 0.4, ease }}>
        <motion.span aria-hidden="true" className="absolute top-1 bottom-1 left-0 w-[3px] origin-top rounded-full" style={{ background: color }}
            initial={reduceMotion ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: delay + 0.1, duration: 0.45, ease }} />
        <figcaption className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color }}>{icon}{label}</figcaption>
        <blockquote className="mt-1 text-[15px] leading-7 text-r-ink">{text}</blockquote>
    </motion.figure>;
}

/** Die XP-Leiste nach einem Urteil: dick, füllt sich vom alten auf den neuen Stand, ein Glanzlicht läuft darüber. */
function ProgressBar({ ratio, from }: { ratio: number; from: number }) {
    const reduceMotion = useReducedMotion();
    const width = `${Math.max(3, ratio * 100)}%`;
    return <div className="relative mt-4 h-3.5 overflow-hidden rounded-full bg-r-line/80">
        <motion.div className="relative h-full overflow-hidden rounded-full bg-[linear-gradient(90deg,color-mix(in_oklab,var(--r-accent)_70%,#7a3b12),var(--r-accent))] shadow-[0_0_16px_var(--r-accent)]"
            initial={reduceMotion ? false : { width: `${Math.max(3, from * 100)}%` }} animate={{ width }} transition={{ duration: 1.2, delay: 0.25, ease }}>
            {!reduceMotion && <motion.span aria-hidden="true" className="absolute inset-y-0 w-16 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.55),transparent)]"
                initial={{ x: "-4rem" }} animate={{ x: "40rem" }} transition={{ duration: 1.6, delay: 1.3, repeat: Infinity, repeatDelay: 2.6, ease: "easeInOut" }} />}
        </motion.div>
    </div>;
}

/** Eine Fähigkeit nach dem Urteil: Stufe und Bewertung; ein Aufstieg leuchtet auf, springt und vibriert. */
function SkillRow({ skill, delay, live }: { skill: TastingResult["skills"][number]; delay: number; live: boolean }) {
    const reduceMotion = useReducedMotion();
    const up = skill.to > skill.from;
    useEffect(() => {
        if (!up || !live || reduceMotion) return;
        const timer = window.setTimeout(pop, delay * 1000 + 250);
        return () => window.clearTimeout(timer);
    }, [up, live, reduceMotion, delay]);
    return <motion.li className="relative flex items-center gap-3 border-t border-r-line/60 py-3"
        initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35, ease }}>
        {up && !reduceMotion && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-xl bg-[linear-gradient(90deg,transparent,color-mix(in_oklab,var(--r-accent)_22%,transparent),transparent)]"
            initial={{ opacity: 0, x: "-30%" }} animate={{ opacity: [0, 1, 0], x: ["-30%", "0%", "30%"] }} transition={{ delay: delay + 0.2, duration: 1.1, ease: "easeOut" }} />}
        <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-r-ink">{skill.skill}</span>
            {skill.rating !== undefined && <span className="block text-xs text-r-muted">Heute {skill.rating} von 10</span>}
        </span>
        <span className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
            {up && skill.from > 0 && <span className="text-sm text-r-muted line-through decoration-r-muted/50">{skill.from}</span>}
            {up && <motion.span initial={reduceMotion ? false : { y: 6, opacity: 0 }} animate={{ y: [6, -4, 0], opacity: 1 }} transition={{ delay: delay + 0.25, duration: 0.5 }}>
                <ArrowUp size={14} className="inline text-r-accent" aria-hidden="true" />
            </motion.span>}
            <span className="text-xs text-r-muted">Stufe</span>
            <span className={`font-display text-2xl leading-none font-semibold ${up ? "text-r-accent" : "text-r-ink"}`}>{skill.to}</span>
        </span>
        {up && <span className="sr-only">{skill.from === 0 ? "Neu gelernt" : `Aufgestiegen von Stufe ${skill.from}`}</span>}
    </motion.li>;
}

/** Was dieses Urteil an Safran bringt. Neu verdient: Die Fäden fliegen aus der Summe in die Leiste. */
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
        className="relative mt-6 flex items-center gap-4 border-t border-r-line/70 pt-6">
        <motion.span className="relative grid h-14 w-14 shrink-0 place-items-center" initial={reduceMotion ? false : { scale: 0.4, rotate: -25 }} animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 13, delay: 0.1 }}>
            <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(255,106,36,0.45),transparent_70%)] blur-md" />
            <SaffronIcon size={40} />
        </motion.span>
        <div className="min-w-0 flex-1">
            <p className="font-display text-[1.7rem] leading-tight font-semibold">
                <span ref={ref} className="bg-[linear-gradient(135deg,#ff5a2a,#ffb347)] bg-clip-text text-transparent tabular-nums">+{saffron.total}</span>
                <span className="ml-1.5 text-r-ink">Safran</span>
            </p>
            <p className="text-sm leading-6 text-r-muted">{saffron.items.map((item) => `${item.label} +${item.amount}`).join(" · ")}</p>
        </div>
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
            <span className="font-display text-xl font-semibold text-r-accent tabular-nums">+{points} Punkte</span>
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
    const pop = { initial: reduceMotion ? false : { scale: 0.5, opacity: 0, rotate: -90 }, animate: { scale: 1, opacity: 1, rotate: 0 }, transition: { type: "spring" as const, stiffness: 300, damping: 14 } };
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
            <p className="mt-3 text-sm font-semibold text-r-gold">Abschluss</p>
            <p className="font-display text-2xl leading-tight font-semibold text-r-ink">{result.milestone.title}</p>
            <p className="mt-1 text-sm leading-6 text-r-muted">{result.milestone.kind === "lehrplan"
                ? "Du hast den ganzen Lehrplan dieser Welt geschafft. Ab hier gabelt sich dein Weg: Der Hauptweg geht frei weiter, und wie nach dem Studium kannst du Zweige öffnen – jeder ein eigenes Spezialgebiet. Du wechselst jederzeit."
                : "Spezialisierung gemeistert. Dieser Zweig geht jetzt immer tiefer ins Spezialgebiet – oder du öffnest einen neuen."}</p>
        </div>}
        {certificate && <div className="relative overflow-hidden rounded-[1.5rem] border-4 border-double border-r-gold/70 bg-[radial-gradient(circle_at_50%_0%,color-mix(in_oklab,var(--r-gold)_22%,transparent),transparent_70%)] p-5 text-center">
            <motion.span {...pop} className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-r-gold text-[#3a2a00] shadow-[0_10px_26px_-8px_var(--r-gold)]"><Award size={32} aria-hidden="true" /></motion.span>
            <p className="mt-3 text-sm font-semibold text-r-gold">Urkunde</p>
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
    // Muskat hüpft dazu und jubelt mit.
    const [cheer, setCheer] = useState<string | null>(null);
    useEffect(() => {
        if (!swapped) return;
        const timer = window.setTimeout(() => setCheer(pick(CHEERS.rang)), 900);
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
                <p className="text-sm font-semibold text-r-gold">Neuer Rang</p>
                <p className="font-display text-[2.4rem] leading-tight font-semibold text-white">{after.title}</p>
                {after.sub && <p className="text-lg font-semibold text-r-accent">{after.sub}</p>}
                {next && <p className="mt-1 text-sm leading-6 text-white/60">Nächster Rang: {next}</p>}
            </motion.div>
            <motion.button type="button" onClick={() => { tick(); onClose(); }} initial={{ opacity: 0 }} animate={{ opacity: swapped ? 1 : 0 }} transition={{ delay: reduceMotion ? 0 : 0.6 }}
                className="mt-6 min-h-14 w-full rounded-full bg-r-accent text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-95">Weiter</motion.button>
        </div>
        {swapped && !reduceMotion && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.5 }} />}
        {cheer && <MuskatCameo pose="jubelt" text={cheer} delay={0.2} />}
    </motion.div>;
}
