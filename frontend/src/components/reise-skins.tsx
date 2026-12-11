"use client";

import { CSSProperties, ReactNode, useMemo } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { SkinKey } from "@/lib/reise";

/**
 * Kartenstile aus dem Laden (Phase 7). Ein Stil setzt die Farben der Karte neu (die r-Variablen gelten nur innerhalb der
 * Karte), legt einen eigenen Hintergrund darunter und zeichnet den Weg anders. Alles Bewegte läuft über transform und
 * opacity, damit die lange Karte beim Scrollen flüssig bleibt; mit „weniger Bewegung“ steht alles still.
 */

type Stroke = { color: string; width: number; dash?: string; opacity?: number };
export type SkinStyle = {
    vars: Record<string, string>;
    /** Grundfläche der Karte. */
    background: string;
    /** Die Straße unter dem Weg (fehlt bei gezeichneten Karten), die gepunktete Zukunft und der erreichte Teil. */
    road: Stroke | null; trail: Stroke; done: Stroke & { glow?: string };
    /** Ein zweiter, leicht versetzter Strich: wirkt wie von Hand gezeichnet (Kreide). */
    sketch?: boolean;
    /** Körnige Ränder wie Kreide (ein SVG-Filter auf dem Weg). */
    chalk?: boolean;
    /** Deko-Emojis der Regionen: gedämpft oder wie mit Kreide gezeichnet. */
    decor?: CSSProperties;
    /** Wie stark die Regionsfarben die Fläche tönen (Standard 1). */
    bands?: number;
};

const PARCHMENT = "#ead9b5";

export const SKIN_STYLES: Record<SkinKey, SkinStyle> = {
    schatzkarte: {
        vars: {
            "--r-bg": PARCHMENT, "--r-surface": "rgba(92,58,24,0.07)", "--r-raised": "#e2cb9f", "--r-ink": "#3b2412",
            "--r-muted": "rgba(59,36,18,0.68)", "--r-line": "rgba(59,36,18,0.2)", "--r-gold": "#a86f00", "--r-exam": "#b3261e",
        },
        background: [
            "radial-gradient(ellipse 220px 160px at 18% 22%, rgba(122,78,28,0.16), transparent 70%)",
            "radial-gradient(ellipse 180px 240px at 84% 64%, rgba(122,78,28,0.12), transparent 70%)",
            "radial-gradient(circle 90px at 64% 12%, rgba(122,78,28,0.10), transparent 70%)",
            "repeating-linear-gradient(0deg, rgba(92,58,24,0.035) 0 1px, transparent 1px 4px)",
            `linear-gradient(${PARCHMENT}, #e0caa0)`,
        ].join(", "),
        road: null,
        trail: { color: "#6b4422", width: 2.5, dash: "9 9", opacity: 0.5 },
        done: { color: "#b3261e", width: 4.5, dash: "14 9" },
        decor: { filter: "sepia(1) saturate(0.6) brightness(0.8)", opacity: 0.45 },
        bands: 0.7,
    },
    gewuerzroute: {
        vars: {
            "--r-bg": "#0f2a3a", "--r-surface": "rgba(220,240,255,0.07)", "--r-raised": "#16384c", "--r-ink": "#eef7fb",
            "--r-muted": "rgba(238,247,251,0.64)", "--r-line": "rgba(238,247,251,0.14)",
        },
        background: [
            "repeating-linear-gradient(90deg, rgba(190,230,255,0.05) 0 1px, transparent 1px 64px)",
            "repeating-linear-gradient(0deg, rgba(190,230,255,0.05) 0 1px, transparent 1px 64px)",
            "linear-gradient(#0e2736, #12364b 50%, #0e2736)",
        ].join(", "),
        road: { color: "rgba(255,255,255,0.07)", width: 20 },
        trail: { color: "#ffffff", width: 3, dash: "2 11", opacity: 0.55 },
        done: { color: "#e9c46a", width: 5, glow: "#e9c46a" },
        bands: 0.8,
    },
    kreidetafel: {
        vars: {
            "--r-bg": "#1e2823", "--r-surface": "rgba(244,241,232,0.07)", "--r-raised": "#27332d", "--r-ink": "#f4f1e8",
            "--r-muted": "rgba(244,241,232,0.62)", "--r-line": "rgba(244,241,232,0.16)",
        },
        background: [
            "radial-gradient(ellipse 260px 120px at 30% 18%, rgba(255,255,255,0.05), transparent 70%)",
            "radial-gradient(ellipse 200px 150px at 75% 58%, rgba(255,255,255,0.045), transparent 70%)",
            "radial-gradient(ellipse 160px 90px at 20% 82%, rgba(255,255,255,0.04), transparent 70%)",
            "repeating-linear-gradient(115deg, rgba(255,255,255,0.012) 0 2px, transparent 2px 7px)",
            "linear-gradient(#1f2a24, #1b241f)",
        ].join(", "),
        road: null,
        trail: { color: "#f4f1e8", width: 3, dash: "15 9", opacity: 0.42 },
        done: { color: "#ffe27a", width: 5 },
        sketch: true,
        chalk: true,
        decor: { filter: "grayscale(1) brightness(2.1) contrast(0.7)", opacity: 0.32 },
        bands: 0.45,
    },
    winternacht: {
        vars: {
            "--r-bg": "#0d1526", "--r-surface": "rgba(205,225,255,0.07)", "--r-raised": "#18233b", "--r-ink": "#eef3ff",
            "--r-muted": "rgba(238,243,255,0.64)", "--r-line": "rgba(200,220,255,0.15)",
        },
        background: "linear-gradient(#0b1222, #121d35 45%, #0e1729)",
        road: { color: "rgba(205,228,255,0.13)", width: 16 },
        trail: { color: "#dbeaff", width: 3, dash: "1 12", opacity: 0.55 },
        done: { color: "#ffd27a", width: 6, glow: "#ffb84d" },
        bands: 0.75,
    },
    sterne: {
        vars: {
            "--r-bg": "#0b0906", "--r-surface": "rgba(255,226,150,0.06)", "--r-raised": "#1c160c", "--r-ink": "#fbf3dc",
            "--r-muted": "rgba(251,243,220,0.6)", "--r-line": "rgba(255,212,88,0.22)", "--r-accent": "#ffd458", "--r-on-accent": "#2a1c08",
        },
        background: "radial-gradient(ellipse 120% 40% at 50% 0%, rgba(255,212,88,0.07), transparent 70%), linear-gradient(#0d0a06, #080604)",
        road: { color: "rgba(255,212,88,0.1)", width: 14 },
        trail: { color: "#ffd458", width: 2, dash: "1 10", opacity: 0.45 },
        done: { color: "#ffd458", width: 5, glow: "#ffd458" },
        bands: 0.55,
    },
};

/** Feste Pseudo-Zufallszahl 0–1, damit Deko bei jedem Render gleich liegt. */
const seeded = (seed: number) => { const value = Math.sin(seed * 12.9898) * 43758.5453; return value - Math.floor(value); };

/** Deko eines Kartenstils über die ganze Höhe der Karte: über den Regionsflächen, unter Weg und Stationen. Die Grundfläche trägt die Karte selbst. */
export function SkinBackdrop({ skin, height, width, path, startY }: { skin: SkinKey; height: number; width: number; path: string; startY: number }) {
    return <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {skin === "schatzkarte" && <TreasureDeco height={height} width={width} startY={startY} />}
        {skin === "gewuerzroute" && <SeaDeco height={height} width={width} path={path} startY={startY} />}
        {skin === "kreidetafel" && <ChalkDeco height={height} />}
        {skin === "winternacht" && <WinterDeco height={height} width={width} />}
        {skin === "sterne" && <StarDeco height={height} width={width} />}
    </div>;
}

/** Kompassrose, auch für die Laden-Vorschau. */
export function CompassRose({ size = 92, color = "#6b4422", accent = "#b3261e", className = "", style }: { size?: number; color?: string; accent?: string; className?: string; style?: CSSProperties }) {
    return <svg viewBox="-50 -50 100 100" width={size} height={size} className={className} style={style}>
        <circle r="46" fill="none" stroke={color} strokeOpacity="0.5" strokeWidth="1.2" />
        <circle r="40" fill="none" stroke={color} strokeOpacity="0.35" strokeWidth="0.8" strokeDasharray="2 3" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => <path key={angle} d={angle % 90 === 0 ? "M0 -44 L6 -6 L0 0 L-6 -6 Z" : "M0 -30 L4 -4 L0 0 L-4 -4 Z"}
            transform={`rotate(${angle})`} fill={angle === 0 ? accent : color} fillOpacity={angle % 90 === 0 ? 0.85 : 0.5} />)}
        <circle r="3.5" fill={color} />
        <text y="-47" textAnchor="middle" fontSize="11" fontWeight="700" fill={accent} style={{ fontFamily: "serif" }}>N</text>
    </svg>;
}

/** Pergament: Brandränder, Längengrade, Kompassrose am Start und ein Seeungeheuer am Rand. */
function TreasureDeco({ height, width, startY }: { height: number; width: number; startY: number }) {
    const lines = useMemo(() => Array.from({ length: Math.ceil(height / 420) }, (_, index) => 220 + index * 420), [height]);
    return <>
        <div className="absolute inset-0" style={{ boxShadow: "inset 0 0 90px 10px rgba(110,62,18,0.45), inset 0 0 18px 2px rgba(80,40,10,0.5)" }} />
        {lines.map((top) => <span key={top} className="absolute inset-x-0 border-t border-dashed border-[#6b4422]/15" style={{ top }} />)}
        <CompassRose size={84} className="absolute opacity-80" style={{ left: width - 100, top: startY - 46 }} />
        {Array.from({ length: Math.max(1, Math.floor(height / 1400)) }, (_, index) => {
            const top = 520 + index * 1400 + seeded(index + 3) * 300;
            const left = index % 2 ? width - 70 : 14;
            return <span key={index} className="absolute text-3xl opacity-40" style={{ top, left, filter: "sepia(1) saturate(0.7) brightness(0.75)", transform: index % 2 ? "scaleX(-1)" : undefined }}>{index % 3 === 1 ? "🦑" : "🐙"}</span>;
        })}
    </>;
}

/** Seekarte: Wellen ziehen über das Wasser, ein Schiff segelt den erreichten Weg entlang. */
function SeaDeco({ height, width, path, startY }: { height: number; width: number; path: string; startY: number }) {
    const reduceMotion = useReducedMotion();
    const waves = useMemo(() => Array.from({ length: Math.ceil(height / 90) }, (_, index) => ({
        top: index * 90 + seeded(index) * 50, left: seeded(index + 7) * (width - 60), size: 22 + seeded(index + 11) * 18, opacity: 0.12 + seeded(index + 5) * 0.16,
    })), [height, width]);
    return <>
        {waves.map((wave, index) => <motion.svg key={index} viewBox="0 0 34 8" width={wave.size * 1.6} height={wave.size * 0.38} className="absolute" style={{ top: wave.top, left: wave.left, opacity: wave.opacity + 0.12 }}
            animate={reduceMotion ? undefined : { x: [0, 14, 0] }} transition={{ duration: 5 + (index % 5), repeat: Infinity, ease: "easeInOut" }}>
            <path d="M1 5 q 4 -5 8 0 t 8 0 t 8 0 t 8 0" fill="none" stroke="#bfe6ff" strokeWidth="1.6" strokeLinecap="round" />
        </motion.svg>)}
        <CompassRose size={84} color="#cfe8f5" accent="#e9c46a" className="absolute opacity-70" style={{ left: width - 100, top: startY - 46 }} />
        {path && <span className="absolute top-0 left-0 text-2xl drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]"
            style={{ offsetPath: `path("${path}")`, offsetRotate: "0deg", animation: reduceMotion ? undefined : "reise-sail 70s linear infinite alternate" }}>⛵</span>}
    </>;
}

/** Kreidetafel: Holzrahmen links und rechts, Kreidestaub unten. */
function ChalkDeco({ height }: { height: number }) {
    const wood = "linear-gradient(90deg, #5b3a22, #8a5a34 40%, #6b4429 70%, #4a2f1b)";
    return <>
        <span className="absolute inset-y-0 left-0 w-2.5 shadow-[4px_0_10px_rgba(0,0,0,0.45)]" style={{ background: wood }} />
        <span className="absolute inset-y-0 right-0 w-2.5 shadow-[-4px_0_10px_rgba(0,0,0,0.45)]" style={{ background: wood }} />
        <span className="absolute inset-x-0 bottom-0 h-16" style={{ background: "linear-gradient(to top, rgba(255,255,255,0.08), transparent)" }} />
        {Array.from({ length: Math.ceil(height / 700) }, (_, index) => <span key={index} className="absolute h-px w-24 rotate-[-8deg] bg-white/10" style={{ top: 300 + index * 700, left: index % 2 ? "70%" : "8%" }} />)}
    </>;
}

/** Winternacht: Mond, ruhige Sterne und Schnee, der in Kacheln fällt (nur transform, darum flüssig). */
function WinterDeco({ height, width }: { height: number; width: number }) {
    const reduceMotion = useReducedMotion();
    const tile = 220;
    const flakes = (size: number, seed: number) => Array.from({ length: 9 }, (_, index) =>
        `radial-gradient(circle ${size}px at ${Math.round(seeded(seed + index) * tile)}px ${Math.round(seeded(seed + index + 50) * tile)}px, rgba(255,255,255,0.85), transparent 100%)`).join(", ");
    const stars = useMemo(() => Array.from({ length: Math.ceil(height / 160) }, (_, index) => ({ top: seeded(index + 1) * height, left: seeded(index + 99) * width })), [height, width]);
    return <>
        {stars.map((star, index) => <span key={index} className="absolute h-[2px] w-[2px] rounded-full bg-white/60" style={{ top: star.top, left: star.left }} />)}
        <span className="absolute h-16 w-16 rounded-full" style={{ top: 600, right: 28, background: "radial-gradient(circle at 38% 38%, #fffbe8, #e8e2c8 60%, #c8c2a6)", boxShadow: "0 0 60px 18px rgba(255,248,220,0.18)" }} />
        {[{ size: 2, seed: 1, duration: 16, opacity: 0.8 }, { size: 1.4, seed: 30, duration: 24, opacity: 0.55 }].map((layer) =>
            <motion.div key={layer.seed} className="absolute inset-x-0 will-change-transform" style={{ top: -tile, height: height + tile, backgroundImage: flakes(layer.size, layer.seed), backgroundSize: `${tile}px ${tile}px`, opacity: layer.opacity }}
                animate={reduceMotion ? undefined : { y: [0, tile] }} transition={{ duration: layer.duration, repeat: Infinity, ease: "linear" }} />)}
    </>;
}

/** Sterne-Ära: goldene Sterne funkeln über die ganze Karte. */
function StarDeco({ height, width }: { height: number; width: number }) {
    const reduceMotion = useReducedMotion();
    const stars = useMemo(() => Array.from({ length: Math.ceil(height / 70) }, (_, index) => ({
        top: seeded(index + 3) * height, left: seeded(index + 71) * width, size: 6 + seeded(index + 13) * 10, delay: seeded(index + 29) * 4,
    })), [height, width]);
    return <>
        {stars.map((star, index) => <motion.span key={index} className="absolute leading-none text-[#ffd458] select-none" style={{ top: star.top, left: star.left, fontSize: star.size }}
            initial={{ opacity: 0.25 }} animate={reduceMotion ? undefined : { opacity: [0.15, 0.9, 0.15], scale: [0.8, 1.15, 0.8] }}
            transition={{ duration: 2.6 + (index % 4), repeat: Infinity, delay: star.delay, ease: "easeInOut" }}>{index % 3 ? "✦" : "★"}</motion.span>)}
    </>;
}

/** Der Weg im Stil der Karte: Straße, gepunktete Zukunft und der erreichte Teil (gezeichnete Stile mit zweitem Strich). */
export function SkinRoad({ style, all }: { style: SkinStyle; all: string }) {
    return <>
        {style.chalk && <defs>
            <filter id="reise-chalk" x="-5%" y="-1%" width="110%" height="102%">
                <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="grain" />
                <feDisplacementMap in="SourceGraphic" in2="grain" scale="3.2" xChannelSelector="R" yChannelSelector="G" result="rough" />
                <feComposite in="rough" in2="grain" operator="in" />
            </filter>
        </defs>}
        {style.road && <path d={all} fill="none" stroke={style.road.color} strokeWidth={style.road.width} strokeLinecap="round" />}
        <path d={all} fill="none" stroke={style.trail.color} strokeOpacity={style.trail.opacity ?? 1} strokeWidth={style.trail.width} strokeDasharray={style.trail.dash} strokeLinecap="round"
            filter={style.chalk ? "url(#reise-chalk)" : undefined} />
    </>;
}

/** Vorschau eines Stils im Laden: ein Stück Karte mit Weg, zwei Stationen und dem Wesentlichen der Deko. */
export function SkinPreview({ skin, children }: { skin: SkinKey | null; children?: ReactNode }) {
    const style = skin ? SKIN_STYLES[skin] : null;
    const background = style?.background ?? "linear-gradient(#1b1611, #15110d)";
    const done = style?.done ?? { color: "var(--r-accent)", width: 5, glow: "var(--r-accent)" };
    const trail = style?.trail ?? { color: "rgba(248,241,227,0.64)", width: 2.5, dash: "1 10", opacity: 0.5 };
    const road = style ? style.road : { color: "rgba(248,241,227,0.1)", width: 12 };
    const d = "M 60 150 C 20 120, 110 100, 70 72 S 30 30, 64 8";
    return <div className="relative h-[150px] w-full overflow-hidden rounded-2xl" style={{ background }}>
        {skin === "schatzkarte" && <><span className="absolute inset-0" style={{ boxShadow: "inset 0 0 30px 4px rgba(110,62,18,0.5)" }} /><CompassRose size={40} className="absolute top-2 right-2 opacity-80" /></>}
        {skin === "gewuerzroute" && <><span className="absolute top-6 left-3 text-sm text-[#bfe6ff]/40">〰</span><span className="absolute top-20 right-4 text-sm text-[#bfe6ff]/40">〰</span><span className="absolute top-[52px] left-[46px] text-base">⛵</span></>}
        {skin === "kreidetafel" && <><span className="absolute inset-y-0 left-0 w-1.5 bg-[#7a4e2e]" /><span className="absolute inset-y-0 right-0 w-1.5 bg-[#7a4e2e]" /></>}
        {skin === "winternacht" && <><span className="absolute top-3 right-3 h-7 w-7 rounded-full bg-[radial-gradient(circle_at_38%_38%,#fffbe8,#d8d2b6)] shadow-[0_0_18px_4px_rgba(255,248,220,0.2)]" />
            {[[18, 30], [40, 90], [100, 20], [86, 120], [30, 130], [110, 70]].map(([left, top]) => <span key={`${left}-${top}`} className="absolute h-1 w-1 rounded-full bg-white/80" style={{ left, top }} />)}</>}
        {skin === "sterne" && [[14, 24, 10], [96, 40, 14], [30, 110, 9], [104, 118, 12], [58, 60, 8]].map(([left, top, size]) => <span key={`${left}-${top}`} className="absolute leading-none text-[#ffd458]" style={{ left, top, fontSize: size }}>✦</span>)}
        <svg viewBox="0 0 128 150" preserveAspectRatio="xMidYMid meet" className="absolute inset-0 h-full w-full">
            {road && <path d={d} fill="none" stroke={road.color} strokeWidth={road.width} strokeLinecap="round" />}
            <path d={d} fill="none" stroke={trail.color} strokeOpacity={trail.opacity ?? 1} strokeWidth={trail.width} strokeDasharray={trail.dash} strokeLinecap="round" />
            <path d="M 60 150 C 20 120, 110 100, 70 72" fill="none" stroke={done.color} strokeWidth={done.width} strokeDasharray={done.dash} strokeLinecap="round"
                style={done.glow ? { filter: `drop-shadow(0 0 4px ${done.glow})` } : undefined} />
            <circle cx="70" cy="72" r="9" fill={done.color} />
            <circle cx="64" cy="14" r="7" fill="none" stroke={trail.color} strokeOpacity={0.6} strokeWidth="2" strokeDasharray="3 3" />
            {skin === "schatzkarte" && <text x="57" y="19" fontSize="14" fontWeight="900" fill="#b3261e" style={{ fontFamily: "serif" }}>✕</text>}
        </svg>
        {children}
    </div>;
}
