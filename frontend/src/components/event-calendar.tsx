"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { day } from "@/components/event-stage";
import { ease } from "@/components/reise-ui";
import { addDays, daysBetween } from "@/lib/event-plan";
import { tick, warn } from "@/lib/haptics";

const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const monthOf = (iso: string) => iso.slice(0, 7);
const shiftMonth = (month: string, by: number) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + by, 1)).toISOString().slice(0, 7);

/** Ein Monat zum Antippen. Die Päckchen-Tage liegen als Band darin, der Kochtag leuchtet golden. */
export function EventCalendar({ focus, start, cook, today, allowed, onPick }: {
    /** Der Monat dieses Tags steht zuerst da. */
    focus: string | null; start: string | null; cook: string | null; today: string; allowed: (iso: string) => boolean; onPick: (iso: string) => void;
}) {
    const [view, setView] = useState({ month: monthOf(focus ?? addDays(today, 1)), by: 1 });
    const first = `${view.month}-01`;
    const offset = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
    const count = daysBetween(first, `${shiftMonth(view.month, 1)}-01`);
    const turn = (by: number) => { tick(); setView({ month: shiftMonth(view.month, by), by }); };
    const arrow = "grid h-11 w-11 place-items-center rounded-full text-r-ink transition active:scale-90 disabled:opacity-25";
    return <div>
        <div className="flex items-center justify-between">
            <button type="button" onClick={() => turn(-1)} disabled={view.month <= monthOf(today)} aria-label="Vorheriger Monat" className={`-ml-2 ${arrow}`}><ChevronLeft size={22} aria-hidden="true" /></button>
            <p aria-live="polite" className="font-display text-xl font-semibold">{day(first, { month: "long", year: "numeric" })}</p>
            <button type="button" onClick={() => turn(1)} disabled={view.month >= shiftMonth(monthOf(today), 12)} aria-label="Nächster Monat" className={`-mr-2 ${arrow}`}><ChevronRight size={22} aria-hidden="true" /></button>
        </div>
        <div aria-hidden="true" className="mt-1 grid grid-cols-7 text-center text-[13px] text-r-muted">{WEEKDAYS.map((name) => <span key={name} className="py-1.5">{name}</span>)}</div>
        <div className="relative overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false} custom={view.by}>
                <motion.div key={view.month} className="grid min-h-[17.25rem] grid-cols-7 content-start" initial={{ opacity: 0, x: view.by * 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: view.by * -40 }} transition={{ duration: 0.28, ease }}>
                    {Array.from({ length: count }, (_, index) => {
                        const iso = addDays(first, index);
                        const isCook = iso === cook;
                        const inside = start !== null && cook !== null && iso >= start && iso < cook;
                        const isStart = iso === start;
                        const open = allowed(iso);
                        const column = (offset + index) % 7;
                        return <button key={iso} type="button" onClick={() => { if (!open) { warn(); return; } tick(); onPick(iso); }} aria-disabled={!open} aria-pressed={isCook || isStart}
                            aria-label={`${day(iso, { weekday: "long", day: "numeric", month: "long" })}${isCook ? ", Kochtag" : isStart ? ", erster Tag" : inside ? ", Päckchen-Tag" : ""}`}
                            style={index === 0 ? { gridColumnStart: offset + 1 } : undefined} className="relative grid h-[2.875rem] place-items-center text-[16px] tabular-nums outline-none transition-transform active:scale-90 focus-visible:ring-2 focus-visible:ring-r-accent focus-visible:ring-inset">
                            {(inside || (isCook && start !== null)) && <span aria-hidden="true" className={`absolute inset-y-[5px] bg-r-accent/22 ${isStart || column === 0 ? "rounded-l-full" : ""} ${column === 6 ? "rounded-r-full" : ""} ${isStart ? "left-[calc(50%-1.125rem)]" : "left-0"} ${isCook ? "right-1/2" : "right-0"}`} />}
                            {isCook ? <motion.span aria-hidden="true" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 17 }} className="absolute h-10 w-10 rounded-full bg-[radial-gradient(circle_at_35%_28%,#fff0b8,#f3c23f_55%,#c98a12)] shadow-[0_0_24px_2px_rgba(243,194,63,0.45)]" />
                                : isStart ? <motion.span aria-hidden="true" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 17 }} className="absolute h-9 w-9 rounded-full bg-r-accent" />
                                    : iso === today && <span aria-hidden="true" className="absolute bottom-[3px] h-1 w-1 rounded-full bg-r-muted" />}
                            <span className={`relative ${isCook ? "font-bold text-[#2a1c06]" : isStart ? "font-bold text-r-on-accent" : open || inside ? "text-r-ink" : "text-r-muted/40"}`}>{index + 1}</span>
                        </button>;
                    })}
                </motion.div>
            </AnimatePresence>
        </div>
    </div>;
}
