"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Gift, LoaderCircle, ScrollText, ShoppingBasket } from "lucide-react";

import { HandicapList } from "@/components/event-handicaps";
import { OpenerStill, Pedestal } from "@/components/event-opener";
import { ParcelStill } from "@/components/event-parcel";
import { ItemArch, Unpack } from "@/components/event-show";
import { Stage, day, hyphenate, longestWord, playerName, plural } from "@/components/event-stage";
import { HandicapName } from "@/components/handicap-visual";
import { CartButton, useIngredientCart } from "@/components/ingredient-cart";
import { ARCH, MainButton } from "@/components/reise-reveal";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { CyclingLine, MetaLine, Notice, ease } from "@/components/reise-ui";
import { Toast, useToast } from "@/components/toast";
import { Drop, DropItem, EventActions, EventDetail, Opener, Revealed, formatAmount } from "@/lib/events";
import { pop, tick, warn } from "@/lib/haptics";

/** Die Tage vor dem Kochtag: Jeden Tag steht ein Gegenstand (oder ein Päckchen) auf dem Podest, was herauskommt, landet im Regal. */

export function EventTitle({ children, meta }: { children: string; meta: string[] }) {
    // Zwei lange Angaben passen nicht nebeneinander, dann stehen sie mittig untereinander.
    const stacked = meta.join("").length > 44;
    return <header className="mt-3 text-center">
        <h1 lang="de" className={`font-display leading-[1.04] font-semibold tracking-[-0.01em] text-balance ${hyphenate} ${longestWord(children) > 13 ? "text-[2.1rem]" : "text-[2.6rem]"}`}>{children}</h1>
        {stacked ? <div className="mt-2.5 text-sm leading-6 text-r-muted">{meta.map((entry) => <p key={entry}>{entry}</p>)}</div> : <div className="mt-2.5 flex justify-center"><MetaLine items={meta} /></div>}
    </header>;
}

const dateLabel = (drop: Drop) => String(Number(drop.date.slice(8, 10)));
const longDay = (iso: string) => day(iso, { weekday: "long", day: "numeric", month: "long" });

/** Der Gegenstand auf seinem Podest im Lichtkegel. */
export function Hero({ opener, tone, index, label, lively, dim = false }: { opener: Opener | null; tone: string; index: number; label: string; lively: boolean; dim?: boolean }) {
    const reduceMotion = useReducedMotion();
    return <span className="relative mx-auto block h-[min(40svh,330px)] w-full">
        <span aria-hidden="true" className="absolute inset-x-0 top-0 mx-auto h-full max-w-md opacity-50" style={{ background: `linear-gradient(to bottom, transparent, color-mix(in oklab, ${tone} 30%, rgba(255,240,205,0.6)) 22%, rgba(255,236,200,0.05) 85%, transparent)`, clipPath: "polygon(42% 0, 58% 0, 88% 100%, 12% 100%)" }} />
        <span className="absolute bottom-3 left-1/2 -ml-36 block h-72 w-72"><Pedestal /></span>
        <motion.span key={index} className="absolute bottom-9 left-1/2 -ml-[6.5rem] block h-52 w-52 origin-bottom" initial={reduceMotion ? false : { y: -120, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 230, damping: 18 }}>
            <motion.span className={`block h-full w-full origin-bottom transition duration-500 ${dim ? "brightness-[0.55] saturate-[0.7]" : ""}`} animate={reduceMotion || !lively ? undefined : { rotate: [0, -3.5, 3, -1.5, 0], y: [0, -5, 0, -2, 0] }} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 2.2 }}>
                {opener ? <OpenerStill opener={opener} index={index} label={label} className="w-full text-[1.45rem] drop-shadow-[0_14px_14px_rgba(0,0,0,0.4)]" /> : <ParcelStill tone={tone} index={index} label={label} className="h-full w-full drop-shadow-[0_18px_16px_rgba(0,0,0,0.4)]" />}
            </motion.span>
        </motion.span>
    </span>;
}

const PAINTING = ["Die Bilder werden noch gemalt …", "Das dauert ein paar Minuten …", "Danach kannst du sofort öffnen …"] as const;

/** Was gerade offen ist: ein Tag wird geöffnet, oder etwas aus dem Regal wird noch einmal groß angesehen. */
type Open = { kind: "unwrap"; drop: Drop; index: number } | { kind: "item"; drop: Drop; index: number; position: number } | { kind: "hint"; drop: Drop; index: number };

export function ParcelDays({ event, stage, actions, tone, cartSource, preview }: {
    event: EventDetail; stage: Extract<Stage, { kind: "upcoming" | "running" }>; actions: EventActions; tone: string;
    /** Unter diesem Namen stehen die Zutaten auf der Einkaufsliste. */
    cartSource: string;
    /** Nur in der Vorschau: Die echte Einkaufsliste bleibt, wie sie ist, und das Regal führt direkt zum Kochtag. */
    preview?: { onCook: () => void };
}) {
    const [open, setOpen] = useState<Open | null>(null);
    const [fresh, setFresh] = useState<number | null>(null);
    const [mine, setMine] = useState<Record<number, Revealed>>({});  // schon geöffnet, auch wenn das Event noch nicht neu geladen ist
    const { toast, show: notify, hide } = useToast(2600);
    const list = useIngredientCart(cartSource, notify);
    const [pretend, setPretend] = useState<Set<string>>(new Set());
    const cart = !preview ? list : { has: (name: string) => pretend.has(name), add: (drafts: { name: string }[]) => { tick(); setPretend(new Set([...pretend, ...drafts.map((draft) => draft.name)])); notify(`${drafts.length === 1 ? drafts[0].name : `${drafts.length} Zutaten`} auf der Liste (nur Vorschau)`); } };
    const opener = event.opener ?? null;

    // Was gerade geöffnet wird, bleibt bis zum Schluss auf dem Podest: Sonst läge es schon im Regal, bevor es zu sehen war.
    const drops = event.drops.map((drop): Drop => {
        const opened = mine[drop.day_index];
        if (open?.kind === "unwrap" && open.drop.day_index === drop.day_index) return { ...drop, state: "available", items: undefined };
        return drop.state === "available" && opened ? { ...drop, state: "revealed", items: opened.items, teaser: opened.teaser } : drop;
    });
    const waiting = drops.filter((drop) => drop.state === "available");
    const next = waiting[0] ?? null;
    const opened = drops.filter((drop) => drop.state === "revealed");
    const spots = spotsOf(drops);
    const rows = Array.from({ length: Math.ceil(spots.length / 3) }, (_, row) => spots.slice(row * 3, row * 3 + 3));
    const items = spots.flatMap((spot) => spot.item ? [spot.item] : []);
    const allCarted = items.length > 0 && items.every((item) => cart.has(item.name));
    const others = event.stats.some((player) => !player.is_me);
    const pack = open?.kind === "unwrap" ? mine[open.drop.day_index] ?? null : null;
    const viewed = !open ? null : open.kind === "unwrap" ? pack?.items ?? null : open.kind === "item" ? [open.drop.items?.[open.position]].filter((item) => item !== undefined) : [];

    function unwrap(drop: Drop) { tick(); setFresh(null); setOpen({ kind: "unwrap", drop, index: drops.indexOf(drop) }); }
    async function reveal(drop: Drop) {
        try {
            const content = await actions.reveal(drop.day_index);
            setMine((all) => ({ ...all, [drop.day_index]: content }));
        } catch (caught) { warn(); setOpen(null); notify((caught as Error).message); }
    }
    const addToCart = (list: DropItem[]) => cart.add(list.map((item) => ({ name: item.name, amount: item.amount, unit: item.unit })));
    const meta = stage.kind === "upcoming"
        ? [`Los geht es ${stage.daysToStart === 1 ? "morgen" : `am ${longDay(event.start_date)}`}`, `Kochtag ${day(event.cook_date)}`]
        : [`Tag ${stage.day} von ${stage.total}`, stage.daysLeft === 1 ? "Morgen wird gekocht" : `Noch ${stage.daysLeft} Tage bis zum Kochtag`];

    return <>
        <EventTitle meta={meta}>{event.title}</EventTitle>
        <AnimatePresence initial={false}>
            {stage.kind === "upcoming" && drops[0]
                ? <section key="first" className="mt-3 text-center" aria-label="Das erste wartet schon"><Hero opener={opener} tone={tone} index={0} label={dateLabel(drops[0])} lively={false} dim />
                    <p className="mx-auto max-w-sm pt-4 pb-6 font-display text-[1.3rem] leading-snug text-balance">{stage.daysToStart === 1 ? "Morgen darfst du zum ersten Mal öffnen." : `In ${stage.daysToStart} Tagen darfst du zum ersten Mal öffnen.`}</p></section>
                : next && <motion.section key="today" className="-mx-5 overflow-hidden px-5" exit={{ height: 0, opacity: 0, transition: { duration: 0.5, ease } }} aria-label="Wartet auf dich">
                    <button type="button" onClick={() => unwrap(next)} disabled={event.images_pending} aria-label={`${opener?.button ?? "Päckchen auspacken"}, für ${day(next.date, { weekday: "long" })}`} className="mt-3 block w-full outline-none">
                        <Hero opener={opener} tone={tone} index={drops.indexOf(next)} label={dateLabel(next)} lively={!event.images_pending} dim={event.images_pending} />
                    </button>
                    {event.images_pending
                        ? <div className="flex min-h-24 flex-col items-center justify-center gap-2 pb-6 text-center" role="status"><LoaderCircle size={22} className="animate-spin text-r-accent" aria-hidden="true" /><CyclingLine lines={PAINTING} every={5000} className="text-[15px] text-r-muted" /></div>
                        : <div className="-mx-5 flex flex-col items-center px-8 pt-4 pb-10"><MainButton glow onClick={() => unwrap(next)}>{opener?.button ?? "Jetzt auspacken"}</MainButton>
                            {waiting.length > 1 && <p className="mt-4 text-[15px] text-r-muted">Für {day(next.date, { weekday: "long" })}. Danach {waiting.length === 2 ? "wartet noch eins" : `warten noch ${waiting.length - 1}`}.</p>}</div>}
                </motion.section>}
        </AnimatePresence>
        {stage.kind === "running" && !next && <motion.p className="mt-5 text-center font-display text-[1.3rem] leading-snug text-balance" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: fresh === null ? 0 : 0.4, duration: 0.5, ease }}>{stage.daysLeft === 1 ? "Alles ausgepackt. Morgen wird gekocht." : opener?.next_day ?? "Um Mitternacht steht das nächste Päckchen da."}</motion.p>}

        <section className={next ? "mt-1" : "mt-9"} aria-labelledby="shelf-title">
            <div className="flex min-h-11 items-center justify-between gap-3">
                <h2 id="shelf-title" className="font-display text-2xl font-semibold">Dein Regal</h2>
                {items.length > 1 && <button type="button" onClick={() => addToCart(items)} className="relative -mr-2 flex h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-r-accent transition active:scale-95 hit">
                    {allCarted ? <Check size={16} strokeWidth={2.5} aria-hidden="true" /> : <ShoppingBasket size={16} aria-hidden="true" />}{allCarted ? "Alles auf der Liste" : "Alle auf die Liste"}
                </button>}
            </div>
            <div className="mt-4 space-y-6">{rows.map((row, position) => <div key={position}>
                <div className="grid grid-cols-3 items-end gap-x-4 px-3">{row.map((spot) => <Place key={spot.key} spot={spot} opener={opener} tone={tone} cookDay={longDay(event.cook_date)} fresh={spot.drop !== undefined && spot.drop.day_index === fresh} disabled={event.images_pending}
                    carted={spot.item !== undefined && cart.has(spot.item.name)} onCart={() => { if (spot.item) addToCart([spot.item]); }}
                    onOpen={spot.kind === "cook" ? preview && (() => { tick(); preview.onCook(); }) : () => {
                        if (!spot.drop) return;
                        if (spot.kind === "open") { unwrap(spot.drop); return; }
                        tick();
                        setOpen(spot.kind === "item" ? { kind: "item", drop: spot.drop, index: spot.index, position: spot.position } : { kind: "hint", drop: spot.drop, index: spot.index });
                    }} />)}</div>
                <span aria-hidden="true" className="block h-3 rounded-[3px] bg-linear-to-b from-[#b98350] to-[#5f3c1e] shadow-[0_12px_18px_-8px_rgba(0,0,0,0.7)]" />
                <div className="mt-2 grid grid-cols-3 gap-x-2 px-1 text-center text-sm leading-[1.2rem]">{row.map((spot) => <span key={spot.key} lang="de" className="min-w-0 px-1 break-words hyphens-auto">
                    {spot.kind === "item" && spot.item ? <><span className="block font-semibold text-r-ink"><HandicapName item={spot.item} /></span><span className="block text-r-muted tabular-nums">{formatAmount(spot.item.amount, spot.item.unit)}</span>{spot.item.handicap && <span className="block text-[#ff8f86]">{spot.item.handicap.title}</span>}</>
                        : spot.kind === "hint" ? <span className="text-r-muted">Ein Hinweis</span>
                            : spot.kind === "cook" ? <span className="font-semibold text-r-gold">Kochtag</span>
                                : <span className={spot.kind === "open" ? "font-semibold text-r-accent" : "text-r-muted"}>{spot.drop && (spot.kind === "open" && spot.drop.date === event.today ? "Heute" : day(spot.drop.date, { weekday: "long" }))}</span>}
                </span>)}</div>
            </div>)}</div>
        </section>

        {others && stage.kind === "running" && <section className="mt-10" aria-labelledby="team-title">
            <h2 id="team-title" className="font-display text-2xl font-semibold">Wer hat schon geöffnet?</h2>
            <ul className="mt-2">{[...event.stats].sort((a, b) => Number(b.is_me) - Number(a.is_me)).map((player) => {
                const count = player.is_me ? opened.length : player.revealed;
                return <li key={player.email} className="flex min-h-14 items-center gap-4 border-b border-r-line/70 py-2.5 last:border-b-0">
                    <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{playerName(player.email, player.is_me)}</span>
                    {drops.length <= 14 && <span className="flex shrink-0 gap-1" aria-hidden="true">{drops.map((drop, index) => <span key={drop.day_index} className={`h-4 w-3 transition-colors duration-500 ${ARCH} ${index < count ? "bg-r-accent" : "bg-r-line"}`} />)}</span>}
                    <span className="w-14 shrink-0 text-right text-sm text-r-muted tabular-nums">{count} / {drops.length}</span>
                </li>;
            })}</ul>
        </section>}
        {event.handicaps.length > 0 && <section className="mt-10" aria-labelledby="handicap-title">
            <h2 id="handicap-title" className="font-display text-2xl font-semibold">Das macht es euch schwer</h2>
            <p className="mt-1 text-[15px] leading-6 text-r-muted">{plural(event.handicaps.length, "Handicap", "Handicaps")} für {plural(event.penalty_spent, "Strafpunkt", "Strafpunkte")} aus euren letzten Events.</p>
            <HandicapList handicaps={event.handicaps} />
        </section>}
        <Pantry items={event.pantry} />

        <AnimatePresence>
            {open && <Unpack key={`${open.kind}-${open.drop.day_index}-${open.kind === "item" ? open.position : 0}`} items={viewed} teaser={open.kind === "unwrap" ? pack?.teaser ?? null : open.drop.teaser ?? null} day={day(open.drop.date, { weekday: "long" })} tone={tone} index={open.index} label={dateLabel(open.drop)} opener={opener} viewing={open.kind !== "unwrap"}
                cart={{ has: (position) => cart.has(viewed?.[position]?.name ?? ""), add: (position) => { const item = viewed?.[position]; if (item) addToCart([item]); } }}
                onOpen={() => void reveal(open.drop)} onClose={() => { if (pack) setFresh(open.drop.day_index); setOpen(null); }} onDone={() => { if (open.kind === "unwrap") { setFresh(open.drop.day_index); window.setTimeout(pop, 700); } setOpen(null); }} />}
        </AnimatePresence>
        {/* Über dem Auspacken (z-95), damit die Rückmeldung auch dort zu sehen ist. */}
        <div className="relative z-[97]"><Toast toast={toast} onDismiss={hide} lifted={open !== null} /></div>
    </>;
}

/** Am Kochtag noch ungeöffnet: Sonst wüsste niemand, was dafür mitzubringen ist. */
export function LateDrops({ event, actions, tone, notify }: { event: EventDetail; actions: EventActions; tone: string; notify: (message: string) => void }) {
    const [open, setOpen] = useState<Drop | null>(null);
    const [content, setContent] = useState<Revealed | null>(null);
    const waiting = event.drops.filter((drop) => drop.state === "available");
    async function reveal(drop: Drop) {
        try { setContent(await actions.reveal(drop.day_index)); } catch (caught) { warn(); setOpen(null); notify((caught as Error).message); }
    }
    return <>
        {waiting.length > 0 && <Notice className="mt-8" icon={<Gift size={22} aria-hidden="true" />} title={waiting.length === 1 ? "Ein Tag ist noch ungeöffnet" : `${waiting.length} Tage sind noch ungeöffnet`} text="Schau nach, was du dafür mitbringst." onClick={() => { setContent(null); setOpen(waiting[0]); }} />}
        <AnimatePresence>{open && <Unpack key={open.day_index} items={content?.items ?? null} teaser={content?.teaser ?? null} day={day(open.date, { weekday: "long" })} tone={tone} index={open.day_index} label={dateLabel(open)} opener={event.opener ?? null} onOpen={() => void reveal(open)} onClose={() => setOpen(null)} onDone={() => setOpen(null)} />}</AnimatePresence>
    </>;
}

/** Grundzutaten, die nirgends herauskommen, aber gebraucht werden. */
export function Pantry({ items }: { items: string[] }) {
    if (!items.length) return null;
    return <section className="mt-10" aria-labelledby="pantry-title">
        <h2 id="pantry-title" className="font-display text-2xl font-semibold">Solltet ihr zu Hause haben</h2>
        <p className="mt-2 text-[16px] leading-7 text-r-ink/90">{items.join(", ")}</p>
    </section>;
}

/** Ein Platz im Regal. Jede ausgepackte Zutat hat ihren eigenen, damit Bild, Menge und Einkaufskorb zusammenstehen. */
type Spot = { key: string; kind: "item" | "hint" | "open" | "locked" | "cook"; index: number; position: number; drop?: Drop; item?: DropItem };

function spotsOf(drops: Drop[]): Spot[] {
    const spots = drops.flatMap((drop, index): Spot[] => {
        const base = { key: `${index}`, index, position: 0, drop };
        if (drop.state !== "revealed") return [{ ...base, kind: drop.state === "available" ? "open" : "locked" }];
        const items = drop.items ?? [];
        return items.length ? items.map((item, position) => ({ ...base, key: `${index}-${position}`, kind: "item", position, item })) : [{ ...base, kind: "hint" }];
    });
    return [...spots, { key: "cook", kind: "cook", index: drops.length, position: 0 }];
}

function Place({ spot, opener, tone, cookDay, fresh, carted, disabled, onCart, onOpen }: { spot: Spot; opener: Opener | null; tone: string; cookDay: string; fresh: boolean; carted: boolean; disabled: boolean; onCart: () => void; onOpen?: () => void }) {
    if (spot.kind === "cook") {
        const bell = <><span aria-hidden="true" className="absolute inset-2 rounded-full bg-r-gold/30 blur-xl" /><span className="absolute inset-x-0 bottom-0 block aspect-square"><RevealObject scene="golden" heat={0} open={false} tone={tone} /></span></>;
        return onOpen ? <button type="button" onClick={onOpen} aria-label="Zum Kochtag" className="relative block aspect-[5/6] w-full transition active:scale-95">{bell}</button> : <span role="img" aria-label={`Kochtag, ${cookDay}`} className="relative block aspect-[5/6] w-full">{bell}</span>;
    }
    const when = spot.drop ? longDay(spot.drop.date) : "";
    const label = spot.drop ? dateLabel(spot.drop) : "";
    if (spot.kind === "locked") return <span role="img" aria-label={`${when}, noch verschlossen`} className="flex aspect-[5/6] w-full items-end">{opener ? <OpenerStill opener={opener} index={spot.index} label={label} className="w-full text-[0.95rem] brightness-[0.62] saturate-[0.8]" /> : <ParcelStill tone={tone} index={spot.index} label={label} className="block w-full brightness-[0.62] saturate-[0.8]" />}</span>;
    if (spot.kind === "open") return <button type="button" onClick={onOpen} disabled={disabled} aria-label={`${opener?.button ?? "Päckchen auspacken"}, ${when}`} className={`relative block aspect-[5/6] w-full border-2 border-b-0 border-dashed border-r-accent/70 transition active:scale-95 disabled:opacity-50 ${ARCH}`} style={{ background: `radial-gradient(ellipse at 50% 100%, color-mix(in oklab, ${tone} 38%, transparent), transparent 72%)` }}><motion.span aria-hidden="true" className={`absolute inset-0 ${ARCH}`} style={{ boxShadow: `0 0 26px -2px ${tone}` }} animate={{ opacity: disabled ? 0 : [0.25, 0.9, 0.25] }} transition={disabled ? undefined : { duration: 2.2, repeat: Infinity }} /></button>;
    return <motion.div className="relative aspect-[5/6] w-full origin-bottom" initial={fresh ? { y: -90, scale: 1.25, opacity: 0 } : false} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ delay: fresh ? 0.45 + spot.position * 0.14 : 0, type: "spring", stiffness: 320, damping: 17 }}>
        <motion.button type="button" onClick={onOpen} whileTap={{ scale: 0.95 }} aria-label={spot.item ? `${spot.item.name} groß ansehen` : `Hinweis vom ${when} ansehen`} className={`block h-full w-full ${ARCH}`}>
            {spot.item ? <ItemArch item={spot.item} className="h-full w-full" /> : <span className={`grid h-full w-full place-items-center bg-[#2a2019] text-r-accent ${ARCH}`}><ScrollText size={26} aria-hidden="true" /></span>}
        </motion.button>
        {spot.item && <CartButton name={spot.item.name} active={carted} onClick={onCart} className={`absolute -right-2 bottom-1.5 grid h-10 w-10 place-items-center rounded-full ring-[3px] ring-r-bg transition duration-150 active:scale-90 hit ${carted ? "bg-r-accent text-r-on-accent" : "bg-[#46362a] text-r-ink"}`} />}
    </motion.div>;
}
