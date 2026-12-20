"use client";
/* eslint-disable @next/next/no-img-element -- feste, freigestellte Figuren und Data-URLs */

import { ChangeEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, ChevronRight, Gavel, LoaderCircle, Newspaper, Store, X } from "lucide-react";

import { pop, success, thud, tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { AttemptDetail, Chef, Objection, PRICES, VisitResult, avatarSrc, juryFigure, starsFor } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Price, SaffronIcon, useSaffron } from "@/components/reise-saffron";
import { CyclingLine, Stars } from "@/components/reise-ui";
import { ShoutBurst, SpeedLines, VisitCard, VisitEntrance } from "@/components/reise-visit";

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt.";

/** Was die Jury mit dem Einspruch gemacht hat. */
export function objectionOutcome(objection: Pick<Objection, "before" | "after">) {
    return objection.after > objection.before ? { shout: "STATTGEGEBEN!", color: "#22c55e", text: "Die Jury korrigiert nach oben." }
        : objection.after < objection.before ? { shout: "NACH UNTEN!", color: "#ff5a5f", text: "Die Jury hat genauer hingesehen – und korrigiert nach unten." }
            : { shout: "ABGELEHNT!", color: "#f0b429", text: "Das Urteil bleibt, wie es ist." };
}

/** Einspruch und Zeitungskritik am Ende einer Verkostung. */
export function TastingExtras({ attemptId, objectable, objection, review, jury, chef, rank, onObjected, onReviewed }: {
    attemptId: string; objectable: boolean; objection: Objection | null; review: VisitResult | null;
    jury: string; chef: Chef; rank: number;
    onObjected: (detail: AttemptDetail) => void; onReviewed: (review: VisitResult) => void;
}) {
    const saffron = useSaffron();
    const [form, setForm] = useState(false);
    const [critic, setCritic] = useState<"confirm" | "busy" | null>(null);
    const [entrance, setEntrance] = useState<VisitResult | null>(null);
    const [error, setError] = useState("");
    const reviewRef = useRef<HTMLButtonElement>(null);

    async function commission() {
        if (critic !== "confirm") { tick(); setCritic("confirm"); return; }
        setCritic("busy");
        setError("");
        try {
            const out = await reiseApi.review(attemptId);
            success();
            saffron.spend(PRICES.kritik, out.saffron);
            setEntrance(out.review);
            onReviewed(out.review);
        } catch (caught) {
            warn();
            setError(message(caught));
        } finally {
            setCritic(null);
        }
    }

    return <div className="mt-6">
        {objection && <ObjectionCard objection={objection} />}
        {review && <div className={objection ? "mt-3" : ""}><VisitCard visit={review} /></div>}
        {review?.restaurant && <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-r-muted">
            <Store size={16} className="mt-1 shrink-0 text-r-gold" aria-hidden="true" />
            <span>Die Kritik hängt jetzt in <span className="font-semibold text-r-ink">{review.restaurant.name}</span>: {review.restaurant.effect}.</span>
        </p>}
        {(objectable && !objection) || !review ? <div className="mt-2 border-t border-r-line/70">
            {objectable && !objection && <button type="button" data-tut="einspruch" onClick={() => { tick(); setForm(true); }}
                className="flex min-h-16 w-full items-center gap-3.5 border-b border-r-line/70 py-3 text-left transition active:opacity-60">
                <Gavel size={21} className="shrink-0 text-r-exam" aria-hidden="true" />
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold text-r-ink">Einspruch einlegen</span><span className="block text-sm text-r-muted">Die Jury sieht nochmal hin – rauf oder runter.</span></span>
                <Price amount={PRICES.einspruch} className="text-sm font-semibold text-r-ink" />
                <ChevronRight size={17} className="shrink-0 text-r-muted" aria-hidden="true" />
            </button>}
            {!review && <button ref={reviewRef} type="button" onClick={commission} disabled={critic === "busy"}
                className={`flex min-h-16 w-full items-center gap-3.5 border-b border-r-line/70 py-3 text-left transition active:opacity-60 ${critic === "confirm" ? "text-r-gold" : ""}`}>
                {critic === "busy" ? <LoaderCircle size={21} className="shrink-0 animate-spin text-r-muted" aria-hidden="true" /> : <Newspaper size={21} className="shrink-0 text-[#e8dcc4]" aria-hidden="true" />}
                <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] font-semibold ${critic === "confirm" ? "text-r-gold" : "text-r-ink"}`}>{critic === "confirm" ? "Kritik bestellen?" : critic === "busy" ? "Der Kritiker schreibt …" : "Zeitungskritik bestellen"}</span>
                    <span className="block text-sm text-r-muted">{critic === "confirm" ? "Nochmal tippen zum Bestellen." : "Der Kritiker schreibt über dein Gericht – fürs Zeitungsarchiv."}</span>
                </span>
                <Price amount={PRICES.kritik} className="text-sm font-semibold text-r-ink" />
                <ChevronRight size={17} className="shrink-0 text-r-muted" aria-hidden="true" />
            </button>}
        </div> : null}
        {error && <p role="alert" className="mt-2 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>}
        <AnimatePresence>
            {form && <ObjectionFlow key="objection" attemptId={attemptId} jury={jury} chef={chef} rank={rank} onClose={() => setForm(false)}
                onDone={(detail) => { setForm(false); onObjected(detail); }} />}
            {entrance && <VisitEntrance key="critic" visitKey="kritiker" shout={entrance.shout} line={entrance.headline ? `„${entrance.headline}“ – ${entrance.line}` : entrance.line} onDone={() => setEntrance(null)} />}
        </AnimatePresence>
    </div>;
}

/** Das Ergebnis eines Einspruchs: was man schrieb, was die Jury sagt, Score vorher und nachher. */
export function ObjectionCard({ objection }: { objection: Objection }) {
    const outcome = objectionOutcome(objection);
    return <div className="relative pl-4">
        <span aria-hidden="true" className="absolute top-1 bottom-1 left-0 w-[3px] rounded-full" style={{ background: outcome.color, boxShadow: `0 0 12px ${outcome.color}` }} />
        <p className="flex items-center gap-2 text-[15px] font-semibold" style={{ color: outcome.color }}><Gavel size={16} aria-hidden="true" />Einspruch: {outcome.shout.replace("!", "").toLowerCase().replace(/^./, (first) => first.toUpperCase())}</p>
        <p className="mt-2 text-sm leading-6 text-r-muted">Du: „{objection.text}“</p>
        <p className="mt-1.5 text-sm leading-6 text-r-ink">„{objection.reply}“</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-bold text-r-ink tabular-nums">
            <span className="flex items-center gap-1.5">{objection.before}<Stars count={objection.stars_before} size={11} /></span>
            <span className="text-r-muted">→</span>
            <span className="flex items-center gap-1.5">{objection.after}<Stars count={objection.stars_after} size={11} /></span>
            {objection.xp > 0 && <span className="ml-auto whitespace-nowrap text-r-accent">+{objection.xp} XP</span>}
            {objection.saffron.total > 0 && <span className={`${objection.xp > 0 ? "" : "ml-auto"} flex items-center gap-1`}><SaffronIcon size={14} />+{objection.saffron.total}</span>}
        </div>
    </div>;
}

/**
 * Einspruch in drei Akten: das Formular (Begründung, ein Foto als Beweis), dann ruft dein Koch im Vollbild „EINSPRUCH!“,
 * während die Jury berät – und schließlich ihr Urteil: stattgegeben, abgelehnt oder nach unten korrigiert.
 */
function ObjectionFlow({ attemptId, jury, chef, rank, onClose, onDone }: {
    attemptId: string; jury: string; chef: Chef; rank: number; onClose: () => void; onDone: (detail: AttemptDetail) => void;
}) {
    const reduceMotion = useReducedMotion();
    const saffron = useSaffron();
    const [text, setText] = useState("");
    const [photo, setPhoto] = useState<string | null>(null);
    const [phase, setPhase] = useState<"form" | "shout" | "verdict">("form");
    const [result, setResult] = useState<(AttemptDetail & { saffron: number }) | null>(null);
    const [error, setError] = useState("");
    const gainRef = useRef<HTMLSpanElement>(null);
    const flown = useRef(false);
    const enough = (saffron.shown ?? 0) >= PRICES.einspruch;

    async function pick(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try { tick(); setPhoto(await compressImage(file, 1280)); } catch (caught) { setError(message(caught)); }
    }

    async function submit() {
        if (text.trim().length < 10) return;
        thud();
        setError("");
        setPhase("shout");
        const started = Date.now();
        try {
            const out = await reiseApi.objection(attemptId, text.trim(), photo);
            // Der Ausruf soll stehen bleiben, auch wenn die Jury schnell ist.
            await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 1800 - (Date.now() - started))));
            const objection = out.objection;
            const gain = objection?.saffron.total ?? 0;
            saffron.spend(PRICES.einspruch, out.saffron - gain);
            if (objection && objection.after > objection.before) success(); else warn();
            setResult(out);
            setPhase("verdict");
        } catch (caught) {
            warn();
            setError(message(caught));
            setPhase("form");
        }
    }

    // Safran aus einem gewonnenen Einspruch fliegt, sobald das Urteil steht.
    const gain = result?.objection?.saffron.total ?? 0;
    useEffect(() => {
        if (phase !== "verdict" || !result || flown.current || gain <= 0) return;
        flown.current = true;
        const timer = window.setTimeout(() => { if (gainRef.current) saffron.fly(gainRef.current, gain, result.saffron); }, 900);
        return () => window.clearTimeout(timer);
    }, [phase, result, gain, saffron]);

    const objection = result?.objection ?? null;
    const outcome = objection ? objectionOutcome(objection) : null;

    if (phase === "form") return <motion.div className="fixed inset-0 z-[90] flex items-end bg-black/55 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Schließen" onClick={onClose} className="absolute inset-0" />
        <motion.div role="dialog" aria-modal="true" aria-label="Einspruch einlegen"
            className="relative mx-auto max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised px-5 pt-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-r-ink"><Gavel size={20} className="text-r-exam" aria-hidden="true" />Einspruch</h2>
                <button type="button" onClick={onClose} aria-label="Abbrechen" className="grid h-10 w-10 place-items-center rounded-full text-r-muted relative hit"><X size={18} aria-hidden="true" /></button>
            </div>
            <p className="mt-1 text-sm leading-6 text-r-muted">{jury} sieht sich dein Gericht nochmal an. Hast du recht, geht der Score hoch – war das Urteil fair oder zeigt ein neues Foto Schwächen, kann er auch fallen. XP und Safran, die du schon hast, bleiben.</p>
            <label className="mt-4 block">
                <span className="text-xs font-semibold text-r-muted">Deine Begründung</span>
                <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={600} rows={4} placeholder="z. B. Der Garpunkt war perfekt – auf dem Anschnitt-Foto sieht man es."
                    className="mt-1.5 block w-full resize-none rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-[15px] leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
            </label>
            <label className="mt-3 flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-r-line px-3 text-sm font-semibold text-r-muted transition active:scale-[0.99]">
                {photo ? <img src={photo} alt="Dein Beweisfoto" className="h-11 w-11 rounded-xl object-cover" /> : <span className="grid h-11 w-11 place-items-center rounded-xl bg-r-surface"><Camera size={18} aria-hidden="true" /></span>}
                {photo ? "Beweisfoto ändern" : "Beweisfoto (freiwillig)"}
                <input type="file" accept="image/*" onChange={pick} className="sr-only" />
            </label>
            {error && <p role="alert" className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm text-r-ink">{error}</p>}
            <button type="button" onClick={submit} disabled={text.trim().length < 10 || !enough}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-exam text-[15px] font-bold text-white shadow-[0_14px_34px_-14px_var(--r-exam)] transition active:scale-[0.98] disabled:opacity-40">
                <Gavel size={18} aria-hidden="true" />Einspruch einlegen · <Price amount={PRICES.einspruch} />
            </button>
            {!enough && <p className="mt-2 text-center text-xs text-r-muted">Dafür fehlen dir noch {PRICES.einspruch - (saffron.shown ?? 0)} Safran.</p>}
            {enough && text.trim().length < 10 && <p className="mt-2 text-center text-xs text-r-muted">Schreib mindestens einen kurzen Satz.</p>}
        </motion.div>
    </motion.div>;

    return <motion.div className="fixed inset-0 z-[95] overflow-hidden outline-none select-none" role="dialog" aria-modal="true" aria-label="Einspruch"
        style={{ background: `radial-gradient(circle at 50% 38%, color-mix(in oklab, ${outcome?.color ?? "#ff5a5f"} 50%, #120c08) 0%, #0d0806 78%)` }}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div className="absolute inset-0" animate={reduceMotion ? undefined : { x: [0, -14, 12, -9, 6, -3, 0], y: [0, 8, -6, 5, -3, 0] }} transition={{ duration: 0.45 }} key={phase}>
            <SpeedLines live={!reduceMotion} />
            <div className="absolute inset-0 flex flex-col items-center px-4" style={{ paddingTop: "calc(env(safe-area-inset-top) + 2.5vh)", paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
                <motion.div key={`shout-${phase}`} className="w-[min(88vw,420px)]" initial={reduceMotion ? false : { scale: 3.2, opacity: 0, rotate: -22 }} animate={{ scale: 1, opacity: 1, rotate: -6 }}
                    transition={{ type: "spring", stiffness: 520, damping: 17 }} onAnimationStart={() => pop()}>
                    <ShoutBurst text={phase === "shout" ? "EINSPRUCH!" : outcome?.shout ?? "…"} color={phase === "shout" ? "#ff5a5f" : outcome?.color ?? "#ff5a5f"} />
                </motion.div>
                <div className="relative min-h-0 w-full max-w-[460px] flex-1">
                    <AnimatePresence mode="wait">
                        <motion.img key={phase} src={phase === "shout" ? avatarSrc(rank, chef, true) : juryFigure(jury)} alt="" draggable={false}
                            className="absolute inset-0 h-full w-full object-contain object-bottom drop-shadow-[0_18px_24px_rgba(0,0,0,0.6)]"
                            initial={reduceMotion ? false : { x: phase === "shout" ? "-60%" : "60%", opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0, scale: 0.9 }}
                            transition={{ type: "spring", stiffness: 260, damping: 20 }} />
                    </AnimatePresence>
                </div>
                <div className="relative z-10 w-full max-w-xl rounded-[1.4rem] border-2 bg-[#0e0a08]/90 px-5 pt-5 pb-4 backdrop-blur-md" style={{ borderColor: phase === "shout" ? "#ff5a5f" : outcome?.color }}>
                    {phase === "shout"
                        ? <>
                            <p className="text-[17px] leading-7 text-white">„{text.trim()}“</p>
                            <div className="mt-2 flex items-center gap-2 text-xs text-white/60"><LoaderCircle size={13} className="animate-spin" aria-hidden="true" /><CyclingLine lines={["Die Jury berät …", "Sie sieht sich die Fotos nochmal an …", "Sie wägt jedes Kriterium neu ab …"]} every={2200} /></div>
                        </>
                        : objection && outcome && <>
                            <p className="text-[17px] leading-7 text-white">„{objection.reply}“</p>
                            <div className="mt-3 flex flex-wrap items-center gap-3 text-white">
                                <span className="font-display text-3xl font-semibold tabular-nums">{objection.before}</span>
                                <span className="text-white/50">→</span>
                                <span className="font-display text-3xl font-semibold tabular-nums" style={{ color: outcome.color }}>{objection.after}</span>
                                <Stars count={starsFor(objection.after)} size={18} />
                                {gain > 0 && <span ref={gainRef} className="ml-auto flex items-center gap-1 rounded-full bg-[#d8341c]/30 px-3 py-1 text-sm font-bold tabular-nums"><SaffronIcon size={15} />+{gain}</span>}
                            </div>
                            <p className="mt-1 text-xs text-white/60">{outcome.text}{objection.xp > 0 ? ` +${objection.xp} XP.` : ""}</p>
                            <button type="button" onClick={() => { tick(); if (result) onDone(result); }}
                                className="mt-4 min-h-12 w-full rounded-full bg-white text-sm font-bold text-[#15100c] transition active:scale-[0.98]">Weiter</button>
                        </>}
                </div>
            </div>
        </motion.div>
        <motion.span aria-hidden="true" key={`flash-${phase}`} className="pointer-events-none absolute inset-0 bg-white" initial={{ opacity: reduceMotion ? 0 : 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 0.45 }} />
    </motion.div>;
}
