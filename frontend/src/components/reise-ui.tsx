"use client";
/* eslint-disable @next/next/no-img-element -- generierte Data-URLs und die kleinen, festen Koch-Porträts */

import { CSSProperties, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Star } from "lucide-react";

import { tick } from "@/lib/haptics";
import { Chef, avatarSrc } from "@/lib/reise";

export const ease = [0.22, 1, 0.36, 1] as const;

/** Inline-Style mit CSS-Variablen (z. B. die Akzentfarbe einer Welt). */
export const cssVars = (vars: Record<string, string>) => vars as CSSProperties;

/** Getönter Hintergrund aus einer Regionsfarbe, der in hell und dunkel funktioniert. */
export const tint = (tone: string, percent: number) => `color-mix(in oklab, ${tone} ${percent}%, var(--r-bg))`;

export function Stars({ count, size = 14, gap = "gap-0.5", className = "" }: { count: number; size?: number; gap?: string; className?: string }) {
    return <span className={`flex ${gap} ${className}`} aria-label={`${count} von 3 Sternen`}>
        {[0, 1, 2].map((index) => <Star key={index} size={size} strokeWidth={2} aria-hidden="true"
            className={index < count ? "fill-r-gold text-r-gold drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]" : "fill-r-line text-r-muted/40"} />)}
    </span>;
}

/** Eine Zeile, die beim Warten durch kleine Sätze wechselt, damit lange KI-Aufrufe nicht still stehen. Das „…“ am Ende bleibt am letzten Wort. */
export function CyclingLine({ lines, every = 2800, className = "" }: { lines: readonly string[]; every?: number; className?: string }) {
    const [index, setIndex] = useState(0);
    useEffect(() => {
        const timer = window.setInterval(() => setIndex((value) => (value + 1) % lines.length), every);
        return () => window.clearInterval(timer);
    }, [lines.length, every]);
    return <AnimatePresence mode="wait" initial={false}>
        <motion.p key={index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}
            className={className}>{lines[index % lines.length].replace(/ …$/, "\u00a0…")}</motion.p>
    </AnimatePresence>;
}

/** Der Koch: ein festes Porträt pro Rang, immer dieselbe Figur, nur das Outfit wächst mit. */
export function ChefPortrait({ rank, chef, size = 56, className = "" }: { rank: number; chef?: Chef; size?: number; className?: string }) {
    return <img src={avatarSrc(rank, chef)} alt="" width={size} height={size} draggable={false} style={{ width: size, height: size }}
        className={`shrink-0 rounded-full bg-r-raised object-cover ${className}`} />;
}

/** Zahl, die hochzählt (Score, XP). */
export function CountUp({ to, from = 0, duration = 1.1, className }: { to: number; from?: number; duration?: number; className?: string }) {
    const reduceMotion = useReducedMotion();
    const [value, setValue] = useState(from);
    useEffect(() => {
        const controls = animate(from, to, { duration: reduceMotion ? 0 : duration, ease, onUpdate: (latest) => setValue(Math.round(latest)) });
        return () => controls.stop();
    }, [from, to, duration, reduceMotion]);
    return <span className={className}>{value.toLocaleString("de-DE")}</span>;
}

export function XpBar({ ratio, className = "h-2" }: { ratio: number; className?: string }) {
    return <div className={`overflow-hidden rounded-full bg-r-line ${className}`}>
        <motion.div className="h-full rounded-full bg-r-accent shadow-[0_0_12px_var(--r-accent)]" initial={false} animate={{ width: `${Math.max(3, ratio * 100)}%` }} transition={{ duration: 0.9, ease }} />
    </div>;
}

/**
 * Gedrückt halten statt tippen – für Aktionen mit Gewicht (Prüfung beginnen). Der Ring füllt sich, die Haptik
 * tickt immer schneller; loslassen bricht ab.
 */
export function HoldButton({ children, onComplete, duration = 1.5, className = "" }: { children: ReactNode; onComplete: () => void; duration?: number; className?: string }) {
    const progress = useMotionValue(0);
    const width = useTransform(progress, (value) => `${value * 100}%`);
    const holding = useRef(false);
    const timer = useRef<number | null>(null);
    const controls = useRef<ReturnType<typeof animate> | null>(null);
    const [active, setActive] = useState(false);

    const stopTicks = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
    useEffect(() => () => { stopTicks(); controls.current?.stop(); }, []);

    function scheduleTick() {
        // Je voller der Balken, desto dichter die Ticks: 170 ms → 50 ms.
        timer.current = window.setTimeout(() => { tick(); scheduleTick(); }, 170 - progress.get() * 120);
    }

    function start() {
        if (holding.current) return;
        holding.current = true;
        setActive(true);
        tick();
        scheduleTick();
        controls.current = animate(progress, 1, {
            duration: duration * (1 - progress.get()), ease: "linear",
            onComplete: () => { stopTicks(); holding.current = false; setActive(false); onComplete(); },
        });
    }

    function cancel() {
        if (!holding.current) return;
        holding.current = false;
        setActive(false);
        stopTicks();
        controls.current?.stop();
        animate(progress, 0, { duration: 0.35, ease });
    }

    const onKey = (event: KeyboardEvent<HTMLButtonElement>, down: boolean) => {
        if (event.key !== " " && event.key !== "Enter") return;
        event.preventDefault();
        if (down) start(); else cancel();
    };

    return <motion.button type="button" animate={{ scale: active ? 0.97 : 1 }} transition={{ type: "spring", stiffness: 400, damping: 25 }}
        onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
        onKeyDown={(event) => onKey(event, true)} onKeyUp={(event) => onKey(event, false)} onContextMenu={(event) => event.preventDefault()}
        className={`relative isolate overflow-hidden select-none [-webkit-touch-callout:none] touch-none ${className}`}>
        <motion.span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10 bg-white/25" style={{ width }} />
        {children}
    </motion.button>;
}

/** Konfetti aus festen Winkeln (keine Zufallswerte im Render). */
export function Burst({ colors, count = 22, distance = 160 }: { colors: string[]; count?: number; distance?: number }) {
    return <span className="pointer-events-none absolute top-1/2 left-1/2" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => {
            const angle = (index / count) * Math.PI * 2 + (index % 3) * 0.2;
            const reach = distance * (0.55 + ((index * 37) % 10) / 22);
            return <motion.span key={index} className={`absolute block ${index % 2 ? "h-2.5 w-1.5 rounded-sm" : "h-2 w-2 rounded-full"}`}
                style={{ background: colors[index % colors.length] }}
                initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.6 }}
                animate={{ x: Math.cos(angle) * reach, y: Math.sin(angle) * reach + 40, opacity: 0, rotate: index * 40, scale: 1 }}
                transition={{ duration: 1.3, ease: [0.15, 0.7, 0.3, 1] }} />;
        })}
    </span>;
}

/** Teller-Thumbnail. Im Mockup ein Emoji, ab Phase 1 das generierte Bild. */
/** Teller auf der Karte: das generierte Foto, solange es keins gibt das Emoji des Gerichts. */
export function Plate({ emoji, image, size, dim = false }: { emoji: string; image?: string | null; size: number; dim?: boolean }) {
    if (image) return <img src={image} alt="" className={`h-full w-full rounded-full object-cover ${dim ? "grayscale" : ""}`} />;
    return <span className={`grid h-full w-full place-items-center rounded-full bg-[radial-gradient(circle_at_50%_42%,#ffffff_0%,#f3efe6_58%,#ddd5c4_100%)] ${dim ? "grayscale" : ""}`}>
        <span style={{ fontSize: size * 0.46 }} className="leading-none drop-shadow-[0_3px_3px_rgba(0,0,0,0.18)]">{emoji}</span>
    </span>;
}
