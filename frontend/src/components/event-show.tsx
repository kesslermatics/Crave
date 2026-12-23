"use client";
/* eslint-disable @next/next/no-img-element -- generierte Data-URLs und die festen Jury-Figuren */

import { PointerEvent, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "framer-motion";
import { Check, LoaderCircle, Pencil, RotateCcw, ScrollText, Star, X } from "lucide-react";

import { HandicapIcon } from "@/components/handicap-icons";
import { HandicapName, HandicapPicture } from "@/components/handicap-visual";
import { OpenerStage } from "@/components/event-opener";
import { FULL_PULL, Parcel } from "@/components/event-parcel";
import { hyphenate, longestWord, playerName } from "@/components/event-stage";
import { CartButton } from "@/components/ingredient-cart";
import { ARCH, MainButton } from "@/components/reise-reveal";
import { Rays, RevealObject, RevealWave } from "@/components/reise-reveal-scenes";
import { Burst, CountUp, CyclingLine, MetaLine, ease } from "@/components/reise-ui";
import { useBackDismiss } from "@/lib/back-dismiss";
import { DropItem, EventActions, EventDetail, EventRecipe, JudgedDish, Opener, formatAmount } from "@/lib/events";
import { celebrate, pop, success, thud, tick, warn } from "@/lib/haptics";
import { useOverlayFocus } from "@/lib/overlay-focus";

/** Die großen Momente eines Events im Vollbild: Auspacken, Raten und Enthüllen, das Urteil. Bühne und Szenen kommen aus der Reise. */

const spotlight = (tone: string) => `radial-gradient(ellipse 90% 62% at 50% 34%, color-mix(in oklab, ${tone} 42%, #150e09) 0%, #100b08 74%)`;

export function ShowStage({ label, tone, onClose, children }: { label: string; tone: string; onClose: () => void; children: ReactNode }) {
    const root = useRef<HTMLDivElement>(null);
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    useEffect(() => {
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = before; };
    }, []);
    return <motion.div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className="fixed inset-0 z-[95] overflow-hidden bg-[#100b08] text-r-ink outline-none select-none"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
        <span aria-hidden="true" className="absolute inset-0" style={{ background: spotlight(tone) }} />
        {children}
        <button type="button" onClick={() => { tick(); onClose(); }} aria-label="Schließen" className="absolute right-3 z-40 grid h-11 w-11 place-items-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm transition active:scale-90" style={{ top: "calc(0.9rem + env(safe-area-inset-top))" }}><X size={20} aria-hidden="true" /></button>
    </motion.div>;
}

/** Das Zutatenbild im Bogen, mit dem Effekt seines Handicaps. */
export function ItemArch({ item, className = "" }: { item: DropItem; className?: string }) {
    return <span className={`relative block overflow-hidden bg-[#2a2019] ${ARCH} ${className}`}><HandicapPicture item={item} size="h-full w-full" /></span>;
}

/* ---------------------------------------------------------------- Auspacken */

const WHAT_HANDICAPS_DO: Record<string, string> = {
    anagramm_nebel: "Die Buchstaben sind durcheinandergepurzelt, das Bild liegt im Nebel.", vokal_schwund: "Jemand hat alle Vokale weggeknabbert.",
    emoji_code: "Den Namen gibt es nur noch in Emojis.", graustufen: "Kein Name, keine Farbe. Schau genau hin.", lueckentext: "Jeder zweite Buchstabe fehlt.",
    spiegelwelt: "Name und Bild sind seitenverkehrt.", einheiten_troll: "Die Menge stimmt, nur die Einheit ist seltsam.", lsd_trip: "Trau der Form, nicht der Farbe.",
    makro_zoom: "Viel zu nah dran. Welche Zutat ist das?", dialekt_roulette: "So hat Oma dazu gesagt.", schwarzes_loch: "Wie viel davon, erfahrt ihr nicht.",
};

/** Ein Päckchen auspacken: am Band ziehen → die Schleife geht auf, der Deckel fliegt → jede Zutat steigt einzeln heraus.
 *  items: null, solange der Server den Inhalt noch nicht herausgegeben hat; onOpen fragt danach, sobald es aufgeht.
 *  opener: Statt des Päckchens steht der Gegenstand des Events da. viewing: aus dem Regal noch einmal in die Hand genommen, also ohne Päckchen. cart: der Einkaufskorb neben dem großen Knopf. */
export function Unpack({ items, teaser, day, tone, index, label, opener, viewing = false, cart, onOpen, onDone, onClose }: {
    items: DropItem[] | null; teaser: string | null; day: string; tone: string; index: number; label: string; opener?: Opener | null; viewing?: boolean;
    cart?: { has: (position: number) => boolean; add: (position: number) => void }; onOpen?: () => void; onDone: () => void; onClose: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const [open, setOpen] = useState(viewing);
    const [settled, setSettled] = useState(viewing);  // die Animation des Öffnens ist durch
    const [at, setAt] = useState(0);
    const out = settled && items !== null;
    const [pulling, setPulling] = useState(false);
    const [auto, setAuto] = useState(false);
    const [unit, setUnit] = useState(1);
    const pull = useMotionValue(0);
    const drift = useMotionValue(0);
    const grab = useRef<{ x: number; y: number; time: number; notch: number } | null>(null);
    const stage = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const measure = () => { if (stage.current) setUnit(stage.current.clientWidth / 320); };
        measure();
        window.addEventListener("resize", measure);
        return () => window.removeEventListener("resize", measure);
    }, []);

    const undo = useCallback(() => { grab.current = null; setPulling(false); thud(); setOpen(true); }, []);
    const onOpenRef = useRef(onOpen);
    useEffect(() => { onOpenRef.current = onOpen; }, [onOpen]);
    useEffect(() => { if (open && !viewing) onOpenRef.current?.(); }, [open, viewing]);
    // Das Band rastet beim Ziehen spürbar weiter; ganz unten geht die Schleife von selbst auf.
    useMotionValueEvent(pull, "change", (value) => {
        if (!grab.current) return;
        const notch = Math.floor((value / FULL_PULL) * 9);
        if (notch !== grab.current.notch) { grab.current.notch = notch; tick(); }
        if (value >= FULL_PULL) undo();
    });
    useEffect(() => {
        if (!open || settled) return;
        const timer = window.setTimeout(() => setSettled(true), reduceMotion ? 50 : opener?.opening === "launch" ? 1300 : 760);
        return () => window.clearTimeout(timer);
    }, [open, settled, reduceMotion, opener]);
    useEffect(() => { if (out && !viewing) celebrate(); }, [out, viewing]);

    const openUp = useCallback(() => setOpen(true), []);
    function down(event: PointerEvent<HTMLDivElement>) {
        if (open) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        pull.stop(); drift.stop();
        grab.current = { x: event.clientX - drift.get(), y: event.clientY - pull.get(), time: event.timeStamp, notch: 0 };
        setPulling(true);
        tick();
    }
    function move(event: PointerEvent<HTMLDivElement>) {
        if (!grab.current) return;
        const x = event.clientX - grab.current.x;
        const y = event.clientY - grab.current.y;
        drift.set(Math.max(-70, Math.min(70, x)));
        pull.set(Math.max(0, Math.min(FULL_PULL, y)));
    }
    function up(event: PointerEvent<HTMLDivElement>) {
        if (!grab.current) return;
        const speed = pull.get() / Math.max(1, event.timeStamp - grab.current.time);
        if (pull.get() > FULL_PULL * 0.55 || (speed > 0.55 && pull.get() > 30)) { animate(pull, FULL_PULL, { duration: 0.16 }); return; }
        grab.current = null;
        setPulling(false);
        animate(pull, 0, { type: "spring", stiffness: 420, damping: 22 });
        animate(drift, 0, { type: "spring", stiffness: 420, damping: 22 });
    }
    /** Ohne Geste (Tastatur, Knopf): Das Band zieht sich selbst. */
    function pullForMe() {
        if (open || grab.current) return;
        if (opener) { setAuto(true); setPulling(true); return; }
        grab.current = { x: 0, y: 0, time: 0, notch: 0 };
        setPulling(true);
        animate(pull, FULL_PULL, { duration: reduceMotion ? 0 : 0.65, ease: "easeIn" });
    }

    const last = items !== null && at >= items.length - 1;
    return <ShowStage label={`${opener?.yours ?? "Dein Päckchen"} für ${day}`} tone={tone} onClose={onClose}>
        <AnimatePresence>
            {!out && <motion.div key="parcel" className="absolute inset-0 flex flex-col px-6 pt-[calc(4.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]" exit={{ opacity: 0, transition: { duration: 0.25 } }}>
                <motion.div className="text-center" animate={{ opacity: open ? 0 : 1 }} transition={{ duration: 0.2 }}>
                    <h2 className="font-display text-[2.1rem] leading-[1.08] font-semibold text-balance">{opener?.yours ?? "Dein Päckchen"} für {day}</h2>
                    <p className="mt-2 text-[15px] leading-6 text-r-muted">{opener ? opener.gesture : pulling ? "Weiter …" : "Zieh das Band nach unten."}</p>
                </motion.div>
                {opener ? <div className="relative grid min-h-0 flex-1 place-items-center">
                    <motion.div className="relative w-[min(82vw,46svh,380px)]" initial={reduceMotion ? false : { y: -260, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 210, damping: 17 }}>
                        <OpenerStage opener={opener} index={index} label={label} auto={auto} onStart={setPulling} onOpen={openUp} />
                    </motion.div>
                </div> : <div className="relative grid min-h-0 flex-1 touch-none place-items-center" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                    <motion.div ref={stage} className="relative aspect-square w-[min(78vw,44svh,360px)]" initial={reduceMotion ? false : { y: -260, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 210, damping: 17 }}>
                        {open && !reduceMotion && <motion.span aria-hidden="true" className="absolute bottom-[52%] left-1/2 block h-[80svh] w-[150%] -translate-x-1/2" style={{ background: `linear-gradient(to top, rgba(255,226,150,0.95), color-mix(in oklab, ${tone} 40%, rgba(255,236,190,0.35)) 40%, transparent)`, clipPath: "polygon(36% 100%, 64% 100%, 100% 0, 0 0)", transformOrigin: "50% 100%" }} initial={{ opacity: 0, scaleY: 0.2 }} animate={{ opacity: 1, scaleY: 1 }} transition={{ duration: 0.45, delay: 0.15, ease }} />}
                        <Parcel tone={tone} index={index} label={label} pull={pull} drift={drift} unit={unit} open={open} inviting={!pulling && !open} />
                        {open && !reduceMotion && <Burst colors={["#ffd458", "#fff3cf", tone, "#f0b429"]} count={26} distance={230} />}
                    </motion.div>
                </div>}
                <div className="grid min-h-14 shrink-0 place-items-center">{settled
                    ? <LoaderCircle size={26} className="animate-spin text-r-accent" aria-label="Der Inhalt kommt gleich" />
                    : <motion.button type="button" animate={{ opacity: open || pulling ? 0 : 1 }} onClick={pullForMe} disabled={open || pulling} className="min-h-12 rounded-full px-6 text-[15px] font-semibold text-r-muted transition active:scale-95">Für mich öffnen</motion.button>}</div>
            </motion.div>}
        </AnimatePresence>
        {out && items && (items.length === 0
            ? <Hint text={teaser ?? "Heute bleibt es geheim."} tone={tone} onDone={onDone} />
            : <div className="absolute inset-0 flex flex-col">
                {items.length > 1 && <div className="absolute inset-x-0 z-10 flex justify-center gap-2" style={{ top: "calc(0.9rem + env(safe-area-inset-top))" }} aria-label={`Zutat ${at + 1} von ${items.length}`}>
                    {items.map((item, position) => <span key={position} className={`relative block h-11 w-8 transition duration-300 ${ARCH} ${position === at ? "ring-2 ring-r-accent" : "ring-1 ring-white/20"}`}>
                        {position < at && <motion.span className="block h-full w-full" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}><ItemArch item={item} className="h-full w-full" /></motion.span>}
                    </span>)}
                </div>}
                <div className="relative min-h-0 flex-1">
                    <Rays tone={tone} />
                    <AnimatePresence mode="wait"><Risen key={at} item={items[at]} tone={tone} first={at === 0 && !viewing} /></AnimatePresence>
                </div>
                <div className="relative z-10 mx-auto flex min-h-[6.2rem] w-full max-w-md shrink-0 items-start justify-center gap-2.5 px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                    {cart && <CartButton key={`cart-${at}`} name={items[at].name} active={cart.has(at)} onClick={() => cart.add(at)} className={`grid h-14 w-14 shrink-0 place-items-center rounded-full border transition active:scale-90 ${cart.has(at) ? "border-r-accent bg-r-accent text-r-on-accent" : "border-white/20 bg-[#241a13] text-r-ink"}`} />}
                    <MainButton key={at} onClick={() => { if (last) { if (viewing) tick(); else success(); onDone(); } else { tick(); setAt(at + 1); } }}>{viewing ? "Zurück ins Regal" : last ? "Ab ins Regal" : items.length - at === 2 ? "Da ist noch etwas drin" : `Noch ${items.length - at - 1} Zutaten`}</MainButton>
                </div>
            </div>)}
    </ShowStage>;
}

/** Eine Zutat steigt aus dem Päckchen, ihr Name schlägt ein, dann vielleicht der Stempel eines Handicaps. */
function Risen({ item, tone, first }: { item: DropItem; tone: string; first: boolean }) {
    const reduceMotion = useReducedMotion();
    const [phase, setPhase] = useState(reduceMotion ? 3 : 0);  // 0 steigt auf, 1 Name, 2 Menge, 3 Handicap
    useEffect(() => {
        if (phase >= 3) return;
        const timer = window.setTimeout(() => {
            if (phase === 0) thud();
            if (phase === 1) pop();
            if (phase === 2 && item.handicap) thud();
            setPhase(phase + 1);
        }, [first ? 620 : 420, 420, 620][phase]);
        return () => window.clearTimeout(timer);
    }, [phase, first, item.handicap]);
    const longest = longestWord(item.name);
    return <motion.div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 pt-[calc(4rem+env(safe-area-inset-top))]" exit={{ opacity: 0, y: -120, scale: 0.5, transition: { duration: 0.22, ease: "easeIn" } }}>
        <motion.span className={`relative block aspect-[5/6] w-[min(66vw,36svh,272px)] shrink-0 p-[7px] ${ARCH}`} style={{ background: "linear-gradient(160deg, #f3e4c6, #a48a66 45%, #58432d)", boxShadow: `0 0 70px -8px ${tone}` }}
            initial={reduceMotion ? false : { y: 240, scale: 0.16, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1, rotate: phase === 3 && item.handicap && !reduceMotion ? [0, -2.4, 2, -1, 0] : 0 }} transition={{ type: "spring", stiffness: 170, damping: 18, opacity: { duration: 0.15 }, rotate: { duration: 0.35 } }}>
            <ItemArch item={item} className="h-full w-full" />
            {item.handicap && phase >= 3 && <motion.span className="absolute -right-5 -bottom-4 block overflow-hidden rounded-[1.4rem] shadow-[0_14px_30px_-8px_rgba(0,0,0,0.9)] ring-4 ring-[#d8443f]" initial={reduceMotion ? false : { scale: 3.2, opacity: 0, rotate: 24 }} animate={{ scale: 1, opacity: 1, rotate: -9 }} transition={{ type: "spring", stiffness: 480, damping: 22 }}>
                <HandicapIcon id={item.handicap.id} tier={item.handicap.id === "schwarzes_loch" ? "medium" : "light"} title={item.handicap.title} size={30} className="h-[4.6rem] w-[4.6rem]" />
            </motion.span>}
        </motion.span>
        <div className="flex min-h-[9.5rem] w-full max-w-sm flex-col items-center text-center" aria-live="polite">
            {phase >= 1 && <motion.h2 lang="de" className={`max-w-full font-display leading-[1.04] font-semibold text-balance break-words hyphens-auto ${longest > 10 ? "text-[2rem]" : "text-[2.7rem]"}`} initial={reduceMotion ? false : { scale: 2.7, opacity: 0, rotate: -5 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 480, damping: 22 }}><HandicapName item={item} /></motion.h2>}
            {phase >= 2 && <motion.p className="mt-1.5 text-xl font-semibold text-r-accent tabular-nums" initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease }}>{formatAmount(item.amount, item.unit)}</motion.p>}
            {phase >= 3 && item.handicap && <motion.p className="mt-3 text-[15px] leading-6 text-r-muted" initial={reduceMotion ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.15, ease }}><span className="font-semibold text-[#ff8f86]">{item.handicap.title}.</span> {WHAT_HANDICAPS_DO[item.handicap.id] ?? ""}</motion.p>}
        </div>
    </motion.div>;
}

/** Ein Tag ohne Zutat: Im Päckchen liegt ein Zettel. */
function Hint({ text, tone, onDone }: { text: string; tone: string; onDone: () => void }) {
    const reduceMotion = useReducedMotion();
    return <div className="absolute inset-0 flex flex-col items-center justify-center gap-8 px-7">
        <Rays tone={tone} />
        <motion.div className="relative w-full max-w-sm rounded-md bg-[#fbf2df] px-7 py-9 text-center text-[#3b2416] shadow-[0_30px_70px_-20px_rgba(0,0,0,0.9)]" initial={reduceMotion ? false : { y: 220, scaleY: 0.12, opacity: 0 }} animate={{ y: 0, scaleY: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 180, damping: 19 }}>
            <ScrollText size={26} className="mx-auto text-[#a4662b]" aria-hidden="true" />
            <p className="mt-4 font-display text-[1.55rem] leading-snug font-semibold text-balance">{text}</p>
        </motion.div>
        <MainButton onClick={() => { success(); onDone(); }}>Gemerkt</MainButton>
    </div>;
}

/* ---------------------------------------------------------------- Raten und enthüllen */

/** So lange darf die KI die Tipps vergleichen, bevor ein Knopf zum Neustart erscheint. */
const JUDGING_STUCK_MS = 120_000;
const COMPARING = ["Alle haben getippt …", "Die KI vergleicht eure Tipps …", "Gleich geht es auf …"] as const;

/** Der Kochtag beginnt: Jeder rät vor dem geschlossenen Gericht, dann zählt es auf allen Handys herunter und eins nach dem anderen wird enthüllt.
 *  unveil: Die Blindverkostung ist vorbei, jetzt kommt heraus, was es sein sollte. */
export function DishNight({ event, actions, tone, unveil = false, onDone, onClose }: { event: EventDetail; actions: EventActions; tone: string; unveil?: boolean; onDone: () => void; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const { guessing, recipes } = event;
    const blind = !event.game.blind_revealed;
    const [at, setAt] = useState(0);
    const [drafts, setDrafts] = useState<Record<string, string>>(guessing?.mine ?? {});
    const [editing, setEditing] = useState(!recipes.every((recipe) => guessing?.mine[recipe.id]));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [revealing, setRevealing] = useState(false);
    const [count, setCount] = useState<number | null>(null);
    const [phase, setPhase] = useState(blind ? 3 : 1);  // 1 geht auf, 2 der Teller, 3 das Gericht
    const recipe = recipes[at];
    const draft = (drafts[recipe.id] ?? "").trim();
    const part = revealing || unveil ? "reveal" : guessing?.open ? guessing.judging ? "judging" : editing ? "guess" : "wait" : "count";
    // Der gemeinsame Moment, umgerechnet auf die Uhr dieses Geräts. Wer später kommt, wartet nicht.
    const revealAt = guessing?.reveal_at ? Date.parse(guessing.reveal_at) - (event.clock_offset ?? 0) : 0;

    useEffect(() => {
        if (part !== "count") return;
        const check = () => {
            const left = Math.ceil((revealAt - Date.now()) / 1000);
            if (left <= 0) setRevealing(true); else setCount(left);
        };
        const first = window.setTimeout(check, 0);
        const timer = window.setInterval(check, 100);
        return () => { window.clearTimeout(first); window.clearInterval(timer); };
    }, [part, revealAt]);
    useEffect(() => { if (part === "count" && count !== null) thud(); }, [part, count]);
    useEffect(() => {
        if (part !== "reveal" || phase === 3) return;
        const timer = window.setTimeout(() => { if (phase === 1) celebrate(); setPhase(phase + 1); }, reduceMotion ? 50 : phase === 1 ? 620 : 1300);
        return () => window.clearTimeout(timer);
    }, [part, phase, at, reduceMotion]);

    async function attempt(action: () => Promise<void>) {
        setBusy(true); setError("");
        try { await action(); } catch (caught) { warn(); setError((caught as Error).message); } finally { setBusy(false); }
    }
    function submit() {
        if (draft.length < 2 || busy) return;
        tick();
        (document.activeElement as HTMLElement | null)?.blur();
        if (at < recipes.length - 1) { setAt(at + 1); return; }
        const missing = recipes.findIndex((entry) => (drafts[entry.id] ?? "").trim().length < 2);
        if (missing >= 0) { setAt(missing); return; }
        void attempt(async () => { await actions.guess(drafts); success(); setEditing(false); setAt(0); });
    }
    function next() {
        tick();
        if (at < recipes.length - 1) { setAt(at + 1); setPhase(blind ? 3 : 1); } else onDone();
    }
    const scene = recipe.scene ?? "cloche";
    const clues = event.drops.flatMap((drop) => drop.items ?? []);
    const waiting = event.stats.filter((player) => !guessing?.complete.includes(player.email)).map((player) => playerName(player.email, player.is_me));
    const alert = error || (part === "wait" ? guessing?.error : "");
    const retry = <button type="button" onClick={() => void attempt(actions.judgeGuesses)} disabled={busy} className="mx-auto mt-4 flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-r-accent transition active:scale-95"><RotateCcw size={16} aria-hidden="true" />Erneut auswerten</button>;

    return <ShowStage label="Raten und enthüllen" tone={tone} onClose={onClose}>
        <LayoutGroup id="event-night">
            {part === "guess" && <div className="absolute inset-0 flex flex-col">
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-[calc(4rem+env(safe-area-inset-top))] pb-4">
                    <div className="mx-auto max-w-md">
                        <AnimatePresence mode="wait">
                            <motion.div key={at} initial={reduceMotion ? false : { opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60, transition: { duration: 0.18 } }} transition={{ duration: 0.4, ease }}>
                                <div className="mx-auto aspect-square w-[min(54vw,28svh,240px)]"><RevealObject scene={scene} heat={0.35} open={false} tone={tone} /></div>
                                <p className="mt-3 text-center text-sm text-r-muted">{recipes.length > 1 ? `Gericht ${at + 1} von ${recipes.length} · ` : ""}{recipe.category}</p>
                                <h2 className="mt-1 text-center font-display text-[2.1rem] leading-[1.08] font-semibold text-balance">Was wird das?</h2>
                                <label className="mt-5 block">
                                    <span className="sr-only">Dein Tipp</span>
                                    <input value={drafts[recipe.id] ?? ""} onChange={(change) => setDrafts({ ...drafts, [recipe.id]: change.target.value })} onKeyDown={(key) => { if (key.key === "Enter") submit(); }} maxLength={200} enterKeyHint="done" autoComplete="off" placeholder="Dein Tipp"
                                        className="min-h-14 w-full border-b-2 border-r-line bg-transparent text-center font-display text-[1.5rem] text-r-ink outline-none transition-colors select-text placeholder:text-r-muted/50 focus:border-r-accent" style={{ fontSize: "1.5rem" }} />
                                </label>
                                <p className="mt-2 text-center text-sm leading-6 text-balance text-r-muted">Richtig zieht 3 Strafpunkte ab. Falsch kostet nichts.</p>
                                {alert && <p role="alert" className="mt-2 text-center text-[15px] leading-6 text-balance text-r-exam">{alert}</p>}
                            </motion.div>
                        </AnimatePresence>
                        {clues.length > 0 && <div className="mt-7">
                            <h3 className="font-display text-[1.2rem] font-semibold">Das hast du ausgepackt</h3>
                            <ItemStrip items={clues} />
                        </div>}
                    </div>
                </div>
                <div className="flex shrink-0 justify-center px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                    <button type="button" onClick={submit} disabled={draft.length < 2 || busy} className="flex min-h-14 w-full max-w-sm items-center justify-center rounded-full bg-r-accent px-7 text-base font-bold text-r-on-accent shadow-[0_16px_40px_-14px_var(--r-accent)] transition active:scale-[0.97] disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none">{busy ? <LoaderCircle size={20} className="animate-spin" aria-label="Wird abgegeben" /> : at < recipes.length - 1 ? "Weiter zum nächsten Gericht" : "Tipps abgeben"}</button>
                </div>
            </div>}

            {part === "wait" && <div className="absolute inset-0 overflow-y-auto overscroll-contain"><div className="mx-auto flex min-h-full max-w-md flex-col justify-center px-6 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <h2 className="text-center font-display text-[2.1rem] leading-[1.08] font-semibold text-balance">Deine Tipps sind drin</h2>
                <p className="mt-2 text-center text-[15px] leading-6 text-balance text-r-muted" aria-live="polite">{waiting.length ? `Enthüllt wird, sobald auch ${waiting.join(" und ")} getippt ${waiting.length > 1 ? "haben" : "hat"}.` : "Gleich geht es los."}</p>
                <ul className="mt-7 divide-y divide-white/10 border-y border-white/10">{recipes.map((entry) => <li key={entry.id} className="flex items-center gap-3.5 py-3">
                    <span className="block h-14 w-14 shrink-0"><RevealObject scene={entry.scene ?? "cloche"} heat={0} open={false} tone={tone} /></span>
                    <span className="min-w-0"><span className="block text-sm text-r-muted">{entry.category}</span><span className="block font-display text-[1.2rem] leading-snug break-words">{guessing?.mine[entry.id]}</span></span>
                </li>)}</ul>
                <PlayerRows event={event} done={(email) => Boolean(guessing?.complete.includes(email))} doneText="Getippt" waitingText="Überlegt noch" />
                {alert && <div role="alert" className="mt-5 text-center text-[15px] leading-6 text-balance text-r-exam">{alert}{guessing?.error && retry}</div>}
                <button type="button" onClick={() => { tick(); setAt(0); setEditing(true); }} className="mx-auto mt-4 flex min-h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold text-r-ink transition active:scale-95"><Pencil size={16} aria-hidden="true" />Tipps ändern</button>
            </div></div>}

            {(part === "judging" || part === "count") && <div className="absolute inset-0 grid place-items-center px-6 text-center" role="status">
                <div className="w-full">
                    {part === "count" ? <p className="font-display text-[1.6rem] font-semibold text-balance">Gleich wird enthüllt</p> : <div className="grid min-h-10 place-items-center"><CyclingLine lines={COMPARING} className="font-display text-[1.6rem] font-semibold text-balance" /></div>}
                    <div className="relative mx-auto mt-6 aspect-square w-[min(70vw,40svh,320px)]">
                        <RevealObject scene={scene} heat={part === "count" ? 1 - (count ?? 4) * 0.12 : 0.55} open={false} tone={tone} />
                    </div>
                    <div className="mt-4 grid min-h-[5.5rem] place-items-center">{part === "count"
                        ? count !== null && <AnimatePresence mode="popLayout"><motion.p key={count} initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18 }} className="font-display text-[5.5rem] leading-none font-semibold text-r-accent tabular-nums">{count}</motion.p></AnimatePresence>
                        : <span className="flex gap-2" aria-hidden="true">{[0, 1, 2].map((dot) => <motion.span key={dot} className="h-2.5 w-2.5 rounded-full bg-r-accent" animate={{ y: [0, -9, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.13 }} />)}</span>}</div>
                    <p className="mt-3 text-sm text-r-muted">Bei allen gleichzeitig.</p>
                    {part === "judging" && <Stuck since={guessing?.judging_since ?? null} offset={event.clock_offset ?? 0}>{error && <p role="alert" className="mt-3 text-[15px] text-r-exam">{error}</p>}{retry}</Stuck>}
                </div>
            </div>}

            {part === "reveal" && <div key={recipe.id} className="absolute inset-0">
                {phase < 3
                    ? <div className="absolute inset-0 grid place-items-center px-6">
                        <Rays tone={tone} />
                        <div className="relative aspect-square w-[min(78vw,46svh,360px)]">
                            <motion.div className="h-full w-full" animate={{ opacity: phase < 2 ? 1 : 0 }} transition={{ duration: 0.35 }}><RevealObject scene={scene} heat={1} open tone={tone} /></motion.div>
                            {phase === 2 && <span className="absolute inset-0 z-10 grid place-items-center">
                                <motion.span layoutId={`dish-${recipe.id}`} className="relative block aspect-square w-[92%] overflow-hidden shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]" style={{ borderRadius: 400 }} initial={reduceMotion ? false : { scale: 0.25, rotate: -28 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 190, damping: 17 }}><DishPicture dish={pictureOf(event, recipe)} tone={tone} /></motion.span>
                                {!reduceMotion && <Burst colors={["#ffd458", "#fff3cf", tone, "#f0b429"]} count={26} distance={230} />}
                            </span>}
                        </div>
                    </div>
                    : <NightHero event={event} recipe={recipe} blind={blind} tone={tone} next={at < recipes.length - 1 ? "Das nächste Gericht" : unveil ? "Jetzt zur Jury" : "An den Herd"} onNext={next} />}
                {phase < 3 && <RevealWave scene={scene} />}
            </div>}
        </LayoutGroup>
    </ShowStage>;
}

/** Zeigt den Neustart erst, wenn das Auswerten wirklich hängt. */
function Stuck({ since, offset, children }: { since: string | null; offset: number; children: ReactNode }) {
    const [stuck, setStuck] = useState(false);
    useEffect(() => {
        if (!since) return;
        const timer = window.setTimeout(() => setStuck(true), Math.max(0, Date.parse(since) - offset + JUDGING_STUCK_MS - Date.now()));
        return () => window.clearTimeout(timer);
    }, [since, offset]);
    return stuck ? children : null;
}

/** Wer schon so weit ist und auf wen noch gewartet wird. */
export function PlayerRows({ event, done, doneText, waitingText }: { event: EventDetail; done: (email: string) => boolean; doneText: string; waitingText: string }) {
    const players = [...event.stats].sort((a, b) => Number(b.is_me) - Number(a.is_me));
    return <ul className="mt-5" aria-label="Wer schon so weit ist">{players.map((player) => <li key={player.email} className="flex min-h-11 items-center justify-between gap-3 text-[15px]">
        <span className="min-w-0 truncate font-semibold">{playerName(player.email, player.is_me)}</span>
        {done(player.email) ? <span className="flex shrink-0 items-center gap-1.5 text-emerald-400"><Check size={16} strokeWidth={3} aria-hidden="true" />{doneText}</span> : <span className="shrink-0 text-r-muted">{waitingText}</span>}
    </li>)}</ul>;
}

/** Ausgepackte Zutaten nebeneinander, zum Seitwärtswischen. */
export function ItemStrip({ items }: { items: DropItem[] }) {
    return <ul className="-mx-6 mt-3 flex gap-3 overflow-x-auto px-6 pb-2 [scrollbar-width:none]">{items.map((item, index) => <li key={index} className="w-[4.6rem] shrink-0"><ItemArch item={item} className="aspect-[5/6] w-full" /><span lang="de" className="mt-1.5 block text-center text-[13px] leading-4 break-words hyphens-auto text-r-ink/85"><HandicapName item={item} /></span></li>)}</ul>;
}

/** Bild eines Gerichts; beim Handicap „Verschwommenes Ziel“ bis zum Urteil unkenntlich. */
export type Picture = { title: string; image: string | null; blurred?: boolean };
export const pictureOf = (event: EventDetail, recipe: EventRecipe): Picture => ({ title: recipe.title, image: recipe.image_data, blurred: event.effects.includes("bild_embargo") && event.phase !== "judged" && event.phase !== "finished" });

export function DishPicture({ dish, tone }: { dish: Picture; tone: string }) {
    return dish.image ? <img src={dish.image} alt="" draggable={false} className={`absolute inset-0 h-full w-full object-cover ${dish.blurred ? "scale-125 blur-[25px]" : ""}`} />
        : <span className="absolute inset-0 grid place-items-center font-display text-7xl text-white/70" style={{ background: `radial-gradient(circle, ${tone}, #2a1a10)` }}>{dish.title.slice(0, 1)}</span>;
}

function NightHero({ event, recipe, blind, tone, next, onNext }: { event: EventDetail; recipe: EventRecipe; blind: boolean; tone: string; next: string; onNext: () => void }) {
    const reduceMotion = useReducedMotion();
    const longest = longestWord(recipe.title);
    const guesses = (event.guessing?.results ?? []).filter((result) => result.recipe_id === recipe.id).sort((a, b) => Number(b.is_me) - Number(a.is_me));
    const show = (delay: number) => ({ initial: reduceMotion ? false as const : { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.5, delay, ease } });
    useEffect(() => {
        const timers = guesses.map((guess, index) => window.setTimeout(() => (guess.correct ? thud : tick)(), 1500 + index * 420));
        return () => timers.forEach((timer) => window.clearTimeout(timer));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- einmal pro Gericht
    }, []);
    return <div className="absolute inset-0 flex flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className="mx-auto max-w-xl pb-6">
            {blind
                ? <div className="px-6 pt-[calc(4rem+env(safe-area-inset-top))] text-center">
                    <div className="mx-auto aspect-square w-[min(56vw,30svh,250px)]"><RevealObject scene="cloche" heat={0.2} open={false} tone={tone} /></div>
                    <p className="mt-3 text-sm text-r-muted">{recipe.title} · {recipe.category}</p>
                    <h2 className="mt-1 font-display text-[2.1rem] leading-[1.08] font-semibold text-balance">Es bleibt geheim</h2>
                    <p className="mt-2 text-[15px] leading-6 text-balance text-r-muted">Blindverkostung: Was es ist, erfahrt ihr erst nach dem Kochen.</p>
                </div>
                : <div className="relative h-[48svh] w-full"><motion.div layoutId={`dish-${recipe.id}`} className="absolute inset-0 overflow-hidden" style={{ borderRadius: 0, maskImage: "linear-gradient(to bottom, black 52%, transparent 98%)", WebkitMaskImage: "linear-gradient(to bottom, black 52%, transparent 98%)" }} transition={{ type: "spring", stiffness: 170, damping: 24 }}><DishPicture dish={pictureOf(event, recipe)} tone={tone} /></motion.div></div>}
            <div className={`relative px-6 ${blind ? "" : "-mt-14"}`}>
                {!blind && <>
                    <h2 className={`font-display ${longest > 13 ? "text-[1.95rem]" : "text-[2.35rem]"} leading-[1.08] font-semibold text-balance hyphens-auto`} lang="de" aria-label={recipe.title}>{recipe.title.split(" ").map((word, index) => <motion.span key={index} aria-hidden="true" className="mr-[0.26em] inline-block max-w-full" initial={reduceMotion ? false : { opacity: 0, y: 26, rotate: 3 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ delay: 0.3 + index * 0.09, type: "spring", stiffness: 260, damping: 20 }}>{word}</motion.span>)}</h2>
                    <motion.div {...show(0.75)}><MetaLine className="mt-3" items={[recipe.category, `${recipe.total_time_minutes} Minuten`, recipe.servings === 1 ? "1 Portion" : `${recipe.servings} Portionen`]} /></motion.div>
                    {recipe.description && <motion.p {...show(0.9)} className="mt-3 text-[17px] leading-7 text-r-ink/90">{recipe.description}</motion.p>}
                </>}
                {guesses.length > 0 && <ul className="mt-6 divide-y divide-white/10 border-t border-white/10">{guesses.map((guess, index) => <motion.li key={guess.email} {...show(1.15 + index * 0.42)} className="py-3">
                    <div className="flex min-h-[2.8rem] items-center gap-3">
                        <span className="min-w-0 flex-1"><span className="block text-sm text-r-muted">{guess.is_me ? "Du hast getippt" : `${playerName(guess.email)} hat getippt`}</span><span className="block font-display text-[1.2rem] leading-snug break-words">{guess.guess}</span></span>
                        {guess.correct
                            ? <motion.span className="shrink-0 rounded-md border-[3px] border-r-gold px-2.5 py-1 font-display text-lg leading-tight font-semibold text-r-gold" initial={reduceMotion ? false : { scale: 2.8, opacity: 0, rotate: 12 }} animate={{ scale: 1, opacity: 1, rotate: -7 }} transition={{ delay: 1.5 + index * 0.42, type: "spring", stiffness: 480, damping: 22 }}>Richtig, −3</motion.span>
                            : <span className="shrink-0 text-sm text-r-muted">Daneben</span>}
                    </div>
                    {guess.reason && <p className="mt-1 text-sm leading-6 text-r-muted">{guess.reason}</p>}
                </motion.li>)}</ul>}
            </div>
        </div></div>
        <motion.div {...show(1.3)} className="flex shrink-0 justify-center px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"><MainButton onClick={onNext}>{next}</MainButton></motion.div>
    </div>;
}

/* ---------------------------------------------------------------- Das Urteil */

export type JuryPhoto = { name: string; image: string | null; taste: number | null };
const NO_CRITERIA: JudgedDish["categories"] = [];
const COUNTDOWN = 2700;  // drei Schläge zu 900 ms

/** Ein Strafpunkt ist ein roter Stempel. Perfekt (−1) gibt einen goldenen Stern und einen Punkt zurück. */
function Marks({ value, live }: { value: number; live: boolean }) {
    if (value < 0) return <motion.span className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-r-gold" initial={live ? { scale: 2, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 18, delay: live ? 0.25 : 0 }}><Star size={20} fill="currentColor" aria-hidden="true" />Perfekt, −{Math.abs(value)}</motion.span>;
    if (value === 0) return <span className="flex shrink-0 items-center gap-1.5 text-[15px] font-semibold text-emerald-400"><Check size={18} strokeWidth={3} aria-hidden="true" />Sauber</span>;
    return <span className="flex shrink-0 gap-1.5" role="img" aria-label={`${value} von 3 Strafpunkten`}>{[0, 1, 2].map((slot) => <span key={slot} className="relative grid h-7 w-7 place-items-center rounded-full border-2 border-dashed border-white/15">
        {slot < value && <motion.span className="absolute -inset-0.5 grid place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#f06a62,#a81f22_72%)] text-white shadow-[0_5px_12px_-3px_rgba(168,31,34,0.9)]" initial={live ? { scale: 3, opacity: 0, rotate: 40 } : false} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ type: "spring", stiffness: 520, damping: 22, delay: live ? 0.25 + slot * 0.24 : 0 }}><X size={16} strokeWidth={3.5} aria-hidden="true" /></motion.span>}
    </span>)}</span>;
}

/** Die Jury geht ein Gericht durch: Countdown, eure Teller, ein Kriterium nach dem anderen, dann der Stempel.
 *  judged: null, solange sie noch probiert. revealAt: der Moment (Uhr dieses Geräts), in dem alle Handys das Urteil zeigen; null beim erneuten Ansehen. */
export function JuryShow({ judged, dish, photos, tone, revealAt, onDone, onClose }: { judged: JudgedDish | null; dish: { title: string; image: string | null }; photos: JuryPhoto[]; tone: string; revealAt: number | null; onDone: () => void; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const criteria = judged?.categories ?? NO_CRITERIA;
    const penalty = judged?.penalty ?? 0;
    const total = 5 + criteria.length + 1;  // 0 probiert, 1–3 Countdown, 4 Teller, dann die Kriterien, dann das Urteil
    const [step, setStep] = useState(0);
    const scroller = useRef<HTMLDivElement>(null);
    const [skipped, setSkipped] = useState(false);
    const finished = judged !== null && step >= total;
    // Jedes Neuladen misst die Serveruhr minimal anders. Der laufende Countdown soll davon nicht stolpern.
    const moment = useRef(revealAt);
    useEffect(() => { moment.current = revealAt; }, [revealAt]);
    useEffect(() => {
        if (finished || !judged) return;
        const left = moment.current === null ? 0 : moment.current - Date.now();
        if (step > 0 || reduceMotion) {
            const timer = window.setTimeout(() => setStep(reduceMotion ? total : step + 1), reduceMotion ? Math.max(0, left) : step < 4 ? 900 : step === 4 ? 1500 : 1250);
            return () => window.clearTimeout(timer);
        }
        // Der Countdown endet auf allen Handys im selben Moment. Wer später dazukommt, steigt mitten hinein.
        const timer = window.setTimeout(() => setStep(left > 0 && left < COUNTDOWN ? 4 - Math.ceil(left / 900) : 1), left > 0 ? Math.max(0, left - COUNTDOWN) : 1200);
        return () => window.clearTimeout(timer);
    }, [step, total, finished, judged, reduceMotion]);
    // Jeder Stempel ist zu spüren, das Urteil am Ende am stärksten.
    useEffect(() => {
        if (skipped || reduceMotion || !judged) return;
        if (step >= 1 && step <= 3) { thud(); return; }
        if (step === 4) { pop(); return; }
        const criterion = criteria[step - 5];
        if (criterion) {
            const timers = Array.from({ length: Math.max(1, criterion.penalty) }, (_, index) => window.setTimeout(criterion.penalty > 0 ? pop : criterion.penalty < 0 ? success : tick, 260 + index * 240));
            return () => timers.forEach((timer) => window.clearTimeout(timer));
        }
        if (step === total) (penalty <= 0 ? celebrate : thud)();
    }, [step, total, criteria, judged, penalty, reduceMotion, skipped]);
    useEffect(() => {
        const element = scroller.current;
        if (!element || step < 5 || skipped) return;
        const frame = requestAnimationFrame(() => element.scrollTo({ top: element.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" }));
        return () => cancelAnimationFrame(frame);
    }, [step, reduceMotion, skipped]);

    const live = !skipped && !reduceMotion;
    const good = penalty <= 0;
    const figure = <motion.img src="/reise/jury/cut/kuechenchef.webp" alt="" draggable={false} className="absolute inset-x-0 bottom-0 h-full w-full object-contain object-bottom drop-shadow-[0_8px_10px_rgba(0,0,0,0.5)]" style={{ transformOrigin: "50% 90%" }}
        animate={reduceMotion ? undefined : !finished ? { rotate: [-3, 3, -3], y: [0, -3, 0] } : good ? { y: [0, -18, 0, -10, 0] } : { rotate: [0, -7, 7, -5, 3, 0] }} transition={!finished ? { duration: 1.6, repeat: Infinity, ease: "easeInOut" } : { duration: 0.9, delay: 0.2 }} />;
    return <ShowStage label={`Urteil: ${dish.title}`} tone={tone} onClose={onClose}>
        {step < 4
            ? <div className="absolute inset-0 grid place-items-center px-6 text-center" role="status"><div className="w-full">
                <span className="relative mx-auto block h-44 w-44"><span aria-hidden="true" className="absolute inset-x-2 bottom-0 h-36 rounded-full" style={{ background: `radial-gradient(circle at 50% 35%, color-mix(in oklab, ${tone} 70%, white), ${tone})` }} />{figure}</span>
                <p className="mt-6 font-display text-[1.7rem] leading-tight font-semibold text-balance">{step === 0 ? "Die Jury probiert" : "Das Urteil steht fest"}</p>
                <div className="grid h-28 place-items-center">{step === 0
                    ? <span className="flex gap-2" aria-hidden="true">{[0, 1, 2].map((dot) => <motion.span key={dot} className="h-2.5 w-2.5 rounded-full bg-r-accent" animate={{ y: [0, -9, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.8, repeat: Infinity, delay: dot * 0.13 }} />)}</span>
                    : <AnimatePresence mode="popLayout"><motion.span key={step} className="font-display text-[5.5rem] leading-none font-semibold text-r-accent tabular-nums" initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18 }}>{4 - step}</motion.span></AnimatePresence>}</div>
                <p className="text-sm text-r-muted">{step === 0 && !judged ? "Das dauert einen Moment. Ihr könnt auch zurück in die Küche." : revealAt === null ? "" : "Bei allen gleichzeitig."}</p>
            </div></div>
            : <div className="absolute inset-0 flex flex-col">
                <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-[calc(1rem+env(safe-area-inset-top))]"><div className="mx-auto max-w-xl pb-8">
                    <div className="flex items-end gap-3 pr-12">
                        <span className="relative block h-24 w-24 shrink-0"><span aria-hidden="true" className="absolute inset-x-1.5 bottom-0 h-[4.6rem] rounded-full" style={{ background: `radial-gradient(circle at 50% 35%, color-mix(in oklab, ${tone} 70%, white), ${tone})` }} />{figure}</span>
                        <div className="min-w-0 pb-1"><p className="text-sm text-r-muted">Das Urteil zu</p><h2 lang="de" className={`font-display leading-[1.1] font-semibold text-balance ${hyphenate} ${longestWord(dish.title) > 12 ? "text-[1.35rem]" : "text-[1.6rem]"}`}>{dish.title}</h2></div>
                    </div>
                    <ul className={`mt-5 grid gap-3 ${photos.length > 1 ? "grid-cols-2" : ""}`}>{photos.map((photo, index) => <motion.li key={photo.name} initial={live ? { opacity: 0, y: -80, rotate: index % 2 ? 14 : -14 } : false} animate={{ opacity: 1, y: 0, rotate: photos.length > 1 ? (index % 2 ? 1.6 : -1.6) : 0 }} transition={{ delay: index * 0.18, type: "spring", stiffness: 230, damping: 19 }} className="rounded-md bg-[#fbf6ea] p-2 pb-2.5 text-[#3b2416] shadow-[0_20px_40px_-18px_rgba(0,0,0,0.9)]">
                        <span className={`relative block overflow-hidden rounded-[3px] ${photos.length > 1 ? "aspect-square" : "aspect-[4/3]"}`}><DishPicture dish={{ title: dish.title, image: photo.image }} tone={tone} /></span>
                        <span className="mt-1.5 flex items-baseline justify-between gap-2 px-0.5 text-sm"><span className="truncate font-semibold">{photo.name}</span>{photo.taste !== null && <span className="shrink-0 tabular-nums">Geschmack {photo.taste}</span>}</span>
                    </motion.li>)}</ul>
                    <ul className="mt-5 divide-y divide-white/10">{criteria.slice(0, Math.max(0, step - 4)).map((criterion) => <motion.li key={criterion.name} initial={live ? { opacity: 0, y: 22 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease }} className="py-4">
                        <div className="flex items-center justify-between gap-4"><h3 className="font-display text-[1.25rem] leading-tight font-semibold">{criterion.name}</h3><Marks value={criterion.penalty} live={live} /></div>
                        {criterion.comment && <p className="mt-1.5 text-[15px] leading-6 text-r-ink/80">{criterion.comment}</p>}
                    </motion.li>)}</ul>
                    {finished && <div className="relative mt-3 text-center">
                        <motion.div className={`mx-auto w-fit rounded-xl border-[5px] px-7 py-3 ${good ? "border-r-gold text-r-gold" : "border-[#e4524c] text-[#ff7d74]"}`} initial={live ? { scale: 3, opacity: 0, rotate: 16 } : false} animate={{ scale: 1, opacity: 1, rotate: -5 }} transition={{ type: "spring", stiffness: 420, damping: 21 }}>
                            <span className="block font-display text-[3.4rem] leading-none font-semibold tabular-nums">{penalty < 0 ? `−${Math.abs(penalty)}` : penalty}</span><span className="block text-[15px] font-semibold">{Math.abs(penalty) === 1 ? "Strafpunkt" : "Strafpunkte"}</span>
                        </motion.div>
                        {good && live && <Burst colors={["#ffd458", "#fff3cf", tone, "#f0b429"]} count={30} distance={210} />}
                        {judged?.verdict && <motion.p className="mt-7 font-display text-[1.3rem] leading-snug text-balance" initial={live ? { opacity: 0, y: 14 } : false} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.5, ease }}>„{judged.verdict}“</motion.p>}
                    </div>}
                </div></div>
                <div className="flex min-h-[6.2rem] shrink-0 justify-center px-6 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">{finished
                    ? <MainButton onClick={() => { tick(); onDone(); }}>Zurück zur Küche</MainButton>
                    : <button type="button" onClick={() => { tick(); setSkipped(true); setStep(total); }} className="min-h-12 rounded-full px-6 text-[15px] font-semibold text-r-muted transition active:scale-95">Überspringen</button>}</div>
            </div>}
    </ShowStage>;
}

/** Die Endsumme zählt hoch und bekommt ihren Platz auf dem Teamkonto. */
export function PenaltyTotal({ value }: { value: number }) {
    return <span className="font-display text-[3.2rem] leading-none font-semibold text-r-ink tabular-nums">{value < 0 ? "−" : ""}<CountUp to={Math.abs(value)} duration={1.4} /></span>;
}
