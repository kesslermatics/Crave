"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { GraduationCap, LoaderCircle } from "lucide-react";

import { celebrate, tick, warn } from "@/lib/haptics";
import { Course } from "@/lib/reise";
import { Burst } from "@/components/reise-ui";

/**
 * Nach dem Lehrplan einer Welt (und nach jeder Spezialisierung): Wie bei einem Master wählt die Person ein Spezialgebiet.
 * Die KI hat drei vorgeschlagen; die gewählte Spezialisierung bekommt drei Regionen bis zur Meisterschaft.
 */
export function SpecializationChoice({ course, onChoose }: { course: Course; onChoose: (option: number) => Promise<void> }) {
    const reduceMotion = useReducedMotion();
    const [picked, setPicked] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const options = course.choice ?? [];
    const last = course.completed[course.completed.length - 1];
    const afterCurriculum = !last || last.kind === "lehrplan";

    async function choose() {
        if (picked === null || busy) return;
        setBusy(true);
        setError("");
        try {
            celebrate();
            await onChoose(picked);
        } catch (caught) {
            warn();
            setError(caught instanceof Error ? caught.message : "Das hat nicht geklappt.");
            setBusy(false);
        }
    }

    return <motion.div initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}
        className="relative rounded-[1.75rem] border border-r-gold/60 bg-r-raised bg-[radial-gradient(circle_at_50%_0%,color-mix(in_oklab,var(--r-gold)_20%,transparent),transparent_60%)] p-5 text-center shadow-[0_24px_60px_-28px_rgba(0,0,0,0.8)]">
        <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-full bg-r-gold text-[#3a2a00] shadow-[0_10px_26px_-8px_var(--r-gold)]">
            <GraduationCap size={28} aria-hidden="true" />
            {!reduceMotion && <span className="absolute top-1/2 left-1/2"><Burst colors={["var(--r-gold)", "#ffffff"]} count={18} distance={110} delay={0.3} /></span>}
        </span>
        <p className="mt-3 text-[11px] font-semibold tracking-[0.24em] text-r-gold uppercase">{afterCurriculum ? "Lehrplan abgeschlossen" : "Spezialisierung abgeschlossen"}</p>
        <p className="font-display text-2xl leading-tight font-semibold text-r-ink">Wähle dein Spezialgebiet</p>
        <p className="mt-1 text-sm leading-6 text-r-muted">Wie ein Master: Drei Regionen lang lernst du es bis zur Meisterschaft. Danach kannst du dich wieder neu entscheiden.</p>
        <div className="mt-4 grid gap-2 text-left" role="radiogroup" aria-label="Spezialisierungen">
            {options.map((option, index) => <button key={option.title} type="button" role="radio" aria-checked={picked === index} disabled={busy}
                onClick={() => { tick(); setPicked(index); }}
                className={`flex items-start gap-3 rounded-2xl border p-3 text-left transition active:scale-[0.99] ${picked === index ? "border-r-gold bg-r-gold/15" : "border-r-line bg-r-surface"}`}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-r-bg/50 text-2xl" aria-hidden="true">{option.emoji}</span>
                <span className="min-w-0"><span className="block text-sm font-bold text-r-ink">{option.title}</span><span className="mt-0.5 block text-xs leading-5 text-r-muted">{option.text}</span></span>
            </button>)}
        </div>
        <AnimatePresence>{error && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="alert" className="mt-3 text-sm text-r-exam">{error}</motion.p>}</AnimatePresence>
        <button type="button" onClick={choose} disabled={picked === null || busy}
            className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-r-gold text-sm font-bold text-[#3a2a00] shadow-[0_12px_28px_-12px_var(--r-gold)] transition active:scale-[0.98] disabled:opacity-40">
            {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <GraduationCap size={16} aria-hidden="true" />}
            {picked === null ? "Spezialgebiet wählen" : `Spezialisieren: ${options[picked]?.title}`}
        </button>
    </motion.div>;
}

/** Abschlüsse im Profil: jeder abgeschlossene Lehrplan und jede Spezialisierung, über alle Welten. */
export function Milestones({ items }: { items: { world: string; emoji: string; title: string; kind: "lehrplan" | "spezialisierung"; date: string }[] }) {
    return <section className="mt-7">
        <h3 className="flex items-center gap-2 font-display text-xl font-semibold"><GraduationCap size={18} className="text-r-gold" aria-hidden="true" />Abschlüsse</h3>
        {items.length === 0
            ? <p className="mt-1 text-xs leading-5 text-r-muted">Noch keiner. Jede Welt hat ihren eigenen Lehrplan – wer ihn abschließt, wählt danach eine Spezialisierung.</p>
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
