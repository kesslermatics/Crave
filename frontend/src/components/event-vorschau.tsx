"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { LoaderCircle, RotateCcw, SendHorizontal } from "lucide-react";

import { BackToEvents, EventFrame, EventPage } from "@/components/event-page";
import { Overview } from "@/components/event-overview";
import { Part, loadReplay, useReplay } from "@/components/event-replay";
import { toneOf } from "@/components/event-stage";
import { CyclingLine } from "@/components/reise-ui";
import { EventDetail, EventSummary, Opener, eventApi } from "@/lib/events";
import { success, tick } from "@/lib/haptics";

/**
 * Versteckte Vorschau des neuen Event-Looks: dieselben Seiten wie im echten Event, gespielt mit dem letzten abgeschlossenen.
 * Alles bleibt auf dem Gerät (event-replay.ts). Nur der eingetippte Anlass geht an die KI.
 */

type Tab = "all" | Part;
const TABS = [["all", "Übersicht"], ["days", "Päckchen"], ["kitchen", "Kochtag"]] as const;

export function EventVorschau() {
    const [loaded, setLoaded] = useState<{ source: EventDetail; past: EventSummary[] } | null | undefined>(undefined);
    const [error, setError] = useState("");
    const [tab, setTab] = useState<Tab>("all");
    const [round, setRound] = useState(0);
    const [opener, setOpener] = useState<Opener | null>(null);
    const [occasion, setOccasion] = useState("");
    useEffect(() => { loadReplay().then(setLoaded).catch((reason: Error) => setError(reason.message)); }, []);
    const source = useMemo(() => loaded ? { ...loaded.source, opener, title: occasion || loaded.source.title } : null, [loaded, opener, occasion]);
    function go(next: Tab) { tick(); setTab(next); setRound(round + 1); window.scrollTo({ top: 0 }); }
    return <EventFrame tone={source ? toneOf(source) : "#f0a24a"} top={<>
        <BackToEvents />
        {TABS.map(([key, label]) => <button key={key} type="button" aria-pressed={tab === key} onClick={() => go(key)} className={`min-h-11 px-2.5 font-semibold transition-colors ${tab === key ? "text-r-accent" : "text-r-muted"}`}>{label}</button>)}
        <button type="button" onClick={() => go(tab)} aria-label="Von vorn" className="-mr-2 ml-auto grid h-11 w-11 shrink-0 place-items-center rounded-full text-r-muted transition active:scale-90"><RotateCcw size={18} aria-hidden="true" /></button>
    </>}>
        {error ? <p role="alert" className="mt-20 text-center text-[15px]">{error}</p>
            : loaded === undefined ? <div className="grid h-[60svh] place-items-center"><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></div>
                : !loaded || !source ? <p className="mt-20 text-center text-[15px] leading-6 text-r-muted">Für die Vorschau braucht es ein abgeschlossenes Event oder ein paar Zutaten in der Reise.</p>
                    : <>
                        {(tab === "all" || tab === "days") && <TryOpener opener={opener} onOpener={(next, title) => { setOpener(next); setOccasion(title); setRound(round + 1); }} />}
                        <Replay key={`${tab}-${round}`} source={source} past={loaded.past} tab={tab} onGo={go} />
                    </>}
    </EventFrame>;
}

function Replay({ source, past, tab, onGo }: { source: EventDetail; past: EventSummary[]; tab: Tab; onGo: (tab: Tab) => void }) {
    // Jede Runde ist ein eigenes Event, damit abgehakte Zutaten und gesehene Momente nicht hängen bleiben.
    const [fresh] = useState(() => ({ ...source, id: `vorschau-${Date.now()}` }));
    const { event, actions } = useReplay(fresh, tab === "all" ? "days" : tab);
    useEffect(() => () => { localStorage.removeItem(`crave_event_seen_${fresh.id}`); localStorage.removeItem(`crave_event_ticks_${fresh.id}`); }, [fresh]);
    if (tab !== "all") return <EventPage event={event} actions={actions} cartSource="Vorschau" preview={{ onCook: () => onGo("kitchen") }} />;
    const running: EventSummary = { id: event.id, title: event.title, status: "active", start_date: event.start_date, cook_date: event.cook_date, is_cook_day: false, open_drops: 1, phase: "cooking", opener: event.opener };
    return <div className="mt-2"><Overview events={[running, ...past]} today={event.today} isAdmin={false} onPick={(picked) => onGo(picked.id === running.id ? "days" : "done")} /></div>;
}

/* ---------------------------------------------------------------- Nur in der Vorschau: einen Anlass eintippen, die KI denkt sich etwas aus */

const OCCASIONS = [{ title: "Osterbrunch", date: "2027-03-28" }, { title: "Silvester", date: "2026-12-31" }, { title: "Einfach Abendessen", date: "2027-01-13" }];
const INVENTING = ["Die KI denkt sich etwas aus …", "Das Bild wird gemalt …", "Gleich steht es auf dem Podest …"] as const;

function TryOpener({ opener, onOpener }: { opener: Opener | null; onOpener: (opener: Opener | null, occasion: string) => void }) {
    const [text, setText] = useState("");
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const used = useRef(new Map<string, string[]>());  // je Anlass: Ein zweiter Versuch bringt etwas anderes
    async function invent(title: string, date?: string) {
        if (busy || title.trim().length < 3) return;
        tick(); setBusy(title); setError("");
        const name = title.trim(), before = used.current.get(name.toLowerCase()) ?? [];
        try {
            // Ein getippter Anlass geht ohne Datum raus: Mit einem erfundenen Tag im Dezember wurde aus Thanksgiving ein Adventskalender.
            const next = await eventApi<Opener>("/admin/events/opener", { method: "POST", body: { title: name, cook_date: date ?? null, used: before.slice(-8) } });
            used.current.set(name.toLowerCase(), [...before, next.name]);
            success(); setText(""); onOpener(next, name);
        } catch (caught) { setError((caught as Error).message); } finally { setBusy(""); }
    }
    function submit(event: FormEvent) { event.preventDefault(); void invent(text); }
    return <section className="mt-2 border-y border-r-line/70 py-3" aria-label="Anlass ausprobieren">
        {busy ? <div className="flex min-h-[5.75rem] flex-col items-center justify-center gap-2 text-center" role="status"><LoaderCircle size={22} className="animate-spin text-r-accent" aria-hidden="true" /><CyclingLine lines={INVENTING} every={6000} className="text-[15px] text-r-muted" /></div> : <>
            <form onSubmit={submit} className="flex items-center gap-2">
                <input value={text} onChange={(event) => setText(event.target.value)} maxLength={200} placeholder="Welcher Anlass?" aria-label="Anlass für ein Event" enterKeyHint="go" className="h-12 min-w-0 flex-1 rounded-full border border-r-line bg-r-surface px-5 text-base text-r-ink outline-none placeholder:text-r-muted/70 focus:border-r-accent" />
                <button type="submit" disabled={text.trim().length < 3} aria-label="Ausdenken lassen" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-r-accent text-r-on-accent transition active:scale-90 disabled:opacity-40"><SendHorizontal size={18} aria-hidden="true" /></button>
            </form>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 text-sm text-r-muted">{opener
                ? <><span className="py-2.5 text-r-ink">{opener.name}</span><button type="button" onClick={() => { tick(); onOpener(null, ""); }} className="min-h-11 underline decoration-r-line underline-offset-4">Zurück zum Päckchen</button></>
                : OCCASIONS.map((occasion) => <button key={occasion.title} type="button" onClick={() => void invent(occasion.title, occasion.date)} className="min-h-11 underline decoration-r-line underline-offset-4 active:opacity-60">{occasion.title}</button>)}</div>
        </>}
        {error && <p role="alert" className="pb-1 text-sm leading-5 text-r-exam">{error}</p>}
    </section>;
}
