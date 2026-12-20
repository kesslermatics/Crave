"use client";
/* eslint-disable @next/next/no-img-element -- Ladenfronten sind generierte Data-URLs, die Porträts kleine feste Bilder */

import { ReactNode, createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion } from "framer-motion";
import { useBackDismiss } from "@/lib/back-dismiss";
import { useOverlayFocus } from "@/lib/overlay-focus";

import { pop, tick } from "@/lib/haptics";
import { Restaurant, StaffMember, StaffRole, staffSrc } from "@/lib/reise";

/**
 * Bausteine der Straße (Phase 9): die Euro-Münze und ihre Kasse oben rechts, in die Münzen im Bogen fliegen, die
 * Ladenfront als Ton-Diorama mit Fensterlicht und Baugerüst, die Porträts der 30 Leute.
 */

export const euro = (value: number) => `${Math.floor(value).toLocaleString("de-DE")} €`;
export const plate = (value: number) => `${value.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const decimal = (value: number) => value.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export { decimal };

/** Jede Rolle hat ihre Farbe: Küche glüht, Service glänzt golden, die Spülküche ist Wasser. */
export const ROLE_TONES: Record<StaffRole, string> = { koch: "#ff7a45", service: "#f0b429", spueler: "#5fb0d8" };

/** Eine Goldmünze mit eingeprägtem €. */
export function Coin({ size = 18, className = "" }: { size?: number; className?: string }) {
    const id = useId().replace(/:/g, "");
    return <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden="true">
        <defs>
            <radialGradient id={`${id}-face`} cx="0.36" cy="0.3" r="0.8">
                <stop offset="0" stopColor="#fff3c2" />
                <stop offset="0.42" stopColor="#f6c445" />
                <stop offset="1" stopColor="#b8770e" />
            </radialGradient>
        </defs>
        <circle cx="12" cy="12.4" r="10.6" fill="#8a5408" />
        <circle cx="12" cy="11.6" r="10.4" fill={`url(#${id}-face)`} />
        <circle cx="12" cy="11.6" r="7.7" fill="none" stroke="#9c600a" strokeOpacity="0.5" strokeWidth="0.9" />
        <path d="M15.1 8.6A3.9 3.9 0 1 0 15.1 14.6M7.9 10.7h5.4M7.9 12.6h5.4" fill="none" stroke="#7a4a06" strokeWidth="1.55" strokeLinecap="round" />
        <path d="M6.4 6.8a8 8 0 0 1 4.2-2.6" fill="none" stroke="#fffbe6" strokeOpacity="0.75" strokeWidth="1.1" strokeLinecap="round" />
    </svg>;
}

/* ---------------------------------------------------------------- Die Kasse der Straße und fliegende Münzen */

type Point = { x: number; y: number };
type Flight = { id: number; from: Point; to: Point; pieces: number; amount: number; target: number };
type EuroApi = {
    shown: number | null;
    sync: (balance: number) => void;
    /** Münzen von dieser Stelle in die Kasse; danach steht dort target. */
    fly: (from: Element, amount: number, target: number) => void;
    /** Ausgeben: Die Kasse zählt herunter und zeigt kurz „−Preis“. */
    spend: (price: number, balance: number) => void;
    register: (element: HTMLElement) => () => void;
    pulse: number;
    spent: { price: number; key: number } | null;
};

const EuroContext = createContext<EuroApi | null>(null);

export function useEuro() {
    const api = useContext(EuroContext);
    if (!api) throw new Error("useEuro braucht einen EuroProvider");
    return api;
}

const centerOf = (element: Element): Point => {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

export function EuroProvider({ children }: { children: ReactNode }) {
    const reduceMotion = useReducedMotion();
    const [shown, setShown] = useState<number | null>(null);
    const [flights, setFlights] = useState<Flight[]>([]);
    const [pulse, setPulse] = useState(0);
    const [spent, setSpent] = useState<{ price: number; key: number } | null>(null);
    const targets = useRef<HTMLElement[]>([]);
    const balance = useRef<number | null>(null);
    const flying = useRef(0);
    const nextId = useRef(0);

    const settle = useCallback(() => { if (flying.current === 0 && balance.current !== null) setShown(balance.current); }, []);
    const sync = useCallback((value: number) => { balance.current = value; settle(); }, [settle]);
    const register = useCallback((element: HTMLElement) => {
        targets.current = [...targets.current.filter((item) => item !== element), element];
        return () => { targets.current = targets.current.filter((item) => item !== element); };
    }, []);
    const fly = useCallback((from: Element, amount: number, target: number) => {
        balance.current = target;
        const catcher = targets.current[targets.current.length - 1];
        if (amount <= 0 || !catcher || reduceMotion) {
            setShown(target);
            if (amount > 0) pop();
            return;
        }
        const pieces = Math.max(6, Math.min(18, Math.round(amount / 8)));
        flying.current += 1;
        setFlights((list) => [...list, { id: nextId.current++, from: centerOf(from), to: centerOf(catcher), pieces, amount, target }]);
    }, [reduceMotion]);
    const spend = useCallback((price: number, value: number) => {
        balance.current = value;
        setSpent({ price, key: Date.now() });
        settle();
    }, [settle]);

    const landed = useCallback((flight: Flight, index: number) => {
        const start = flight.target - flight.amount;
        setShown(index === flight.pieces - 1 ? flight.target : Math.round(start + (flight.amount * (index + 1)) / flight.pieces));
        setPulse((value) => value + 1);
        if (index % 2 === 0) tick();
        if (index === flight.pieces - 1) {
            pop();
            flying.current = Math.max(0, flying.current - 1);
            setFlights((list) => list.filter((item) => item.id !== flight.id));
            settle();
        }
    }, [settle]);

    const api = useMemo<EuroApi>(() => ({ shown, sync, fly, spend, register, pulse, spent }), [shown, sync, fly, spend, register, pulse, spent]);
    return <EuroContext.Provider value={api}>
        {children}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[120]">
            {flights.map((flight) => Array.from({ length: flight.pieces }, (_, index) => <FlyingCoin key={`${flight.id}-${index}`} flight={flight} index={index} onLanded={() => landed(flight, index)} />))}
        </div>
    </EuroContext.Provider>;
}

/** Eine Münze: springt aus der Kasse des Lokals, dreht sich im Flug und landet oben in der Kasse der Straße. */
function FlyingCoin({ flight, index, onLanded }: { flight: Flight; index: number; onLanded: () => void }) {
    const spread = useMemo(() => {
        const seed = Math.sin((flight.id + 1) * 71.7 + index * 12.9898) * 43758.5453;
        const random = seed - Math.floor(seed);
        const angle = -Math.PI / 2 + (random - 0.5) * Math.PI * 1.4;
        const distance = 40 + ((index * 29) % 46);
        return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
    }, [flight.id, index]);
    const { from, to } = flight;
    const size = 22;
    return <motion.span className="absolute top-0 left-0" style={{ x: from.x - size / 2, y: from.y - size / 2 }}
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{
            x: [from.x, from.x + spread.x, (from.x + spread.x + to.x) / 2, to.x].map((value) => value - size / 2),
            y: [from.y, from.y + spread.y, Math.min(from.y + spread.y, to.y) - 50, to.y].map((value) => value - size / 2),
            scale: [0.3, 1.2, 1, 0.6], opacity: [0, 1, 1, 1], rotateY: [0, 180, 540, 720],
        }}
        transition={{ duration: 0.9, delay: index * 0.045, times: [0, 0.22, 0.6, 1], ease: ["easeOut", "easeInOut", "easeIn"] }}
        onAnimationComplete={onLanded}>
        <span className="block drop-shadow-[0_0_8px_rgba(246,196,69,0.9)]"><Coin size={size} /></span>
    </motion.span>;
}

/** Die Kasse der Straße: Münze und Stand, ohne Rahmen. Fängt die fliegenden Münzen, hüpft bei jeder. */
export function EuroHud({ className = "" }: { className?: string }) {
    const { shown, register, pulse, spent } = useEuro();
    const reduceMotion = useReducedMotion();
    const ref = useRef<HTMLSpanElement>(null);
    const [seen, setSeen] = useState(0);
    const minus = spent && spent.key !== seen ? spent : null;
    useEffect(() => (ref.current ? register(ref.current) : undefined), [register]);
    useEffect(() => {
        if (!spent) return;
        const timer = window.setTimeout(() => setSeen(spent.key), 1400);
        return () => window.clearTimeout(timer);
    }, [spent]);
    return <span className={`relative flex items-center gap-1.5 ${className}`} aria-label={`${shown ?? 0} Euro in der Kasse deiner Straße`}>
        <motion.span ref={ref} key={reduceMotion ? "still" : pulse} className="grid place-items-center"
            initial={reduceMotion || pulse === 0 ? false : { scale: 1.5, rotate: 14 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 520, damping: 13 }}>
            <Coin size={22} />
        </motion.span>
        <span className="font-display text-xl leading-none font-semibold text-r-ink tabular-nums">{shown === null ? "–" : shown.toLocaleString("de-DE")}</span>
        <AnimatePresence>
            {minus && <motion.span key={minus.key} className="pointer-events-none absolute -bottom-5 right-0 text-xs font-black text-[#ff6a3d] tabular-nums"
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 4 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.4 }}>−{minus.price.toLocaleString("de-DE")} €</motion.span>}
        </AnimatePresence>
    </span>;
}

/* ---------------------------------------------------------------- Zeit */

/** Die aktuelle Zeit, alle `every` Millisekunden neu (für Countdown und die Kasse, die sich füllt). */
export function useNow(every = 1000) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), every);
        return () => window.clearInterval(timer);
    }, [every]);
    return now;
}

/** „2 Std. 14 Min.“, „8 Min.“, „40 Sek.“ bis zu diesem Zeitpunkt. */
export function untilText(iso: string, now: number) {
    const ms = Math.max(0, Date.parse(iso) - now);
    const hours = Math.floor(ms / 3_600_000);
    const minutes = Math.floor((ms % 3_600_000) / 60_000);
    if (hours > 0) return minutes ? `${hours} Std. ${minutes} Min.` : `${hours} Std.`;
    if (minutes > 0) return `${minutes} Min.`;
    return `${Math.max(1, Math.ceil(ms / 1000))} Sek.`;
}

export const hoursText = (hours: number) => hours < 1 ? `${Math.max(1, Math.round(hours * 60))} Min.` : `${(Math.round(hours * 10) / 10).toLocaleString("de-DE")} Std.`;

/** Was gerade in der Kasse eines Lokals liegt: der Stand vom Server plus der Gewinn seitdem, höchstens bis zur Grenze. */
export function liveCash(restaurant: Restaurant, since: number, now: number) {
    if (restaurant.phase !== "ready" || restaurant.rates.profit <= 0) return restaurant.cash;
    const grown = restaurant.cash + (restaurant.rates.profit * Math.max(0, now - since)) / 3_600_000;
    return Math.max(restaurant.cash, Math.min(restaurant.cap, grown));
}

/* ---------------------------------------------------------------- Ladenfront */

/** Die Ladenfront: das Ton-Diorama, das zum Rand hin in den Abend übergeht. Hinter den Fenstern glüht es, je mehr
 *  Gäste da sind; beim Bau und Umbau steht ein Gerüst davor, und ein Kran schwingt. */
export function Storefront({ restaurant, size, float = false, className = "" }: {
    restaurant: Pick<Restaurant, "image" | "image_pending" | "phase" | "upgrade" | "emoji" | "rates">; size: number; float?: boolean; className?: string;
}) {
    const reduceMotion = useReducedMotion();
    const building = restaurant.phase === "pending" || restaurant.upgrade !== null || (restaurant.image_pending && !restaurant.image);
    const lit = restaurant.phase === "ready" && restaurant.rates.guests > 0;
    const fade = "radial-gradient(closest-side, black 74%, transparent 100%)";
    const imageKey = restaurant.image ? `${restaurant.image.length}-${restaurant.image.slice(-24)}` : "none";
    return <motion.span className={`relative block ${className}`} style={{ width: size, height: size }}
        animate={float && !reduceMotion ? { y: [0, -5, 0] } : undefined} transition={{ duration: 4.6, repeat: Infinity, ease: "easeInOut" }}>
        <motion.span aria-hidden="true" className="absolute inset-[16%] rounded-full blur-2xl" style={{ background: "radial-gradient(circle, #ffb347, transparent 70%)" }}
            initial={false} animate={reduceMotion || !lit ? { opacity: lit ? 0.6 : 0.14 } : { opacity: [0.42, 0.72, 0.42] }}
            transition={{ duration: 3.4, repeat: lit && !reduceMotion ? Infinity : 0, ease: "easeInOut" }} />
        <AnimatePresence mode="wait" initial={false}>
            {restaurant.image
                ? <motion.img key={imageKey} src={restaurant.image} alt="" draggable={false} className="relative h-full w-full object-cover select-none"
                    style={{ maskImage: fade, WebkitMaskImage: fade }}
                    initial={{ opacity: 0, scale: 0.6, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 220, damping: 16 }} />
                : <motion.span key="house" exit={{ opacity: 0 }} className="absolute inset-0"><House emoji={restaurant.emoji} pending={building} /></motion.span>}
        </AnimatePresence>
        <AnimatePresence>{building && <Scaffold key="scaffold" />}</AnimatePresence>
    </motion.span>;
}

/** Solange es noch kein Bild gibt: ein kleines Haus aus Ton mit dem Emoji in der Tür. */
function House({ emoji, pending }: { emoji: string; pending: boolean }) {
    return <span className="absolute inset-x-[20%] bottom-[16%] top-[26%] block">
        <span className="absolute inset-x-[-8%] top-0 h-[38%] [clip-path:polygon(50%_0,100%_100%,0_100%)] bg-[linear-gradient(to_bottom,#b4652c,#7c3f19)]" />
        <span className="absolute inset-x-0 top-[36%] bottom-0 rounded-b-xl bg-[linear-gradient(to_bottom,#e8c08a,#b98a55)] shadow-[inset_0_-8px_14px_rgba(0,0,0,0.25)]" />
        <span className={`absolute bottom-0 left-1/2 grid h-[44%] w-[40%] -translate-x-1/2 place-items-center rounded-t-full bg-[#5a3418] text-2xl ${pending ? "animate-shimmer" : ""}`}>{emoji}</span>
    </span>;
}

/** Baugerüst mit Brettern und Streben, rechts ein Kran, dessen Haken pendelt. */
function Scaffold() {
    const reduceMotion = useReducedMotion();
    const wood = "#e3a14a";
    return <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} transition={{ duration: 0.5 }}>
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]">
            <g stroke={wood} strokeLinecap="round" fill="none">
                {[22, 50, 78].map((x) => <line key={x} x1={x} x2={x} y1="34" y2="86" strokeWidth="1.8" />)}
                {[50, 66, 82].map((y) => <line key={y} x1="17" x2="83" y1={y} y2={y} strokeWidth="2.6" />)}
                {[[22, 50, 50, 66], [50, 50, 78, 66], [22, 66, 50, 82], [50, 66, 78, 82]].map(([x1, y1, x2, y2]) =>
                    <line key={`${x1}-${y1}`} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth="1" strokeOpacity="0.7" />)}
            </g>
            <g stroke="#f2c14e" strokeLinecap="round" fill="none">
                <line x1="90" x2="90" y1="8" y2="88" strokeWidth="1.6" />
                <line x1="93" x2="93" y1="8" y2="88" strokeWidth="1.6" />
                {[16, 28, 40, 52, 64, 76].map((y) => <line key={y} x1="90" x2="93" y1={y} y2={y + 6} strokeWidth="0.8" />)}
                <line x1="56" x2="97" y1="8" y2="8" strokeWidth="1.8" />
            </g>
            <rect x="94" y="8.5" width="5" height="4" rx="0.8" fill="#8a5408" />
        </svg>
        <motion.span className="absolute top-[8%] left-[64%] block h-[24%] w-px origin-top bg-[#f2c14e]/80"
            animate={reduceMotion ? undefined : { rotate: [-7, 7, -7] }} transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}>
            <span className="absolute -bottom-1.5 -left-1 block h-2 w-2 rounded-b-full border-2 border-t-0 border-[#f2c14e]" />
        </motion.span>
    </motion.span>;
}

/* ---------------------------------------------------------------- Personal */

/** Porträt einer der 30 Leute. Fehlt das Bild, stehen die Initialen auf der Farbe ihrer Rolle. cut: freigestellt. */
export function StaffPortrait({ person, size, cut = false, className = "" }: { person: Pick<StaffMember, "key" | "name" | "role">; size: number; cut?: boolean; className?: string }) {
    // Aushilfen (Phase 11) haben kein Bild: gleich die Initialen.
    const [stage, setStage] = useState<"cut" | "plain" | "none">(person.key.startsWith("hilfe-") ? "none" : cut ? "cut" : "plain");
    if (stage === "none") {
        const initials = person.name.split(" ").map((part) => part[0]).join("").slice(0, 2);
        return <span className={`grid shrink-0 place-items-center rounded-full font-display font-semibold text-white ${className}`}
            style={{ width: size, height: size, fontSize: size * 0.36, background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${ROLE_TONES[person.role]} 80%, white), color-mix(in oklab, ${ROLE_TONES[person.role]} 70%, black))` }}>{initials}</span>;
    }
    return <img src={staffSrc(person.key, stage === "cut")} alt="" width={size} height={size} draggable={false} style={{ width: size, height: size }}
        onError={() => setStage(stage === "cut" ? "plain" : "none")}
        className={`shrink-0 select-none ${stage === "cut" ? "object-contain" : "rounded-full bg-r-raised object-cover"} ${className}`} />;
}

/** Erfahrung als fünf Punkte: so viele leuchten, wie die Stufe hoch ist. */
export function Pips({ level, tone, size = 6 }: { level: number; tone: string; size?: number }) {
    return <span className="flex items-center gap-[3px]" aria-label={`Stufe ${level} von 5`}>
        {[1, 2, 3, 4, 5].map((step) => <span key={step} className="block rounded-full" aria-hidden="true"
            style={{ width: size, height: size, background: step <= level ? tone : "var(--r-line)", boxShadow: step <= level ? `0 0 6px ${tone}` : undefined }} />)}
    </span>;
}

/* ---------------------------------------------------------------- Blatt */

/** Unteres Blatt über Straße und Lokal; lässt sich nach unten wegwischen. */
export function StreetSheet({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
    // Gezogen wird oben (Bild bzw. Griff und Titel), darunter scrollt der Inhalt. Zurück-Taste und Escape schließen.
    const controls = useDragControls();
    const shade = useMotionValue(1);
    const panel = useRef<HTMLDivElement>(null);
    useBackDismiss(onClose);
    useOverlayFocus(panel, onClose);
    return <motion.div className="fixed inset-0 z-[68]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.button type="button" aria-label="Schließen" onClick={onClose} style={{ opacity: shade }} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
        <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
            className={`absolute inset-x-0 bottom-0 mx-auto max-h-[90dvh] max-w-xl overflow-y-auto overscroll-contain rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl outline-none ${wide ? "" : "px-5"}`}
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}
            drag="y" dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDrag={(_, info) => shade.set(1 - Math.min(1, Math.max(0, info.offset.y) / 400))}
            onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) onClose(); else animate(shade, 1, { duration: 0.2 }); }}>
            <div className="cursor-grab touch-none pt-3 select-none active:cursor-grabbing" onPointerDown={(event) => controls.start(event)}>
                <span className="mx-auto block h-1.5 w-10 rounded-full bg-r-line" aria-hidden="true" />
                <h2 className={`mt-4 pb-4 font-display text-2xl font-semibold ${wide ? "px-5" : ""}`}>{title}</h2>
            </div>
            {children}
        </motion.div>
    </motion.div>;
}
