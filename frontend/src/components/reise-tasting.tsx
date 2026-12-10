"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, ChefHat, Gavel, LoaderCircle, RotateCcw, SkipForward, Sparkles, Star, ThumbsUp, Trophy } from "lucide-react";

import { celebrate, pop, success, thud, tick, warn } from "@/lib/haptics";
import { AttemptDetail, Chef, Rank, TastingResult, avatarSrc, rankLabel, starsFor, weightedScore, xpProgress } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Burst, ChefPortrait, CountUp, CyclingLine, XpBar, ease, tint } from "@/components/reise-ui";

/** Header der Verkostung: die Jury und – solange sie probiert – drei hüpfende Punkte. */
function JuryRow({ name, exam, decided, failed = false }: { name: string; exam: boolean; decided: boolean; failed?: boolean }) {
    const reduceMotion = useReducedMotion();
    return <div className="mt-3 flex items-center gap-3">
        <span className={`grid h-14 w-14 place-items-center rounded-full ${exam ? "bg-r-exam text-white" : "bg-r-accent text-r-on-accent"} shadow-lg`}>
            {exam ? <Gavel size={24} aria-hidden="true" /> : <ChefHat size={26} aria-hidden="true" />}
        </span>
        <div>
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

/** Was der Ausbilder gerade tut, während die Jury läuft (10–30 Sekunden). */
const JURY_LINES = [
    "Er sieht sich dein Gericht genau an …",
    "Er prüft Farbe, Textur und Anrichten …",
    "Er vergleicht es mit dem Rezept …",
    "Er liest deine Selbsteinschätzung …",
    "Er achtet auf das Lernziel der Station …",
    "Er schreibt seine Notizen …",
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
export function TastingLoader({ attemptId, photo, tone, cleared, chef, replay = false, onJudged, onDone }: {
    attemptId: string; photo?: string | null; tone: string; cleared: number[]; chef: Chef; replay?: boolean;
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
        return <Tasting result={detail.result} kind="station" tone={tone} xpBefore={detail.result.xp_before ?? 0} cleared={cleared} chef={chef}
            photo={shownPhoto} warm={!replay} replay={replay} onDone={onDone} />;
    }
    return <motion.div className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain" role="dialog" aria-modal="true" aria-label="Verkostung"
        style={{ background: `linear-gradient(to bottom, ${tint(tone, 36)}, var(--r-bg) 58%)` }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <div className="mx-auto box-content flex h-12 max-w-xl items-center justify-between px-5 pt-[env(safe-area-inset-top)]">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">Verkostung</p>
            <button type="button" onClick={onDone} className="-mr-3 flex h-11 items-center rounded-full px-3 text-sm font-semibold text-r-muted transition active:scale-95">{failed ? "Schließen" : "Später ansehen"}</button>
        </div>
        <div className="mx-auto w-full max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]">
            <JuryRow name="Dein Ausbilder" exam={false} decided={false} failed={failed} />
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
                        <CyclingLine lines={JURY_LINES} every={2600} className="font-display text-xl leading-snug text-r-ink" />
                    </div>
                    <p className="mt-1 text-sm leading-6 text-r-muted">{loadError ?? "Das dauert meist 10 bis 30 Sekunden. Du kannst auch später in der Station nachsehen."}</p>
                </div>}
        </div>
    </motion.div>;
}

/**
 * Die Verkostung als Show: Kriterium für Kriterium, dann der Score, dann Sterne (Station) oder der Stempel
 * (Prüfung), Feedback, XP – und vielleicht ein Rang-Aufstieg. Überspringen zeigt alles sofort.
 */
export function Tasting({ result, kind, tone, xpBefore, cleared = [], chef = "m", photo, warm = false, replay = false, onDone }: {
    result: TastingResult; kind: "station" | "exam"; tone: string; xpBefore: number; cleared?: number[]; chef?: Chef;
    photo?: string | null; warm?: boolean; replay?: boolean; onDone: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const score = result.score ?? weightedScore(result.criteria);
    const stars = starsFor(score);
    const exam = kind === "exam";
    const passed = !exam || (score >= 60 && result.criteria.every((criterion) => criterion.score >= 4));
    const before = xpProgress(xpBefore, cleared);
    const after = xpProgress(xpBefore + result.xp, cleared);
    const rankUp = !replay && after.index > before.index;
    // Das neue Porträt schon laden, damit es beim Aufstieg ohne Verzögerung erscheint.
    useEffect(() => { if (rankUp) new window.Image().src = avatarSrc(after.index, chef); }, [rankUp, after.index, chef]);
    const best = result.best_before ?? null;
    const n = result.criteria.length;
    const idx = { score: n + 1, verdict: n + 2, feedback: n + 3, xp: n + 4, rank: n + 5 };

    // Wartezeit nach jeder Phase, bis die nächste erscheint. Kommt das Ergebnis nach dem Warten (warm), hat die Jury schon „probiert“.
    const waits = useMemo(() => [warm ? 500 : 1600, ...result.criteria.map(() => 720), 1500, exam ? 1700 : 650 + 3 * 430, 1100, 1700], [result.criteria, exam, warm]);
    const total = rankUp ? idx.rank + 1 : idx.xp + 1;
    const [step, setStep] = useState(reduceMotion ? total : 0);
    const [rankClosed, setRankClosed] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const shown = (index: number) => step > index;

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
        if (step >= total) return;
        const timer = window.setTimeout(() => {
            if (step >= 1 && step <= n) tick();
            else if (step === idx.score) tick();
            else if (step === idx.xp && result.xp > 0) success();
            else if (step === idx.rank) celebrate();
            setStep(step + 1);
        }, step === 0 ? 250 : waits[step - 1]);
        return () => window.clearTimeout(timer);
    }, [step, total, waits, n, idx.score, idx.xp, idx.rank, result.xp]);

    // Sterne einzeln mit Haptik, der Stempel mit einem schweren Schlag.
    const verdictShown = shown(idx.verdict);
    useEffect(() => {
        if (!verdictShown || reduceMotion) return;
        if (exam) {
            const timer = window.setTimeout(thud, 380);
            return () => window.clearTimeout(timer);
        }
        const timers = Array.from({ length: stars }, (_, index) => window.setTimeout(index === 2 ? celebrate : pop, 250 + index * 430));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
    }, [verdictShown, exam, stars, reduceMotion]);

    const background = `linear-gradient(to bottom, ${tint(exam ? "var(--r-exam)" : tone, 36)}, var(--r-bg) 58%)`;
    const animateIn = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, ease } };

    return <motion.div ref={scroller} className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain" style={{ background }} role="dialog" aria-modal="true" aria-label="Verkostung"
        initial={warm ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onScroll={onScroll} onWheel={() => { manual.current = true; }} onTouchMove={() => { manual.current = true; }}>
        <div className={`sticky top-0 z-10 border-b transition-colors duration-300 ${scrolled ? "border-r-line bg-r-bg/80 backdrop-blur-md" : "border-transparent"}`}>
            <div className="mx-auto box-content flex h-12 max-w-xl items-center justify-between px-5 pt-[env(safe-area-inset-top)]">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">{exam ? "Prüfung · Ergebnis" : "Verkostung"}</p>
                {step < total && <button type="button" onClick={() => { skipped.current = true; setStep(total); }} className="-mr-3 flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-r-muted transition active:scale-95">
                    <SkipForward size={15} aria-hidden="true" />Überspringen
                </button>}
            </div>
        </div>
        <motion.div className="mx-auto w-full max-w-xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))]"
            animate={exam && verdictShown && !reduceMotion ? { x: [0, -12, 10, -7, 4, 0] } : { x: 0 }} transition={{ duration: 0.45, delay: 0.38 }}>
            <JuryRow name={result.jury} exam={exam} decided={shown(n)} />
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
                <p className="mt-1 font-display text-7xl leading-none font-semibold text-r-ink"><CountUp to={score} duration={1.2} /><span className="text-2xl text-r-muted">/100</span></p>
                <div className={`mt-5 flex items-center justify-center gap-3 ${!exam ? "h-16" : passed ? "h-14" : "h-20"}`}>
                    {!exam && verdictShown && [0, 1, 2].map((index) => <motion.span key={index}
                        initial={reduceMotion ? false : { scale: 0, rotate: -60, opacity: 0 }} animate={{ scale: index < stars ? 1 : 0.8, rotate: 0, opacity: 1 }}
                        transition={{ delay: 0.25 + index * 0.43, type: "spring", stiffness: 420, damping: 13 }} className="relative">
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
                    <span className={`flex flex-col items-center rounded-xl border-[5px] border-double px-4 py-1 font-display font-bold uppercase ${passed ? "border-emerald-500 text-emerald-500" : "border-r-exam text-r-exam"}`}>
                        {!passed && <span className="pl-[0.42em] text-[0.95rem] leading-tight tracking-[0.42em]">Nicht</span>}
                        <span className="text-[1.7rem] leading-tight tracking-[0.08em]">Bestanden</span>
                    </span>
                </motion.div>}
            </motion.div>}

            {shown(idx.feedback) && <motion.div data-follow {...animateIn} className="mt-5 space-y-2.5">
                {exam && passed && <div className="flex items-center gap-4 rounded-[1.5rem] border border-r-gold/50 bg-r-gold/10 p-4">
                    <motion.span initial={reduceMotion ? false : { scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}
                        className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#e0525a,#8e1a22)] text-3xl shadow-[0_8px_20px_-6px_rgba(142,26,34,0.8)] ring-4 ring-[#8e1a22]/30">🔥</motion.span>
                    <div><p className="font-semibold text-r-ink">Siegel „Röststraße“ erhalten</p><p className="text-sm leading-6 text-r-muted">Das Tor öffnet sich – Region 3 kommt aus dem Nebel.</p></div>
                </div>}
                {exam && !passed && <div className="rounded-[1.5rem] border border-r-exam/40 bg-r-exam/10 p-4">
                    <p className="flex items-center gap-2 font-semibold text-r-ink"><RotateCcw size={16} className="text-r-exam" aria-hidden="true" />Nachprüfung</p>
                    <p className="mt-1 text-sm leading-6 text-r-muted">Kein Kriterium darf unter 4 liegen. Erst kommt eine Nachhilfe-Station zum Garpunkt, dann die Nachprüfung mit einem neuen Gericht.</p>
                </div>}
                <div className="rounded-[1.5rem] border border-r-line bg-r-surface p-4">
                    <p className="flex items-center gap-2 text-xs font-bold text-r-accent"><ThumbsUp size={14} aria-hidden="true" />Das war stark</p>
                    <p className="mt-1.5 text-sm leading-6 text-r-ink">{result.strong}</p>
                </div>
                <div className="rounded-[1.5rem] border border-r-line bg-r-surface p-4">
                    <p className="flex items-center gap-2 text-xs font-bold text-r-gold"><Sparkles size={14} aria-hidden="true" />Nächstes Mal</p>
                    <p className="mt-1.5 text-sm leading-6 text-r-ink">{result.next}</p>
                </div>
            </motion.div>}

            {shown(idx.xp) && <motion.div data-follow {...animateIn} className="mt-5 rounded-[1.75rem] border border-r-line bg-r-raised p-5">
                <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-r-ink">{rankLabel((rankUp && !rankClosed ? before : after).rank)}</span>
                    <motion.span initial={reduceMotion ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}
                        className={`rounded-full px-3 py-1 text-sm font-bold tabular-nums ${result.xp > 0 ? "bg-r-accent text-r-on-accent" : "bg-r-line text-r-muted"}`}>+{result.xp} XP</motion.span>
                </div>
                <XpBar ratio={rankUp && !rankClosed ? 1 : after.ratio} className="mt-3 h-2.5" />
                <p className="mt-2 text-xs leading-5 text-r-muted">{!after.next ? "Höchster Rang erreicht."
                    : after.blocked ? <>Die XP für {rankLabel(after.next)} hast du. Es fehlt nur noch die <span className="font-semibold text-r-ink">{after.next.exam}</span> – sie kommt mit Phase 3.</>
                        : <>Noch <span className="font-semibold text-r-ink tabular-nums">{(after.next.xp - (xpBefore + result.xp)).toLocaleString("de-DE")} XP</span> bis {rankLabel(after.next)}</>}</p>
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

            {step >= total && <motion.button data-follow {...animateIn} type="button" whileTap={{ scale: 0.97 }} onClick={onDone}
                className={`mt-6 min-h-14 w-full rounded-full text-[15px] font-bold shadow-lg ${exam && !passed ? "bg-r-exam text-white" : "bg-r-accent text-r-on-accent"}`}>
                {exam && !passed ? "Zur Nachhilfe-Station" : replay ? "Schließen" : "Zurück zur Karte"}
            </motion.button>}
        </motion.div>

        <AnimatePresence>
            {rankUp && shown(idx.rank) && !rankClosed && <RankUp key="rank" after={after.rank} beforeIndex={before.index} afterIndex={after.index} chef={chef}
                next={after.next ? `${rankLabel(after.next)}${after.next.exam ? ` – mit ${after.next.exam}` : ""}` : null} onClose={() => setRankClosed(true)} />}
        </AnimatePresence>
    </motion.div>;
}

/** Rang-Aufstieg: Der alte Koch macht dem neuen Platz. */
function RankUp({ after, beforeIndex, afterIndex, chef, next, onClose }: {
    after: Rank; beforeIndex: number; afterIndex: number; chef: Chef; next: string | null; onClose: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const [swapped, setSwapped] = useState(Boolean(reduceMotion));
    useEffect(() => {
        if (swapped) return;
        const timer = window.setTimeout(() => { pop(); setSwapped(true); }, 900);
        return () => window.clearTimeout(timer);
    }, [swapped]);
    return <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-black/65 p-6 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div className="relative w-full max-w-sm rounded-[2rem] border border-r-line bg-r-raised p-7 text-center shadow-2xl"
            initial={{ scale: 0.8, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}>
            <p className="text-[11px] font-semibold tracking-[0.24em] text-r-accent uppercase">Rang-Aufstieg</p>
            <div className="relative mx-auto mt-4 grid h-40 place-items-center">
                <span aria-hidden="true" className="absolute h-36 w-36 rounded-full bg-r-accent/25 blur-2xl" />
                <AnimatePresence mode="popLayout">
                    <motion.span key={swapped ? "new" : "old"} initial={swapped ? { scale: 0.3, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 1.4, opacity: 0, filter: "blur(6px)" }}
                        transition={{ type: "spring", stiffness: 380, damping: 14 }}>
                        <ChefPortrait rank={swapped ? afterIndex : beforeIndex} chef={chef} size={144} className="border-4 border-r-accent shadow-xl" />
                    </motion.span>
                </AnimatePresence>
                {swapped && !reduceMotion && <Burst colors={["var(--r-gold)", "var(--r-accent)", "#ffffff"]} count={28} distance={180} />}
            </div>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: swapped ? 1 : 0, y: swapped ? 0 : 10 }} className="mt-4">
                <p className="font-display text-[2.1rem] leading-tight font-semibold text-r-ink">{after.title}</p>
                {after.sub && <p className="mt-0.5 text-lg font-semibold text-r-accent">{after.sub}</p>}
            </motion.div>
            {next && <p className="mt-2 text-sm leading-6 text-r-muted">Nächster Rang: {next}</p>}
            <button type="button" onClick={() => { tick(); onClose(); }} className="mt-6 min-h-12 w-full rounded-full bg-r-accent text-sm font-bold text-r-on-accent transition active:scale-95">Weiter</button>
        </motion.div>
    </motion.div>;
}
