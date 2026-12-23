"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronRight, LoaderCircle, MessageCircle } from "lucide-react";

import { EventTitle, LateDrops, Pantry } from "@/components/event-days";
import { HandicapList } from "@/components/event-handicaps";
import { ChatMessage, ChatSheet, DishPage, DishState, KitchenTable, MemoryClock, MemoryStart, handedIn } from "@/components/event-kitchen";
import { DishNight, ItemStrip, JuryShow, PenaltyTotal, pictureOf } from "@/components/event-show";
import { day, playerName, plural } from "@/components/event-stage";
import { MainButton } from "@/components/reise-reveal";
import { HoldButton, Point, ease } from "@/components/reise-ui";
import { Toast, toastActionClass, useToast } from "@/components/toast";
import { EventActions, EventDetail, EventRecipe } from "@/lib/events";
import { success, tick, warn } from "@/lib/haptics";

/** Der Kochtag: raten, enthüllen, kochen, Urteile ansehen, abrechnen. Danach bleibt die Seite als Erinnerung so stehen. */

/** Was auf diesem Gerät schon zu sehen war. Der Server weiß nur, dass enthüllt ist, nicht, wer den Moment noch vor sich hat. */
type Seen = { night: boolean; blind: boolean; jury: string[] };
const seenKey = (eventId: string) => `crave_event_seen_${eventId}`;
function useSeen(eventId: string) {
    const [seen, setSeen] = useState<Seen>(() => {
        const nothing = { night: false, blind: false, jury: [] };
        try { return { ...nothing, ...JSON.parse(localStorage.getItem(seenKey(eventId)) ?? "{}") as Partial<Seen> }; } catch { return nothing; }
    });
    const mark = (change: Partial<Seen>) => {
        const next = { ...seen, ...change };
        setSeen(next);
        try { localStorage.setItem(seenKey(eventId), JSON.stringify(next)); } catch { /* dann eben nur bis zum Neuladen */ }
    };
    return [seen, mark] as const;
}

/** Solange diese Handicaps gelten, hält der Server die eigenen Zutaten zurück. */
const WITHHOLDING = ["phantom", "frankenstein", "prozente", "geteiltes_bewusstsein", "memory", "blindverkostung"];
const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;

export function CookDay({ event, actions, tone }: { event: EventDetail; actions: EventActions; tone: string }) {
    const reduceMotion = useReducedMotion();
    const { guessing, recipes } = event;
    const [seen, markSeen] = useSeen(event.id);
    const [night, setNight] = useState<"guess" | "unveil" | null>(null);
    const [layer, setLayer] = useState<{ id: string; origin: Point; radius: number } | null>(null);
    /** synced: Das Urteil kommt auf allen Handys im selben Moment. Sonst wird es nur noch einmal angesehen. */
    const [watching, setWatching] = useState<{ id: string; synced: boolean } | null>(null);
    const [debrief, setDebrief] = useState(false);
    const { toast, show: notify, hide } = useToast(6000);

    const finished = event.phase === "finished";
    const unveiled = finished || event.phase === "judged";
    const blind = !event.game.blind_revealed;
    const offset = event.clock_offset ?? 0;
    // Wer schon mitgekocht hat (oder am zweiten Gerät dazukommt), muss nicht noch einmal enthüllen.
    const involved = unveiled || event.submissions.some((entry) => entry.is_me);
    const guessOpen = Boolean(guessing?.open);
    const nightDue = guessOpen || (!seen.night && !involved && (guessing !== null || !blind));
    const blindDue = !nightDue && event.effects.includes("blindverkostung") && !blind && !seen.blind && !involved;
    const states = Object.fromEntries(recipes.map((recipe): [string, DishState] => [recipe.id,
        nightDue || blindDue ? "sealed"
            : recipe.jury.phase === "judged" ? finished || seen.jury.includes(recipe.id) ? "judged" : "verdict"
                : recipe.jury.phase === "judging" ? "judging" : blind ? "covered" : "cooking"]));
    const current = layer ? recipes.find((recipe) => recipe.id === layer.id) ?? null : null;
    const watched = watching ? recipes.find((recipe) => recipe.id === watching.id && recipe.jury.phase !== "cooking") ?? null : null;

    /* ---- Was live passiert, während die Seite offen ist ---- */

    // Alle haben getippt: Der Countdown erscheint auf jedem Handy von selbst.
    const guessMoment = guessing?.done && guessing.reveal_at ? Date.parse(guessing.reveal_at) : 0;
    useEffect(() => {
        if (!guessMoment || seen.night || guessMoment - offset < Date.now()) return;
        const timer = window.setTimeout(() => { setLayer(null); setNight("guess"); }, 0);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- nur der Moment selbst zählt, nicht jede neue Uhrzeit
    }, [guessMoment]);
    // Jemand deckt bei der Blindverkostung auf: Alle sehen es.
    const wasBlind = useRef(blind);
    useEffect(() => {
        const before = wasBlind.current;
        wasBlind.current = blind;
        if (!before || blind || unveiled) return;
        const timer = window.setTimeout(() => { setLayer(null); setNight("unveil"); }, 0);
        return () => window.clearTimeout(timer);
    }, [blind, unveiled]);
    // Die Jury fängt an zu probieren oder ist fertig: Wer gerade zu diesem Gericht schaut, ist dabei. Wer woanders steckt, bekommt Bescheid.
    const phases = useRef(new Map(recipes.map((recipe) => [recipe.id, recipe.jury.phase])));
    useEffect(() => {
        const changed = recipes.filter((recipe) => phases.current.get(recipe.id) !== recipe.jury.phase);
        phases.current = new Map(recipes.map((recipe) => [recipe.id, recipe.jury.phase]));
        const timers = changed.map((recipe) => window.setTimeout(() => {
            const here = layer?.id === recipe.id;
            if (recipe.jury.phase === "judging" && here) setWatching({ id: recipe.id, synced: true });
            if (recipe.jury.phase === "cooking" && recipe.jury.error) { warn(); if (!here) notify(`Bei „${recipe.title}“ braucht die Jury einen Neustart`); }
            if (recipe.jury.phase !== "judged" || watching?.id === recipe.id) return;
            if (!night && !watching && (layer === null || here)) setWatching({ id: recipe.id, synced: true });
            else notify(`Das Urteil zu „${recipe.title}“ ist da`, <button type="button" className={toastActionClass} onClick={() => { hide(); watch(recipe); }}>Ansehen</button>);
        }, 0));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reagiert auf neue Daten vom Server, nicht auf das, was hier offen ist
    }, [recipes]);

    function watch(recipe: EventRecipe) {
        const moment = recipe.jury.verdict?.reveal_at ? Date.parse(recipe.jury.verdict.reveal_at) - offset : 0;
        setWatching({ id: recipe.id, synced: recipe.jury.phase === "judging" || moment > Date.now() });
    }
    function closeShow(toKitchen: boolean) {
        if (watched?.jury.phase === "judged" && !seen.jury.includes(watched.id)) markSeen({ jury: [...seen.jury, watched.id] });
        setWatching(null);
        if (toKitchen) setLayer(null);
    }
    // Nach dem Enthüllen zum ersten Teller, aber erst, wenn der Browser beim Schließen seine alte Scrollposition gesetzt hat.
    const toTop = useRef(false);
    function scrollUp() {
        if (!toTop.current) return;
        toTop.current = false;
        window.setTimeout(() => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }), 120);
    }

    const sealed = nightDue || blindDue;
    const tipped = recipes.every((recipe) => guessing?.mine[recipe.id]);
    const waiting = event.stats.filter((player) => !player.is_me && !guessing?.complete.includes(player.email)).map((player) => playerName(player.email));
    const items = event.drops.flatMap((drop) => drop.items ?? []);
    const withheld = !guessOpen && !finished && event.effects.some((effect) => WITHHOLDING.includes(effect));
    const intro = blindDue ? "Fertig gekocht. Jetzt kommt heraus, was es sein sollte."
        : guessOpen ? guessing?.judging ? "Alle haben getippt. Gleich wird enthüllt." : tipped ? waiting.length ? `Enthüllt wird, sobald auch ${waiting.join(" und ")} getippt ${waiting.length > 1 ? "haben" : "hat"}.` : "Gleich wird enthüllt." : "Unter den Hauben warten eure Gerichte. Erst wird geraten, dann enthüllt."
            : nightDue ? "Eure Gerichte sind bereit. Zeit, die Hauben zu lüften."
                : finished ? "" : unveiled ? "Alle Gerichte sind bewertet."
                    : blind ? "Was es wird, bleibt geheim. Tippt auf eine Haube, um dieses Gericht zu kochen."
                        : "Tippt auf einen Teller, um dieses Gericht zu kochen.";

    return <>
        <EventTitle meta={[finished ? `Gekocht am ${day(event.cook_date, { day: "numeric", month: "long", year: "numeric" })}` : day(event.cook_date, { weekday: "long", day: "numeric", month: "long" }), plural(recipes.length, "Gericht", "Gerichte")]}>{finished ? event.title : sealed ? event.cook_date === event.today ? "Heute wird gekocht" : "Jetzt wird gekocht" : "Eure Küche"}</EventTitle>
        {intro && <p className="mx-auto mt-3 max-w-sm text-center text-[15px] leading-6 text-balance text-r-muted" aria-live="polite">{intro}</p>}
        {!sealed && event.game.memory_phase === "visible" && <div className="sticky top-[calc(0.75rem+env(safe-area-inset-top))] z-30 mt-5 flex justify-center"><MemoryClock event={event} onExpire={actions.refresh} /></div>}

        <div className="mt-6"><KitchenTable event={event} states={states} tone={tone} onOpen={(id, origin) => {
            tick();
            const recipe = recipes.find((entry) => entry.id === id);
            if (nightDue) setNight("guess");
            else if (blindDue) setNight("unveil");
            else if (recipe && states[id] === "verdict") watch(recipe);
            else setLayer({ id, origin, radius: coverRadius(origin) });
        }}>
            {sealed && <div className="mt-2 flex justify-center px-3"><MainButton glow onClick={() => { tick(); setNight(nightDue ? "guess" : "unveil"); }}>{blindDue ? "Aufdecken" : guessOpen ? tipped ? "Deine Tipps ansehen" : "Raten und enthüllen" : "Enthüllen"}</MainButton></div>}
            {!sealed && event.game.memory_phase === "waiting" && <section className="mt-6" aria-labelledby="memory-title"><h2 id="memory-title" className="font-display text-2xl font-semibold">Merkt euch die Zutaten</h2><MemoryStart event={event} actions={actions} /></section>}
        </KitchenTable></div>

        {!unveiled && <>
            {!withheld && <LateDrops event={event} actions={actions} tone={tone} notify={notify} />}
            {(items.length > 0 || (withheld && event.drops.some((drop) => drop.state === "revealed"))) && <section className="mt-10" aria-labelledby="bring-title">
                <h2 id="bring-title" className="font-display text-2xl font-semibold">Das bringst du mit</h2>
                {items.length > 0 ? <ItemStrip items={items} /> : <p className="mt-2 text-[15px] leading-6 text-r-muted">Ein Handicap hält deine Zutaten bis zum Schluss geheim. Schau in deine Einkaufstüte.</p>}
            </section>}
            {sealed && event.handicaps.length > 0 && <section className="mt-10" aria-labelledby="handicap-title">
                <h2 id="handicap-title" className="font-display text-2xl font-semibold">Das macht es euch schwer</h2>
                <HandicapList handicaps={event.handicaps} />
            </section>}
            {sealed && <Pantry items={event.pantry} />}
        </>}
        {!sealed && <Bill event={event} actions={actions} states={states} onDebrief={() => { tick(); setDebrief(true); }} />}

        <AnimatePresence onExitComplete={scrollUp}>
            {night && <DishNight key="night" event={event} actions={actions} tone={tone} unveil={night === "unveil"} onClose={() => setNight(null)} onDone={() => { markSeen(night === "unveil" ? { night: true, blind: true } : { night: true }); toTop.current = true; setNight(null); }} />}
            {layer && current && <DishPage key={`dish-${current.id}`} event={event} recipe={current} state={states[current.id]} actions={actions} origin={layer.origin} radius={layer.radius} tone={tone} onWatch={() => watch(current)} onClose={() => setLayer(null)} />}
            {watching && watched && <JuryShow key={`jury-${watched.id}`} judged={watched.jury.verdict} dish={pictureOf(event, watched)} tone={tone}
                revealAt={watching.synced && watched.jury.verdict?.reveal_at ? Date.parse(watched.jury.verdict.reveal_at) - offset : null}
                photos={handedIn(event, watched).map((entry) => ({ name: playerName(entry.email, entry.is_me), image: entry.image_data, taste: entry.taste_rating }))} onClose={() => closeShow(false)} onDone={() => closeShow(true)} />}
            {debrief && <Debrief key="debrief" event={event} actions={actions} onClose={() => setDebrief(false)} />}
        </AnimatePresence>
        <div className="relative z-[97]"><Toast toast={toast} onDismiss={hide} lifted={layer !== null} /></div>
    </>;
}

/* ---------------------------------------------------------------- Abrechnung */

const signed = (value: number) => value < 0 ? `−${Math.abs(value)}` : String(value);

function Bill({ event, actions, states, onDebrief }: { event: EventDetail; actions: EventActions; states: Record<string, DishState>; onDebrief: () => void }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const judged = event.recipes.filter((recipe) => states[recipe.id] === "judged");
    const bonus = event.guessing?.bonus ?? 0;
    const finished = event.phase === "finished";
    // Erst wenn auch das letzte Urteil angesehen ist: Die Summe soll nichts verraten.
    const complete = judged.length === event.recipes.length && (finished || event.phase === "judged");
    const total = judged.reduce((sum, recipe) => sum + (recipe.jury.verdict?.penalty ?? 0), 0) + event.tip_count - bonus;
    if (!judged.length) return null;
    async function finish() {
        setBusy(true); setError("");
        try { await actions.finish(); success(); } catch (caught) { warn(); setError((caught as Error).message); } finally { setBusy(false); }
    }
    const row = "flex min-h-14 items-center justify-between gap-4 border-b border-r-line/70 py-2.5";
    const number = "shrink-0 font-display text-xl font-semibold tabular-nums";
    return <>
        <motion.section className="mt-6" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.5, ease }} aria-labelledby="bill-title">
            <h2 id="bill-title" className="font-display text-2xl font-semibold">Abrechnung</h2>
            <ul className="mt-1 text-[16px]">
                {judged.map((recipe) => <li key={recipe.id} className={row}><span className="min-w-0 break-words">{recipe.title}</span><span className={`${number} ${(recipe.jury.verdict?.penalty ?? 0) < 0 ? "text-r-gold" : ""}`}>{signed(recipe.jury.verdict?.penalty ?? 0)}</span></li>)}
                <li className={row}><span>Fragen an die Küche</span><span className={number}>{event.tip_count}</span></li>
                {bonus > 0 && <li className={`${row} text-r-gold`}><span>Richtig geraten</span><span className={number}>−{bonus}</span></li>}
            </ul>
            <div className="mt-5 flex items-end justify-between gap-4"><span className="min-w-0 pb-1"><span className="block font-display text-[1.3rem] font-semibold">{complete ? "Strafpunkte" : "Strafpunkte bisher"}</span><span className="block max-w-[15rem] text-sm leading-5 text-balance text-r-muted">{finished ? "Stehen auf eurem Teamkonto für das nächste Event." : "Damit kauft Crave die Handicaps für euer nächstes Event."}</span></span><PenaltyTotal key={total} value={finished ? event.penalty_earned : total} /></div>
            {finished ? <p className="mt-4 flex items-center gap-2 text-[15px] text-r-muted"><Check size={17} strokeWidth={3} className="shrink-0 text-emerald-400" aria-hidden="true" />Abgeschlossen</p>
                : complete && (event.is_creator
                    ? <div className="mt-7">
                        <HoldButton key={String(busy)} onComplete={() => void finish()} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent px-6 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]">{busy ? <LoaderCircle size={19} className="animate-spin" aria-label="Wird abgeschlossen" /> : "Halten und Event abschließen"}</HoldButton>
                        <p className="mt-2.5 text-center text-sm leading-5 text-balance text-r-muted">Danach lässt sich nichts mehr ändern, und die Punkte wandern auf euer Teamkonto.</p>
                        {error && <p role="alert" className="mt-2 text-center text-sm text-r-exam">{error}</p>}
                    </div>
                    : <p className="mt-6 text-[15px] leading-6 text-r-muted">Abschließen kann das Event, wer es gestartet hat.</p>)}
        </motion.section>
        {complete && <>
            <button type="button" onClick={onDebrief} className="mt-10 flex w-full items-center gap-4 text-left transition active:opacity-70">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-accent"><MessageCircle size={22} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1"><span className="block font-display text-2xl leading-tight font-semibold">Nachbesprechung</span><span className="mt-0.5 block text-[15px] leading-6 text-r-muted">Fragt den Koch, was besser ginge. Kostet nichts.</span></span>
                <ChevronRight size={20} className="shrink-0 text-r-muted" aria-hidden="true" />
            </button>
            {event.handicaps.length > 0 && <section className="mt-10" aria-labelledby="solved-title">
                <h2 id="solved-title" className="font-display text-2xl font-semibold">Das steckte dahinter</h2>
                <HandicapList handicaps={event.handicaps} solved />
            </section>}
        </>}
    </>;
}

/* ---------------------------------------------------------------- Nachbesprechung */

type Talk = { role: "user" | "assistant"; content: string };
const SUGGESTIONS = ["Was hätten wir besser machen können?", "Wie geht das Original genau?", "Welches Handicap hat uns am meisten geschadet?"];

/** Bleibt für diese Sitzung im Browser. Anders als am Herd kostet hier keine Antwort. */
function Debrief({ event, actions, onClose }: { event: EventDetail; actions: EventActions; onClose: () => void }) {
    const key = `crave_debrief_${event.id}`;
    const [talk, setTalk] = useState<Talk[]>(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? "[]") as Talk[]; } catch { return []; } });
    const messages = useMemo(() => talk.map((entry): ChatMessage => ({ role: entry.role === "user" ? "user" : "cook", text: entry.content })), [talk]);
    async function ask(question: string) {
        // Der Server nimmt die letzten 12 Nachrichten zu je 2.000 Zeichen.
        const answer = await actions.debrief(question, talk.slice(-12).map((entry) => ({ role: entry.role, content: entry.content.slice(0, 2000) })));
        const next: Talk[] = [...talk, { role: "user", content: question }, { role: "assistant", content: answer }];
        setTalk(next);
        try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* dann ist es nach dem Neuladen weg */ }
    }
    return <ChatSheet title="Nachbesprechung" subtitle={event.title} messages={messages} open starters={SUGGESTIONS} intro="Der Koch kennt eure Gerichte, Fotos, Fragen und Handicaps." placeholder="Warum war das Dessert zu flüssig?" sendLabel="Frage senden" onAsk={ask} onClose={onClose} />;
}
