"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronLeft, LoaderCircle, RotateCcw, ScrollText, SendHorizontal, ShoppingBasket } from "lucide-react";

import { Chat, DishPage, DishState, KitchenDish, KitchenTable } from "@/components/event-kitchen";
import { OpenerStill, Pedestal } from "@/components/event-opener";
import { ParcelStill } from "@/components/event-parcel";
import { DishNight, ItemArch, JuryPhoto, JuryShow, NightDish, NightGuess, PenaltyTotal, Unpack } from "@/components/event-show";
import { day, playerName, plural } from "@/components/event-stage";
import { HandicapName } from "@/components/handicap-visual";
import { CartButton } from "@/components/ingredient-cart";
import { ARCH, MainButton } from "@/components/reise-reveal";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { CyclingLine, MetaLine, Point, cssVars, ease, tint } from "@/components/reise-ui";
import { Toast, useToast } from "@/components/toast";
import { SceneKey } from "@/lib/enthuellung";
import { Drop, DropItem, EventDetail, EventSummary, Opener, eventApi, formatAmount } from "@/lib/events";
import { pop, success, tick } from "@/lib/haptics";
import { reiseApi } from "@/lib/reise-api";

/**
 * Versteckte Vorschau des neuen Event-Looks. Spielt das letzte abgeschlossene Event noch einmal durch, mit den echten Bildern.
 * Alles bleibt auf dem Gerät: kein Aufruf ändert etwas, keine Frage geht an die KI.
 */

const TONES = ["#ef7f86", "#f0a24a", "#7cc3a0", "#9db0f5", "#d79be0"];
const toneOf = (title: string) => TONES[[...title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % TONES.length];
const coverRadius = (origin: Point) => Math.hypot(Math.max(origin.x, window.innerWidth - origin.x), Math.max(origin.y, window.innerHeight - origin.y)) + 20;

/** Bis das Backend die Szene mitschickt, reicht für die Vorschau die Art des Gerichts. */
function sceneOf(category: string, title: string): SceneKey {
    const text = `${category} ${title}`.toLowerCase();
    if (/getränk|cocktail|drink/.test(text)) return "shaker";
    if (/suppe|eintopf|risotto|curry|pasta|gulasch/.test(text)) return "pot";
    if (/kuchen|gebäck|plätzchen|tarte|auflauf|gratin|brot|pizza|strudel/.test(text)) return "oven";
    if (/salat|eis|mousse|creme|tiramisu|panna/.test(text)) return "fridge";
    return "cloche";
}

type Show = {
    title: string; tone: string; drops: Drop[]; todayIndex: number; cookDate: string; dishes: KitchenDish[]; photos: Record<string, JuryPhoto[]>; handicaps: EventDetail["handicaps"];
    guesses: { dish: string; name: string; me: boolean; guess: string; correct: boolean }[]; players: { name: string; me: boolean }[];
};

/** Welcher Tag beim Auspacken am meisten zeigt: mehrere Zutaten, am besten mit Handicap, und möglichst nicht der erste. */
function bestDay(drops: Drop[]) {
    let best = -1;
    let top = -1;
    drops.forEach((drop, index) => {
        const items = drop.items ?? [];
        if (!items.length) return;
        const score = Math.min(items.length, 3) * 2 + (items.some((item) => item.handicap) ? 3 : 0) + (index >= 2 ? 2 : 0) + (index < drops.length - 1 ? 1 : 0);
        if (score > top) { top = score; best = index; }
    });
    return best;
}

function fromEvent(event: EventDetail): Show | null {
    const today = bestDay(event.drops);
    if (today < 0 || !event.recipes.length) return null;
    const key = (name: string) => name.toLowerCase().replace(/\([^)]*\)/g, "").trim();
    const pictures = new Map(event.drops.flatMap((drop) => drop.items ?? []).filter((item) => item.image_data).map((item) => [key(item.name), item.image_data]));
    const dishes = event.recipes.map((recipe): KitchenDish => ({
        id: recipe.id, category: recipe.category, title: recipe.title, description: recipe.description, image: recipe.image_data, minutes: recipe.total_time_minutes, servings: recipe.servings,
        scene: sceneOf(recipe.category, recipe.title), ingredients: recipe.ingredients.map((item) => ({ name: item.name, amount: item.amount, unit: item.unit, image: pictures.get(key(item.name)) ?? null })),
        judged: recipe.jury.verdict ?? { ...SAMPLE_VERDICT, recipe_id: recipe.id, title: recipe.title },
    }));
    const photos = Object.fromEntries(dishes.map((dish) => {
        const handed = event.submissions.filter((entry) => entry.recipe_id === dish.id);
        return [dish.id, handed.length ? handed.map((entry) => ({ name: playerName(entry.email, entry.is_me), image: entry.image_data, taste: entry.taste_rating })) : [{ name: "Du", image: dish.image, taste: 8 }]];
    }));
    return {
        title: event.title, tone: toneOf(event.title), drops: event.drops, todayIndex: today, cookDate: event.cook_date, dishes, photos,
        handicaps: event.handicaps.filter((entry) => entry.tier !== "light"),
        guesses: (event.guessing?.results ?? []).map((entry) => ({ dish: entry.recipe_id, name: playerName(entry.email, entry.is_me), me: entry.is_me, guess: entry.guess, correct: Boolean(entry.correct) })),
        players: event.stats.map((entry) => ({ name: playerName(entry.email, entry.is_me), me: entry.is_me })).sort((a, b) => Number(b.me) - Number(a.me)),
    };
}

const SAMPLE_VERDICT = { recipe_id: "", title: "", penalty: 3, verdict: "Mutig gewürzt und fast punktgenau. Beim Anrichten war die Uhr schneller als ihr.", categories: [
    { name: "Nähe zum Original", penalty: 1, comment: "Man erkennt das Gericht sofort, nur die Kruste fehlt." },
    { name: "Handwerk", penalty: 0, comment: "Gleichmäßig geschnitten, sauber gegart." },
    { name: "Anrichten", penalty: 2, comment: "Die Sauce hat den ganzen Teller erobert." },
] };

/** Ohne abgeschlossenes Event: Zutaten und Gerichte aus dem Zutatenbuch der Reise, als Beispiel zusammengestellt. */
async function fromPantry(): Promise<Show | null> {
    const pantry = await reiseApi.pantry();
    const known = pantry.ingredients.filter((item) => item.image).slice(0, 9);
    if (known.length < 3) return null;
    const pages = await Promise.all(known.map((item) => reiseApi.ingredient(item.key)));
    const start = Date.now();
    const iso = (offset: number) => new Date(start + offset * 86_400_000).toISOString().slice(0, 10);
    const item = (index: number) => ({ name: pages[index % pages.length].name, amount: 100 + (index % 4) * 50, unit: "g", image_data: pages[index % pages.length].image, handicap: null });
    const drops = Array.from({ length: 6 }, (_, index): Drop => ({ day_index: index, date: iso(index - 3), state: "revealed", items: index === 3 ? [item(3), item(4)] : [item(index)], teaser: null }));
    const cooked = [...new Map(pages.flatMap((page) => page.dishes).map((dish) => [dish.stage_id, dish])).values()].slice(0, 3);
    if (!cooked.length) return null;
    const dishes = cooked.map((dish, index): KitchenDish => ({
        id: dish.stage_id, category: ["Vorspeise", "Abendessen", "Dessert"][index], title: dish.title, description: "", image: dish.image, minutes: 45, servings: 2, scene: sceneOf("", dish.title),
        ingredients: pages.slice(index * 2, index * 2 + 5).map((page, position) => ({ name: page.name, amount: 100 + position * 40, unit: "g", image: page.image })), judged: { ...SAMPLE_VERDICT, recipe_id: dish.stage_id, title: dish.title },
    }));
    return { title: "Ein Beispiel-Abend", tone: TONES[1], drops, todayIndex: 3, cookDate: iso(3), dishes, photos: Object.fromEntries(dishes.map((dish) => [dish.id, [{ name: "Du", image: dish.image, taste: 8 }, { name: "Lena", image: dish.image, taste: 7 }]])), handicaps: [], guesses: [], players: [{ name: "Du", me: true }, { name: "Lena", me: false }] };
}

async function loadShow(): Promise<Show | null> {
    const events = await eventApi<EventSummary[]>("/events");
    const finished = events.filter((event) => event.phase === "finished").sort((a, b) => b.cook_date.localeCompare(a.cook_date));
    for (const event of finished.slice(0, 3)) {
        const show = fromEvent(await eventApi<EventDetail>(`/events/${event.id}`));
        if (show) return show;
    }
    return fromPantry();
}

export function EventVorschau() {
    const [show, setShow] = useState<Show | null | undefined>(undefined);
    const [error, setError] = useState("");
    const [part, setPart] = useState<"parcels" | "kitchen">("parcels");
    const [round, setRound] = useState(0);
    useEffect(() => { loadShow().then(setShow).catch((reason: Error) => setError(reason.message)); }, []);
    useEffect(() => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        const before = meta?.content;
        if (meta) meta.content = "#15110d";
        return () => { if (meta && before) meta.content = before; };
    }, []);
    const [opener, setOpener] = useState<Opener | null>(null);
    const [occasion, setOccasion] = useState("");
    const tone = opener?.color ?? show?.tone ?? TONES[1];
    return <MotionConfig reducedMotion="user">
        <main className="reise relative min-h-dvh flex-1 bg-r-bg text-r-ink" style={cssVars({ "--r-accent": tone })}>
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[70svh]" style={{ background: `radial-gradient(ellipse 100% 70% at 50% 0%, ${tint(tone, 38)}, transparent 75%)` }} />
            <div className="relative mx-auto max-w-2xl px-5 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-[calc(8rem+env(safe-area-inset-bottom))]">
                {/* Nur in der Vorschau: zwischen den Tagen springen. */}
                <div className="flex min-h-12 items-center gap-1 text-[15px]">
                    <Link href="/events" aria-label="Zurück zu den Events" className="-ml-2 grid h-11 w-11 place-items-center rounded-full text-r-muted transition active:scale-90"><ChevronLeft size={22} aria-hidden="true" /></Link>
                    <span className="mr-auto text-r-muted">Vorschau</span>
                    {([["parcels", "Päckchen"], ["kitchen", "Kochtag"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={part === key} onClick={() => { tick(); setPart(key); setRound(round + 1); window.scrollTo({ top: 0 }); }} className={`min-h-11 px-2.5 font-semibold transition-colors ${part === key ? "text-r-accent" : "text-r-muted"}`}>{label}</button>)}
                    <button type="button" onClick={() => { tick(); setRound(round + 1); }} aria-label="Von vorn" className="-mr-2 grid h-11 w-11 place-items-center rounded-full text-r-muted transition active:scale-90"><RotateCcw size={18} aria-hidden="true" /></button>
                </div>
                {error ? <p role="alert" className="mt-20 text-center text-[15px]">{error}</p>
                    : show === undefined ? <div className="grid h-[60svh] place-items-center"><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></div>
                        : show === null ? <p className="mt-20 text-center text-[15px] leading-6 text-r-muted">Für die Vorschau braucht es ein abgeschlossenes Event oder ein paar Zutaten in der Reise.</p>
                            : part === "parcels" ? <><TryOpener opener={opener} onOpener={(next, title) => { setOpener(next); setOccasion(title); setRound(round + 1); }} /><Parcels key={`parcels-${round}`} show={{ ...show, tone, title: occasion || show.title }} opener={opener} onCook={() => { setPart("kitchen"); window.scrollTo({ top: 0 }); }} /></> : <Kitchen key={`kitchen-${round}`} show={{ ...show, tone, title: occasion || show.title }} />}
            </div>
        </main>
    </MotionConfig>;
}

function Title({ children, meta }: { children: string; meta: string[] }) {
    return <header className="mt-3 text-center">
        <h1 lang="de" className="font-display text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.01em] text-balance break-words hyphens-auto">{children}</h1>
        <div className="mt-2.5 flex justify-center"><MetaLine items={meta} /></div>
    </header>;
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

/* ---------------------------------------------------------------- Die Päckchen-Tage */

function Parcels({ show, opener, onCook }: { show: Show; opener: Opener | null; onCook: () => void }) {
    const reduceMotion = useReducedMotion();
    const { drops, todayIndex, tone } = show;
    const [opened, setOpened] = useState(false);
    const [open, setOpen] = useState<Spot | null>(null);
    const [carted, setCarted] = useState<Set<string>>(new Set());  // nur in der Vorschau: Die echte Einkaufsliste bleibt, wie sie ist
    const { toast, show: notify, hide } = useToast(2600);
    const today = drops[todayIndex];
    const spots = spotsOf(drops, todayIndex, opened);
    const mine = spots.filter((spot) => spot.item);
    const allCarted = mine.every((spot) => carted.has(spot.key));
    const viewing = open?.kind === "item" || open?.kind === "hint";
    const daysLeft = Math.max(1, Math.round((Date.parse(show.cookDate) - Date.parse(today.date)) / 86_400_000));
    const weekday = day(today.date, { weekday: "long" });
    const other = show.players.find((player) => !player.me);
    const rows = Array.from({ length: Math.ceil(spots.length / 3) }, (_, row) => spots.slice(row * 3, row * 3 + 3));
    const dateLabel = (drop: Drop) => String(Number(drop.date.slice(8, 10)));
    const unwrap = () => { tick(); setOpen(spots.find((spot) => spot.kind === "today") ?? null); };
    function toCart(wanted: { key: string; item?: DropItem }[]) {
        const fresh = wanted.filter((entry) => !carted.has(entry.key));
        if (!fresh.length) { tick(); notify(wanted.length === 1 ? "Steht schon auf der Liste" : "Steht schon alles auf der Liste"); return; }
        success();
        setCarted(new Set([...carted, ...fresh.map((entry) => entry.key)]));
        notify(`${fresh.length === 1 ? fresh[0].item?.name : `${fresh.length} Zutaten`} auf der Liste (nur Vorschau)`);
    }

    return <>
        <Title meta={[`Tag ${todayIndex + 1} von ${drops.length}`, daysLeft === 1 ? "Morgen wird gekocht" : `Noch ${daysLeft} Tage bis zum Kochtag`]}>{show.title}</Title>
        <AnimatePresence initial={false}>
            {!opened && <motion.section key="today" className="-mx-5 overflow-hidden px-5" exit={{ height: 0, opacity: 0, transition: { duration: 0.5, ease } }} aria-label="Dein heutiges Päckchen">
                <button type="button" onClick={unwrap} aria-label={opener ? `${opener.button}, für ${weekday}` : `Päckchen für ${weekday} auspacken`} className="relative mx-auto mt-3 block h-[min(40svh,330px)] w-full outline-none">
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 mx-auto h-full max-w-md opacity-50" style={{ background: `linear-gradient(to bottom, transparent, color-mix(in oklab, ${tone} 30%, rgba(255,240,205,0.6)) 22%, rgba(255,236,200,0.05) 85%, transparent)`, clipPath: "polygon(42% 0, 58% 0, 88% 100%, 12% 100%)" }} />
                    <span className="absolute bottom-3 left-1/2 -ml-36 block h-72 w-72"><Pedestal /></span>
                    <motion.span className="absolute bottom-9 left-1/2 -ml-[6.5rem] block h-52 w-52 origin-bottom" animate={reduceMotion ? undefined : { rotate: [0, -3.5, 3, -1.5, 0], y: [0, -5, 0, -2, 0] }} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 2.2 }}>{opener ? <OpenerStill opener={opener} index={todayIndex} label={dateLabel(today)} className="w-full text-[1.45rem] drop-shadow-[0_14px_14px_rgba(0,0,0,0.4)]" /> : <ParcelStill tone={tone} index={todayIndex} label={dateLabel(today)} className="h-full w-full drop-shadow-[0_18px_16px_rgba(0,0,0,0.4)]" />}</motion.span>
                </button>
                <div className="-mx-5 flex justify-center px-8 pt-4 pb-10"><MainButton glow onClick={unwrap}>{opener?.button ?? "Jetzt auspacken"}</MainButton></div>
            </motion.section>}
        </AnimatePresence>
        {opened && <motion.p className="mt-5 text-center font-display text-[1.3rem] leading-snug text-balance" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4, duration: 0.5, ease }}>{todayIndex === drops.length - 1 ? "Alles ausgepackt. Morgen wird gekocht." : opener?.next_day ?? "Um Mitternacht steht das nächste Päckchen da."}</motion.p>}

        <section className={opened ? "mt-9" : "mt-1"} aria-labelledby="shelf-title">
            <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 id="shelf-title" className="font-display text-2xl font-semibold">Dein Regal</h2>
                {mine.length > 1 && <button type="button" onClick={() => toCart(mine)} className="relative -mr-2 flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-r-accent transition active:scale-95 hit">
                    {allCarted ? <Check size={16} strokeWidth={2.5} aria-hidden="true" /> : <ShoppingBasket size={16} aria-hidden="true" />}{allCarted ? "Alles auf der Liste" : "Alle auf die Liste"}
                </button>}
            </div>
            <div className="mt-4 space-y-6">{rows.map((row, position) => <div key={position}>
                <div className="grid grid-cols-3 items-end gap-x-4 px-3">{row.map((spot) => <Place key={spot.key} spot={spot} opener={opener} tone={tone} when={spot.drop ? day(spot.drop.date, { weekday: "long", day: "numeric", month: "long" }) : ""} label={spot.drop ? dateLabel(spot.drop) : ""} fresh={opened && spot.index === todayIndex}
                    carted={carted.has(spot.key)} onCart={() => toCart([spot])} onOpen={() => { tick(); if (spot.kind === "cook") onCook(); else setOpen(spot); }} />)}</div>
                <span aria-hidden="true" className="block h-3 rounded-[3px] bg-linear-to-b from-[#b98350] to-[#5f3c1e] shadow-[0_12px_18px_-8px_rgba(0,0,0,0.7)]" />
                <div className="mt-2 grid grid-cols-3 gap-x-2 px-1 text-center text-sm leading-[1.2rem]">{row.map((spot) => <span key={spot.key} lang="de" className="min-w-0 px-1 break-words hyphens-auto">
                    {spot.kind === "item" && spot.item ? <><span className="block font-semibold text-r-ink"><HandicapName item={spot.item} /></span><span className="block text-r-muted tabular-nums">{formatAmount(spot.item.amount, spot.item.unit)}</span>{spot.item.handicap && <span className="block text-[#ff8f86]">{spot.item.handicap.title}</span>}</>
                        : spot.kind === "hint" ? <span className="text-r-muted">Ein Hinweis</span>
                            : spot.kind === "today" ? <span className="font-semibold text-r-accent">Heute</span>
                                : spot.kind === "cook" ? <span className="font-semibold text-r-gold">Kochtag</span>
                                    : <span className="text-r-muted">{spot.drop && day(spot.drop.date, { weekday: "long" })}</span>}
                </span>)}</div>
            </div>)}</div>
        </section>

        {other && <section className="mt-10" aria-labelledby="team-title">
            <h2 id="team-title" className="font-display text-2xl font-semibold">Wer hat schon geöffnet?</h2>
            <ul className="mt-2">{show.players.map((player) => {
                const count = player.me ? todayIndex + (opened ? 1 : 0) : todayIndex + 1;
                return <li key={player.name} className="flex min-h-14 items-center gap-4 border-b border-r-line/70 py-2.5 last:border-b-0">
                    <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{player.name}</span>
                    <span className="flex shrink-0 gap-1" aria-hidden="true">{drops.slice(0, 14).map((drop, index) => <span key={drop.day_index} className={`h-4 w-3 transition-colors duration-500 ${ARCH} ${index < count ? "bg-r-accent" : "bg-r-line"}`} />)}</span>
                    <span className="w-12 shrink-0 text-right text-sm text-r-muted tabular-nums">{count} / {drops.length}</span>
                </li>;
            })}</ul>
        </section>}

        <AnimatePresence>
            {open?.drop && <Unpack key={open.key} items={viewing ? open.item ? [open.item] : [] : open.drop.items ?? []} teaser={open.drop.teaser ?? null} day={day(open.drop.date, { weekday: "long" })} tone={tone} index={open.index} label={dateLabel(open.drop)} opener={opener} viewing={viewing}
                cart={{ has: (position) => carted.has(viewing ? open.key : itemKey(open.index, position)), add: (position) => { const item = viewing ? open.item : open.drop?.items?.[position]; if (item) toCart([{ key: viewing ? open.key : itemKey(open.index, position), item }]); } }}
                onClose={() => setOpen(null)} onDone={() => { if (!viewing) { setOpened(true); window.setTimeout(pop, 700); } setOpen(null); }} />}
        </AnimatePresence>
        {/* Über dem Auspacken (z-95), damit die Rückmeldung auch dort zu sehen ist. */}
        <div className="relative z-[97]"><Toast toast={toast} onDismiss={hide} lifted={open !== null} /></div>
    </>;
}

/** Ein Platz im Regal. Jede ausgepackte Zutat hat ihren eigenen, damit Bild, Menge und Einkaufskorb zusammenstehen. */
type Spot = { key: string; kind: "item" | "hint" | "today" | "locked" | "cook"; index: number; drop?: Drop; item?: DropItem };
const itemKey = (index: number, position: number) => `${index}-${position}`;

function spotsOf(drops: Drop[], todayIndex: number, opened: boolean): Spot[] {
    const spots = drops.flatMap((drop, index): Spot[] => {
        if (index > todayIndex) return [{ key: `${index}`, kind: "locked", index, drop }];
        if (index === todayIndex && !opened) return [{ key: `${index}`, kind: "today", index, drop }];
        const items = drop.items ?? [];
        return items.length ? items.map((item, position) => ({ key: itemKey(index, position), kind: "item", index, drop, item })) : [{ key: `${index}`, kind: "hint", index, drop }];
    });
    return [...spots, { key: "cook", kind: "cook", index: drops.length }];
}

function Place({ spot, opener, tone, when, label, fresh, carted, onCart, onOpen }: { spot: Spot; opener: Opener | null; tone: string; when: string; label: string; fresh: boolean; carted: boolean; onCart: () => void; onOpen: () => void }) {
    if (spot.kind === "cook") return <button type="button" onClick={onOpen} aria-label="Kochtag" className="relative block aspect-[5/6] w-full transition active:scale-95"><span aria-hidden="true" className="absolute inset-2 rounded-full bg-r-gold/30 blur-xl" /><span className="absolute inset-x-0 bottom-0 block aspect-square"><RevealObject scene="golden" heat={0} open={false} tone={tone} /></span></button>;
    if (spot.kind === "locked") return <span role="img" aria-label={`${when}, noch verschlossen`} className="flex aspect-[5/6] w-full items-end">{opener ? <OpenerStill opener={opener} index={spot.index} label={label} className="w-full text-[0.95rem] brightness-[0.62] saturate-[0.8]" /> : <ParcelStill tone={tone} index={spot.index} label={label} className="block w-full brightness-[0.62] saturate-[0.8]" />}</span>;
    if (spot.kind === "today") return <button type="button" onClick={onOpen} aria-label={`${opener?.button ?? "Päckchen auspacken"}, ${when}`} className={`relative block aspect-[5/6] w-full border-2 border-b-0 border-dashed border-r-accent/70 transition active:scale-95 ${ARCH}`} style={{ background: `radial-gradient(ellipse at 50% 100%, color-mix(in oklab, ${tone} 38%, transparent), transparent 72%)` }}><motion.span aria-hidden="true" className={`absolute inset-0 ${ARCH}`} style={{ boxShadow: `0 0 26px -2px ${tone}` }} animate={{ opacity: [0.25, 0.9, 0.25] }} transition={{ duration: 2.2, repeat: Infinity }} /></button>;
    const position = Number(spot.key.split("-")[1] ?? 0);
    return <motion.div className="relative aspect-[5/6] w-full origin-bottom" initial={fresh ? { y: -90, scale: 1.25, opacity: 0 } : false} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ delay: fresh ? 0.45 + position * 0.14 : 0, type: "spring", stiffness: 320, damping: 17 }}>
        <motion.button type="button" onClick={onOpen} whileTap={{ scale: 0.95 }} aria-label={spot.item ? `${spot.item.name} groß ansehen` : `Hinweis vom ${when} ansehen`} className={`block h-full w-full ${ARCH}`}>
            {spot.item ? <ItemArch item={spot.item} className="h-full w-full" /> : <span className={`grid h-full w-full place-items-center bg-[#2a2019] text-r-accent ${ARCH}`}><ScrollText size={26} aria-hidden="true" /></span>}
        </motion.button>
        {spot.item && <CartButton name={spot.item.name} active={carted} onClick={onCart} className={`absolute -right-2 bottom-1.5 grid h-10 w-10 place-items-center rounded-full ring-[3px] ring-r-bg transition duration-150 active:scale-90 hit ${carted ? "bg-r-accent text-r-on-accent" : "bg-[#46362a] text-r-ink"}`} />}
    </motion.div>;
}

/* ---------------------------------------------------------------- Der Kochtag */

function Kitchen({ show }: { show: Show }) {
    const { dishes, tone } = show;
    const [revealed, setRevealed] = useState(false);
    const [bonus, setBonus] = useState(0);  // 3 Strafpunkte weniger je richtigem Tipp, wie im echten Event
    const [night, setNight] = useState(false);
    const [states, setStates] = useState<Record<string, DishState>>(() => Object.fromEntries(dishes.map((dish) => [dish.id, "sealed"])));
    const [layer, setLayer] = useState<{ id: string; origin: Point; radius: number } | null>(null);
    const [verdict, setVerdict] = useState<string | null>(null);
    const [chats, setChats] = useState<Record<string, Chat[]>>({});
    const [handed, setHanded] = useState<Record<string, { photo: string; taste: number }>>({});
    const reduceMotion = useReducedMotion();
    const timers = useRef<number[]>([]);
    const toTop = useRef(false);
    useEffect(() => { const list = timers.current; return () => list.forEach((timer) => window.clearTimeout(timer)); }, []);
    const partner = show.players.find((player) => !player.me)?.name ?? "die andere Person";
    const clues = useMemo(() => show.drops.flatMap((drop) => drop.items ?? []), [show.drops]);
    const nightDishes: NightDish[] = dishes;
    const asked = Object.values(chats).flat().filter((entry) => entry.role === "cook").length;
    const judged = dishes.filter((dish) => states[dish.id] === "judged");
    const complete = judged.length === dishes.length;
    const total = judged.reduce((sum, dish) => sum + dish.judged.penalty, 0) + asked - bonus;
    const current = layer ? dishes.find((dish) => dish.id === layer.id) ?? null : null;
    const watched = verdict ? dishes.find((dish) => dish.id === verdict) ?? null : null;

    // Nach dem Enthüllen zum ersten Teller, aber erst, wenn der Browser beim Schließen seine alte Scrollposition gesetzt hat.
    function scrollUp() {
        if (!toTop.current) return;
        toTop.current = false;
        timers.current.push(window.setTimeout(() => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }), 120));
    }
    function guessesFor(dish: NightDish, mine: string): NightGuess[] {
        const real = show.guesses.filter((guess) => guess.dish === dish.id && !guess.me);
        const hit = mine.trim().length > 2 && dish.title.toLowerCase().split(/[\s-]+/).some((word) => word.length > 3 && mine.toLowerCase().includes(word));
        return [{ name: "Du", me: true, guess: mine, correct: hit }, ...(real.length ? real.map((guess) => ({ name: guess.name, me: false, guess: guess.guess, correct: guess.correct })) : show.players.filter((player) => !player.me).map((player) => ({ name: player.name, me: false, guess: dish.title, correct: true })))];
    }
    function ask(id: string, question: string) {
        setChats((all) => ({ ...all, [id]: [...(all[id] ?? []), { role: "user", text: question }] }));
        timers.current.push(window.setTimeout(() => { success(); setChats((all) => ({ ...all, [id]: [...(all[id] ?? []), { role: "cook", text: "In der Vorschau antwortet hier niemand wirklich. Im echten Event kommt an dieser Stelle der Hinweis zu genau diesem Gericht." }] })); }, 1600));
    }
    function handIn(id: string, photo: string, taste: number) {
        setHanded((all) => ({ ...all, [id]: { photo, taste } }));
        setStates((all) => ({ ...all, [id]: "judging" }));
        timers.current.push(window.setTimeout(() => setVerdict(id), 1400));
    }

    return <>
        <Title meta={[day(show.cookDate, { weekday: "long", day: "numeric", month: "long" }), plural(dishes.length, "Gericht", "Gerichte")]}>{revealed ? "Eure Küche" : "Heute wird gekocht"}</Title>
        <p className="mx-auto mt-3 max-w-sm text-center text-[15px] leading-6 text-balance text-r-muted">{revealed ? complete ? "Alle Gerichte sind bewertet." : "Tippt auf einen Teller, um dieses Gericht zu kochen." : "Unter den Hauben warten eure Gerichte. Erst wird geraten, dann enthüllt."}</p>
        <div className="mt-6"><KitchenTable dishes={dishes} states={states} handedIn={(id) => states[id] === "cooking" ? 0 : 1} players={show.players.length} tone={tone} onOpen={(id, origin) => {
            tick();
            if (states[id] === "sealed") { setNight(true); return; }
            setLayer({ id, origin, radius: coverRadius(origin) });
        }}>
            {!revealed && <div className="mt-2 flex justify-center px-3"><MainButton glow onClick={() => { tick(); setNight(true); }}>Raten und enthüllen</MainButton></div>}
            {judged.length > 0 && <motion.section className="mt-6" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.5, ease }} aria-labelledby="bill-title">
                <h2 id="bill-title" className="font-display text-2xl font-semibold">Abrechnung</h2>
                <ul className="mt-1 text-[16px]">
                    {judged.map((dish) => <li key={dish.id} className="flex min-h-14 items-center justify-between gap-4 border-b border-r-line/70 py-2.5"><span className="min-w-0 break-words">{dish.title}</span><span className={`shrink-0 font-display text-xl font-semibold tabular-nums ${dish.judged.penalty < 0 ? "text-r-gold" : ""}`}>{dish.judged.penalty < 0 ? `−${Math.abs(dish.judged.penalty)}` : dish.judged.penalty}</span></li>)}
                    <li className="flex min-h-14 items-center justify-between gap-4 border-b border-r-line/70 py-2.5"><span>Fragen an die Küche</span><span className="font-display text-xl font-semibold tabular-nums">{asked}</span></li>
                    {bonus > 0 && <li className="flex min-h-14 items-center justify-between gap-4 border-b border-r-line/70 py-2.5 text-r-gold"><span>Richtig geraten</span><span className="font-display text-xl font-semibold tabular-nums">−{bonus}</span></li>}
                </ul>
                <div className="mt-5 flex items-end justify-between gap-4"><span className="pb-1"><span className="block font-display text-[1.3rem] font-semibold">{complete ? "Strafpunkte" : "Strafpunkte bisher"}</span><span className="block text-sm leading-5 text-r-muted">Damit kauft Crave die Handicaps<br />für euer nächstes Event.</span></span><PenaltyTotal key={total} value={total} /></div>
            </motion.section>}
        </KitchenTable></div>

        <AnimatePresence onExitComplete={scrollUp}>
            {night && <DishNight key="night" dishes={nightDishes} clues={clues} guessesFor={guessesFor} tone={tone} onClose={() => setNight(false)} onDone={(mine) => { setNight(false); setRevealed(true); setBonus(3 * dishes.flatMap((dish, index) => guessesFor(dish, mine[index])).filter((guess) => guess.correct).length); toTop.current = true; setStates(Object.fromEntries(dishes.map((dish) => [dish.id, "cooking"]))); }} />}
            {layer && current && <DishPage key={`dish-${current.id}`} dish={current} number={dishes.indexOf(current) + 1} total={dishes.length} origin={layer.origin} radius={layer.radius} tone={tone} state={states[current.id]}
                photo={handed[current.id]?.photo ?? show.photos[current.id]?.find((photo) => photo.name === "Du")?.image ?? null} taste={handed[current.id]?.taste ?? null} handicaps={show.handicaps} chat={chats[current.id] ?? []} tips={(chats[current.id] ?? []).filter((entry) => entry.role === "cook").length} partner={partner}
                onAsk={(question) => ask(current.id, question)} onHandIn={(photo, taste) => handIn(current.id, photo, taste)} onWatch={() => setVerdict(current.id)} onClose={() => setLayer(null)} />}
            {watched && <JuryShow key={`jury-${watched.id}`} judged={watched.judged} dish={watched} tone={tone}
                photos={(show.photos[watched.id] ?? []).map((photo) => photo.name === "Du" && handed[watched.id] ? { ...photo, image: handed[watched.id].photo, taste: handed[watched.id].taste } : photo)}
                onClose={() => { setStates((all) => ({ ...all, [watched.id]: "judged" })); setVerdict(null); }} onDone={() => { setStates((all) => ({ ...all, [watched.id]: "judged" })); setVerdict(null); setLayer(null); }} />}
        </AnimatePresence>
    </>;
}
