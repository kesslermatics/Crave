"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { GitBranchPlus, GraduationCap, LoaderCircle, RefreshCw, Signpost, X } from "lucide-react";

import { celebrate, success, tick, warn } from "@/lib/haptics";
import { Course, CoursePath, World } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Burst, CyclingLine } from "@/components/reise-ui";

/**
 * Nach dem Lehrplan gabelt sich eine Welt: Der Hauptweg geht frei weiter, und jeder Zweig ist eine Spezialisierung mit
 * eigenem Fortschritt ab der Abzweigung (drei Regionen bis zum Abschluss, danach immer tiefer). Man wechselt jederzeit.
 */

const message = (error: unknown) => error instanceof Error ? error.message : "Das hat nicht geklappt. Bitte versuche es erneut.";

const CHECK_LINES = [
    "Der Lehrplaner liest dein Spezialgebiet …",
    "Passt es zu deiner Welt und ihren Regeln? …",
    "Er sieht sich dein Küchenprofil an …",
];

const SUGGEST_LINES = [
    "Die KI sieht sich deinen Lehrplan an …",
    "Welche Spezialgebiete passen zu dir? …",
    "Drei Vorschläge entstehen …",
];

/** Die Wege einer Welt nach dem Lehrplan, zum Umschalten: Hauptweg, die Zweige und ein neuer Zweig. */
export function PathBar({ course, switching, onSwitch, onNew }: {
    course: Course; switching: string | null | undefined; onSwitch: (key: string | null) => void; onNew: () => void;
}) {
    const full = course.paths.length - 1 >= course.max_branches;
    const row = useRef<HTMLDivElement>(null);
    // Der aktive Weg steht immer sichtbar in der Leiste (nur waagerecht, die Seite bleibt, wo sie ist).
    useEffect(() => {
        const container = row.current;
        const chip = container?.querySelector<HTMLElement>('[aria-selected="true"]');
        if (container && chip) container.scrollTo({ left: chip.offsetLeft - (container.clientWidth - chip.offsetWidth) / 2, behavior: "smooth" });
    }, [course.active, course.paths.length]);
    return <div className="-mx-5 mt-3">
        <p className="flex items-center gap-1.5 px-5 text-[10px] font-semibold tracking-[0.2em] text-r-muted uppercase"><Signpost size={12} aria-hidden="true" />Deine Wege</p>
        <div ref={row} className="relative mt-1.5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="tablist" aria-label="Wege dieser Welt">
            {course.paths.map((path) => <PathChip key={path.key ?? "main"} path={path} active={path.key === course.active} busy={switching === path.key}
                onClick={() => { if (path.key !== course.active && switching === undefined) { tick(); onSwitch(path.key); } }} />)}
            {!full && <button type="button" onClick={() => { tick(); onNew(); }}
                className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-dashed border-r-gold/60 px-3.5 py-2 text-xs font-bold text-r-gold transition active:scale-95">
                <GitBranchPlus size={15} aria-hidden="true" />Neuer Zweig
            </button>}
        </div>
    </div>;
}

function PathChip({ path, active, busy, onClick }: { path: CoursePath; active: boolean; busy: boolean; onClick: () => void }) {
    const main = path.key === null;
    const where = path.planning && !path.region ? "entsteht …" : path.region ? `Region ${path.region}` : "";
    return <button type="button" role="tab" aria-selected={active} onClick={onClick}
        className={`relative flex shrink-0 items-center gap-2 rounded-2xl border py-1.5 pr-3.5 pl-2 text-left transition active:scale-95 ${active
            ? "border-r-gold bg-r-gold/15 shadow-[0_8px_22px_-14px_var(--r-gold)]" : "border-r-line bg-r-surface"}`}>
        <span className={`grid h-8 w-8 place-items-center rounded-xl text-lg ${active ? "bg-r-gold/25" : "bg-r-bg/60"}`} aria-hidden="true">
            {busy ? <LoaderCircle size={15} className="animate-spin text-r-gold" /> : path.emoji}
        </span>
        <span className="min-w-0">
            <span className={`flex items-center gap-1 text-xs font-bold whitespace-nowrap ${active ? "text-r-ink" : "text-r-ink/85"}`}>
                {main ? "Hauptweg" : path.title}
                {path.specialized && <GraduationCap size={12} className="text-r-gold" aria-label="Spezialisierung abgeschlossen" />}
            </span>
            <span className="flex items-center gap-1 text-[10px] whitespace-nowrap text-r-muted">
                {path.planning && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-r-gold" aria-hidden="true" />}
                {main ? `frei · ${where}` : path.specialized ? `Vertiefung · ${where}` : where}
            </span>
        </span>
    </button>;
}

/** Die Abzweigung, solange es noch keinen Zweig gibt: was Zweige sind und die Vorschläge der KI. */
export function ForkCard({ course, onOpen, onLater }: { course: Course; onOpen: (option: number | null) => void; onLater: () => void }) {
    const reduceMotion = useReducedMotion();
    return <motion.div initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="relative mt-3 overflow-hidden rounded-[1.5rem] border border-r-gold/60 bg-r-raised bg-[radial-gradient(circle_at_0%_0%,color-mix(in_oklab,var(--r-gold)_22%,transparent),transparent_65%)] p-4">
        <button type="button" onClick={() => { tick(); onLater(); }} aria-label="Später" className="absolute top-2.5 right-2.5 grid h-8 w-8 place-items-center rounded-full text-r-muted transition active:scale-90">
            <X size={16} aria-hidden="true" />
        </button>
        <div className="flex items-start gap-3 pr-6">
            <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-r-gold text-[#3a2a00] shadow-[0_10px_24px_-10px_var(--r-gold)]">
                <Signpost size={22} aria-hidden="true" />
                {!reduceMotion && <span className="absolute top-1/2 left-1/2"><Burst colors={["var(--r-gold)", "#ffffff"]} count={14} distance={80} delay={0.4} /></span>}
            </span>
            <span className="min-w-0">
                <span className="block text-[10px] font-semibold tracking-[0.22em] text-r-gold uppercase">Abzweigung erreicht</span>
                <span className="block font-display text-xl leading-tight font-semibold text-r-ink">Spezialisier dich – oder reise frei weiter</span>
            </span>
        </div>
        <p className="mt-2 text-xs leading-5 text-r-muted">
            Jeder Zweig ist ein eigenes Spezialgebiet: drei Regionen bis zur Meisterschaft, danach geht er immer tiefer. Der Hauptweg läuft weiter, und du wechselst jederzeit – jeder Weg behält seinen Fortschritt.
        </p>
        {course.suggestions?.length
            ? <div className="mt-3 flex flex-wrap gap-1.5">
                {course.suggestions.map((option, index) => <button key={option.title} type="button" onClick={() => { tick(); onOpen(index); }}
                    className="flex items-center gap-1.5 rounded-full border border-r-line bg-r-surface px-3 py-1.5 text-xs font-semibold text-r-ink transition active:scale-95">
                    <span aria-hidden="true">{option.emoji}</span>{option.title}
                </button>)}
            </div>
            : course.suggesting && <div className="mt-3 flex items-center gap-2 text-xs text-r-muted"><LoaderCircle size={14} className="animate-spin text-r-gold" aria-hidden="true" /><CyclingLine lines={SUGGEST_LINES} /></div>}
        <button type="button" onClick={() => { tick(); onOpen(null); }}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-r-gold text-sm font-bold text-[#3a2a00] shadow-[0_12px_28px_-12px_var(--r-gold)] transition active:scale-[0.98]">
            <GitBranchPlus size={16} aria-hidden="true" />Zweig öffnen
        </button>
    </motion.div>;
}

/** Einen Zweig öffnen: einen Vorschlag der KI wählen oder ein eigenes Spezialgebiet beschreiben (die KI prüft, ob es passt). */
export function NewBranch({ world, initial, onWorld, onOpened }: {
    world: World; initial: number | null; onWorld: (world: World) => void; onOpened: (world: World, title: string) => void;
}) {
    const course = world.course;
    const [picked, setPicked] = useState<number | null>(initial);
    const [text, setText] = useState("");
    const [busy, setBusy] = useState<"open" | "check" | "more" | null>(null);
    const [problem, setProblem] = useState<string | null>(null);
    const options = course?.suggestions ?? [];
    const custom = text.trim().length >= 2;

    async function submit(event?: FormEvent) {
        event?.preventDefault();
        if (busy || (!custom && picked === null)) return;
        tick();
        setBusy(custom ? "check" : "open");
        setProblem(null);
        try {
            const title = custom ? text.trim() : options[picked ?? 0]?.title ?? "";
            const next = await reiseApi.openBranch(world.id, custom ? { text: text.trim() } : { option: picked ?? 0 });
            celebrate();
            const opened = next.course?.paths.find((path) => path.key === next.course?.active);
            onOpened(next, opened?.title ?? title);
        } catch (error) {
            warn();
            setProblem(message(error));
            setBusy(null);
        }
    }

    async function more() {
        if (busy) return;
        tick();
        setBusy("more");
        setProblem(null);
        try {
            const next = await reiseApi.suggestions(world.id);
            success();
            onWorld(next);
            setPicked(null);
        } catch (error) {
            warn();
            setProblem(message(error));
        }
        setBusy(null);
    }

    if (!course) return null;
    return <form onSubmit={submit}>
        <p className="text-sm leading-6 text-r-muted">
            Ein Zweig ist ein eigenes Spezialgebiet in „{world.name}“: drei Regionen bis zur Meisterschaft, danach geht er immer tiefer. Er beginnt an der Abzweigung nach Region {course.fork} und hat seinen eigenen Fortschritt – XP, Sterne und Safran zählen wie überall.
        </p>
        <div className="mt-4 flex items-center justify-between">
            <span className="text-xs font-semibold text-r-muted">Vorschläge der KI</span>
            <button type="button" onClick={more} disabled={busy !== null || course?.suggesting}
                className="flex min-h-9 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-r-gold transition active:scale-95 disabled:opacity-40">
                <RefreshCw size={13} className={busy === "more" ? "animate-spin" : ""} aria-hidden="true" />Andere Vorschläge
            </button>
        </div>
        {options.length
            ? <div className="mt-2 grid gap-2" role="radiogroup" aria-label="Vorschläge">
                {options.map((option, index) => <button key={option.title} type="button" role="radio" aria-checked={picked === index && !custom} disabled={busy !== null}
                    onClick={() => { tick(); setPicked(index); setText(""); setProblem(null); }}
                    className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${picked === index && !custom ? "border-r-gold bg-r-gold/15" : "border-r-line bg-r-surface"}`}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-r-bg/50 text-2xl" aria-hidden="true">{option.emoji}</span>
                    <span className="min-w-0"><span className="block text-sm font-bold text-r-ink">{option.title}</span><span className="mt-0.5 block text-xs leading-5 text-r-muted">{option.text}</span></span>
                </button>)}
            </div>
            : <div className="mt-2 flex items-center gap-2 rounded-2xl border border-r-line bg-r-surface px-4 py-3 text-xs text-r-muted">
                {course?.suggesting || busy === "more"
                    ? <><LoaderCircle size={14} className="animate-spin text-r-gold" aria-hidden="true" /><CyclingLine lines={SUGGEST_LINES} /></>
                    : "Gerade keine Vorschläge – hol dir neue oder beschreib dein eigenes Spezialgebiet."}
            </div>}

        <label className="mt-5 block">
            <span className="text-xs font-semibold text-r-muted">Oder dein eigenes Spezialgebiet</span>
            <input value={text} onChange={(event) => { setText(event.target.value); setProblem(null); }} maxLength={120} disabled={busy !== null} enterKeyHint="done"
                placeholder="z. B. Nudeln, Reisgerichte oder Schmoren"
                className="mt-1.5 block min-h-12 w-full rounded-2xl border border-r-line bg-r-surface px-4 text-[15px] text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-gold disabled:opacity-60" />
        </label>
        <AnimatePresence>
            {problem && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="alert" className="mt-3 rounded-2xl border border-r-exam/40 bg-r-exam/10 px-4 py-3 text-sm leading-6 text-r-ink">{problem}</motion.p>}
        </AnimatePresence>
        {busy === "check"
            ? <div className="mt-4 rounded-2xl border border-r-gold/40 bg-r-gold/10 px-4 py-3 text-center">
                <Signpost size={20} className="mx-auto animate-pulse text-r-gold" aria-hidden="true" />
                <div className="mt-1 min-h-6"><CyclingLine lines={CHECK_LINES} className="text-sm text-r-ink" /></div>
            </div>
            : <button type="submit" disabled={busy !== null || (!custom && (picked === null || !options[picked]))}
                className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-gold px-4 text-[15px] font-bold text-[#3a2a00] shadow-[0_14px_34px_-14px_var(--r-gold)] transition active:scale-[0.98] disabled:opacity-40">
                {busy === "open" ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <GitBranchPlus size={17} aria-hidden="true" />}
                <span className="truncate">{custom ? "Prüfen und Zweig öffnen" : picked !== null && options[picked] ? `Zweig öffnen: ${options[picked].title}` : "Wähl ein Spezialgebiet"}</span>
            </button>}
    </form>;
}

/** Abschlüsse im Profil: jeder abgeschlossene Lehrplan und jede Spezialisierung, über alle Welten. */
export function Milestones({ items }: { items: { world: string; emoji: string; title: string; kind: "lehrplan" | "spezialisierung"; date: string }[] }) {
    return <section className="mt-7">
        <h3 className="flex items-center gap-2 font-display text-xl font-semibold"><GraduationCap size={18} className="text-r-gold" aria-hidden="true" />Abschlüsse</h3>
        {items.length === 0
            ? <p className="mt-1 text-xs leading-5 text-r-muted">Noch keiner. Jede Welt hat ihren eigenen Lehrplan – wer ihn abschließt, kann danach Zweige öffnen und sich spezialisieren.</p>
            : <ul className="mt-3 space-y-2">
                {items.map((item) => <li key={`${item.world}-${item.title}-${item.date}`} className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${item.kind === "lehrplan" ? "border-r-gold/50 bg-r-gold/10" : "border-r-line bg-r-surface"}`}>
                    <span className="text-2xl" aria-hidden="true">{item.emoji}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-r-ink">{item.title}</span>
                        <span className="block text-xs text-r-muted">{item.world} · {new Date(item.date).toLocaleDateString("de-DE")}</span></span>
                    {item.kind === "lehrplan" && <GraduationCap size={18} className="shrink-0 text-r-gold" aria-hidden="true" />}
                </li>)}
            </ul>}
    </section>;
}
