"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ChevronLeft, LoaderCircle, RotateCcw, Trash2 } from "lucide-react";

import { CookDay } from "@/components/event-cookday";
import { EventTitle, ParcelDays } from "@/components/event-days";
import { day, stageOf, toneOf } from "@/components/event-stage";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { CyclingLine, HoldButton, cssVars, ease, tint } from "@/components/reise-ui";
import { useDarkChrome } from "@/lib/dark-chrome";
import { EventActions, EventDetail, Revealed, eventApi } from "@/lib/events";
import { tick, warn } from "@/lib/haptics";

/** Der dunkle Rahmen aller Event-Seiten, oben eingefärbt mit der Farbe des Events. */
export function EventFrame({ tone, top, children }: { tone: string; top: ReactNode; children: ReactNode }) {
    useDarkChrome();
    return <MotionConfig reducedMotion="user">
        <main className="reise relative min-h-dvh flex-1 bg-r-bg text-r-ink" style={cssVars({ "--r-accent": tone })}>
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[70svh]" style={{ background: `radial-gradient(ellipse 100% 70% at 50% 0%, ${tint(tone, 38)}, transparent 75%)` }} />
            <div className="relative mx-auto max-w-2xl px-5 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
                <div className="flex min-h-12 items-center gap-1 text-[15px]">{top}</div>
                {children}
            </div>
        </main>
    </MotionConfig>;
}

export function BackToEvents() {
    return <Link href="/events" aria-label="Zurück zu den Events" className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-r-muted transition active:scale-90"><ChevronLeft size={22} aria-hidden="true" /></Link>;
}

/** Ein Event in seinem Zustand: wird vorbereitet, Päckchen-Tage oder Kochtag. Die Vorschau spielt genau diese Seite mit nachgespielten Aktionen. */
export function EventPage({ event, actions, cartSource, preview }: { event: EventDetail; actions: EventActions; cartSource: string; preview?: { onCook: () => void } }) {
    const tone = toneOf(event);
    const stage = stageOf(event, event.today);
    if (stage.kind === "preparing") return <Preparing event={event} tone={tone} />;
    if (stage.kind === "failed") return <>
        <EventTitle meta={["Die Vorbereitung hat nicht geklappt"]}>{event.title}</EventTitle>
        <p className="mx-auto mt-8 max-w-sm text-center text-[16px] leading-7 text-balance">{event.progress || "Beim Vorbereiten ist etwas schiefgelaufen."}</p>
    </>;
    if (stage.kind === "upcoming" || stage.kind === "running") return <ParcelDays event={event} stage={stage} actions={actions} tone={tone} cartSource={cartSource} preview={preview} />;
    return <CookDay event={event} actions={actions} tone={tone} />;
}

const PREPARING = ["Die Gerichte werden ausgesucht …", "Die Zutaten werden auf die Tage verteilt …", "Es wird eingepackt …", "Nichts wird verraten …"] as const;

function Preparing({ event, tone }: { event: EventDetail; tone: string }) {
    return <div role="status">
        <EventTitle meta={[`Los geht es am ${day(event.start_date, { weekday: "long", day: "numeric", month: "long" })}`, `Kochtag ${day(event.cook_date)}`]}>{event.title}</EventTitle>
        <motion.div className="mx-auto mt-8 aspect-square w-[min(66vw,34svh,280px)]" animate={{ rotate: [-0.8, 0.8, -0.8] }} transition={{ duration: 0.5, repeat: Infinity }}><RevealObject scene="pot" heat={0.6} open={false} tone={tone} /></motion.div>
        <p className="mt-6 text-center font-display text-[1.4rem] leading-snug font-semibold text-balance">{event.progress || "Das Event wird vorbereitet"}</p>
        <div className="mt-2 text-center"><CyclingLine lines={PREPARING} every={4200} className="text-[15px] text-r-muted" /></div>
        <p className="mx-auto mt-8 max-w-xs text-center text-sm leading-6 text-balance text-r-muted">Das dauert ein paar Minuten. Du kannst die Seite ruhig verlassen.</p>
    </div>;
}

/** Löschen gilt für alle, deshalb erst die Erklärung, dann gedrückt halten. */
function DeleteEvent({ onDelete }: { onDelete: () => Promise<void> }) {
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const panel = useRef<HTMLDivElement>(null);
    /** Die Rückfrage klappt ganz unten auf, dort läge sie sonst unter der Menüleiste. */
    const show = () => panel.current?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    async function run() {
        setBusy(true); setError("");
        try { await onDelete(); } catch (caught) { warn(); setError((caught as Error).message); setBusy(false); }
    }
    return <div className="mt-16"><AnimatePresence mode="wait" initial={false}>{asking
        ? <motion.div key="ask" ref={panel} onAnimationStart={show} role="group" aria-label="Event löschen" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.25, ease }} className="border-t border-r-line pt-6 text-center">
            <h2 className="font-display text-2xl font-semibold">Event für alle löschen?</h2>
            <p className="mx-auto mt-2 max-w-sm text-[15px] leading-6 text-balance text-r-muted">Zutaten, Gerichte, Fotos und Fragen sind dann bei allen weg. Das lässt sich nicht zurückholen.</p>
            {error && <p role="alert" className="mt-2 text-sm text-r-exam">{error}</p>}
            <HoldButton key={String(busy)} onComplete={() => void run()} className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-[#b3343a] px-6 text-[15px] font-bold text-white">{busy ? <LoaderCircle size={19} className="animate-spin" aria-label="Wird gelöscht" /> : "Halten und endgültig löschen"}</HoldButton>
            <button type="button" onClick={() => { tick(); setAsking(false); }} disabled={busy} className="mt-1 min-h-12 px-6 text-[15px] font-semibold text-r-ink">Behalten</button>
        </motion.div>
        : <motion.div key="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} className="flex justify-center"><button type="button" onClick={() => { tick(); setAsking(true); }} className="flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-r-muted transition active:scale-95"><Trash2 size={16} aria-hidden="true" />Event löschen</button></motion.div>}</AnimatePresence></div>;
}

/* ---------------------------------------------------------------- Live vom Server */

const POLL_MS = 4000;

/** Lädt das Event, fragt alle paar Sekunden nach Neuem und reicht jede Aktion an den Server weiter. */
export function LiveEvent({ eventId }: { eventId: string }) {
    const router = useRouter();
    const [event, setEvent] = useState<EventDetail | null>(null);
    const [error, setError] = useState("");
    /** Serveruhr minus Geräteuhr, gemessen an den kleinen Anfragen: Das Event selbst ist zu groß, sein Download verfälscht die Uhr. */
    const clock = useRef<{ offset: number; trip: number } | null>(null);
    const signature = useRef("");

    const load = useCallback(async () => {
        const data = await eventApi<EventDetail>(`/events/${eventId}`);
        setEvent({ ...data, clock_offset: clock.current?.offset ?? Date.parse(data.server_now) - Date.now() });
    }, [eventId]);
    const pulse = useCallback(async () => {
        const sent = Date.now();
        const answer = await eventApi<{ signature: string; server_now: string }>(`/events/${eventId}/pulse`);
        const trip = Date.now() - sent;
        if (!clock.current || trip <= clock.current.trip) clock.current = { offset: Date.parse(answer.server_now) - sent - trip / 2, trip };
        const changed = signature.current !== "" && signature.current !== answer.signature;
        signature.current = answer.signature;
        return changed;
    }, [eventId]);
    const start = useCallback(() => { void pulse().catch(() => undefined).then(load).then(() => setError(""), (caught: Error) => setError(caught.message)); }, [pulse, load]);
    useEffect(() => { start(); }, [start]);

    const live = event !== null && event.phase !== "finished" && event.status !== "failed";
    useEffect(() => {
        if (!live) return;
        const check = () => { if (document.visibilityState === "visible") void pulse().then((changed) => changed ? load() : undefined).catch(() => undefined); };
        const timer = window.setInterval(check, POLL_MS);
        document.addEventListener("visibilitychange", check);
        return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", check); };
    }, [live, pulse, load]);

    const actions = useMemo((): EventActions => {
        const post = <T,>(path: string, body?: unknown) => eventApi<T>(`/events/${eventId}${path}`, { method: "POST", body });
        const refresh = () => load().catch(() => undefined);
        const then = async (action: Promise<unknown>) => { await action; await refresh(); };
        return {
            refresh,
            reveal: async (dayIndex) => { const content = await post<Revealed>(`/drops/${dayIndex}/reveal`); void refresh(); return content; },
            guess: async (guesses) => { for (const [recipeId, guess] of Object.entries(guesses)) await post("/guesses", { recipe_id: recipeId, guess: guess.trim() }); await refresh(); },
            judgeGuesses: () => then(post("/guesses/judge")),
            game: (action) => then(post(`/game/${action}`)),
            ask: (recipeId, question) => then(post("/tips", { question, recipe_id: recipeId })),
            handIn: (recipeId, photo, taste) => then(post("/submissions", { recipe_id: recipeId, image: photo, taste_rating: taste })),
            judge: (recipeId) => then(post(`/recipes/${recipeId}/judge`)),
            finish: () => then(post("/finish")),
            save: (recipeId) => post(`/recipes/${recipeId}/save`),
            debrief: async (question, history) => (await post<{ answer: string }>("/debrief", { question, history })).answer,
            remove: async () => { await eventApi(`/admin/events/${eventId}`, { method: "DELETE" }); router.replace("/events"); },
        };
    }, [eventId, load, router]);

    const stage = event ? stageOf(event, event.today).kind : null;
    const inside = stage === "cookday" || stage === "jury";
    return <EventFrame tone={event ? toneOf(event) : "#f0a24a"} top={<><BackToEvents />{event && inside && <span className="min-w-0 flex-1 truncate pr-11 text-center font-semibold text-r-muted">{event.title}</span>}</>}>
        {event ? <>
            <EventPage event={event} actions={actions} cartSource={`Event: ${event.title}`} />
            {event.is_creator && <DeleteEvent onDelete={actions.remove} />}
        </> : error ? <div role="alert" className="mt-24 text-center">
            <p className="font-display text-[1.4rem] leading-snug font-semibold text-balance">{error}</p>
            <button type="button" onClick={() => { tick(); setError(""); start(); }} className="mx-auto mt-4 flex min-h-12 items-center gap-2 px-5 text-[15px] font-semibold text-r-accent"><RotateCcw size={16} aria-hidden="true" />Erneut versuchen</button>
        </div> : <div className="grid h-[60svh] place-items-center"><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></div>}
    </EventFrame>;
}
