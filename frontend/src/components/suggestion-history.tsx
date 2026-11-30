"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, History, Layers, Plus } from "lucide-react";

import { apiUrl } from "@/lib/api";
import { tick } from "@/lib/haptics";

type SearchHistory = { id: string; title: string; created_at: string; updated_at: string; iteration_count: number };
type Group = { label: string; items: SearchHistory[] };

const ease = [0.22, 1, 0.36, 1] as const;
const timeFormat = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const weekdayFormat = new Intl.DateTimeFormat("de-DE", { weekday: "long" });
const dateFormat = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", year: "numeric" });
const relativeFormat = new Intl.RelativeTimeFormat("de-DE", { numeric: "auto" });

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
const dayDistance = (date: Date, now: Date) => Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

/** Sortiert nach letzter Aktivität und fasst nach Tagen zusammen: Heute, Gestern, Diese Woche, Früher. */
function groupByDay(items: SearchHistory[], now: Date): Group[] {
    const groups: Group[] = [{ label: "Heute", items: [] }, { label: "Gestern", items: [] }, { label: "Diese Woche", items: [] }, { label: "Früher", items: [] }];
    const sorted = [...items].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    for (const item of sorted) {
        const days = dayDistance(new Date(item.updated_at), now);
        groups[days <= 0 ? 0 : days === 1 ? 1 : days < 7 ? 2 : 3].items.push(item);
    }
    return groups.filter((group) => group.items.length > 0);
}

function whenLabel(value: string, now: Date) {
    const date = new Date(value);
    const days = dayDistance(date, now);
    if (days <= 0) {
        const minutes = Math.round((now.getTime() - date.getTime()) / 60_000);
        if (minutes < 1) return "Gerade eben";
        if (minutes < 60) return relativeFormat.format(-minutes, "minute");
        return `Heute, ${timeFormat.format(date)}`;
    }
    if (days === 1) return `Gestern, ${timeFormat.format(date)}`;
    if (days < 7) return `${weekdayFormat.format(date)}, ${timeFormat.format(date)}`;
    return dateFormat.format(date);
}

type Loaded = { items: SearchHistory[]; now: Date };

export function SuggestionHistory() {
    const [data, setData] = useState<Loaded | null>(null);
    const [error, setError] = useState("");

    const load = useCallback((signal?: AbortSignal) => {
        const token = sessionStorage.getItem("crave_access_token");
        fetch(`${apiUrl}/ai/suggestion-history`, { headers: { Authorization: `Bearer ${token}` }, signal })
            .then(async (response) => { if (!response.ok) throw new Error("Der Verlauf konnte nicht geladen werden."); return response.json(); })
            .then((items: SearchHistory[]) => { setData({ items, now: new Date() }); setError(""); })
            .catch((caught) => { if ((caught as Error).name !== "AbortError") setError(caught instanceof Error ? caught.message : "Der Verlauf konnte nicht geladen werden."); });
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        load(controller.signal);
        return () => controller.abort();
    }, [load]);

    const groups = useMemo(() => data ? groupByDay(data.items, data.now) : [], [data]);
    const summary = !data ? "" : data.items.length === 0 ? "Noch keine Suchen" : `${data.items.length} ${data.items.length === 1 ? "Suche" : "Suchen"} – tippe eine an, um weiterzumachen`;
    const view = error && !data ? "error" : !data ? "loading" : data.items.length === 0 ? "empty" : "list";

    return <MotionConfig reducedMotion="user">
        <main className="flex-1 bg-linen">
            <div className="mx-auto w-full max-w-2xl px-5 pt-3 pb-[calc(8rem+env(safe-area-inset-bottom))] sm:px-8 sm:pt-8">
                <Link href="/" onClick={tick} className="-ml-2 flex h-10 w-fit items-center gap-0.5 rounded-full pr-3 pl-1 text-sm font-semibold text-caramel transition active:scale-95 active:bg-caramel/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40">
                    <ChevronLeft size={20} strokeWidth={2.25} aria-hidden="true" />Start
                </Link>

                <header className="mt-3 motion-safe:animate-page-in">
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-caramel">DEINE SUCHEN</p>
                    <h1 className="mt-1 text-[2.5rem] leading-none font-semibold tracking-[-0.05em] text-espresso sm:text-5xl">Verlauf</h1>
                    <p className="mt-3 h-5 text-sm text-bark" aria-live="polite">{summary}</p>
                </header>

                <AnimatePresence mode="wait" initial={false}>
                    {view === "error" && <motion.div key="error" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease }} role="alert" className="mt-7 rounded-[1.75rem] bg-red-50 px-5 py-5 text-sm text-red-800">
                        <p className="font-medium">{error}</p>
                        <button type="button" onClick={() => { tick(); setError(""); load(); }} className="mt-3 rounded-full bg-white px-4 py-2 text-sm font-semibold text-red-800 ring-1 ring-red-200 transition active:scale-95">Erneut versuchen</button>
                    </motion.div>}

                    {view === "loading" && <ListSkeleton key="loading" />}

                    {view === "empty" && <motion.div key="empty" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease }} className="mt-20 text-center">
                        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-cream text-caramel"><History size={26} strokeWidth={1.75} aria-hidden="true" /></span>
                        <h2 className="mt-5 text-xl font-semibold tracking-[-0.03em] text-espresso">Noch keine Suchen</h2>
                        <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-bark">Sobald du Crave nach Ideen fragst, findest du deine Suchen hier wieder – mit allen Runden.</p>
                        <Link href="/" onClick={tick} className="mt-6 inline-flex items-center gap-1.5 rounded-full bg-caramel px-5 py-2.5 text-sm font-semibold text-white shadow-[0_8px_20px_-8px_rgba(153,97,48,0.6)] transition hover:bg-espresso active:scale-95"><Plus size={16} strokeWidth={2.5} aria-hidden="true" />Neue Suche starten</Link>
                    </motion.div>}

                    {view === "list" && data && <motion.div key="list" className="mt-7 space-y-7">
                        {groups.map((group, groupIndex) => {
                            // Fortlaufende Verzögerung über alle Gruppen hinweg, gedeckelt, damit lange Listen nicht ewig nachlaufen.
                            const offset = groups.slice(0, groupIndex).reduce((sum, previous) => sum + previous.items.length, 0) + groupIndex;
                            return <motion.section key={group.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease, delay: Math.min(offset, 10) * 0.04 }} aria-labelledby={`history-group-${groupIndex}`}>
                                <h2 id={`history-group-${groupIndex}`} className="flex items-center gap-2 px-1 text-[11px] font-semibold tracking-[0.14em] text-bark/75">
                                    {group.label.toUpperCase()}<span className="font-medium tracking-normal text-bark/50">{group.items.length}</span>
                                </h2>
                                <ul className="mt-2.5 overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(66,52,33,0.04)] ring-1 ring-espresso/[0.07]">
                                    {group.items.map((item) => <HistoryRow key={item.id} item={item} now={data.now} />)}
                                </ul>
                            </motion.section>;
                        })}
                    </motion.div>}
                </AnimatePresence>
            </div>
        </main>
    </MotionConfig>;
}

function HistoryRow({ item, now }: { item: SearchHistory; now: Date }) {
    const rounds = `${item.iteration_count} ${item.iteration_count === 1 ? "Runde" : "Runden"}`;
    return <li className="group/row relative">
        {/* Eingerückte Trennlinie wie bei iOS-Listen: beginnt erst nach dem Symbol. */}
        <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 left-[4.25rem] h-px bg-espresso/[0.07] group-first/row:hidden" />
        <Link href={`/?history=${item.id}`} onClick={tick} aria-label={`${item.title}, ${rounds}, fortsetzen`}
            className="group flex items-center gap-3.5 px-4 py-3.5 transition-colors duration-500 select-none [-webkit-touch-callout:none] hover:bg-linen/60 focus-visible:bg-linen focus-visible:outline-none active:bg-espresso/[0.04] active:duration-0">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-cream/80 text-caramel transition-transform duration-200 group-active:scale-90" aria-hidden="true"><History size={18} strokeWidth={2} /></span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-espresso">{item.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-bark/75">
                    <span>{whenLabel(item.updated_at, now)}</span>
                    <span className="text-bark/40" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1"><Layers size={12} strokeWidth={2.25} className="text-caramel" aria-hidden="true" />{rounds}</span>
                </span>
            </span>
            <ChevronRight size={18} strokeWidth={2} className="shrink-0 text-bark/40 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
    </li>;
}

function ListSkeleton() {
    return <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.15 } }} transition={{ duration: 0.3, delay: 0.15 }} className="mt-7" role="status" aria-label="Verlauf wird geladen…">
        <div className="motion-safe:animate-shimmer" aria-hidden="true">
            <div className="ml-1 h-2.5 w-20 rounded-full bg-espresso/[0.07]" />
            <div className="mt-3 overflow-hidden rounded-2xl bg-white ring-1 ring-espresso/[0.07]">
                {[64, 46, 56, 40].map((width) => <div key={width} className="flex items-center gap-3.5 px-4 py-3.5">
                    <span className="h-10 w-10 shrink-0 rounded-xl bg-espresso/[0.06]" />
                    <span className="flex-1">
                        <span className="block h-3.5 rounded-full bg-espresso/[0.07]" style={{ width: `${width}%` }} />
                        <span className="mt-2 block h-2.5 w-1/3 rounded-full bg-espresso/[0.05]" />
                    </span>
                </div>)}
            </div>
        </div>
    </motion.div>;
}
