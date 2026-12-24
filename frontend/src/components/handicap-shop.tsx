"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { MouseEvent, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, LoaderCircle, RotateCcw, WandSparkles } from "lucide-react";

import { BackToEvents, EventFrame } from "@/components/event-page";
import { hyphenate, longestWord, plural } from "@/components/event-stage";
import { DemoStage, demoOf } from "@/components/handicap-demo";
import { HandicapIcon, TIER_TONE } from "@/components/handicap-icons";
import { BackButton, DiveLayer, Point, cssVars, ease, tint } from "@/components/reise-ui";
import { useBackDismiss } from "@/lib/back-dismiss";
import { DropItem, eventApi } from "@/lib/events";
import { dive, thud, tick } from "@/lib/haptics";
import { useOverlayFocus } from "@/lib/overlay-focus";
import { useIsAdmin } from "@/lib/use-is-admin";

/** Der Handicap-Shop: alle Handicaps als Kreise in drei Stufen, antippen taucht hinein (wie eine Station der Reise). */

type ShopItem = { id: string; cost: number; title: string; description: string; example: DropItem | null; example_text: string };
type Tier = { tier: string; label: string; items: ShopItem[] };
type Entry = ShopItem & { tier: string; label: string };

const FRAME_TONE = "#e8734a";
const WHAT_TIERS_DO: Record<string, string> = {
    light: "Verschleiern je eine Zutat.",
    medium: "Verändern das ganze Event.",
    heavy: "Stellen den Kochtag auf den Kopf.",
};
const tileId = (id: string) => `handicap-${id}`;

/** Strafpunkte sind überall in den Events ein rotes Wachssiegel. */
function Seal({ value }: { value: number }) {
    return <span className="grid h-12 w-12 shrink-0 -rotate-6 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#e0525a,#8e1a22_72%)] font-display text-[1.4rem] font-semibold text-white ring-4 ring-[#8e1a22]/35" aria-hidden="true">{value}</span>;
}

function Shelf({ tier, onOpen }: { tier: Tier; onOpen: (click: MouseEvent<HTMLButtonElement>, id: string) => void }) {
    const tone = TIER_TONE[tier.tier] ?? FRAME_TONE;
    const cost = tier.items[0]?.cost ?? 0;
    return <section className="relative mt-12" style={cssVars({ "--r-accent": tone })} aria-labelledby={`tier-${tier.tier}`}>
        <span aria-hidden="true" className="pointer-events-none absolute -inset-x-5 -top-10 h-80" style={{ background: `radial-gradient(closest-side, color-mix(in oklab, ${tone} 15%, transparent), transparent)` }} />
        <div className="relative flex items-center gap-4">
            <Seal value={cost} />
            <div className="min-w-0">
                <h2 id={`tier-${tier.tier}`} className="font-display text-[1.7rem] leading-tight font-semibold">{tier.label}<span className="sr-only">, {plural(cost, "Strafpunkt", "Strafpunkte")} pro Handicap</span></h2>
                <p className="text-[15px] leading-5 text-r-muted">{WHAT_TIERS_DO[tier.tier]}</p>
            </div>
        </div>
        <ul className="relative mt-6 grid grid-cols-3 gap-x-2.5 gap-y-6 sm:grid-cols-5">{tier.items.map((item, index) => <motion.li key={item.id} initial={{ opacity: 0, scale: 0.82 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true, margin: "0px 0px -40px" }} transition={{ type: "spring", stiffness: 300, damping: 22, delay: (index % 3) * 0.06 }}>
            <button type="button" id={tileId(item.id)} onClick={(click) => onOpen(click, item.id)} className="group block w-full text-center outline-none select-none [-webkit-touch-callout:none]">
                <span className="mx-auto block aspect-square w-full max-w-[5.9rem] rounded-full p-[3px] shadow-[0_20px_30px_-16px_rgba(0,0,0,0.95)] transition-transform duration-200 ease-out group-focus-visible:ring-4 group-focus-visible:ring-r-accent group-active:scale-[0.92]" style={{ background: `linear-gradient(160deg, ${tone}, color-mix(in oklab, ${tone} 22%, var(--r-bg)) 70%)` }}><HandicapIcon id={item.id} tier={tier.tier} title={item.title} size={34} shape="rounded-full" className="h-full w-full" /></span>
                <span lang="de" className={`mt-2.5 block text-[clamp(0.78rem,3.6vw,0.875rem)] leading-[1.25] font-semibold text-balance text-r-ink ${hyphenate}`}>{item.title}</span>
            </button>
        </motion.li>)}</ul>
    </section>;
}

/* ---------------------------------------------------------------- Ein Handicap */

/** Der Inhalt eines Handicaps. Sobald das Beispiel zu sehen ist, schlägt das Handicap einmal zu; danach entscheidet der Knopf.
 *  patience: so lange (in ms) steht vorher das Original da. */
function HandicapBody({ entry, pictures, struck, patience, onStrike }: { entry: Entry; pictures: Record<string, string>; struck: boolean | null; patience: number; onStrike: () => void }) {
    const reduceMotion = useReducedMotion();
    const stage = useRef<HTMLDivElement>(null);
    const seen = useInView(stage, { amount: 0.45, once: true });
    const demo = demoOf(entry.id, entry.example, pictures);
    const strike = useRef(onStrike);
    useEffect(() => { strike.current = onStrike; }, [onStrike]);
    useEffect(() => {
        if (!seen || struck !== null) return;
        const timer = window.setTimeout(() => strike.current(), patience);
        return () => window.clearTimeout(timer);
    }, [seen, struck, patience]);
    return <div className="mx-auto w-full max-w-xl px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-36 text-center">
        <motion.span className="mx-auto block h-28 w-28 rounded-full p-1 shadow-[0_26px_44px_-18px_rgba(0,0,0,0.95)]" style={{ background: "linear-gradient(160deg, var(--r-accent), color-mix(in oklab, var(--r-accent) 22%, var(--r-bg)) 70%)" }}
            animate={struck && !reduceMotion ? { y: [0, 16, 0], scale: [1, 1.1, 1], rotate: [0, -5, 0] } : { y: 0, scale: 1, rotate: 0 }} transition={{ duration: 0.38, ease }}><HandicapIcon id={entry.id} tier={entry.tier} title={entry.title} size={52} shape="rounded-full" className="h-full w-full" /></motion.span>
        <p className="mt-3 text-[15px] font-semibold text-r-accent">{entry.label}, {plural(entry.cost, "Strafpunkt", "Strafpunkte")}</p>
        <h1 lang="de" className={`mt-1 font-display leading-[1.06] font-semibold tracking-[-0.01em] text-balance break-words text-r-ink ${longestWord(entry.title) > 14 ? "text-[1.9rem]" : "text-[2.2rem]"}`}>{entry.title}</h1>
        <p className="mt-2.5 text-[16px] leading-[1.55] text-pretty text-r-muted">{entry.description.replace(/(\d) (?=\S)/g, "$1\u00a0")}</p>
        {demo ? <motion.div ref={stage} data-demo={entry.id} className="relative mt-5 scroll-mb-32 overflow-hidden rounded-[1.75rem] border border-r-line bg-r-raised px-4 pt-3 pb-4 text-left shadow-[0_30px_60px_-34px_rgba(0,0,0,0.9)]"
            animate={struck && !reduceMotion ? { x: [0, -9, 8, -5, 3, 0], rotate: [0, -0.9, 0.8, -0.4, 0] } : { x: 0, rotate: 0 }} transition={{ duration: 0.42 }}>
            {struck && !reduceMotion && <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 bg-r-accent" initial={{ opacity: 0.42 }} animate={{ opacity: 0 }} transition={{ duration: 0.55 }} />}
            <p className={`relative mb-2.5 text-center text-sm font-semibold transition-colors duration-300 ${struck ? "text-r-accent" : "text-r-muted"}`} aria-live="polite">{struck ? `Mit Handicap${demo.after.note ? `, ${demo.after.note}` : ""}` : "Ohne Handicap"}</p>
            <div className="relative"><DemoStage demo={demo} struck={Boolean(struck)} pictures={pictures} /></div>
        </motion.div> : entry.example_text && <p className="mt-7 font-display text-[1.3rem] leading-snug text-balance text-r-ink">{entry.example_text}</p>}
    </div>;
}

/** origin wandert mit: Beim Schließen schrumpft die Seite in den Kreis, bei dem man gerade ist. */
function HandicapPage({ entry, entries, pictures, origin, radius, linked, onStep, onClose }: {
    entry: Entry; entries: Entry[]; pictures: Record<string, string>; origin: Point; radius: number; linked: boolean; onStep: (id: string) => void; onClose: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const root = useRef<HTMLDivElement>(null);
    const tone = TIER_TONE[entry.tier] ?? FRAME_TONE;
    const [firstTone] = useState(tone);
    const [direction, setDirection] = useState(0);
    /** null: Das Handicap hat noch nicht zugeschlagen. */
    const [struck, setStruck] = useState<{ id: string; on: boolean } | null>(null);
    const on = struck?.id === entry.id ? struck.on : null;
    const at = entries.indexOf(entry);
    const hasDemo = demoOf(entry.id, entry.example, pictures) !== null;
    // Wer aus einem Event herkommt, geht mit „Zurück“ gleich wieder dorthin.
    useBackDismiss(onClose, !linked);
    useOverlayFocus(root, onClose);
    useEffect(() => {
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = before; };
    }, []);
    function step(by: number) {
        const next = entries[at + by];
        if (!next) return;
        tick(); setDirection(by); setStruck(null); onStep(next.id);
    }
    function strike(next: boolean) {
        if (next) thud(); else tick();
        setStruck({ id: entry.id, on: next });
    }
    /** Von Hand umgeschaltet: Liegt das Beispiel halb unter dem Knopf, erst herholen. */
    function toggle() {
        root.current?.querySelector(`[data-demo="${entry.id}"]`)?.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
        strike(!on);
    }
    const arrow = "grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90 disabled:opacity-30";
    return <motion.div ref={root} tabIndex={-1} className="fixed inset-0 z-[60] overflow-hidden outline-none" style={cssVars({ "--r-accent": tone })} role="dialog" aria-modal="true" aria-label={entry.title}
        onKeyDown={(key) => { if (key.key === "ArrowRight") step(1); if (key.key === "ArrowLeft") step(-1); }}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${tint(firstTone, 34)}, var(--r-bg) 60%)`} />
        {tone !== firstTone && <motion.div key={tone} aria-hidden="true" className="absolute inset-0" style={{ background: `linear-gradient(to bottom, ${tint(tone, 34)}, var(--r-bg) 60%)` }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={{ duration: 0.35 }} />}
        <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.28, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <AnimatePresence initial={false} custom={direction}>
                <motion.div key={entry.id} custom={direction} className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain" variants={{ enter: (by: number) => ({ x: by * 130, opacity: 0 }), here: { x: 0, opacity: 1 }, gone: (by: number) => ({ x: by * -130, opacity: 0, transition: { duration: 0.16 } }) }}
                    initial="enter" animate="here" exit="gone" transition={{ type: "spring", stiffness: 380, damping: 36 }}
                    drag="x" dragDirectionLock dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: at < entries.length - 1 ? 0.55 : 0.12, right: at > 0 ? 0.55 : 0.12 }}
                    onDragEnd={(_, pan) => { if (pan.offset.x < -70 || pan.velocity.x < -450) step(1); else if (pan.offset.x > 70 || pan.velocity.x > 450) step(-1); }}>
                    <HandicapBody entry={entry} pictures={pictures} struck={on} patience={reduceMotion ? 700 : direction ? 1100 : 1900} onStrike={() => strike(true)} />
                </motion.div>
            </AnimatePresence>
            <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto w-full max-w-2xl px-5 pt-[calc(0.75rem+env(safe-area-inset-top))]"><span className="pointer-events-auto inline-block"><BackButton onClose={() => { tick(); onClose(); }} label={linked ? "Zurück" : "Zurück zum Handicap-Shop"} /></span></div>
        </motion.div>
        <motion.div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,var(--r-bg)_76%,transparent)] px-5 pt-9 pb-[calc(1rem+env(safe-area-inset-bottom))]" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: { delay: 0.35, duration: 0.45, ease } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto flex max-w-xl items-center justify-between gap-2.5">
                <button type="button" onClick={() => step(-1)} disabled={at === 0} aria-label={at > 0 ? `Voriges Handicap: ${entries[at - 1].title}` : "Voriges Handicap"} className={arrow}><ChevronLeft size={22} aria-hidden="true" /></button>
                {hasDemo && <button type="button" onClick={toggle} className="min-h-14 flex-1 rounded-full bg-r-accent px-2 whitespace-nowrap text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.97]">{on ? "Original zeigen" : "Handicap zeigen"}</button>}
                <button type="button" onClick={() => step(1)} disabled={at === entries.length - 1} aria-label={at < entries.length - 1 ? `Nächstes Handicap: ${entries[at + 1].title}` : "Nächstes Handicap"} className={arrow}><ChevronRight size={22} aria-hidden="true" /></button>
            </div>
        </motion.div>
    </motion.div>;
}

/* ---------------------------------------------------------------- Übersicht */

const middle = (element: Element): Point => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + 48 };
};

export function HandicapShop() {
    const router = useRouter();
    const isAdmin = useIsAdmin();
    const [tiers, setTiers] = useState<Tier[] | null>(null);
    const [pictures, setPictures] = useState<Record<string, string>>({});
    const [error, setError] = useState("");
    /** linked: über einen Link aus einem Event direkt bei diesem Handicap gelandet. */
    const [open, setOpen] = useState<{ id: string; origin: Point; radius: number; linked: boolean } | null>(null);
    const load = useCallback(() => {
        eventApi<{ tiers: Tier[] }>("/handicaps").then((result) => {
            setTiers(result.tiers); setError("");
            const linked = decodeURIComponent(window.location.hash.slice(1));
            if (result.tiers.some((tier) => tier.items.some((item) => item.id === linked))) setOpen({ id: linked, origin: { x: window.innerWidth / 2, y: window.innerHeight / 3 }, radius: Math.hypot(window.innerWidth, window.innerHeight), linked: true });
        }).catch((caught: Error) => setError(caught.message));
        // Ohne Bilder zeigen die Beispiele Anfangsbuchstaben, deshalb darf das still scheitern.
        eventApi<{ pictures: Record<string, string> }>("/handicaps/pictures").then((result) => setPictures(result.pictures)).catch(() => undefined);
    }, []);
    useEffect(() => { load(); }, [load]);

    const entries = tiers?.flatMap((tier) => tier.items.map((item): Entry => ({ ...item, tier: tier.tier, label: tier.label }))) ?? [];
    const entry = open && entries.find((each) => each.id === open.id);
    function show(click: MouseEvent<HTMLButtonElement>, id: string) {
        dive();
        setOpen({ id, origin: middle(click.currentTarget), radius: Math.hypot(window.innerWidth, window.innerHeight), linked: false });
    }
    function step(id: string) {
        const tile = document.getElementById(tileId(id));
        tile?.scrollIntoView({ block: "center", behavior: "instant" });
        setOpen((current) => current && { ...current, id, origin: tile ? middle(tile) : current.origin });
    }
    function close() {
        if (open?.linked) {
            if (window.history.length > 1) { router.back(); return; }
            window.history.replaceState(window.history.state, "", window.location.pathname);
        }
        setOpen(null);
    }

    return <EventFrame tone={FRAME_TONE} top={<BackToEvents />}>
        <header className="mt-1 text-center">
            <h1 className="font-display text-[clamp(2rem,10vw,2.4rem)] leading-[1.04] font-semibold tracking-[-0.01em]">Handicap-Shop</h1>
            <p className="mx-auto mt-3 max-w-sm text-[16px] leading-6 text-balance text-r-muted">Eure Strafpunkte gibt Crave beim nächsten Event hier aus. Das Siegel zeigt, was ein Handicap kostet.</p>
        </header>
        {tiers ? tiers.filter((tier) => tier.items.length > 0).map((tier) => <Shelf key={tier.tier} tier={tier} onOpen={show} />)
            : error ? <div role="alert" className="mt-20 text-center">
                <p className="font-display text-[1.4rem] leading-snug font-semibold text-balance">{error}</p>
                <button type="button" onClick={() => { tick(); setError(""); load(); }} className="mx-auto mt-4 flex min-h-12 items-center gap-2 px-5 text-[15px] font-semibold text-r-accent"><RotateCcw size={16} aria-hidden="true" />Erneut versuchen</button>
            </div> : <div className="grid h-[50svh] place-items-center"><LoaderCircle size={28} className="animate-spin text-r-accent" aria-label="Lädt" /></div>}
        {tiers && isAdmin && <Link href="/admin" onClick={() => tick()} className="mt-12 flex min-h-14 items-center justify-center gap-2 text-[15px] font-semibold text-r-muted transition active:scale-[0.97]"><WandSparkles size={17} aria-hidden="true" />Symbole neu malen</Link>}
        <AnimatePresence>{open && entry && <HandicapPage key="page" entry={entry} entries={entries} pictures={pictures} origin={open.origin} radius={open.radius} linked={open.linked} onStep={step} onClose={close} />}</AnimatePresence>
    </EventFrame>;
}
