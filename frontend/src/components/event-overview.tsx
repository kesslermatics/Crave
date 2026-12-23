"use client";
/* eslint-disable @next/next/no-img-element -- Teller sind Data-URLs, die Jury-Figur liegt fest im Projekt */

import Link from "next/link";
import { ReactNode, useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CalendarPlus, ChevronRight, LoaderCircle, RotateCcw, Skull } from "lucide-react";

import { Hero } from "@/components/event-days";
import { OpenerStill } from "@/components/event-opener";
import { EventFrame } from "@/components/event-page";
import { ParcelStill } from "@/components/event-parcel";
import { Stage, day, hyphenate, longestWord, plural, stageOf, todayInBerlin, toneOf } from "@/components/event-stage";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { cssVars, ease, tint } from "@/components/reise-ui";
import { apiUrl, getToken, send } from "@/lib/api";
import { EventSummary, eventApi } from "@/lib/events";
import { tick } from "@/lib/haptics";

/** Alle Events: das wichtigste groß auf der Bühne, weitere als Zeile, vergangene mit ihren Tellern. */

type Entry = { event: EventSummary; stage: Stage };
/** Kochtag und Jury vor laufenden, dann kommenden Events. */
const RANK: Record<Stage["kind"], number> = { cookday: 0, jury: 1, running: 2, upcoming: 3, preparing: 4, failed: 5, finished: 6 };

function describe({ event, stage }: Entry): { line: string; action: string } {
    switch (stage.kind) {
        case "preparing": return { line: "Wird gerade vorbereitet", action: "Zuschauen" };
        case "failed": return { line: "Die Vorbereitung hat nicht geklappt", action: "Ansehen" };
        case "upcoming": return { line: `Los geht es ${stage.daysToStart === 1 ? "morgen" : `in ${stage.daysToStart} Tagen`}. Kochtag ${day(event.cook_date)}`, action: "Ansehen" };
        case "running": return {
            line: event.open_drops > 1 ? `Für ${event.open_drops} Tage darfst du noch öffnen` : event.open_drops ? "Heute wartet etwas auf dich" : stage.daysLeft === 1 ? "Alles geöffnet. Morgen wird gekocht" : `Noch ${stage.daysLeft} Tage bis zum Kochtag`,
            action: event.open_drops ? event.opener?.button ?? "Auspacken" : "Ins Regal schauen",
        };
        case "cookday": return { line: "Heute ist Kochtag", action: "In die Küche" };
        case "jury": return stage.judged ? { line: "Alle Gerichte sind bewertet", action: "Zur Abrechnung" } : { line: "Die Jury probiert", action: "In die Küche" };
        default: return { line: "", action: "Ansehen" };
    }
}

/** onPick: Die Vorschau öffnet das Event auf derselben Seite, sonst führt ein Link hin. */
function Open({ event, onPick, className, children }: { event: EventSummary; onPick?: () => void; className: string; children: ReactNode }) {
    return onPick ? <button type="button" onClick={onPick} className={className}>{children}</button> : <Link href={`/events/${event.id}`} onClick={() => tick()} className={className}>{children}</Link>;
}

function Centrepiece({ entry, onPick }: { entry: Entry; onPick?: () => void }) {
    const { event, stage } = entry;
    const tone = toneOf(event);
    const { line, action } = describe(entry);
    const index = stage.kind === "running" ? Math.max(0, stage.day - 1 - Math.max(0, event.open_drops - 1)) : 0;
    const label = String(stage.kind === "running" ? new Date(Date.parse(`${event.start_date}T12:00:00Z`) + index * 86_400_000).getUTCDate() : Number(event.start_date.slice(8, 10)));
    const kitchen = stage.kind === "cookday" || stage.kind === "jury";
    return <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} style={cssVars({ "--r-accent": tone })}>
        <Open event={event} onPick={onPick} className="group block w-full rounded-[2rem] text-center outline-none focus-visible:ring-4 focus-visible:ring-r-accent">
            {kitchen
                ? <span className="relative mx-auto block h-[min(38svh,310px)] w-full"><span aria-hidden="true" className="absolute top-1/2 left-1/2 h-60 w-60 -translate-1/2 rounded-full bg-r-gold/25 blur-3xl" />{stage.kind === "jury"
                    ? <img src="/reise/jury/cut/kuechenchef.webp" alt="" className="absolute inset-0 h-full w-full object-contain object-bottom" />
                    : <span className="absolute bottom-0 left-1/2 -ml-32 block h-64 w-64"><RevealObject scene="golden" heat={0.35} open={false} tone={tone} /></span>}</span>
                : stage.kind === "preparing" || stage.kind === "failed"
                    ? <span className={`mx-auto block aspect-square w-[min(58vw,30svh,240px)] ${stage.kind === "failed" ? "grayscale" : ""}`}><RevealObject scene="pot" heat={stage.kind === "failed" ? 0 : 0.55} open={false} tone={tone} /></span>
                    : <Hero opener={event.opener ?? null} tone={tone} index={index} label={label} lively={event.open_drops > 0} dim={event.open_drops === 0} />}
            <span lang="de" className={`mt-4 block font-display leading-[1.04] font-semibold tracking-[-0.01em] text-balance ${hyphenate} ${longestWord(event.title) > 14 ? "text-[2rem]" : "text-[2.3rem]"}`}>{event.title}</span>
            <span className="mt-2 block text-[16px] leading-6 text-balance text-r-muted">{line}</span>
            <span className={`mx-auto mt-5 flex min-h-14 w-full max-w-sm items-center justify-center rounded-full px-7 text-base font-bold transition group-active:scale-[0.97] ${kitchen || event.open_drops > 0 ? "bg-r-accent text-r-on-accent shadow-[0_16px_40px_-14px_var(--r-accent)]" : "border border-r-line bg-r-raised text-r-ink"}`}>{action}</span>
        </Open>
    </motion.div>;
}

export function Overview({ events, today, isAdmin, onPick }: { events: EventSummary[]; today: string; isAdmin: boolean; onPick?: (event: EventSummary) => void }) {
    const entries = events.map((event): Entry => ({ event, stage: stageOf(event, today) }));
    const active = entries.filter(({ stage }) => stage.kind !== "finished").sort((a, b) => RANK[a.stage.kind] - RANK[b.stage.kind] || a.event.cook_date.localeCompare(b.event.cook_date));
    const past = entries.filter(({ stage }) => stage.kind === "finished").sort((a, b) => b.event.cook_date.localeCompare(a.event.cook_date));
    const [first, ...more] = active;
    const pick = (event: EventSummary) => onPick && (() => { tick(); onPick(event); });
    return <>
        <h1 className="sr-only">Eure Events</h1>
        {first ? <Centrepiece entry={first} onPick={pick(first.event)} />
            : <div className="pt-4 text-center">
                <span className="mx-auto block aspect-square w-[min(56vw,30svh,240px)]"><RevealObject scene="golden" heat={0} open={false} tone="#f0a24a" /></span>
                <p className="mt-4 font-display text-[1.9rem] leading-tight font-semibold text-balance">{past.length ? "Gerade läuft nichts" : "Noch kein Event"}</p>
                <p className="mx-auto mt-2 max-w-xs text-[16px] leading-6 text-balance text-r-muted">{isAdmin ? "Such einen Tag aus, den Rest denkt sich Crave aus." : "Sobald dich jemand einlädt, darfst du hier jeden Tag eine Zutat auspacken."}</p>
            </div>}
        {more.length > 0 && <section className="mt-12" aria-labelledby="more-title">
            <h2 id="more-title" className="font-display text-2xl font-semibold">Läuft auch</h2>
            <ul className="mt-2">{more.map((entry) => {
                const tone = toneOf(entry.event);
                const label = String(Number(entry.event.cook_date.slice(8, 10)));
                return <li key={entry.event.id} className="border-b border-r-line/70 last:border-b-0"><Open event={entry.event} onPick={pick(entry.event)} className="flex w-full items-center gap-4 py-4 text-left transition active:opacity-70">
                    <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full" style={{ background: tint(tone, 34) }}>{entry.stage.kind === "cookday" || entry.stage.kind === "jury" ? <span className="block h-14 w-14"><RevealObject scene="golden" heat={0} open={false} tone={tone} /></span> : entry.event.opener ? <OpenerStill opener={entry.event.opener} index={0} label={label} className="w-12 text-[0.6rem]" /> : <ParcelStill tone={tone} index={0} label={label} className="h-12 w-12" />}</span>
                    <span className="min-w-0 flex-1"><span className="block font-display text-[1.25rem] leading-tight font-semibold break-words">{entry.event.title}</span><span className="mt-0.5 block text-[15px] leading-5 text-r-muted">{describe(entry).line}</span></span>
                    <ChevronRight size={20} className="shrink-0 text-r-muted" aria-hidden="true" />
                </Open></li>;
            })}</ul>
        </section>}
        {isAdmin && <Link href="/admin" className="mt-8 flex min-h-14 items-center justify-center gap-2 text-[15px] font-semibold text-r-accent transition active:scale-[0.97]"><CalendarPlus size={18} aria-hidden="true" />Neues Event planen</Link>}
        {past.length > 0 && <section className="mt-10" aria-labelledby="past-title">
            <h2 id="past-title" className="font-display text-2xl font-semibold">Schon gekocht</h2>
            <ul className="mt-2">{past.map(({ event }) => <li key={event.id} className="border-b border-r-line/70 last:border-b-0"><Open event={event} onPick={pick(event)} className="flex w-full items-center gap-4 py-4 text-left transition active:opacity-70">
                <Plates event={event} />
                <span className="min-w-0 flex-1">
                    <span className="block font-display text-[1.25rem] leading-tight font-semibold break-words">{event.title}</span>
                    <span className="mt-0.5 block text-[15px] leading-5 text-r-muted">{day(event.cook_date, { day: "numeric", month: "long", year: "numeric" })}</span>
                    {typeof event.penalty_earned === "number" && <span className="block text-[15px] leading-5 text-r-muted">{event.penalty_earned < 0 ? "−" : ""}{plural(Math.abs(event.penalty_earned), "Strafpunkt", "Strafpunkte")}</span>}
                </span>
                <ChevronRight size={20} className="shrink-0 text-r-muted" aria-hidden="true" />
            </Open></li>)}</ul>
        </section>}
    </>;
}

/** Bis zu drei Teller, leicht übereinander geschoben. */
function Plates({ event }: { event: EventSummary }) {
    const plates = (event.plates ?? []).slice(0, 3);
    if (!plates.length) return <span aria-hidden="true" className="grid h-16 w-[6.5rem] shrink-0 place-items-center"><span className="block h-14 w-14"><RevealObject scene="cloche" heat={0} open={false} tone={toneOf(event)} /></span></span>;
    return <span aria-hidden="true" className="relative block h-16 w-[6.5rem] shrink-0">{plates.map((plate, index) => <span key={index} className="absolute top-0 block h-16 w-16 rounded-full bg-[#f3efe6] p-[3px] shadow-[0_8px_16px_-6px_rgba(0,0,0,0.8)]" style={{ left: plates.length === 1 ? "20%" : `${(index / (plates.length - 1)) * 2.5}rem`, zIndex: plates.length - index }}><img src={plate} alt="" className="h-full w-full rounded-full object-cover" /></span>)}</span>;
}

export function OverviewTop({ children }: { children?: ReactNode }) {
    return <>{children}<span className="mr-auto" /><Link href="/handicaps" className="-mr-2 flex min-h-11 items-center gap-1.5 px-2 font-semibold text-r-muted transition active:scale-95"><Skull size={17} aria-hidden="true" />Handicaps</Link></>;
}

export function LiveOverview() {
    const [data, setData] = useState<{ events: EventSummary[]; today: string } | null>(null);
    const [isAdmin, setIsAdmin] = useState(false);
    const [error, setError] = useState("");
    const load = useCallback(() => {
        eventApi<EventSummary[]>("/events").then((events) => { setData({ events, today: todayInBerlin() }); setError(""); }).catch((caught: Error) => setError(caught.message));
    }, []);
    useEffect(() => {
        load();
        send(`${apiUrl}/auth/me`, { headers: { Authorization: `Bearer ${getToken()}` } }).then((response) => response.json()).then((me) => setIsAdmin(Boolean(me.is_admin))).catch(() => undefined);
        // Jeden Tag darf etwas Neues geöffnet werden: beim Zurückkehren in die App frisch laden.
        const onVisible = () => { if (document.visibilityState === "visible") load(); };
        document.addEventListener("visibilitychange", onVisible);
        return () => document.removeEventListener("visibilitychange", onVisible);
    }, [load]);
    const main = data?.events.find((event) => event.phase !== "finished");
    return <EventFrame tone={main ? toneOf(main) : "#f0a24a"} top={<OverviewTop />}>
        {data ? <Overview events={data.events} today={data.today} isAdmin={isAdmin} />
            : error ? <div role="alert" className="mt-24 text-center">
                <p className="font-display text-[1.4rem] leading-snug font-semibold text-balance">{error}</p>
                <button type="button" onClick={() => { tick(); setError(""); load(); }} className="mx-auto mt-4 flex min-h-12 items-center gap-2 px-5 text-[15px] font-semibold text-r-accent"><RotateCcw size={16} aria-hidden="true" />Erneut versuchen</button>
            </div> : <div className="grid h-[60svh] place-items-center"><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></div>}
    </EventFrame>;
}
