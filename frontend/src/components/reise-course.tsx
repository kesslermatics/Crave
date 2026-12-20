"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, GitBranchPlus, GraduationCap, LoaderCircle, RefreshCw, Signpost, X } from "lucide-react";

import { celebrate, success, tick, warn } from "@/lib/haptics";
import { Course, World } from "@/lib/reise";
import { reiseApi } from "@/lib/reise-api";
import { Burst, CyclingLine, SectionTitle } from "@/components/reise-ui";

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

/** Die Wege einer Welt nach dem Lehrplan als Reiter: Hauptweg und Zweige, die Unterstreichung gleitet zum aktiven Weg.
 *  Darunter eine Zeile, wo dieser Weg gerade steht. */
export function PathBar({ course, switching, onSwitch, onNew }: {
    course: Course; switching: string | null | undefined; onSwitch: (key: string | null) => void; onNew: () => void;
}) {
    const full = course.paths.length - 1 >= course.max_branches;
    const row = useRef<HTMLDivElement>(null);
    const active = course.paths.find((path) => path.key === course.active) ?? course.paths[0];
    // Der aktive Weg steht immer sichtbar in der Leiste (nur waagerecht, die Seite bleibt, wo sie ist).
    useEffect(() => {
        const container = row.current;
        const tab = container?.querySelector<HTMLElement>('[aria-selected="true"]');
        if (container && tab) container.scrollTo({ left: tab.offsetLeft - (container.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
    }, [course.active, course.paths.length]);
    const where = !active ? "" : active.planning && !active.region ? "entsteht gerade" : [
        active.key === null ? "freie Reise" : active.specialized ? "Vertiefung" : "Spezialisierung",
        active.region ? `Region ${active.region}` : "",
    ].filter(Boolean).join(" · ");
    return <div className="-mx-5 mt-5">
        <div ref={row} className="relative flex items-end gap-6 overflow-x-auto border-b border-r-line/70 px-5 [scrollbar-width:none]" role="tablist" aria-label="Wege dieser Welt">
            {course.paths.map((path) => {
                const selected = path.key === course.active;
                return <button key={path.key ?? "main"} type="button" role="tab" aria-selected={selected}
                    onClick={() => { if (!selected && switching === undefined) { tick(); onSwitch(path.key); } }}
                    className={`relative flex shrink-0 items-center gap-1.5 pt-1 pb-3 text-[15px] font-semibold whitespace-nowrap transition-colors ${selected ? "text-r-ink" : "text-r-muted active:text-r-ink"}`}>
                    <span className="text-lg leading-none" aria-hidden="true">{switching === path.key ? <LoaderCircle size={16} className="animate-spin text-r-gold" /> : path.emoji}</span>
                    {path.key === null ? "Hauptweg" : path.title}
                    {path.specialized && <GraduationCap size={14} className="text-r-gold" aria-label="Spezialisierung abgeschlossen" />}
                    {path.planning && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-r-gold" aria-label="wird geplant" />}
                    {selected && <motion.span layoutId="path-tab" aria-hidden="true" className="absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-r-gold shadow-[0_0_10px_var(--r-gold)]"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                </button>;
            })}
            {!full && <button type="button" onClick={() => { tick(); onNew(); }}
                className="flex shrink-0 items-center gap-1.5 pt-1 pb-3 text-[15px] font-semibold whitespace-nowrap text-r-gold transition active:opacity-60">
                <GitBranchPlus size={16} aria-hidden="true" />Neuer Zweig
            </button>}
        </div>
        {where && <p className="mt-2 px-5 text-sm text-r-muted">{where}</p>}
    </div>;
}

/** Die Abzweigung, solange es noch keinen Zweig gibt: ein Ereignis wie in einem Spiel – was Zweige sind, die Vorschläge
 *  der KI als Liste und der Weg zum eigenen Spezialgebiet. */
export function ForkCard({ course, onOpen, onLater }: { course: Course; onOpen: (option: number | null) => void; onLater: () => void }) {
    const reduceMotion = useReducedMotion();
    return <motion.section data-tut="abzweigung" initial={reduceMotion ? false : { opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="relative mt-5 overflow-hidden rounded-[1.75rem] bg-r-raised bg-[radial-gradient(circle_at_12%_0%,color-mix(in_oklab,var(--r-gold)_24%,transparent),transparent_62%)] p-5 shadow-[0_0_0_1px_color-mix(in_oklab,var(--r-gold)_35%,transparent),0_24px_50px_-30px_rgba(0,0,0,0.9)]">
        <button type="button" onClick={() => { tick(); onLater(); }} aria-label="Später" className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full text-r-muted transition active:scale-90 hit">
            <X size={17} aria-hidden="true" />
        </button>
        <motion.span className="relative grid h-12 w-12 place-items-center rounded-2xl bg-r-gold text-[#3a2a00] shadow-[0_10px_24px_-10px_var(--r-gold)]"
            initial={reduceMotion ? false : { rotate: -20, scale: 0.5 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 380, damping: 12, delay: 0.15 }}>
            <Signpost size={24} aria-hidden="true" />
            {!reduceMotion && <span className="absolute top-1/2 left-1/2"><Burst colors={["var(--r-gold)", "#ffffff"]} count={14} distance={80} delay={0.4} /></span>}
        </motion.span>
        <h3 className="mt-3 pr-8 font-display text-[1.45rem] leading-tight font-semibold text-r-ink">Die Abzweigung ist erreicht</h3>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">
            Spezialisier dich in einem eigenen Zweig – drei Regionen bis zur Meisterschaft, danach immer tiefer. Der Hauptweg läuft weiter, und du wechselst jederzeit.
        </p>
        {course.suggestions?.length
            ? <ul className="mt-3">
                {course.suggestions.map((option, index) => <motion.li key={option.title} initial={reduceMotion ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + index * 0.08 }}>
                    <button type="button" onClick={() => { tick(); onOpen(index); }} className="flex w-full items-center gap-3 border-t border-r-line/70 py-3 text-left transition active:opacity-60">
                        <span className="text-2xl leading-none" aria-hidden="true">{option.emoji}</span>
                        <span className="min-w-0 flex-1 text-[15px] font-semibold text-r-ink">{option.title}</span>
                        <ChevronRight size={18} className="shrink-0 text-r-gold" aria-hidden="true" />
                    </button>
                </motion.li>)}
            </ul>
            : course.suggesting && <div className="mt-3 flex items-center gap-2 text-sm text-r-muted"><LoaderCircle size={15} className="animate-spin text-r-gold" aria-hidden="true" /><CyclingLine lines={SUGGEST_LINES} /></div>}
        <button type="button" onClick={() => { tick(); onOpen(null); }} className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-r-gold transition active:opacity-60">
            <GitBranchPlus size={16} aria-hidden="true" />Eigenes Spezialgebiet wählen
        </button>
    </motion.section>;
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
            ? <div className="mt-1" role="radiogroup" aria-label="Vorschläge">
                {options.map((option, index) => {
                    const chosen = picked === index && !custom;
                    return <button key={option.title} type="button" role="radio" aria-checked={chosen} disabled={busy !== null}
                        onClick={() => { tick(); setPicked(index); setText(""); setProblem(null); }}
                        className="relative flex w-full items-start gap-3 border-b border-r-line/70 py-3.5 text-left transition active:opacity-70">
                        <span className="mt-0.5 text-2xl leading-none" aria-hidden="true">{option.emoji}</span>
                        <span className="min-w-0 flex-1">
                            <span className={`block text-[15px] font-semibold ${chosen ? "text-r-gold" : "text-r-ink"}`}>{option.title}</span>
                            <span className="mt-0.5 block text-sm leading-5 text-r-muted">{option.text}</span>
                        </span>
                        <span aria-hidden="true" className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition-colors ${chosen ? "border-r-gold" : "border-r-line"}`}>
                            {chosen && <motion.span layoutId="branch-pick" className="h-2.5 w-2.5 rounded-full bg-r-gold" transition={{ type: "spring", stiffness: 500, damping: 30 }} />}
                        </span>
                    </button>;
                })}
            </div>
            : <div className="mt-2 flex items-center gap-2 py-3 text-sm text-r-muted">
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
    return <section className="mt-9">
        <SectionTitle icon={<GraduationCap size={19} className="text-r-gold" aria-hidden="true" />} aside={items.length ? `${items.length}` : undefined}>Abschlüsse</SectionTitle>
        {items.length === 0
            ? <p className="mt-1.5 text-sm leading-6 text-r-muted">Noch keiner. Jede Welt hat ihren eigenen Lehrplan – wer ihn abschließt, kann danach Zweige öffnen und sich spezialisieren.</p>
            : <ul className="mt-2">
                {items.map((item) => <li key={`${item.world}-${item.title}-${item.date}`} className="flex items-center gap-3 border-b border-r-line/70 py-3 last:border-b-0">
                    <span className="text-2xl leading-none" aria-hidden="true">{item.emoji}</span>
                    <span className="min-w-0 flex-1">
                        <span className={`block text-[15px] font-semibold ${item.kind === "lehrplan" ? "text-r-gold" : "text-r-ink"}`}>{item.title}</span>
                        <span className="block text-sm text-r-muted">{item.world} · {new Date(item.date).toLocaleDateString("de-DE")}</span>
                    </span>
                </li>)}
            </ul>}
    </section>;
}
