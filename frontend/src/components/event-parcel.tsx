"use client";

import { ReactNode, useId } from "react";
import { MotionValue, motion, useReducedMotion, useTransform } from "framer-motion";

/** Das Päckchen der Events: Papier, Deckel, Schleife und Anhänger als eigene Lagen, damit es sich wirklich auspacken lässt.
 *  Alles liegt auf derselben Fläche von 320 × 320 wie die Gegenstände der Reise (reise-reveal-scenes.tsx). */

type Look = { paper: string; ribbon: string; print: "dots" | "stripes" | "stars" };

/** Drei Papiere im Wechsel, damit das Regal nicht wie abgestempelt aussieht: die Farbe des Events, Packpapier, dunkel mit Gold. */
export function parcelLook(tone: string, index: number): Look {
    return ([
        { paper: `color-mix(in oklab, ${tone} 58%, #3a1015)`, ribbon: "#f0b92e", print: "dots" },
        { paper: "#b98a57", ribbon: `color-mix(in oklab, ${tone} 78%, #5a1420)`, print: "stripes" },
        { paper: "#3b2a20", ribbon: "#f0b92e", print: "stars" },
    ] as const)[index % 3];
}

/** So weit muss das Band gezogen werden (Pixel), bis die Schleife aufgeht. */
export const FULL_PULL = 132;

function Sheet({ children }: { children: ReactNode }) {
    return <svg viewBox="0 0 320 320" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">{children}</svg>;
}

function Defs({ id, look }: { id: string; look: Look }) {
    return <defs>
        <linearGradient id={`${id}-side`} x1="0" x2="1" y1="0" y2="0.12"><stop offset="0" stopColor="#000" stopOpacity="0.3" /><stop offset="0.2" stopColor="#fff" stopOpacity="0.26" /><stop offset="0.46" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.46" /></linearGradient>
        <linearGradient id={`${id}-silk`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#000" stopOpacity="0.28" /><stop offset="0.3" stopColor="#fff" stopOpacity="0.55" /><stop offset="0.55" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.32" /></linearGradient>
        <linearGradient id={`${id}-stone`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#8d775a" /><stop offset="0.28" stopColor="#f6ead3" /><stop offset="0.62" stopColor="#cdb694" /><stop offset="1" stopColor="#6d5a42" /></linearGradient>
        <pattern id={`${id}-print`} width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
            {look.print === "dots" && <><circle cx="7" cy="7" r="3" fill="#ffe7b0" opacity="0.5" /><circle cx="20" cy="20" r="3" fill="#ffe7b0" opacity="0.5" /></>}
            {look.print === "stripes" && <path d="M4 0 V26 M17 0 V26" stroke="#7d5428" strokeWidth="2.5" opacity="0.35" />}
            {look.print === "stars" && <path d="M8 2 L9.6 6.4 L14 8 L9.6 9.6 L8 14 L6.4 9.6 L2 8 L6.4 6.4 Z M21 16 L22 19 L25 20 L22 21 L21 24 L20 21 L17 20 L20 19 Z" fill="#f0c04a" opacity="0.75" />}
        </pattern>
    </defs>;
}

const BODY = "M64 150 H256 V260 Q256 276 240 276 H80 Q64 276 64 260 Z";
const LOOP_LEFT = "M160 106 C142 66 86 52 78 80 C72 104 124 116 160 106 Z";
const LOOP_RIGHT = "M160 106 C178 66 234 52 242 80 C248 104 196 116 160 106 Z";

function Body({ id, look }: { id: string; look: Look }) {
    return <>
        <path d={BODY} style={{ fill: look.paper }} /><path d={BODY} fill={`url(#${id}-print)`} /><path d={BODY} fill={`url(#${id}-side)`} />
        <rect x="64" y="150" width="192" height="15" fill="#000" opacity="0.26" />
    </>;
}

function Lid({ id, look }: { id: string; look: Look }) {
    return <>
        <path d="M54 116 L76 98 H244 L266 116 Z" style={{ fill: look.paper }} /><path d="M54 116 L76 98 H244 L266 116 Z" fill="#fff" opacity="0.2" />
        <rect x="52" y="115" width="216" height="42" rx="7" style={{ fill: look.paper }} /><rect x="52" y="115" width="216" height="42" rx="7" fill={`url(#${id}-print)`} /><rect x="52" y="115" width="216" height="42" rx="7" fill={`url(#${id}-side)`} />
    </>;
}

function Silk({ id, look, d }: { id: string; look: Look; d: string }) {
    return <><path d={d} style={{ fill: look.ribbon }} /><path d={d} fill={`url(#${id}-silk)`} /></>;
}

function Loop({ look, d, fold }: { look: Look; d: string; fold: string }) {
    return <><path d={d} style={{ fill: look.ribbon }} /><path d={d} fill="#fff" opacity="0.12" /><path d={fold} fill="#000" opacity="0.26" /><path d={d} fill="none" stroke="#000" strokeWidth="1.5" opacity="0.14" /></>;
}

const FOLD_LEFT = "M152 102 C136 82 104 72 96 84 C92 96 126 106 152 102 Z";
const FOLD_RIGHT = "M168 102 C184 82 216 72 224 84 C228 96 194 106 168 102 Z";

function Tag({ label }: { label: string }) {
    return <g transform="translate(214 172) rotate(9)">
        <path d="M-6 -20 Q6 -10 14 2" stroke="#f3e4c6" strokeWidth="1.6" fill="none" opacity="0.8" />
        <path d="M0 8 Q0 0 8 0 H32 Q40 0 40 8 V44 Q40 52 32 52 H8 Q0 52 0 44 Z" fill="#fbf2df" /><circle cx="20" cy="8" r="3" fill="#8a6b43" />
        <text x="20" y="38" textAnchor="middle" fontSize="23" fontWeight="600" fill="#3b2416" style={{ fontFamily: "var(--font-display)" }}>{label}</text>
    </g>;
}

/** Verschlossen im Regal: ein Bild ohne Bewegung (davon stehen viele auf einmal da). */
export function ParcelStill({ tone, index, label, className = "" }: { tone: string; index: number; label: string; className?: string }) {
    const id = useId();
    const look = parcelLook(tone, index);
    return <svg viewBox="40 44 240 240" className={className} aria-hidden="true">
        <Defs id={id} look={look} />
        <Body id={id} look={look} /><Silk id={id} look={look} d="M146 150 H174 V276 H146 Z" />
        <Lid id={id} look={look} /><Silk id={id} look={look} d="M150 98 H170 L174 116 V157 H146 V116 Z" />
        <path d="M156 110 Q138 128 122 150 M164 110 Q184 128 198 146" fill="none" strokeWidth="12" style={{ stroke: look.ribbon }} />
        <Loop look={look} d={LOOP_LEFT} fold={FOLD_LEFT} /><Loop look={look} d={LOOP_RIGHT} fold={FOLD_RIGHT} />
        <rect x="148" y="94" width="24" height="24" rx="8" style={{ fill: look.ribbon }} /><rect x="148" y="94" width="24" height="24" rx="8" fill={`url(#${id}-silk)`} />
        <Tag label={label} />
    </svg>;
}

/**
 * Das große Päckchen auf dem Podest. pull (0 bis FULL_PULL) zieht das rechte Band heraus, die Schlaufen werden dabei kleiner;
 * drift schiebt das Bandende mit dem Finger zur Seite. open lässt Schleife und Deckel wegfliegen. unit: Pixel pro Zeichen-Einheit.
 */
export function Parcel({ tone, index, label, pull, drift, unit, open, inviting }: {
    tone: string; index: number; label: string; pull: MotionValue<number>; drift: MotionValue<number>; unit: number; open: boolean;
    /** Zeigt, wo man ziehen soll. */
    inviting: boolean;
}) {
    const reduceMotion = useReducedMotion();
    const id = useId();
    const look = parcelLook(tone, index);
    const loops = useTransform(pull, [0, FULL_PULL], [1, 0.1]);
    const x = useTransform(drift, (value) => 204 + value / unit);
    const y = useTransform(pull, (value) => 152 + value / unit);
    const tail = useTransform([x, y] as MotionValue<number>[], ([endX, endY]: number[]) => `M163 108 Q${(163 + endX) / 2 + 12} ${108 + (endY - 108) * 0.35} ${endX} ${endY}`);
    // Das linke Ende rutscht durch den Knoten, während das rechte herausgezogen wird.
    const rest = useTransform(pull, [0, FULL_PULL], ["M157 108 Q138 128 120 154", "M157 108 Q153 111 150 114"]);
    const lean = useTransform(pull, [0, FULL_PULL], [0, 3]);
    const fall = { duration: 0.7, ease: [0.5, 0, 0.9, 0.6] } as const;
    return <>
        <Sheet>
            <Defs id={id} look={look} />
            <ellipse cx="160" cy="332" rx="138" ry="14" fill="#000" opacity="0.45" />
            <path d="M36 290 V318 A124 16 0 0 0 284 318 V290 Z" fill={`url(#${id}-stone)`} /><ellipse cx="160" cy="290" rx="124" ry="16" fill="#f8efdc" /><ellipse cx="160" cy="288" rx="104" ry="11" fill="#6b5236" opacity="0.32" />
        </Sheet>
        <motion.div className="absolute inset-0" style={{ rotate: lean, transformOrigin: "50% 88%" }}>
            <Sheet>
                {open && <path d="M64 151 L78 138 H242 L256 151 Z" fill="#ffd88a" />}
                <Body id={id} look={look} />
            </Sheet>
            <motion.div className="absolute inset-0" animate={open ? { y: 120, opacity: 0 } : { y: 0, opacity: 1 }} transition={{ duration: 0.4, ease: "easeIn" }}><Sheet><Silk id={id} look={look} d="M146 150 H174 V276 H146 Z" /><Tag label={label} /></Sheet></motion.div>
            <motion.div className="absolute inset-0" style={{ transformOrigin: "84% 42%" }} animate={open ? { y: -300, x: 70, rotate: 34, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={{ duration: 0.8, ease: [0.4, 0, 0.3, 1] }}>
                <Sheet><Lid id={id} look={look} /><Silk id={id} look={look} d="M150 98 H170 L174 116 V157 H146 V116 Z" /></Sheet>
            </motion.div>
            <motion.div className="absolute inset-0" animate={open ? { y: 330, x: 40, rotate: 50, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={fall}>
                <Sheet>
                    <motion.path d={rest} fill="none" strokeWidth="12" style={{ stroke: look.ribbon }} />
                    <motion.path d={tail} fill="none" strokeWidth="13" style={{ stroke: look.ribbon }} /><motion.path d={tail} fill="none" stroke="#fff" strokeWidth="3" opacity="0.4" />
                    <motion.g style={{ scale: loops, originX: 1, originY: 0.85 }}><Loop look={look} d={LOOP_LEFT} fold={FOLD_LEFT} /></motion.g>
                    <motion.g style={{ scale: loops, originX: 0, originY: 0.85 }}><Loop look={look} d={LOOP_RIGHT} fold={FOLD_RIGHT} /></motion.g>
                    <rect x="148" y="94" width="24" height="24" rx="8" style={{ fill: look.ribbon }} /><rect x="148" y="94" width="24" height="24" rx="8" fill={`url(#${id}-silk)`} />
                    <motion.circle cx={x} cy={y} r="8" fill="#fff8e6" animate={{ opacity: inviting ? 1 : 0 }} />
                    {inviting && !reduceMotion && <motion.circle cx={x} cy={y} fill="none" stroke="#fff8e6" strokeWidth="2.5" initial={{ r: 8, opacity: 0.9 }} animate={{ r: 26, opacity: 0 }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />}
                </Sheet>
            </motion.div>
        </motion.div>
    </>;
}
