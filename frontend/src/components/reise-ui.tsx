"use client";
/* eslint-disable @next/next/no-img-element -- Bilder sind generierte Data-URLs */

import { CSSProperties, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Star } from "lucide-react";

import { tick } from "@/lib/haptics";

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

/**
 * Der Koch auf der Karte. Die Mütze wächst mit dem Rang: 0 Kappe (Küchenhilfe), 1 kleine Kochmütze (Lehrling),
 * 2 mittlere, 3 hohe Mütze, 4 hohe Mütze mit Sternen.
 */
export function ChefAvatar({ hat, stars = 0, stripes = 0, size = 56 }: { hat: number; stars?: number; stripes?: number; size?: number }) {
    const height = [0, 12, 18, 25, 25][Math.min(4, Math.max(0, hat))];
    const bandTop = 30;
    const top = bandTop - height;
    return <svg viewBox="0 0 64 84" width={size} height={(size * 84) / 64} aria-hidden="true" className="overflow-visible">
        <ellipse cx="32" cy="81" rx="15" ry="3" fill="black" opacity="0.22" />
        <path d="M13 80 C13 66 21 59 32 59 C43 59 51 66 51 80 Z" fill="#fffdf7" stroke="#e4dccb" strokeWidth="1" />
        <path d="M26 59.5 L32 66 L38 59.5 Z" fill="var(--r-accent)" />
        {[0, 1, 2].map((row) => <g key={row}><circle cx="28.5" cy={69 + row * 4} r="1.3" fill="#c6b99f" /><circle cx="35.5" cy={69 + row * 4} r="1.3" fill="#c6b99f" /></g>)}
        <circle cx="32" cy="46" r="13" fill="#f2cfae" />
        <circle cx="27.5" cy="46" r="1.6" fill="#3b2a1a" />
        <circle cx="36.5" cy="46" r="1.6" fill="#3b2a1a" />
        <circle cx="24.5" cy="50.5" r="2.2" fill="#ef9f86" opacity="0.55" />
        <circle cx="39.5" cy="50.5" r="2.2" fill="#ef9f86" opacity="0.55" />
        <path d="M28.5 51 Q32 54.5 35.5 51" stroke="#3b2a1a" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        {hat === 0
            ? <g>
                <path d="M19.5 40 C19.5 30 26 27.5 32 27.5 C38 27.5 44.5 30 44.5 40 Z" fill="var(--r-accent)" />
                <path d="M30 39.5 C36 38.5 44 39 50 41 C44 42.5 36 42.5 30 41.5 Z" fill="var(--r-accent)" opacity="0.85" />
            </g>
            : <g>
                <rect x="22" y={top + 7} width="20" height={height - 2} fill="#fffdf7" />
                <circle cx="23.5" cy={top + 8} r="7" fill="#fffdf7" />
                <circle cx="32" cy={top + 5} r="8.5" fill="#fffdf7" />
                <circle cx="40.5" cy={top + 8} r="7" fill="#fffdf7" />
                {height > 14 && [27, 32, 37].map((x) => <line key={x} x1={x} y1={top + 9} x2={x} y2={bandTop} stroke="#e4dccb" strokeWidth="1" />)}
                <rect x="21" y={bandTop} width="22" height="8" rx="2" fill="#fffdf7" stroke="#e4dccb" strokeWidth="1" />
                {Array.from({ length: stripes }, (_, index) => <rect key={index} x={32 - (stripes * 4 - 1.5) / 2 + index * 4} y={bandTop + 1.5} width="2.5" height="5" rx="1" fill="var(--r-accent)" />)}
                {Array.from({ length: stars }, (_, index) => {
                    const cx = 32 + (index - (stars - 1) / 2) * 6;
                    return <path key={index} transform={`translate(${cx} ${bandTop + 4}) scale(0.16)`} fill="#f6c544"
                        d="M0 -14 L4 -4 L14 -4 L6 2 L9 12 L0 6 L-9 12 L-6 2 L-14 -4 L-4 -4 Z" />;
                })}
            </g>}
    </svg>;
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
