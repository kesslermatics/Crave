"use client";
/* eslint-disable @next/next/no-img-element -- Fotos sind generierte Data-URLs */

import { ReactNode, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
    Award, BookOpen, BookmarkPlus, Camera, Check, ChefHat, ChevronDown, ClipboardList, Fingerprint, Lightbulb, LoaderCircle, Lock, LucideIcon,
    NotebookPen, RotateCcw, ScrollText, ShieldCheck, ShoppingBasket, Target, Timer, Trophy, X,
} from "lucide-react";

import { success, tick, warn } from "@/lib/haptics";
import { Attempt, ChatMessage, EXAM_TITLES, ExamInfo, ExamQuestion, ExamType, GOLD_SEAL, PRICES, Region, StageDetail, bestScore, examType, juryName } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { ChatButton, ChatSheet } from "@/components/reise-chat";
import { Price, useSaffron } from "@/components/reise-saffron";
import { Submit } from "@/components/reise-submit";
import type { StationContext } from "@/components/reise-station";
import { Attempts, BackButton, DiveLayer, HoldButton, IngredientList, MetaLine, Point, Seal, ease, tint } from "@/components/reise-ui";
import { useCookingProgress, useWakeLock } from "@/components/recipe-cooking";

/** Was in der Prüfung gilt (docs/reise.md). */
function examRules(type: ExamType): { icon: LucideIcon; text: string }[] {
    const basket = type !== "region";
    return [
        basket
            ? { icon: ShoppingBasket, text: type === "meister" ? "Ein Warenkorb, kein Rezept: Du planst ein Menü aus zwei Gängen und einen Zeitplan." : "Ein Warenkorb, kein Rezept: Du planst dein Gericht selbst." }
            : { icon: ScrollText, text: "Keine Schritt-für-Schritt-Anleitung – nur Zutaten, Ziel und drei Hinweise." },
        { icon: BookOpen, text: "Theorie zuerst: 4 Fragen aus der Region. Jede Antwort zählt sofort." },
        ...(basket ? [{ icon: NotebookPen, text: "Du gibst deinen Plan ab, bevor du kochst – danach ist er fest." }] : []),
        { icon: Camera, text: type === "meister" ? "2 Pflicht-Zwischenfotos und ein Foto von jedem Gang." : "2 Pflicht-Zwischenfotos." },
        { icon: Timer, text: "Eine Zeitvorgabe. Wer sie reißt, verliert Punkte." },
        { icon: ShieldCheck, text: "Bestanden ab 60 Punkten – und kein Kriterium unter 4." },
    ];
}

function rewards(type: ExamType, regionNumber: number, regionName: string) {
    if (type === "geselle") return ["Gesellenbrief", "Rang Jungkoch", "XP ×3", `Siegel „${regionName}“`];
    if (type === "meister") return ["Meisterbrief", "Rang Küchenmeister", "XP ×3", `Siegel „${regionName}“`];
    return [`Tor zu Region ${regionNumber + 1}`, "XP ×3", `Siegel „${regionName}“`];
}

/** Vor der Prüfung: Wer prüft, was gilt, was es bringt. Beginnen nur durch Gedrückthalten – es geht um etwas. */
export function ExamIntro({ origin, radius, type, retake, regionNumber, regionName, quote, onClose, onStart }: {
    origin: Point; radius: number; type: ExamType; retake: boolean; regionNumber: number; regionName: string; quote: string;
    onClose: () => void; onStart: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const rules = examRules(type);
    const stagger = (index: number) => ({ initial: { opacity: 0, x: -14 }, animate: { opacity: 1, x: 0 }, transition: { delay: 0.55 + index * 0.09, duration: 0.45, ease } });
    const title = EXAM_TITLES[type];

    return <motion.div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={`${title}: ${regionName}`}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${tint("var(--r-exam)", 42)}, var(--r-bg) 62%)`} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto w-full max-w-xl px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
                <BackButton onClose={onClose} />

                <div className="relative mx-auto mt-2 grid h-48 w-48 place-items-center">
                    <motion.span aria-hidden="true" className="absolute inset-0 rounded-full opacity-70 [mask-image:radial-gradient(circle,black_30%,transparent_70%)]"
                        style={{ background: "repeating-conic-gradient(from 0deg, var(--r-gold) 0deg 4deg, transparent 4deg 18deg)" }}
                        animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: 40, repeat: Infinity, ease: "linear" }} />
                    <motion.span initial={reduceMotion ? false : { scale: 0.4, rotate: -45, opacity: 0 }} animate={{ scale: 1, rotate: 45, opacity: 1 }} transition={{ delay: 0.35, type: "spring", stiffness: 220, damping: 15 }}
                        className="grid h-24 w-24 place-items-center rounded-[1.8rem] border-4 border-r-gold bg-[linear-gradient(135deg,var(--r-exam),color-mix(in_oklab,var(--r-exam)_55%,black))] shadow-[0_20px_50px_-10px_var(--r-exam)]">
                        {type === "region" ? <ScrollText size={40} className="-rotate-45 text-white" aria-hidden="true" /> : <Award size={42} className="-rotate-45 text-white" aria-hidden="true" />}
                    </motion.span>
                </div>

                <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.5, ease }} className="text-center" data-tut="pruefung">
                    <p className="text-sm font-semibold text-r-exam">{retake ? "Nachprüfung" : title} · Region {regionNumber}</p>
                    <h1 className="mt-1 font-display text-[2.6rem] leading-none font-semibold text-r-ink">{type === "region" ? regionName : title}</h1>
                    {type !== "region" && <p className="mt-2 text-sm leading-6 text-r-muted">Deine XP reichen für den nächsten Rang. Statt der Regionsprüfung von „{regionName}“ wartet heute die große Prüfung.</p>}
                </motion.div>

                {quote && type === "region" && <motion.figure {...stagger(0)} className="relative mt-8 pl-5">
                    <span aria-hidden="true" className="absolute top-1 bottom-1 left-0 w-[3px] rounded-full bg-r-exam shadow-[0_0_12px_var(--r-exam)]" />
                    <blockquote className="font-display text-xl leading-snug text-r-ink italic">„{quote}“</blockquote>
                    <figcaption className="mt-2 text-sm font-semibold text-r-muted">— Der Prüfungsausschuss</figcaption>
                </motion.figure>}

                <ul className="mt-6" data-tut="pruefung-regeln">
                    {rules.map((rule, index) => {
                        const Icon = rule.icon;
                        return <motion.li key={rule.text} {...stagger(index + 1)} className="flex items-start gap-3 border-b border-r-line/70 py-3 last:border-b-0">
                            <Icon size={18} className="mt-0.5 shrink-0 text-r-exam" aria-hidden="true" />
                            <span className="text-[15px] leading-6 text-r-ink">{rule.text}</span>
                        </motion.li>;
                    })}
                </ul>

                <motion.div {...stagger(rules.length + 1)} className="mt-5" data-tut="pruefung-belohnung">
                    <h2 className="font-display text-xl font-semibold text-r-ink">Wenn du bestehst</h2>
                    <ul className="mt-2 space-y-1.5">
                        {rewards(type, regionNumber, regionName).map((reward) => <li key={reward} className="flex items-center gap-2 text-[15px] text-r-ink"><Trophy size={16} className="shrink-0 text-r-gold" aria-hidden="true" />{reward}</li>)}
                    </ul>
                    <p className="mt-3 text-sm leading-6 text-r-muted">Nicht bestanden? Dann gibt es die normalen XP, eine Nachhilfe-Station zu deiner Schwachstelle und danach die Nachprüfung.</p>
                </motion.div>

                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.5, ease }} className="mt-6 rounded-full" data-tut="pruefung-start">
                    <HoldButton onComplete={onStart} className="flex min-h-16 w-full items-center justify-center gap-2.5 rounded-full bg-r-exam text-[15px] font-bold text-white shadow-[0_16px_40px_-14px_var(--r-exam)]">
                        <Fingerprint size={22} aria-hidden="true" />Gedrückt halten, um zu beginnen
                    </HoldButton>
                </motion.div>
            </div>
        </motion.div>
    </motion.div>;
}

const timerKey = (stageId: string) => `crave_reise_exam_${stageId}`;
const readTimer = (stageId: string) => {
    if (typeof window === "undefined") return null;
    const value = Number(window.localStorage.getItem(timerKey(stageId)));
    return value > 0 ? value : null;
};
const clock = (ms: number) => {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(seconds / 3600);
    const rest = `${String(Math.floor((seconds % 3600) / 60)).padStart(hours ? 2 : 1, "0")}:${String(seconds % 60).padStart(2, "0")}`;
    return hours ? `${hours}:${rest}` : rest;
};

/** Die Uhr der Prüfung läuft auf dem Gerät weiter, auch wenn man die App schließt. Sie ist eine Hilfe – die Zeit gibt man bei der Abgabe an. */
function useExamTimer(stageId: string) {
    const [started, setStarted] = useState<number | null>(() => readTimer(stageId));
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!started) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [started]);
    return {
        started, elapsed: started ? Math.max(0, now - started) : 0,
        start() { const at = Date.now(); window.localStorage.setItem(timerKey(stageId), String(at)); setNow(at); setStarted(at); },
        reset() { window.localStorage.removeItem(timerKey(stageId)); setStarted(null); },
    };
}

/**
 * Die Prüfung: erst die Theorie (eine Frage nach der anderen, sofort aufgelöst), dann die Aufgabe ohne Anleitung,
 * bei großen Prüfungen der eigene Plan, dann die Uhr. Nach dem Bestehen gibt es die Musterlösung.
 */
export function ExamView({ stage, exam, region, scrolled, context, onClose, onSave, onWatch, onChanged, onChat }: {
    stage: StageDetail; exam: ExamInfo; region: Region; scrolled: boolean; context: StationContext;
    onClose: () => void; onSave: (stage: StageDetail) => Promise<boolean>; onWatch: (attempt: Attempt) => void; onChanged: (exam: ExamInfo) => void;
    onChat: (chat: ChatMessage[]) => void;
}) {
    const type = examType(exam.type);
    // Der Chat der Station öffnet in der Prüfung erst nach der Abgabe (Phase 7).
    const [chatOpen, setChatOpen] = useState(false);
    const canChat = stage.attempts.some((attempt) => attempt.phase !== "judging");
    const timer = useExamTimer(stage.id);
    const [submitting, setSubmitting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(stage.saved);
    const judging = stage.attempts.find((attempt) => attempt.phase === "judging") ?? null;
    const theoryDone = exam.questions.every((question) => question.given !== null);
    const needsPlan = type !== "region" && !exam.plan;
    const over = stage.state === "done" && !exam.passed;
    const best = bestScore(stage);
    const limit = exam.minutes ?? 0;
    const overTime = Boolean(limit && timer.elapsed > limit * 60_000);
    const reveal = (delay: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.5, ease } });
    let part = 1;

    function primary() {
        tick();
        if (judging) onWatch(judging);
        else if (over) onClose();
        else if (!timer.started) { timer.start(); success(); }
        else setSubmitting(true);
    }

    async function save() {
        setSaving(true);
        try { if (await onSave(stage)) setSaved(true); } finally { setSaving(false); }
    }

    const blocked = !judging && !over && (!theoryDone || needsPlan);
    const label = judging ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Der Prüfungsausschuss prüft …</>
        : over ? "Zurück zur Karte"
            : !theoryDone ? <><Lock size={17} aria-hidden="true" />Erst die Theorie</>
                : needsPlan ? <><Lock size={17} aria-hidden="true" />Erst dein Plan</>
                    : !timer.started ? <><Timer size={19} aria-hidden="true" />{exam.passed ? "Nochmal kochen" : "Kochen starten"}</>
                        : <><ChefHat size={19} aria-hidden="true" />Fertig gekocht · <span className="tabular-nums">{clock(timer.elapsed)}</span></>;

    return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mx-auto w-full max-w-2xl">
        <div className={`sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
            <BackButton onClose={onClose} />
            <span className="truncate text-sm font-semibold text-r-muted">Region {region.number} · {exam.retake ? "Nachprüfung" : EXAM_TITLES[type]}</span>
            {timer.started && !over
                ? <span className={`flex h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-bold tabular-nums backdrop-blur ${overTime ? "border-r-exam bg-r-exam/15 text-r-exam" : "border-r-line bg-r-raised/80 text-r-ink"}`} aria-label={`Uhr: ${clock(timer.elapsed)}`}>
                    <Timer size={14} aria-hidden="true" />{clock(timer.elapsed)}
                </span>
                : <span className="w-11" aria-hidden="true" />}
        </div>

        <div className="px-5 pb-40">
            <motion.div {...reveal(0.05)} className="relative mt-1 overflow-hidden rounded-[2rem] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]" style={{ background: tint(region.tone, 40) }}>
                {stage.photo
                    ? <img src={stage.photo} alt={type === "region" ? "So soll es aussehen" : "Dein Warenkorb"} className="aspect-[4/3] w-full object-cover" />
                    : <span className="grid aspect-[4/3] place-items-center text-[5rem]">{type === "region" ? stage.emoji : "🧺"}</span>}
                <span className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,rgba(0,0,0,0.7),transparent)] px-4 pt-8 pb-3 text-sm font-semibold text-white">{type === "region" ? "So soll es aussehen" : "Dein Warenkorb"}</span>
            </motion.div>

            <motion.div {...reveal(0.12)}>
                <p className="mt-6 text-sm font-semibold text-r-exam">{EXAM_TITLES[type]}{exam.retake && " · Nachprüfung"}</p>
                <h1 className="mt-1 font-display text-[2.3rem] leading-[1.05] font-semibold tracking-[-0.01em] text-r-ink">{type === "region" ? region.name : `${EXAM_TITLES[type]} in „${region.name}“`}</h1>
                <MetaLine className="mt-3 text-r-ink/85" items={[
                    exam.minutes ? <><Timer size={14} className="text-r-exam" aria-hidden="true" />{exam.minutes} Min.</> : null,
                    <><Camera size={14} className="text-r-exam" aria-hidden="true" />2 Pflichtfotos</>,
                    <><ShieldCheck size={14} className="text-r-exam" aria-hidden="true" />Bestehen ab 60</>,
                ]} />
            </motion.div>

            {exam.passed && <motion.div {...reveal(0.16)}><PassedCard region={region} best={region.exam_score ?? best} /></motion.div>}
            {over && <motion.div {...reveal(0.16)} className="mt-6 rounded-[1.5rem] border border-r-exam/40 bg-r-exam/10 p-4">
                <p className="flex items-center gap-2 font-semibold text-r-ink"><RotateCcw size={16} className="text-r-exam" aria-hidden="true" />Nicht bestanden</p>
                <p className="mt-1 text-sm leading-6 text-r-muted">Diese Prüfung ist vorbei. Auf der Karte warten die Nachhilfe-Station zu deiner Schwachstelle und danach die Nachprüfung mit einem neuen Gericht.</p>
            </motion.div>}

            {stage.attempts.length > 0 && <motion.div {...reveal(0.18)}><Attempts attempts={stage.attempts} tone={region.tone} emoji={stage.emoji} image={stage.image} exam onWatch={onWatch} /></motion.div>}

            <Part number={part++} title="Theorie" done={theoryDone}>
                <Theory stageId={stage.id} questions={exam.questions} onChanged={onChanged} />
            </Part>

            <Part number={part++} title={type === "region" ? "Deine Aufgabe" : "Dein Warenkorb"} done={theoryDone} locked={!theoryDone} lockedText="Öffnet nach der Theorie.">
                <Task exam={exam} type={type} source={stage.title} progressKey={`reise-${stage.id}`} notify={context.notify} />
            </Part>

            {type !== "region" && <Part number={part++} title={type === "meister" ? "Dein Menü & Zeitplan" : "Dein Plan"} done={Boolean(exam.plan)} locked={!theoryDone} lockedText="Öffnet nach der Theorie.">
                <Plan stageId={stage.id} exam={exam} onChanged={onChanged} />
            </Part>}

            {!over && <Part number={part++} title="Kochen" done={false} locked={!theoryDone || needsPlan} lockedText={needsPlan ? "Öffnet, sobald dein Plan abgegeben ist." : "Öffnet nach der Theorie."}>
                <Clock limit={limit} elapsed={timer.elapsed} started={timer.started} overTime={overTime}
                    onReset={() => { tick(); timer.reset(); }} onSubmitDirect={() => { tick(); setSubmitting(true); }} />
            </Part>}

            {exam.solution && <motion.section {...reveal(0.1)} className="mt-10">
                <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-r-ink"><ClipboardList size={20} className="text-r-gold" aria-hidden="true" />Die Musterlösung</h2>
                <p className="mt-1 text-sm leading-6 text-r-muted">Freigeschaltet mit dem Bestehen. So hätte der Prüfungsausschuss es gekocht.</p>
                <div className="relative mt-4 pl-4">
                    <span aria-hidden="true" className="absolute top-1 bottom-1 left-0 w-[3px] rounded-full bg-r-gold shadow-[0_0_10px_var(--r-gold)]" />
                    <p className="font-display text-xl font-semibold text-r-ink">{exam.solution.title}</p>
                    <p className="mt-1 text-sm leading-6 text-r-muted">{exam.solution.description}</p>
                    <ol className="mt-4 space-y-3">
                        {exam.solution.steps.map((step, index) => <li key={index} className="flex gap-3">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-xs font-bold text-r-ink tabular-nums">{index + 1}</span>
                            <p className="pt-0.5 text-[15px] leading-7 text-r-ink">{step}</p>
                        </li>)}
                    </ol>
                </div>
            </motion.section>}
        </div>

        <div className="fixed inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,var(--r-bg)_60%,transparent)] px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-2xl gap-2">
                {canChat && <ChatButton count={stage.chat?.length ?? 0} onClick={() => setChatOpen(true)} />}
                {exam.solution && <button type="button" onClick={save} disabled={saving || saved} aria-label={saved ? "Im Kochbuch gespeichert" : "Musterlösung ins Kochbuch"}
                    className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90 disabled:text-r-muted">
                    {saving ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true" /> : saved ? <Check size={20} aria-hidden="true" /> : <BookmarkPlus size={20} aria-hidden="true" />}
                </button>}
                <motion.button type="button" whileTap={blocked ? undefined : { scale: 0.97 }} onClick={primary} disabled={blocked}
                    className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none ${over ? "border border-r-line bg-r-raised text-r-ink" : "bg-r-exam text-white shadow-[0_14px_34px_-12px_var(--r-exam)]"}`}>
                    {label}
                </motion.button>
            </div>
        </div>

        <AnimatePresence>
            {chatOpen && <ChatSheet key="chat" stageId={stage.id} jury={juryName(context.cleared)} dish={exam.solution?.title ?? region.name} messages={stage.chat ?? []} onMessages={onChat} onClose={() => setChatOpen(false)} />}
        </AnimatePresence>

        <AnimatePresence>
            {submitting && <Submit key="submit" title={exam.retake ? `Nachprüfung · ${region.name}` : `${EXAM_TITLES[type]} · ${region.name}`} photoHints={exam.photos} minutesHint={exam.minutes}
                exam={{ limit: exam.minutes, elapsed: timer.started ? Math.max(1, Math.ceil(timer.elapsed / 60_000)) : null, courses: exam.courses }}
                onClose={() => setSubmitting(false)}
                onSubmit={async (input) => { await context.onSubmit(stage, input); timer.reset(); setSubmitting(false); }} />}
        </AnimatePresence>
    </motion.div>;
}

/** Ein Teil der Prüfung mit Nummer; gesperrt bleibt nur die Überschrift sichtbar. */
function Part({ number, title, done, locked = false, lockedText, children }: {
    number: number; title: string; done: boolean; locked?: boolean; lockedText?: string; children: ReactNode;
}) {
    return <section className="mt-9">
        <h2 className={`flex items-center gap-3 font-display text-2xl font-semibold ${locked ? "text-r-muted" : "text-r-ink"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-sans text-sm font-bold ${done && !locked ? "bg-emerald-500 text-white" : locked ? "border border-dashed border-r-line text-r-muted" : "bg-r-exam text-white"}`}>
                {done && !locked ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : locked ? <Lock size={13} aria-hidden="true" /> : number}
            </span>
            <span><span className="block font-sans text-xs font-medium text-r-muted">Teil {number}</span>{title}</span>
        </h2>
        {locked ? <p className="mt-3 ml-11 text-sm text-r-muted">{lockedText}</p> : <div className="mt-4">{children}</div>}
    </section>;
}

const LETTERS = ["A", "B", "C", "D"];

/** Theorie: eine Frage nach der anderen. Die Antwort zählt sofort und wird gleich aufgelöst. */
function Theory({ stageId, questions, onChanged }: { stageId: string; questions: ExamQuestion[]; onChanged: (exam: ExamInfo) => void }) {
    const reduceMotion = useReducedMotion();
    const open = questions.findIndex((question) => question.given === null);
    // Nach einer Antwort bleibt die Frage mit Auflösung stehen, bis man weitergeht.
    const [shown, setShown] = useState(open === -1 ? null : open);
    const [busy, setBusy] = useState<number | null>(null);
    const [error, setError] = useState("");
    const [review, setReview] = useState(false);
    const right = questions.filter((question) => question.given !== null && question.given === question.answer).length;
    const done = open === -1;

    const saffron = useSaffron();
    const [joker, setJoker] = useState<"idle" | "confirm" | "busy">("idle");
    async function fiftyFifty(index: number) {
        if (joker === "busy") return;
        if (joker === "idle") { tick(); setJoker("confirm"); return; }
        setJoker("busy");
        setError("");
        try {
            const next = await reiseApi.joker(stageId, index);
            success();
            saffron.spend(PRICES.joker, (saffron.shown ?? PRICES.joker) - PRICES.joker);
            onChanged(next);
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
        } finally {
            setJoker("idle");
        }
    }

    async function answer(index: number, choice: number) {
        if (busy !== null) return;
        tick();
        setBusy(choice);
        setError("");
        try {
            const next = await reiseApi.answer(stageId, index, choice);
            const question = next.questions[index];
            if (question.given === question.answer) success(); else warn();
            onChanged(next);
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
        } finally {
            setBusy(null);
        }
    }

    const question = shown === null ? null : questions[shown];
    return <div>
        <div className="flex items-center gap-1.5" aria-hidden="true">
            {questions.map((item, index) => <span key={index} className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${item.given === null ? index === shown ? "bg-r-exam/60" : "bg-r-line" : item.given === item.answer ? "bg-emerald-500" : "bg-r-exam"}`} />)}
        </div>

        <AnimatePresence mode="wait" initial={false}>
            {question && shown !== null
                ? <motion.div key={shown} initial={reduceMotion ? false : { opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.3, ease }} className="mt-4">
                    <p className="text-sm font-medium text-r-muted">Frage {shown + 1} von {questions.length}</p>
                    <p className="mt-1.5 font-display text-xl leading-snug font-semibold text-r-ink">{question.text}</p>
                    {question.source && <p className="mt-1 text-xs text-r-muted">Aus: {question.source}</p>}
                    <div className="mt-4 grid gap-2" role="group" aria-label={`Antworten zu Frage ${shown + 1}`}>
                        {question.options.map((option, index) => {
                            const answered = question.given !== null;
                            // 50:50: weggejokerte Antworten bleiben als leere Zeile stehen, damit nichts springt.
                            if (question.hidden?.includes(index)) return <motion.span key={index} initial={{ opacity: 1 }} animate={{ opacity: 0.35 }}
                                className="flex min-h-14 items-center gap-3 rounded-2xl border border-dashed border-r-line px-4 py-3 text-[15px] text-r-muted line-through decoration-r-muted/60">
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-r-raised text-xs font-bold">{LETTERS[index]}</span>{option}
                            </motion.span>;
                            const isRight = answered && index === question.answer;
                            const isWrong = answered && index === question.given && index !== question.answer;
                            return <motion.button key={index} type="button" disabled={answered || busy !== null} onClick={() => answer(shown, index)}
                                animate={isWrong && !reduceMotion ? { x: [0, -8, 7, -4, 0] } : { x: 0 }} transition={{ duration: 0.35 }}
                                className={`flex min-h-14 items-center gap-3 rounded-2xl border px-4 py-3 text-left text-[15px] leading-6 transition active:scale-[0.99] ${isRight ? "border-emerald-500 bg-emerald-500/15 text-r-ink" : isWrong ? "border-r-exam bg-r-exam/15 text-r-ink" : answered ? "border-r-line bg-r-surface text-r-muted" : "border-r-line bg-r-surface text-r-ink"}`}>
                                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${isRight ? "bg-emerald-500 text-white" : isWrong ? "bg-r-exam text-white" : "bg-r-raised text-r-muted"}`}>
                                    {busy === index ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : isRight ? <Check size={15} strokeWidth={3} aria-hidden="true" /> : isWrong ? <X size={15} strokeWidth={3} aria-hidden="true" /> : LETTERS[index]}
                                </span>
                                {option}
                            </motion.button>;
                        })}
                    </div>
                    {question.given === null && !question.hidden?.length && <button type="button" onClick={() => fiftyFifty(shown)} disabled={joker === "busy" || (saffron.shown ?? 0) < PRICES.joker}
                        className={`mt-3 flex min-h-11 items-center gap-2 rounded-full px-4 text-xs font-bold transition active:scale-95 disabled:opacity-40 ${joker === "confirm" ? "bg-r-gold text-[#3a2a00]" : "border border-r-line bg-r-raised text-r-ink"}`}>
                        {joker === "busy" ? <LoaderCircle size={14} className="animate-spin" aria-hidden="true" /> : <span className="rounded bg-r-ink/10 px-1 font-black">50:50</span>}
                        {joker === "confirm" ? <>Zwei falsche Antworten weg? <Price amount={PRICES.joker} /></> : <>Joker · <Price amount={PRICES.joker} /></>}
                    </button>}
                    {question.given !== null && <motion.div initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
                        <p className={`rounded-2xl px-4 py-3 text-sm leading-6 text-r-ink ${question.given === question.answer ? "bg-emerald-500/10" : "bg-r-exam/10"}`}>
                            <span className="font-semibold">{question.given === question.answer ? "Richtig. " : "Leider nicht. "}</span>{question.explanation}
                        </p>
                        <button type="button" onClick={() => { tick(); setShown(open === -1 ? null : open); }}
                            className="mt-3 flex min-h-12 w-full items-center justify-center rounded-full border border-r-line bg-r-raised text-sm font-bold text-r-ink transition active:scale-[0.98]">
                            {open === -1 ? "Zur Auswertung" : "Nächste Frage"}
                        </button>
                    </motion.div>}
                    {error && <p role="alert" className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>}
                </motion.div>
                : done && <motion.div key="summary" initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 border-t border-r-line/70 pt-4">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-r-ink"><span className="font-display text-2xl tabular-nums">{right} von {questions.length}</span> richtig</p>
                        <button type="button" onClick={() => { tick(); setReview((value) => !value); }} aria-expanded={review} className="flex h-10 items-center gap-1 rounded-full px-3 text-xs font-semibold text-r-muted transition active:scale-95 relative hit">
                            Ansehen<ChevronDown size={14} className={`transition-transform ${review ? "rotate-180" : ""}`} aria-hidden="true" />
                        </button>
                    </div>
                    {right <= 1 && <p className="mt-2 text-xs leading-5 text-r-exam">Mit {right === 0 ? "keiner" : "nur einer"} richtigen Antwort liegt die Theorie unter 4 – bestehen geht so nicht mehr. Koch trotzdem: Die XP zählen, und danach kommen Nachhilfe und Nachprüfung.</p>}
                    <AnimatePresence initial={false}>
                        {review && <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                            {questions.map((item, index) => <li key={index} className="mt-3 border-t border-r-line pt-3 text-sm leading-6">
                                <p className="font-semibold text-r-ink">{index + 1}. {item.text}</p>
                                <p className={item.given === item.answer ? "text-emerald-500" : "text-r-exam"}>Deine Antwort: {item.given !== null ? item.options[item.given] : "–"}</p>
                                {item.given !== item.answer && item.answer !== undefined && <p className="text-r-muted">Richtig: {item.options[item.answer]}</p>}
                                <p className="mt-1 text-r-muted">{item.explanation}</p>
                            </li>)}
                        </motion.ul>}
                    </AnimatePresence>
                </motion.div>}
        </AnimatePresence>
    </div>;
}

/** Die Aufgabe ohne Anleitung: Ziel, Zutaten oder Warenkorb, drei Hinweise und was die Pflicht-Fotos zeigen. */
function Task({ exam, type, source, progressKey, notify }: { exam: ExamInfo; type: ExamType; source: string; progressKey: string; notify: StationContext["notify"] }) {
    // Abhaken wie im Kochmodus; ab der ersten Zutat bleibt der Bildschirm an.
    const cooking = useCookingProgress(progressKey, 0);
    useWakeLock(cooking.started);
    return <div className="space-y-4">
        <p className="font-display text-xl leading-snug text-r-ink">{exam.task}</p>
        {exam.courses.length === 2 && <ol className="space-y-1">
            {exam.courses.map((course, index) => <li key={course} className="flex items-baseline gap-2 text-[15px] text-r-ink"><span className="font-display text-lg font-semibold text-r-exam">{index + 1}.</span>{course}</li>)}
        </ol>}
        <figure className="relative pl-4">
            <span aria-hidden="true" className="absolute top-0.5 bottom-0.5 left-0 w-[3px] rounded-full bg-r-gold shadow-[0_0_10px_var(--r-gold)]" />
            <figcaption className="flex items-center gap-1.5 text-[13px] font-semibold text-r-gold"><Target size={15} aria-hidden="true" />Daran erkennt der Ausschuss ein gelungenes Ergebnis</figcaption>
            <p className="mt-1 text-[15px] leading-7 text-r-ink">{exam.goal}</p>
        </figure>

        <div>
            <h3 className="text-sm font-semibold text-r-ink">{type === "region" ? "Zutaten" : "Im Warenkorb"}</h3>
            {/* Also the basket of a big exam: in Forge's list to check, what was not used is taken out. Nobody knows what gets
                cooked from it, so it has no weight. */}
            <IngredientList items={exam.ingredients} source={source} notify={notify} checked={cooking.checkedIngredients} onToggle={cooking.toggleIngredient}
                servings={exam.servings ?? exam.solution?.servings} steps={exam.solution?.steps} weighable={type === "region"} />
            {exam.pantry.length > 0 && <>
                <p className="mt-4 text-sm font-semibold text-r-ink">Aus dem Vorrat erlaubt</p>
                <MetaLine className="mt-0.5" items={exam.pantry} />
            </>}
        </div>

        <div className="space-y-4">
            {exam.hints.map((hint, index) => <figure key={hint} className="relative pl-4">
                <span aria-hidden="true" className="absolute top-0.5 bottom-0.5 left-0 w-[3px] rounded-full bg-[#f0b429]" />
                <figcaption className="flex items-center gap-1.5 text-[13px] font-semibold text-[color-mix(in_oklab,#f0b429_80%,var(--r-ink))]"><Lightbulb size={15} aria-hidden="true" />Hinweis {index + 1}</figcaption>
                <p className="mt-1 text-[15px] leading-7 text-r-ink">{hint}</p>
            </figure>)}
        </div>

        <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-r-exam"><Camera size={15} aria-hidden="true" />Pflicht-Zwischenfotos</p>
            <ol className="mt-1">{exam.photos.map((photo, index) => <li key={photo} className="flex gap-2 border-b border-r-line/70 py-2.5 text-[15px] leading-6 text-r-ink last:border-b-0"><span className="font-semibold text-r-exam">{index + 1}.</span>{photo}</li>)}</ol>
        </div>
    </div>;
}

const MIN_PLAN = 40;

/** Große Prüfungen: Der eigene Plan wird vor dem Kochen abgegeben und ist dann fest – der Ausschuss bewertet ihn mit. */
function Plan({ stageId, exam, onChanged }: { stageId: string; exam: ExamInfo; onChanged: (exam: ExamInfo) => void }) {
    const meister = exam.type === "meister";
    const [text, setText] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const length = text.trim().length;

    async function submit() {
        if (length < MIN_PLAN || busy) return;
        setBusy(true);
        setError("");
        try {
            onChanged(await reiseApi.plan(stageId, text.trim()));
            success();
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Der Plan konnte nicht abgegeben werden.");
        } finally {
            setBusy(false);
        }
    }

    if (exam.plan) return <div className="relative pl-4">
        <span aria-hidden="true" className="absolute top-1 bottom-1 left-0 w-[3px] rounded-full bg-emerald-500" />
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-500"><Lock size={14} aria-hidden="true" />Abgegeben</p>
        <p className="mt-1 text-[15px] leading-7 whitespace-pre-line text-r-ink">{exam.plan}</p>
    </div>;
    return <div>
        <p className="text-sm leading-6 text-r-muted">
            {meister ? "Welche zwei Gänge kochst du aus dem Korb, wie passen sie zusammen – und in welcher Reihenfolge machst du was, damit beides rechtzeitig fertig ist?"
                : "Was kochst du aus dem Korb, mit welchen Techniken – und in welcher Reihenfolge?"} Ein paar Sätze reichen. Der Ausschuss bewertet den Plan mit.
        </p>
        <textarea value={text} onChange={(event) => setText(event.target.value.slice(0, 2000))} rows={6}
            placeholder={meister ? "Vorspeise: … Hauptgang: … Zeitplan: zuerst …, während … , zum Schluss …" : "Ich koche … Zuerst … dann … zum Schluss …"}
            className="mt-3 w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-base leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-exam" />
        <div className="mt-1 flex justify-between text-[11px] text-r-muted"><span>Danach nicht mehr änderbar.</span><span className="tabular-nums">{length < MIN_PLAN ? `noch ${MIN_PLAN - length} Zeichen` : `${length} Zeichen`}</span></div>
        {error && <p role="alert" className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>}
        <button type="button" onClick={submit} disabled={length < MIN_PLAN || busy}
            className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-r-exam text-sm font-bold text-white transition active:scale-[0.98] disabled:bg-r-raised disabled:text-r-muted">
            {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <NotebookPen size={16} aria-hidden="true" />}Plan abgeben
        </button>
    </div>;
}

/** Die Uhr: ein Ring, der sich bis zur Zeitvorgabe füllt und danach rot wird. */
function Clock({ limit, elapsed, started, overTime, onReset, onSubmitDirect }: {
    limit: number; elapsed: number; started: number | null; overTime: boolean; onReset: () => void; onSubmitDirect: () => void;
}) {
    const ratio = limit ? Math.min(1, elapsed / (limit * 60_000)) : 0;
    const circumference = 2 * Math.PI * 26;
    const left = limit * 60_000 - elapsed;
    return <div>
        <div className="flex items-center gap-4">
            <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0 -rotate-90" aria-hidden="true">
                <circle cx="32" cy="32" r="26" fill="none" stroke="var(--r-line)" strokeWidth="6" />
                <circle cx="32" cy="32" r="26" fill="none" stroke={overTime ? "var(--r-exam)" : "var(--r-accent)"} strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)} style={{ transition: "stroke-dashoffset 1s linear" }} />
            </svg>
            <div className="min-w-0">
                <p className="text-sm font-medium text-r-muted">Zeitvorgabe {limit} Min.</p>
                <p className={`font-display text-3xl leading-tight font-semibold tabular-nums ${overTime ? "text-r-exam" : "text-r-ink"}`}>{started ? clock(elapsed) : "0:00"}</p>
                <p className="text-xs leading-5 text-r-muted">{!started ? "Starte die Uhr, wenn du loslegst. Sie läuft weiter, auch wenn du die App schließt."
                    : overTime ? `${clock(-left)} über der Vorgabe.` : `Noch ${clock(left)}.`}</p>
            </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
            {started && <button type="button" onClick={onReset} className="flex min-h-10 items-center gap-1.5 rounded-full border border-r-line px-3.5 text-xs font-semibold text-r-muted transition active:scale-95"><RotateCcw size={13} aria-hidden="true" />Uhr zurücksetzen</button>}
            {!started && <button type="button" onClick={onSubmitDirect} className="flex min-h-10 items-center gap-1.5 rounded-full border border-r-line px-3.5 text-xs font-semibold text-r-muted transition active:scale-95">Schon gekocht? Direkt abgeben</button>}
        </div>
    </div>;
}

/** Bestanden: das Siegel der Region – golden ab GOLD_SEAL Punkten. */
function PassedCard({ region, best }: { region: Region; best: number }) {
    const gold = best >= GOLD_SEAL;
    return <div className={`mt-6 flex items-center gap-4 rounded-[1.5rem] border p-4 ${gold ? "border-r-gold/60 bg-r-gold/15" : "border-r-gold/40 bg-r-gold/10"}`}>
        <Seal emoji={region.emoji} gold={gold} size={60} />
        <div>
            <p className="font-semibold text-r-ink">{gold ? "Mit Auszeichnung bestanden" : "Bestanden"} · Bestwert {best}</p>
            <p className="text-sm leading-6 text-r-muted">{gold ? `Gold-Siegel „${region.name}“.` : `Siegel „${region.name}“. Koch die Prüfung nochmal – ab ${GOLD_SEAL} Punkten wird es golden.`}</p>
        </div>
    </div>;
}
