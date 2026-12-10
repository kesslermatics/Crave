"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BookOpen, Camera, ChevronLeft, Fingerprint, LucideIcon, ScrollText, ShieldCheck, Timer, Trophy } from "lucide-react";

import { Point } from "@/components/reise-map";
import { DiveLayer } from "@/components/reise-station";
import { HoldButton, ease, tint } from "@/components/reise-ui";

/** Was in einer Regionsprüfung gilt (docs/reise.md). Theorie, Zeit und strenge Jury kommen mit Phase 3. */
const EXAM_RULES: { icon: LucideIcon; text: string }[] = [
    { icon: ScrollText, text: "Keine Schritt-für-Schritt-Anleitung – nur Zutaten, Ziel und drei Hinweise." },
    { icon: BookOpen, text: "Theorie-Teil: 4 Fragen aus der Region, bevor du kochst." },
    { icon: Camera, text: "2 Pflicht-Zwischenfotos." },
    { icon: Timer, text: "Eine Zeitvorgabe." },
    { icon: ShieldCheck, text: "Bestanden ab 60 Punkten – und kein Kriterium unter 4." },
];

/** Vor der Prüfung: Wer prüft, was gilt, was es bringt. Beginnen nur durch Gedrückthalten – es geht um etwas. */
export function ExamIntro({ origin, radius, regionNumber, regionName, quote, note, onClose, onStart }: {
    origin: Point; radius: number; regionNumber: number; regionName: string; quote: string;
    /** Hinweis unter den Regeln, z. B. dass etwas noch nicht gilt. */
    note?: string;
    onClose: () => void; onStart: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const stagger = (index: number) => ({ initial: { opacity: 0, x: -14 }, animate: { opacity: 1, x: 0 }, transition: { delay: 0.55 + index * 0.09, duration: 0.45, ease } });

    return <motion.div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={`Prüfung: ${regionName}`}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${tint("var(--r-exam)", 42)}, var(--r-bg) 62%)`} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto w-full max-w-xl px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
                <button type="button" onClick={onClose} aria-label="Zurück zur Karte" className="grid h-11 w-11 place-items-center rounded-full border border-r-line bg-r-raised/80 text-r-ink shadow-md backdrop-blur transition active:scale-90">
                    <ChevronLeft size={22} aria-hidden="true" />
                </button>

                <div className="relative mx-auto mt-2 grid h-48 w-48 place-items-center">
                    <motion.span aria-hidden="true" className="absolute inset-0 rounded-full opacity-70 [mask-image:radial-gradient(circle,black_30%,transparent_70%)]"
                        style={{ background: "repeating-conic-gradient(from 0deg, var(--r-gold) 0deg 4deg, transparent 4deg 18deg)" }}
                        animate={reduceMotion ? undefined : { rotate: 360 }} transition={{ duration: 40, repeat: Infinity, ease: "linear" }} />
                    <motion.span initial={reduceMotion ? false : { scale: 0.4, rotate: -45, opacity: 0 }} animate={{ scale: 1, rotate: 45, opacity: 1 }} transition={{ delay: 0.35, type: "spring", stiffness: 220, damping: 15 }}
                        className="grid h-24 w-24 place-items-center rounded-[1.8rem] border-4 border-r-gold bg-[linear-gradient(135deg,var(--r-exam),color-mix(in_oklab,var(--r-exam)_55%,black))] shadow-[0_20px_50px_-10px_var(--r-exam)]">
                        <ScrollText size={40} className="-rotate-45 text-white" aria-hidden="true" />
                    </motion.span>
                </div>

                <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45, duration: 0.5, ease }} className="text-center">
                    <p className="text-[11px] font-semibold tracking-[0.24em] text-r-exam uppercase">Regionsprüfung · Region {regionNumber}</p>
                    <h1 className="mt-1 font-display text-[2.6rem] leading-none font-semibold text-r-ink">{regionName}</h1>
                </motion.div>

                {quote && <motion.figure {...stagger(0)} className="mt-7 rounded-[1.75rem] border border-r-line bg-r-surface p-5">
                    <blockquote className="font-display text-xl leading-snug text-r-ink italic">„{quote}“</blockquote>
                    <figcaption className="mt-2 text-sm font-semibold text-r-muted">— Der Prüfungsausschuss</figcaption>
                </motion.figure>}

                <ul className="mt-5 space-y-2">
                    {EXAM_RULES.map((rule, index) => {
                        const Icon = rule.icon;
                        return <motion.li key={rule.text} {...stagger(index + 1)} className="flex items-start gap-3 rounded-2xl bg-r-surface px-4 py-3">
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-r-exam/15 text-r-exam"><Icon size={15} aria-hidden="true" /></span>
                            <span className="text-sm leading-6 text-r-ink">{rule.text}</span>
                        </motion.li>;
                    })}
                </ul>

                <motion.div {...stagger(EXAM_RULES.length + 1)} className="mt-5">
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-r-muted uppercase">Wenn du bestehst</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                        {[`Tor zu Region ${regionNumber + 1}`, "XP ×3", `Siegel „${regionName}“`].map((reward) => <span key={reward} className="flex items-center gap-1.5 rounded-full bg-r-gold/15 px-3 py-1.5 text-sm font-semibold text-r-ink"><Trophy size={14} className="text-r-gold" aria-hidden="true" />{reward}</span>)}
                    </div>
                </motion.div>

                {note && <p className="mt-6 rounded-2xl border border-dashed border-r-line px-4 py-3 text-sm leading-6 text-r-muted">{note}</p>}

                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.5, ease }} className="mt-6">
                    <HoldButton onComplete={onStart} className="flex min-h-16 w-full items-center justify-center gap-2.5 rounded-full bg-r-exam text-[15px] font-bold text-white shadow-[0_16px_40px_-14px_var(--r-exam)]">
                        <Fingerprint size={22} aria-hidden="true" />Gedrückt halten, um zu beginnen
                    </HoldButton>
                </motion.div>
            </div>
        </motion.div>
    </motion.div>;
}
