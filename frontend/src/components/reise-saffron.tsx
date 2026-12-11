"use client";

import { ReactNode, createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import { pop, tick } from "@/lib/haptics";

/**
 * Safran, die Währung der Reise (Phase 7). Wer Safran bekommt, sieht die Fäden aus der Quelle springen und im Bogen in
 * die Safran-Leiste fliegen; mit jedem Faden, der ankommt, zählt die Leiste hoch. Es gibt immer genau eine Leiste, die
 * die Fäden fängt: oben in der Reise – oder, solange die Verkostung offen ist, ihre eigene.
 */

/** Drei Safranfäden an einem gelben Griffel: tiefrot zu orange, die Spitzen trompetenförmig. */
export function SaffronIcon({ size = 18, className = "" }: { size?: number; className?: string }) {
    const id = useId().replace(/:/g, "");
    return <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden="true">
        <defs>
            <linearGradient id={`${id}-thread`} x1="0" y1="1" x2="0" y2="0">
                <stop offset="0" stopColor="#9e1b12" />
                <stop offset="0.6" stopColor="#d8341c" />
                <stop offset="1" stopColor="#ff7a2f" />
            </linearGradient>
        </defs>
        <path d="M12 22.2c.1-1.6.1-2.7 0-3.6" stroke="#f2c14e" strokeWidth="2" strokeLinecap="round" fill="none" />
        {[
            "M12 19c-1.4-4.3-3.4-8.6-6.4-12.6",
            "M12 19c-.3-4.8.1-10 .6-14.6",
            "M12 19c1.9-4 4.2-7.7 7-11",
        ].map((d) => <path key={d} d={d} stroke={`url(#${id}-thread)`} strokeWidth="2.1" strokeLinecap="round" fill="none" />)}
        {/* Trompetenförmige Spitzen */}
        <path d="M3.8 5.6c.9-1.6 2.6-2.3 4-1.8-.4 1.4-1.5 2.6-3.1 2.9z" fill="#ff6a24" />
        <path d="M10.6 4.3c.6-1.7 2.2-2.6 3.6-2.3-.2 1.5-1.2 2.8-2.8 3.2z" fill="#ff6a24" />
        <path d="M17.9 7.3c.4-1.8 1.9-2.9 3.4-2.8 0 1.5-.9 2.9-2.4 3.5z" fill="#ff6a24" />
        <path d="M12 19c-.3-4.8.1-10 .6-14.6" stroke="#ffd08a" strokeOpacity="0.45" strokeWidth="0.6" strokeLinecap="round" fill="none" transform="translate(.5 0)" />
    </svg>;
}

type Point = { x: number; y: number };
type Flight = { id: number; from: Point; to: Point; pieces: number; amount: number; target: number };

type SaffronApi = {
    /** Was die Leiste gerade zeigt. null: noch nicht geladen. */
    shown: number | null;
    /** Der echte Stand vom Server. Während Fäden fliegen oder eine Verkostung ihn festhält, zieht die Leiste erst danach nach. */
    sync: (balance: number) => void;
    /** Hält die Leiste auf einem Stand fest (die Verkostung, bevor ihr Safran fliegt). release gibt sie wieder frei. */
    hold: (value: number) => () => void;
    /** Fäden von dieser Stelle in die Leiste; danach steht dort target. */
    fly: (from: Element | Point, amount: number, target: number) => void;
    /** Abbuchen: Die Leiste zählt herunter und zeigt kurz „−Preis“. */
    spend: (price: number, balance: number) => void;
    /** Die Leiste meldet sich an (die zuletzt angemeldete fängt die Fäden). */
    register: (element: HTMLElement) => () => void;
    pulse: number;
    spent: { price: number; key: number } | null;
};

const SaffronContext = createContext<SaffronApi | null>(null);

export function useSaffron() {
    const api = useContext(SaffronContext);
    if (!api) throw new Error("useSaffron braucht einen SaffronProvider");
    return api;
}

const centerOf = (from: Element | Point): Point => {
    if ("x" in from && "y" in from && !(from instanceof Element)) return from;
    const rect = (from as Element).getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
};

export function SaffronProvider({ children }: { children: ReactNode }) {
    const reduceMotion = useReducedMotion();
    const [shown, setShown] = useState<number | null>(null);
    const [flights, setFlights] = useState<Flight[]>([]);
    const [pulse, setPulse] = useState(0);
    const [spent, setSpent] = useState<{ price: number; key: number } | null>(null);
    const targets = useRef<HTMLElement[]>([]);
    const balance = useRef<number | null>(null);
    const holds = useRef(0);
    const flying = useRef(0);
    const nextId = useRef(0);

    const settle = useCallback(() => {
        if (holds.current === 0 && flying.current === 0 && balance.current !== null) setShown(balance.current);
    }, []);

    const sync = useCallback((value: number) => {
        balance.current = value;
        settle();
    }, [settle]);

    const hold = useCallback((value: number) => {
        holds.current += 1;
        setShown(value);
        let released = false;
        return () => {
            if (released) return;
            released = true;
            holds.current = Math.max(0, holds.current - 1);
            settle();
        };
    }, [settle]);

    const register = useCallback((element: HTMLElement) => {
        targets.current = [...targets.current.filter((item) => item !== element), element];
        return () => { targets.current = targets.current.filter((item) => item !== element); };
    }, []);

    const fly = useCallback((from: Element | Point, amount: number, target: number) => {
        balance.current = Math.max(balance.current ?? 0, target);
        const catcher = targets.current[targets.current.length - 1];
        if (amount <= 0 || !catcher || reduceMotion) {
            setShown(target);
            if (amount > 0) pop();
            return;
        }
        const start = centerOf(from);
        const end = centerOf(catcher);
        const pieces = Math.max(5, Math.min(16, Math.round(amount / 4)));
        flying.current += 1;
        setFlights((list) => [...list, { id: nextId.current++, from: start, to: end, pieces, amount, target }]);
    }, [reduceMotion]);

    const spend = useCallback((price: number, value: number) => {
        balance.current = value;
        setSpent({ price, key: Date.now() });
        settle();
    }, [settle]);

    /** Ein Faden ist angekommen: Die Leiste zählt anteilig hoch und hüpft. */
    const landed = useCallback((flight: Flight, index: number) => {
        const start = flight.target - flight.amount;
        setShown(index === flight.pieces - 1 ? flight.target : Math.round(start + (flight.amount * (index + 1)) / flight.pieces));
        setPulse((value) => value + 1);
        if (index % 3 === 0) tick();
        if (index === flight.pieces - 1) {
            pop();
            flying.current = Math.max(0, flying.current - 1);
            setFlights((list) => list.filter((item) => item.id !== flight.id));
            settle();
        }
    }, [settle]);

    const api = useMemo<SaffronApi>(() => ({ shown, sync, hold, fly, spend, register, pulse, spent }), [shown, sync, hold, fly, spend, register, pulse, spent]);
    return <SaffronContext.Provider value={api}>
        {children}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[120]">
            {flights.map((flight) => Array.from({ length: flight.pieces }, (_, index) => <Thread key={`${flight.id}-${index}`} flight={flight} index={index} onLanded={() => landed(flight, index)} />))}
        </div>
    </SaffronContext.Provider>;
}

/** Ein Faden: springt aus der Quelle in eine zufällige Richtung, dann im Bogen zur Leiste. */
function Thread({ flight, index, onLanded }: { flight: Flight; index: number; onLanded: () => void }) {
    // Feste Pseudo-Zufallswerte je Faden, damit ein Re-Render nichts verschiebt.
    const spread = useMemo(() => {
        const seed = Math.sin((flight.id + 1) * 97.13 + index * 12.9898) * 43758.5453;
        const random = seed - Math.floor(seed);
        const angle = random * Math.PI * 2;
        const distance = 46 + ((index * 37) % 50);
        return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance - 30, spin: (random - 0.5) * 540 };
    }, [flight.id, index]);
    const { from, to } = flight;
    return <motion.span className="absolute top-0 left-0" style={{ x: from.x - 11, y: from.y - 11 }}
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{
            x: [from.x - 11, from.x + spread.x - 11, (from.x + spread.x + to.x) / 2 - 11, to.x - 11],
            y: [from.y - 11, from.y + spread.y - 11, Math.min(from.y + spread.y, to.y) - 60 - 11, to.y - 11],
            scale: [0.2, 1.25, 1, 0.55], opacity: [0, 1, 1, 1], rotate: [0, spread.spin / 2, spread.spin, spread.spin],
        }}
        transition={{ duration: 0.95, delay: index * 0.055, times: [0, 0.22, 0.6, 1], ease: ["easeOut", "easeInOut", "easeIn"] }}
        onAnimationComplete={onLanded}>
        <span className="block drop-shadow-[0_0_8px_rgba(255,106,36,0.85)]"><SaffronIcon size={22} /></span>
    </motion.span>;
}

/** Die Safran-Leiste: Icon und Stand. Fängt die fliegenden Fäden, hüpft bei jedem und zeigt kurz, was abgebucht wurde. */
export function SaffronBar({ onClick, className = "", label = true }: { onClick?: () => void; className?: string; label?: boolean }) {
    const { shown, register, pulse, spent } = useSaffron();
    const reduceMotion = useReducedMotion();
    const ref = useRef<HTMLSpanElement>(null);
    // „−Preis“ steht kurz unter der Leiste, bis der Zeitgeber ihn als gesehen markiert.
    const [seen, setSeen] = useState(0);
    const minus = spent && spent.key !== seen ? spent : null;
    useEffect(() => (ref.current ? register(ref.current) : undefined), [register]);
    useEffect(() => {
        if (!spent) return;
        const timer = window.setTimeout(() => setSeen(spent.key), 1300);
        return () => window.clearTimeout(timer);
    }, [spent]);
    const content = <>
        <motion.span ref={ref} key={reduceMotion ? "still" : pulse} className="grid place-items-center"
            initial={reduceMotion || pulse === 0 ? false : { scale: 1.45, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 520, damping: 14 }}>
            <SaffronIcon size={17} />
        </motion.span>
        <span className="tabular-nums">{shown === null ? "–" : shown.toLocaleString("de-DE")}</span>
        {label && <span className="sr-only">Safran</span>}
        <AnimatePresence>
            {minus && <motion.span key={minus.key} className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 text-[11px] font-black text-[#ff6a3d] tabular-nums"
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 4 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.4 }}>−{minus.price}</motion.span>}
        </AnimatePresence>
    </>;
    const style = `relative flex items-center gap-1.5 rounded-full border border-[#ff6a24]/35 bg-[linear-gradient(135deg,rgba(216,52,28,0.22),rgba(255,122,47,0.10))] px-2.5 py-1.5 text-xs font-bold text-r-ink ${className}`;
    return onClick
        ? <button type="button" onClick={onClick} className={`${style} transition active:scale-95`} aria-label={`${shown ?? 0} Safran – Laden öffnen`}>{content}</button>
        : <span className={style} aria-label={`${shown ?? 0} Safran`}>{content}</span>;
}

/** Ein Preis mit Safran-Icon. */
export function Price({ amount, className = "" }: { amount: number; className?: string }) {
    return <span className={`inline-flex items-center gap-1 tabular-nums ${className}`}><SaffronIcon size={14} />{amount.toLocaleString("de-DE")}</span>;
}
