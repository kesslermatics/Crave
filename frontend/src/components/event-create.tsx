"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, ChevronLeft, LoaderCircle, Plus, RotateCcw, Skull, TriangleAlert, X } from "lucide-react";

import { EventCalendar } from "@/components/event-calendar";
import { Hero } from "@/components/event-days";
import { EventFrame } from "@/components/event-page";
import { ParcelStill } from "@/components/event-parcel";
import { day, hyphenate, longestWord, playerName, plural, todayInBerlin, toneOf } from "@/components/event-stage";
import { MainButton } from "@/components/reise-reveal";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { CyclingLine, Notice, ease, tint } from "@/components/reise-ui";
import { ApiError } from "@/lib/api";
import { isOverlayEntry, useBackDismiss } from "@/lib/back-dismiss";
import { SceneKey } from "@/lib/enthuellung";
import { MAX_DAYS, addDays, daysBetween, ingredientsOf, nextOccasions, suggestStart } from "@/lib/event-plan";
import { EVENT_CATEGORIES, eventApi } from "@/lib/events";
import { celebrate, pop, success, tick, warn } from "@/lib/haptics";

/** Ein neues Event planen: fünf kurze Fragen, jede auf ihrer eigenen Bühne. Danach geht es direkt ins Event. */

type Person = { id: string; email: string };
type Team = { key: string; balance: number; exclusions: string };
/** forbidden: hier geänderte verbotene Zutaten, je Runde (Schlüssel der Mitspieler). */
type Draft = { title: string; mood: string; players: string[]; forbidden: Record<string, string>; dishes: string[]; wishes: Record<string, string>; start: string | null; cook: string | null };

const EMPTY: Draft = { title: "", mood: "", players: [], forbidden: {}, dishes: [], wishes: {}, start: null, cook: null };
const DRAFT_KEY = "crave_event_draft";
const MAX_DISHES = 4;
const STEPS = 5;
const SCENE: Record<string, SceneKey> = { fruehstueck: "wok", vorspeise: "steamer", mittagessen: "pot", abendessen: "grill", kuchen: "cloche", dessert: "fridge", gebaeck: "oven", getraenk: "shaker" };

/** Der Entwurf überlebt einen Blick in eine andere App oder in den Handicap-Shop. */
function loadDraft(): Draft {
    try {
        const draft = { ...EMPTY, ...JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "{}") as Partial<Draft> };
        const today = todayInBerlin();
        return { ...draft, start: draft.start && draft.start >= today ? draft.start : null, cook: draft.cook && draft.cook > today ? draft.cook : null };
    } catch { return EMPTY; }
}

export function EventCreate() {
    const router = useRouter();
    const [today] = useState(todayInBerlin);
    const [draft, setDraft] = useState(loadDraft);
    const [{ step, by }, setPlace] = useState({ step: 0, by: 1 });
    const [people, setPeople] = useState<Person[] | null>(null);
    const [error, setError] = useState("");
    const [guest, setGuest] = useState(false);  // darf keine Events planen
    const [team, setTeam] = useState<Team | null>(null);
    const [teamFailed, setTeamFailed] = useState("");  // Schlüssel der Runde, deren Konto nicht geladen werden konnte
    const [ideas, setIdeas] = useState<{ key: string; list: string[] | null; error: string }>({ key: "", list: null, error: "" });
    const [starting, setStarting] = useState(false);
    const [created, setCreated] = useState("");

    const change = (next: Partial<Draft>) => setDraft((before) => ({ ...before, ...next }));
    useEffect(() => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* dann eben ohne */ } }, [draft]);

    const loadPeople = useCallback(() => {
        eventApi<Person[]>("/admin/users").then((list) => {
            setPeople(list); setError("");
            // Wer zu zweit ist, muss niemanden aussuchen.
            setDraft((before) => { const known = before.players.filter((id) => list.some((person) => person.id === id)); return { ...before, players: known.length || list.length !== 1 ? known : [list[0].id] }; });
        }).catch((caught: Error) => { if (caught instanceof ApiError && caught.status === 403) setGuest(true); else setError(caught.message); });
    }, []);
    useEffect(() => { loadPeople(); }, [loadPeople]);
    // Mitten in der Planung neu geladen: Der Eintrag der alten Seite für die Zurück-Taste ist übrig und muss weg.
    const tidied = useRef(false);
    useEffect(() => { if (tidied.current) return; tidied.current = true; if (isOverlayEntry()) window.history.back(); }, []);

    // Jede Runde hat ihr eigenes Konto und ihre eigenen verbotenen Zutaten.
    const teamKey = [...draft.players].sort().join(",");
    const loadTeam = useCallback((key: string) => {
        setTeamFailed("");
        return eventApi<{ balance: number; exclusions: string }>(`/admin/penalty-balance?participant_ids=${encodeURIComponent(key)}`)
            .then((result) => ({ key, balance: result.balance, exclusions: result.exclusions }));
    }, []);
    useEffect(() => {
        if (!teamKey) return;
        let current = true;
        const timer = window.setTimeout(() => { loadTeam(teamKey).then((result) => { if (current) setTeam(result); }).catch(() => { if (current) setTeamFailed(teamKey); }); }, 0);
        return () => { current = false; window.clearTimeout(timer); };
    }, [teamKey, loadTeam]);
    const ready = team?.key === teamKey ? team : null;
    const forbidden = draft.forbidden[teamKey] ?? ready?.exclusions ?? "";

    const title = draft.title.trim();
    const mood = draft.mood.trim();
    const dishes = EVENT_CATEGORIES.filter(({ key }) => draft.dishes.includes(key));
    const wishes = Object.fromEntries(dishes.filter(({ key }) => draft.wishes[key]?.trim()).map(({ key }) => [key, draft.wishes[key].trim()]));
    const heads = draft.players.length + 1;
    const { cook } = draft;
    const chosenStart = draft.start && (!cook || (draft.start < cook && daysBetween(draft.start, cook) <= MAX_DAYS)) ? draft.start : null;
    const start = chosenStart ?? (cook ? suggestStart(cook, dishes.length, heads, today) : null);
    const tone = title && step > 0 ? toneOf({ title }) : "#f0a24a";

    /* ---- Ideen: neu gefragt wird nur, wenn sich an den Angaben etwas geändert hat ---- */

    // Der Anlass gehört ins Thema: Nur danach sucht die KI die Gerichte aus.
    const wanted = { theme: mood ? `${title}. ${mood}` : title, categories: dishes.map(({ key }) => key), exclusions: forbidden.trim(), wishes };
    const wantedKey = JSON.stringify(wanted);
    const latest = useRef("");
    function askForIdeas(again = false) {
        if (!again && ideas.key === wantedKey && ideas.list) return;
        latest.current = wantedKey;
        setIdeas({ key: wantedKey, list: null, error: "" });
        eventApi<{ ideas: string[] }>("/admin/events/ideas", { method: "POST", body: wanted })
            .then((result) => { if (latest.current === wantedKey) { success(); setIdeas({ key: wantedKey, list: result.ideas, error: "" }); } })
            .catch((caught: Error) => { if (latest.current === wantedKey) { warn(); setIdeas({ key: wantedKey, list: null, error: caught.message }); } });
    }

    async function begin() {
        if (!start || !cook) return;
        setStarting(true); setError("");
        try {
            const { id } = await eventApi<{ id: string }>("/admin/events", { method: "POST", body: { ...wanted, title, start_date: start, cook_date: cook, participant_ids: draft.players, ideas: ideas.list ?? [] } });
            celebrate();
            sessionStorage.removeItem(DRAFT_KEY);
            setCreated(id);
            // Erst sieht man das Paket landen; bis dahin hat auch die Zurück-Taste ihren Eintrag aufgeräumt.
            window.setTimeout(() => router.replace(`/events/${id}`), 1900);
        } catch (caught) { warn(); setError((caught as Error).message); setStarting(false); }
    }

    /* ---- Schritte ---- */

    const go = (next: number) => { setError(""); setPlace({ step: next, by: next > step ? 1 : -1 }); };
    /** Was noch fehlt, steht auf dem Knopf. */
    const missing = [
        title.length < 3 ? "Wie heißt das Event?" : "",
        !draft.players.length ? "Such jemanden aus" : !ready ? (teamFailed === teamKey ? "Konto nicht geladen" : "Einen Moment …") : "",
        !dishes.length ? "Such ein Gericht aus" : "",
        !cook ? "Such den Kochtag aus" : "",
        "",
    ][step];
    function next() { tick(); if (step === STEPS - 2) askForIdeas(); go(step + 1); }

    if (guest) return <EventFrame tone={tone} top={null}><div className="mt-[18svh] text-center">
        <p className="font-display text-[1.7rem] leading-tight font-semibold text-balance">Events planen kann nur, wer Crave verwaltet.</p>
        <Link href="/events" className="mx-auto mt-4 inline-flex min-h-12 items-center px-5 text-[16px] font-semibold text-r-accent">Zu euren Events</Link>
    </div></EventFrame>;
    if (created) return <EventFrame tone={tone} top={null}><Landed tone={tone} day={String(Number((start ?? today).slice(8, 10)))} /></EventFrame>;
    return <EventFrame tone={tone} top={<>
        {step ? <button type="button" onClick={() => { tick(); go(step - 1); }} disabled={starting} aria-label="Eine Frage zurück" className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-r-ink transition active:scale-90"><ChevronLeft size={22} aria-hidden="true" /></button>
            : <Link href="/events" aria-label="Abbrechen" className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full text-r-muted transition active:scale-90"><X size={21} aria-hidden="true" /></Link>}
        <div className="mx-auto flex w-40 gap-1.5" role="img" aria-label={`Frage ${step + 1} von ${STEPS}`}>{Array.from({ length: STEPS }, (_, index) => <span key={index} className="h-1.5 flex-1 overflow-hidden rounded-full bg-r-line"><motion.span className="block h-full origin-left rounded-full bg-r-accent" initial={false} animate={{ scaleX: index <= step ? 1 : 0 }} transition={{ duration: 0.4, ease }} /></span>)}</div>
        <span className="-mr-2 w-11 shrink-0" />
    </>}>
        {step > 0 && <BackStep key={step} onBack={() => { if (!starting) go(step - 1); }} />}
        <AnimatePresence mode="wait" initial={false} custom={by} onExitComplete={() => window.scrollTo({ top: 0 })}>
            <motion.div key={step} custom={by} variants={PANEL} initial="enter" animate="show" exit="leave" transition={{ duration: 0.28, ease }} className="pb-10">
                {step === 0 && <Occasion draft={draft} today={today} tone={tone} onChange={change} />}
                {step === 1 && <Players people={people} draft={draft} team={ready} failed={teamFailed === teamKey} forbidden={forbidden} onChange={change} onForbidden={(text) => change({ forbidden: { ...draft.forbidden, [teamKey]: text } })}
                    onRetry={() => { tick(); loadTeam(teamKey).then(setTeam).catch(() => setTeamFailed(teamKey)); }} />}
                {step === 2 && <Dishes draft={draft} tone={tone} onChange={change} />}
                {step === 3 && <When start={start} cook={cook} today={today} tone={tone} heads={heads} dishes={dishes.length} onChange={change} />}
                {step === 4 && <Ideas ideas={ideas} tone={tone} title={title} recap={[plural(dishes.length, "Gericht", "Gerichte"), `mit ${listOf(draft.players.map((id) => playerName(people?.find((person) => person.id === id)?.email ?? "")).filter(Boolean))}`, `Kochtag ${day(cook ?? today, { weekday: "short", day: "numeric", month: "long" })}`]} onRetry={() => { tick(); askForIdeas(true); }} />}
            </motion.div>
        </AnimatePresence>

        <div className="fixed inset-x-0 bottom-0 z-30 bg-[linear-gradient(to_top,var(--r-bg)_72%,transparent)] px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <div className="mx-auto flex max-w-2xl flex-col items-center">
                {error && <p role="alert" className="mb-3 flex items-start gap-2 text-sm leading-5 text-r-ink"><TriangleAlert size={16} className="mt-0.5 shrink-0 text-r-exam" aria-hidden="true" /><span>{error}{!people && <button type="button" onClick={() => { tick(); loadPeople(); }} className="ml-2 font-semibold text-r-accent hit relative">Nochmal</button>}</span></p>}
                {step < STEPS - 1
                    ? <button type="button" onClick={next} disabled={Boolean(missing)} className={`flex min-h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full px-7 text-base font-bold transition active:scale-[0.97] ${missing ? "border border-r-line bg-r-raised text-r-muted" : "bg-r-accent text-r-on-accent shadow-[0_16px_40px_-14px_var(--r-accent)]"}`}>{missing || <>Weiter<ArrowRight size={18} aria-hidden="true" /></>}</button>
                    : starting ? <div role="status" className="flex min-h-14 items-center gap-3 text-[15px] text-r-muted"><LoaderCircle size={22} className="animate-spin text-r-accent" aria-hidden="true" />Das Event wird angelegt …</div>
                        : <MainButton glow={Boolean(ideas.list)} onClick={() => void begin()}>Event starten</MainButton>}
            </div>
        </div>
    </EventFrame>;
}

const PANEL = { enter: (by: number) => ({ opacity: 0, x: by * 32 }), show: { opacity: 1, x: 0 }, leave: (by: number) => ({ opacity: 0, x: by * -32 }) };

/** Die Zurück-Taste führt eine Frage zurück, statt die Planung zu verlassen. */
function BackStep({ onBack }: { onBack: () => void }) { useBackDismiss(onBack); return null; }

const listOf = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}` : names[0] ?? "";

function Question({ children, hint }: { children: string; hint?: ReactNode }) {
    return <header className="text-center">
        <h1 lang="de" className={`font-display leading-[1.04] font-semibold tracking-[-0.01em] text-balance ${hyphenate} ${longestWord(children) > 14 ? "text-[2rem]" : "text-[2.3rem]"}`}>{children}</h1>
        {hint && <p className="mx-auto mt-2.5 max-w-sm text-[16px] leading-6 text-balance text-r-muted">{hint}</p>}
    </header>;
}

const field = "w-full resize-none rounded-[1.5rem] border border-r-line bg-r-surface px-5 py-3.5 text-base leading-6 text-r-ink outline-none transition-colors placeholder:text-r-muted/70 focus:border-r-accent";

/* ---------------------------------------------------------------- 1. Anlass */

function Occasion({ draft, today, tone, onChange }: { draft: Draft; today: string; tone: string; onChange: (next: Partial<Draft>) => void }) {
    const examples = [...nextOccasions(3, today), { title: "Ein schöner Abend", date: null }];
    return <>
        <div className="-mb-1"><Hero opener={null} tone={tone} index={0} label="?" lively /></div>
        <Question hint="Danach richten sich die Gerichte und das, was ihr jeden Tag öffnet.">Was steht an?</Question>
        <input value={draft.title} onChange={(event) => onChange({ title: event.target.value })} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} maxLength={120} enterKeyHint="done" autoComplete="off" placeholder="Der Anlass" aria-label="Der Anlass" style={{ fontSize: "1.7rem" }}
            className="mt-6 w-full scroll-mb-40 border-b-2 border-r-accent/60 bg-transparent pb-2 text-center font-display leading-tight font-semibold text-r-ink outline-none placeholder:text-r-muted/45 focus:border-r-accent" />
        <ul className="mt-3">{examples.map((example) => {
            const on = draft.title === example.title;
            return <li key={example.title} className="border-b border-r-line/70 last:border-b-0"><button type="button" aria-pressed={on} onClick={() => { tick(); onChange({ title: example.title, cook: example.date, start: null }); }} className="flex min-h-[3.25rem] w-full items-center justify-between gap-3 text-left transition active:opacity-60">
                <span className={`text-[16px] ${on ? "font-semibold text-r-accent" : "text-r-ink"}`}>{example.title}</span>
                <span className="shrink-0 text-sm text-r-muted">{example.date ? day(example.date, { day: "numeric", month: "long" }) : "Ohne festen Tag"}</span>
            </button></li>;
        })}</ul>
        <label className="mt-7 block"><span className="font-display text-xl font-semibold">Worauf habt ihr Lust?</span>
            <textarea value={draft.mood} onChange={(event) => onChange({ mood: event.target.value })} maxLength={1200} rows={3} placeholder="Gemütlich, gern etwas mit Zimt" className={`mt-3 scroll-mb-40 ${field}`} />
            <span className="mt-2 block text-sm text-r-muted">Kann auch leer bleiben.</span></label>
    </>;
}

/* ---------------------------------------------------------------- 2. Mitspieler */

function Face({ name, tone, on, fixed = false }: { name: string; tone: string; on: boolean; fixed?: boolean }) {
    return <span className="relative mx-auto block h-[5.5rem] w-[5.5rem] transition-transform duration-200 ease-out group-active:scale-[0.93]">
        <span className={`absolute inset-0 grid place-items-center rounded-full border-2 font-display text-[2.1rem] font-semibold shadow-[0_16px_28px_-14px_rgba(0,0,0,0.9)] transition-[border-color,opacity,filter] duration-300 group-focus-visible:ring-4 group-focus-visible:ring-r-accent ${on ? "border-r-accent text-white" : "border-transparent text-white/80 opacity-55 saturate-50"}`} style={{ background: `radial-gradient(circle at 35% 25%, color-mix(in oklab, ${tone} 88%, white), color-mix(in oklab, ${tone} 62%, black))` }}>{name.charAt(0)}</span>
        <AnimatePresence>{on && !fixed && <Tick />}</AnimatePresence>
    </span>;
}

function Tick() {
    return <motion.span aria-hidden="true" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.12 } }} transition={{ type: "spring", stiffness: 520, damping: 17 }} className="absolute right-0 bottom-0 z-10 grid h-8 w-8 place-items-center rounded-full border-[3px] border-r-bg bg-r-accent text-r-on-accent"><Check size={15} strokeWidth={3.2} /></motion.span>;
}

function Players({ people, draft, team, failed, forbidden, onChange, onForbidden, onRetry }: {
    people: Person[] | null; draft: Draft; team: Team | null; failed: boolean; forbidden: string; onChange: (next: Partial<Draft>) => void; onForbidden: (text: string) => void; onRetry: () => void;
}) {
    function toggle(id: string) {
        const on = draft.players.includes(id);
        if (!on && draft.players.length >= 10) { warn(); return; }
        if (on) tick(); else pop();
        onChange({ players: on ? draft.players.filter((other) => other !== id) : [...draft.players, id] });
    }
    const names = draft.players.map((id) => playerName(people?.find((person) => person.id === id)?.email ?? "")).filter(Boolean);
    return <>
        <div className="mt-7"><Question hint="Alle öffnen jeden Tag etwas und bringen am Kochtag ihre Zutaten mit.">Wer kocht mit?</Question></div>
        {!people ? <div className="grid h-48 place-items-center"><LoaderCircle size={26} className="animate-spin text-r-accent" aria-label="Lädt" /></div>
            : <ul className="mt-8 flex flex-wrap justify-center gap-x-3 gap-y-6">
                <li className="w-[6.5rem] text-center"><Face name="Du" tone="#c9a55c" on fixed /><span className="mt-2.5 block font-display text-[1.1rem] font-semibold">Du</span></li>
                {people.map((person) => {
                    const on = draft.players.includes(person.id);
                    return <li key={person.id} className="w-[6.5rem]"><button type="button" aria-pressed={on} aria-label={person.email} onClick={() => toggle(person.id)} className="group block w-full text-center outline-none">
                        <Face name={playerName(person.email)} tone={toneOf({ title: person.email })} on={on} />
                        <span className={`mt-2.5 line-clamp-2 font-display text-[1.1rem] leading-tight font-semibold break-words ${on ? "text-r-ink" : "text-r-muted"}`}>{playerName(person.email)}</span>
                    </button></li>;
                })}
            </ul>}
        {people?.length === 0 && <p className="mt-6 text-center text-[16px] leading-6 text-balance text-r-muted">Außer dir ist noch niemand freigeschaltet.</p>}
        {names.length > 0 && (team ? <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>
            <Notice className="mt-9" icon={<Skull size={20} aria-hidden="true" />} color={team.balance > 0 ? "var(--r-gold)" : "var(--r-accent)"} title={team.balance > 0 ? `${plural(team.balance, "Strafpunkt", "Strafpunkte")} auf eurem Konto` : "Keine offenen Strafpunkte"} text={team.balance > 0 ? "Davon kauft Crave Handicaps für dieses Event." : "Dieses Event hat also keine Handicaps."} />
            <label className="mt-8 block"><span className="font-display text-xl font-semibold">Was darf auf keinen Fall rein?</span>
                <textarea value={forbidden} onChange={(event) => onForbidden(event.target.value)} maxLength={600} rows={2} placeholder="Haselnüsse, Sellerie, Koriander" className={`mt-3 scroll-mb-40 ${field}`} />
                <span className="mt-2 block text-sm leading-5 text-r-muted">Allergien und alles, was jemand nicht mag. Crave merkt es sich für dich und {listOf(names)}.</span></label>
        </motion.div> : failed ? <p role="alert" className="mt-10 text-center text-[15px] leading-6 text-r-muted">Euer Konto ließ sich nicht laden.<button type="button" onClick={onRetry} className="mx-auto flex min-h-11 items-center gap-2 px-4 font-semibold text-r-accent"><RotateCcw size={15} aria-hidden="true" />Erneut versuchen</button></p>
            : <div className="mt-10 grid h-24 place-items-center"><LoaderCircle size={22} className="animate-spin text-r-muted" aria-label="Euer Konto wird geladen" /></div>)}
    </>;
}

/* ---------------------------------------------------------------- 3. Gerichte */

function Dishes({ draft, tone, onChange }: { draft: Draft; tone: string; onChange: (next: Partial<Draft>) => void }) {
    const [open, setOpen] = useState<string | null>(null);
    const [full, setFull] = useState(0);
    const chosen = EVENT_CATEGORIES.filter(({ key }) => draft.dishes.includes(key));
    function toggle(key: string) {
        const on = draft.dishes.includes(key);
        if (!on && draft.dishes.length >= MAX_DISHES) { warn(); setFull(full + 1); return; }
        if (on) tick(); else pop();
        setFull(0);
        onChange({ dishes: on ? draft.dishes.filter((other) => other !== key) : [...draft.dishes, key] });
    }
    return <>
        <div className="mt-7"><Question>Was kocht ihr?</Question>
            <motion.p key={full} animate={full ? { x: [0, -7, 6, -4, 2, 0] } : undefined} transition={{ duration: 0.35 }} aria-live="polite" className={`mx-auto mt-2.5 max-w-xs text-center text-[16px] leading-6 text-balance ${full ? "font-semibold text-r-gold" : "text-r-muted"}`}>{full ? "Vier Gerichte sind das Höchste." : "Bis zu vier Gerichte. Welche genau, bleibt geheim."}</motion.p></div>
        <ul className="mt-7 grid grid-cols-3 gap-x-2 gap-y-6 sm:grid-cols-4">{EVENT_CATEGORIES.map(({ key, label }) => {
            const on = draft.dishes.includes(key);
            return <li key={key}><button type="button" aria-pressed={on} onClick={() => toggle(key)} className="group block w-full text-center outline-none">
                <span className="relative mx-auto block aspect-square w-[min(6rem,25vw)] transition-transform duration-200 ease-out group-active:scale-[0.93]">
                    <span className={`absolute inset-0 rounded-full border-2 shadow-[0_18px_30px_-16px_rgba(0,0,0,0.95)] transition-colors duration-300 group-focus-visible:ring-4 group-focus-visible:ring-r-accent ${on ? "border-r-accent" : "border-r-line"}`} style={{ background: `radial-gradient(circle at 50% 30%, ${tint(tone, on ? 58 : 20)}, var(--r-raised) 78%)` }} />
                    <span className={`absolute inset-0 block overflow-hidden rounded-full p-[14%] transition-[opacity,filter] duration-300 ${on ? "" : "opacity-55 saturate-[0.35]"}`}><RevealObject scene={SCENE[key]} heat={on ? 0.35 : 0} open={false} tone={tone} /></span>
                    <AnimatePresence>{on && <Tick />}</AnimatePresence>
                </span>
                <span lang="de" className={`mt-2.5 block text-[clamp(13px,3.9vw,15px)] leading-5 text-balance ${on ? "font-semibold text-r-ink" : "text-r-muted"}`}>{label}</span>
            </button></li>;
        })}</ul>
        <AnimatePresence>{chosen.length > 0 && <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease }} className="mt-10" aria-labelledby="wish-title">
            <h2 id="wish-title" className="font-display text-xl font-semibold">Habt ihr einen Wunsch?</h2>
            <p className="mt-1 text-sm leading-5 text-r-muted">Muss nicht sein. Crave hält sich daran.</p>
            <ul className="mt-2">{chosen.map(({ key, label }) => {
                const wish = draft.wishes[key] ?? "";
                const showing = open === key;
                return <li key={key} className="border-b border-r-line/70 last:border-b-0">
                    <button type="button" aria-expanded={showing} onClick={() => { tick(); setOpen(showing ? null : key); }} className="flex min-h-[3.5rem] w-full items-center gap-3 text-left transition active:opacity-60">
                        <span className="shrink-0 text-[16px] font-semibold">{label}</span>
                        <span className={`min-w-0 flex-1 truncate text-right text-[15px] ${wish.trim() && !showing ? "text-r-accent" : "text-r-muted"}`}>{showing ? "" : wish.trim() || "Wunsch dazu"}</span>
                        <motion.span aria-hidden="true" className="grid shrink-0 text-r-muted" animate={{ rotate: showing ? 45 : 0 }} transition={{ duration: 0.25, ease }}><Plus size={18} /></motion.span>
                    </button>
                    <AnimatePresence initial={false}>{showing && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.28, ease }} className="overflow-hidden">
                        <textarea autoFocus value={wish} onChange={(event) => onChange({ wishes: { ...draft.wishes, [key]: event.target.value } })} maxLength={600} rows={2} aria-label={`Wunsch zu ${label}`} placeholder={key === "dessert" || key === "kuchen" ? "Ohne Backofen, gern mit Schokolade" : key === "getraenk" ? "Ohne Alkohol, etwas Warmes" : "Etwas Warmes, höchstens eine Stunde"} className={`mb-4 scroll-mb-40 ${field}`} />
                    </motion.div>}</AnimatePresence>
                </li>;
            })}</ul>
        </motion.section>}</AnimatePresence>
    </>;
}

/* ---------------------------------------------------------------- 4. Wann */

function When({ start, cook, today, tone, heads, dishes, onChange }: { start: string | null; cook: string | null; today: string; tone: string; heads: number; dishes: number; onChange: (next: Partial<Draft>) => void }) {
    const [picking, setPicking] = useState<"start" | "cook">("cook");
    const days = start && cook ? daysBetween(start, cook) : 0;
    const allowed = (iso: string) => picking === "cook" ? iso > today : iso >= today && cook !== null && iso < cook && daysBetween(iso, cook) <= MAX_DAYS;
    const thin = days * heads > ingredientsOf(dishes) * 1.3;
    const shown = Math.min(days, 5);
    const tab = (which: "start" | "cook", label: string, iso: string | null) => <button type="button" aria-pressed={picking === which} disabled={which === "start" && !cook} onClick={() => { tick(); setPicking(which); }} className={`flex-1 border-b-2 pt-1 pb-3 text-center transition ${picking === which ? "border-r-accent" : "border-r-line"} disabled:opacity-50`}>
        <span className={`block text-sm ${picking === which ? "font-semibold text-r-accent" : "text-r-muted"}`}>{label}</span>
        <span className="mt-0.5 block font-display text-[1.35rem] leading-tight font-semibold">{iso ? day(iso, { weekday: "short", day: "numeric", month: "short" }) : "Offen"}</span>
    </button>;
    return <>
        <div className="mt-7"><Question hint={picking === "cook" ? "Tippt auf den Tag, an dem ihr kocht." : "Tippt auf den Tag, an dem ihr zum ersten Mal öffnet."}>Wann kocht ihr?</Question></div>
        <div className="mt-6 flex gap-4">{tab("start", "Erster Tag", start)}{tab("cook", "Kochtag", cook)}</div>
        <div className="mt-4"><EventCalendar key={picking} focus={picking === "start" ? start : cook} start={start} cook={cook} today={today} allowed={allowed} onPick={(iso) => { if (picking === "cook") onChange({ cook: iso }); else onChange({ start: iso }); }} /></div>
        {days > 0 && start && cook && <motion.div key={`${start}-${cook}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }} className="mt-4 text-center">
            <div aria-hidden="true" className="flex items-end justify-center gap-1">
                {Array.from({ length: shown }, (_, index) => <span key={index} className="block h-12 w-12"><ParcelStill tone={tone} index={index} label={String(Number(addDays(start, index).slice(8, 10)))} className="h-full w-full" /></span>)}
                {days > shown && <span className="px-1.5 pb-3 font-display text-lg font-semibold text-r-muted">+{days - shown}</span>}
                <span className="block h-14 w-14 overflow-hidden"><RevealObject scene="golden" heat={0} open={false} tone={tone} /></span>
            </div>
            <p className="mx-auto mt-3 max-w-sm font-display text-[1.2rem] leading-snug text-balance">{days === 1 ? "Einmal öffnen, am nächsten Tag kochen." : `${days} Tage lang öffnet jeder etwas, dann wird gekocht.`}</p>
            {thin && <p className="mx-auto mt-2 max-w-sm text-[15px] leading-6 text-balance text-r-muted">Für so viele Tage reichen die Zutaten nicht. An manchen gibt es nur einen Hinweis.</p>}
        </motion.div>}
    </>;
}

/* ---------------------------------------------------------------- 5. Ideen */

const THINKING = ["Crave blättert in seinen Kochbüchern …", "Was passt zum Anlass?", "Verbotenes fliegt raus …", "Gleich hat Crave ein paar Ideen …"] as const;
const IDEA_ROW = 76;

/** Die Ideen laufen wie an einer Slot-Maschine durch. Gedrückt halten hält sie an. */
function IdeaReel({ ideas }: { ideas: string[] }) {
    const reduceMotion = useReducedMotion();
    const [turn, setTurn] = useState(0);
    const [held, setHeld] = useState(false);
    useEffect(() => {
        if (reduceMotion || held || ideas.length < 2) return;
        const timer = window.setInterval(() => setTurn((value) => value + 1), 1900);
        return () => window.clearInterval(timer);
    }, [reduceMotion, held, ideas.length]);
    if (reduceMotion || ideas.length < 2) return <ul className="mt-8 space-y-4 text-center font-display text-[1.35rem] leading-snug font-semibold text-balance">{ideas.map((idea) => <li key={idea}>{idea}</li>)}</ul>;
    const at = (position: number) => ideas[((position % ideas.length) + ideas.length) % ideas.length];
    return <div role="img" aria-label={`Ideen: ${ideas.join(", ")}`} onPointerDown={() => setHeld(true)} onPointerUp={() => setHeld(false)} onPointerLeave={() => setHeld(false)} onPointerCancel={() => setHeld(false)} className="relative mt-4 touch-pan-y select-none" style={{ height: IDEA_ROW * 5 }}>
        <span className="absolute inset-x-0 top-1/2 h-[4.75rem] -translate-y-1/2 border-y border-r-accent/45 bg-[linear-gradient(90deg,transparent,color-mix(in_oklab,var(--r-accent)_20%,transparent)_25%,color-mix(in_oklab,var(--r-accent)_20%,transparent)_75%,transparent)]" />
        <ul aria-hidden="true" className="absolute inset-0 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_38%,black_62%,transparent)]"><AnimatePresence initial={false}>{[-2, -1, 0, 1, 2].map((offset) => {
            const far = Math.abs(offset);
            return <motion.li key={turn + offset} className="absolute inset-x-0 flex items-center justify-center px-6 text-center" style={{ height: IDEA_ROW, top: IDEA_ROW * 2 }} initial={{ y: IDEA_ROW * 3, opacity: 0 }} exit={{ y: IDEA_ROW * -3, opacity: 0 }}
                animate={{ y: offset * IDEA_ROW, opacity: far === 0 ? 1 : far === 1 ? 0.42 : 0.14, scale: far === 0 ? 1 : 0.82 }} transition={{ type: "spring", stiffness: 140, damping: 22 }}>
                <span className="line-clamp-2 font-display text-[1.4rem] leading-tight font-semibold text-balance">{at(turn + offset)}</span>
            </motion.li>;
        })}</AnimatePresence></ul>
    </div>;
}

function Ideas({ ideas, tone, title, recap, onRetry }: { ideas: { list: string[] | null; error: string }; tone: string; title: string; recap: string[]; onRetry: () => void }) {
    return <>
        <div className="mt-7"><Question hint={recap.join(", ")}>{title}</Question></div>
        {ideas.list ? <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 240, damping: 22 }}>
            <IdeaReel ideas={ideas.list} />
            <p className="mx-auto mt-4 max-w-xs text-center text-[16px] leading-6 text-balance text-r-muted">So könnte es werden. Was ihr wirklich kocht, sucht Crave heimlich aus.</p>
            <button type="button" onClick={onRetry} className="mx-auto mt-2 flex min-h-11 items-center gap-2 px-4 text-[15px] font-semibold text-r-accent transition active:scale-95"><RotateCcw size={15} aria-hidden="true" />Andere Ideen</button>
        </motion.div> : ideas.error ? <div role="alert" className="mt-16 text-center">
            <p className="font-display text-[1.35rem] leading-snug font-semibold text-balance">{ideas.error}</p>
            <button type="button" onClick={onRetry} className="mx-auto mt-3 flex min-h-11 items-center gap-2 px-4 text-[15px] font-semibold text-r-accent"><RotateCcw size={15} aria-hidden="true" />Erneut versuchen</button>
            <p className="mx-auto mt-3 max-w-xs text-[15px] leading-6 text-balance text-r-muted">Du kannst das Event auch ohne Ideen starten.</p>
        </div> : <div role="status" className="mt-10 text-center">
            <motion.div className="mx-auto aspect-square w-[min(56vw,30svh,240px)]" animate={{ rotate: [-0.8, 0.8, -0.8] }} transition={{ duration: 0.5, repeat: Infinity }}><RevealObject scene="pot" heat={0.6} open={false} tone={tone} /></motion.div>
            <div className="mt-6"><CyclingLine lines={THINKING} className="font-display text-[1.25rem] text-r-ink" /></div>
        </div>}
    </>;
}

/** Das Event ist angelegt: Das Paket landet auf dem Podest, dann geht es ins Event. */
function Landed({ tone, day: label }: { tone: string; day: string }) {
    return <div role="status" className="flex min-h-[80svh] flex-col justify-center text-center">
        <Hero opener={null} tone={tone} index={0} label={label} lively={false} />
        <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.45, ease }} className="mt-6 font-display text-[2.4rem] leading-tight font-semibold">Abgemacht!</motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 0.4 }} className="mx-auto mt-2 max-w-[17rem] text-[16px] text-balance text-r-muted">Crave sucht jetzt heimlich eure Gerichte aus.</motion.p>
    </div>;
}
