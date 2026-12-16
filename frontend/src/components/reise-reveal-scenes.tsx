"use client";

import { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { SceneKey } from "@/lib/enthuellung";

/**
 * Die Bühnenstücke der Enthüllung: Derselbe Gegenstand, vor dem man beim Laden wartet, öffnet sich am Ende. heat (0–1) ist der
 * Ladestand – mehr Dampf, mehr Glut, stärkeres Klappern. open spielt das Öffnen. Alles läuft über transform und opacity.
 */
type SceneProps = { heat: number; open: boolean; tone: string };

const METAL = [["0%", "#8d7f6c"], ["18%", "#fff9ec"], ["38%", "#c9bba3"], ["62%", "#7d705e"], ["84%", "#e9dcc4"], ["100%", "#8a7c69"]] as const;
const GOLD = [["0%", "#8a5a0c"], ["18%", "#fff6c9"], ["38%", "#f0b92e"], ["62%", "#a86c10"], ["84%", "#ffe387"], ["100%", "#9a660f"]] as const;
const out = [0.22, 1, 0.36, 1] as const;

/** Klappert oder wackelt in drei Stufen, je nach Hitze (nur der Wechsel der Stufe startet die Bewegung neu). */
function level(heat: number) { return heat > 0.75 ? 3 : heat > 0.4 ? 2 : heat > 0.08 ? 1 : 0; }

function Canvas({ children, className = "" }: { children: ReactNode; className?: string }) {
    return <svg viewBox="0 0 320 320" className={`absolute inset-0 h-full w-full overflow-visible ${className}`} aria-hidden="true">{children}</svg>;
}

function Metal({ id, gold = false }: { id: string; gold?: boolean }) {
    return <linearGradient id={id} x1="0" x2="1" y1="0" y2="0.15">{(gold ? GOLD : METAL).map(([offset, color]) => <stop key={offset} offset={offset} stopColor={color} />)}</linearGradient>;
}

/** Dampf aus weichen Lichtflecken. top und spread in Prozent der Bühne. */
function Steam({ heat, top, spread = 46, hidden }: { heat: number; top: number; spread?: number; hidden: boolean }) {
    const reduceMotion = useReducedMotion();
    if (reduceMotion) return null;
    return <motion.span aria-hidden="true" className="pointer-events-none absolute inset-x-0" style={{ top: `${top}%` }} animate={{ opacity: hidden ? 0 : 0.1 + heat * 0.9 }} transition={{ duration: 0.6 }}>
        {[0, 1, 2, 3, 4, 5].map((index) => <motion.span key={index} className="absolute block h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: `${50 - spread / 2 + (spread * ((index * 37) % 100)) / 100}%`, background: "radial-gradient(circle, rgba(255,246,230,0.42), transparent 68%)" }}
            animate={{ y: [0, -150], x: [0, index % 2 ? 16 : -16], scale: [0.4, 1.7], opacity: [0, 0.9, 0] }}
            transition={{ duration: 2.6 + (index % 3) * 0.5, repeat: Infinity, delay: index * 0.5, ease: "easeOut" }} />)}
    </motion.span>;
}

function Shadow() { return <ellipse cx="160" cy="288" rx="126" ry="13" fill="#000" opacity="0.42" />; }

function Cloche({ heat, open, gold = false }: SceneProps & { gold?: boolean }) {
    const reduceMotion = useReducedMotion();
    const shake = level(heat);
    return <>
        <Canvas>
            <defs><Metal id="cloche-metal" gold={gold} /><linearGradient id="cloche-plate" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff8ea" /><stop offset="1" stopColor="#b3a48c" /></linearGradient></defs>
            <Shadow />
            <ellipse cx="160" cy="268" rx="148" ry="17" fill="url(#cloche-plate)" />
            <ellipse cx="160" cy="264" rx="118" ry="10" fill="#5b4c3a" opacity="0.5" />
        </Canvas>
        <Steam heat={heat} top={76} spread={78} hidden={open} />
        <motion.div className="absolute inset-0" style={{ transformOrigin: "90% 82%" }}
            animate={open ? { y: -290, x: 70, rotate: 26, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={{ duration: 0.85, ease: [0.5, 0, 0.3, 1] }}>
            <motion.div key={shake} className="absolute inset-0" style={{ transformOrigin: "50% 82%" }}
                animate={reduceMotion || !shake || open ? undefined : { rotate: [0, -0.5 * shake, 0.5 * shake, 0], y: [0, -shake, 0, 0] }} transition={{ duration: 0.34, repeat: Infinity, repeatDelay: 1.5 - shake * 0.4 }}>
                <Canvas>
                    <path d="M42 262 C42 168 92 112 160 112 C228 112 278 168 278 262 Z" fill="url(#cloche-metal)" />
                    <path d="M42 262 C42 168 92 112 160 112 C228 112 278 168 278 262 Z" fill="url(#cloche-shade)" />
                    <defs><linearGradient id="cloche-shade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.35" /><stop offset="0.45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#2a1c0d" stopOpacity="0.5" /></linearGradient></defs>
                    <path d="M70 236 C73 182 98 146 132 131" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" opacity="0.65" />
                    <rect x="34" y="256" width="252" height="11" rx="5.5" fill="url(#cloche-metal)" />
                    <rect x="152" y="94" width="16" height="20" rx="4" fill="#8b7c67" />
                    <circle cx="160" cy="84" r="16" fill="url(#cloche-metal)" /><circle cx="155" cy="78" r="5" fill="#fff" opacity="0.8" />
                </Canvas>
            </motion.div>
        </motion.div>
    </>;
}

function Oven({ heat, open, tone }: SceneProps) {
    const reduceMotion = useReducedMotion();
    const body = `color-mix(in oklab, ${tone} 62%, #2b1c12)`;
    return <>
        <Canvas>
            <defs>
                <radialGradient id="oven-glow" cx="0.5" cy="0.95" r="0.9"><stop offset="0" stopColor="#ffd27a" /><stop offset="0.4" stopColor="#f27a21" /><stop offset="1" stopColor="#6b1d08" /></radialGradient>
                <linearGradient id="oven-enamel" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.28" /><stop offset="0.3" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.35" /></linearGradient>
                <Metal id="oven-metal" />
            </defs>
            <Shadow />
            <rect x="60" y="272" width="22" height="16" rx="4" fill="#1d130c" /><rect x="238" y="272" width="22" height="16" rx="4" fill="#1d130c" />
            <rect x="34" y="36" width="252" height="240" rx="26" style={{ fill: body }} /><rect x="34" y="36" width="252" height="240" rx="26" fill="url(#oven-enamel)" />
            {[78, 112, 208, 242].map((x, index) => <g key={x}><circle cx={x} cy="66" r="11" fill="url(#oven-metal)" />
                <motion.rect x={x - 1.5} y="56" width="3" height="10" rx="1.5" fill="#2b1c12" style={{ originX: 0.5, originY: 1 }} animate={{ rotate: index < 2 ? heat * 220 : 30 }} /></g>)}
            <rect x="136" y="55" width="48" height="22" rx="6" fill="#170e08" />
            <text x="160" y="71" textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffb74a" style={{ fontVariantNumeric: "tabular-nums" }}>{Math.round(heat * 200)}°</text>
            <rect x="54" y="94" width="212" height="164" rx="16" fill="#1a0d06" />
            <motion.rect x="54" y="94" width="212" height="164" rx="16" fill="url(#oven-glow)" animate={{ opacity: open ? 1 : 0.15 + heat * 0.75 }} transition={{ duration: 0.5 }} />
            <motion.g animate={{ opacity: open ? 0 : 1 }}>
                <path d="M66 222 H254 M66 230 H254" stroke="#2a1409" strokeWidth="3" />
                {/* Der Teig geht auf */}
                <motion.g style={{ originX: 0.5, originY: 1 }} animate={{ scaleY: 0.45 + heat * 0.65, scaleX: 0.9 + heat * 0.1 }} transition={{ duration: 0.8 }}>
                    <path d="M98 214 C94 176 124 160 160 160 C196 160 226 176 222 214 Z" fill="#c97b33" /><path d="M112 194 C120 174 142 168 162 168" fill="none" stroke="#f4c37c" strokeWidth="6" strokeLinecap="round" opacity="0.8" />
                </motion.g>
                <rect x="88" y="211" width="144" height="11" rx="5" fill="#3b2416" />
            </motion.g>
        </Canvas>
        {/* Die Klappe fällt nach vorn auf */}
        <motion.div className="absolute inset-0" style={{ transformOrigin: "50% 80.6%", transformPerspective: 900 }}
            animate={open ? { rotateX: -104, opacity: [1, 1, 0.85] } : { rotateX: 0, opacity: 1 }} transition={{ duration: 0.9, ease: [0.6, 0, 0.3, 1] }}>
            <Canvas>
                <path fillRule="evenodd" d="M68 90 H252 A16 16 0 0 1 268 106 V246 A16 16 0 0 1 252 262 H68 A16 16 0 0 1 52 246 V106 A16 16 0 0 1 68 90 Z M84 128 A10 10 0 0 0 74 138 V232 A10 10 0 0 0 84 242 H236 A10 10 0 0 0 246 232 V138 A10 10 0 0 0 236 128 Z" style={{ fill: body }} />
                <path fillRule="evenodd" d="M68 90 H252 A16 16 0 0 1 268 106 V246 A16 16 0 0 1 252 262 H68 A16 16 0 0 1 52 246 V106 A16 16 0 0 1 68 90 Z M84 128 A10 10 0 0 0 74 138 V232 A10 10 0 0 0 84 242 H236 A10 10 0 0 0 246 232 V138 A10 10 0 0 0 236 128 Z" fill="url(#oven-enamel)" />
                <path d="M90 236 L150 134 H172 L112 236 Z" fill="#fff" opacity="0.09" /><path d="M124 236 L184 134 H192 L132 236 Z" fill="#fff" opacity="0.07" />
                <rect x="82" y="102" width="156" height="11" rx="5.5" fill="url(#oven-metal)" />
            </Canvas>
        </motion.div>
        {!reduceMotion && <motion.span aria-hidden="true" className="pointer-events-none absolute top-[40%] left-1/2 h-72 w-72 -translate-x-1/2 rounded-full" style={{ background: "radial-gradient(circle, rgba(255,150,50,0.4), transparent 66%)" }}
            animate={{ opacity: open ? 1 : heat * 0.6, scale: [1, 1.07, 1] }} transition={{ opacity: { duration: 0.5 }, scale: { duration: 1.8, repeat: Infinity } }} />}
    </>;
}

const FLAME = "M0 0 C-19 -13 -20 -35 -8 -52 C-7 -40 -2 -37 1 -42 C6 -54 2 -68 -3 -78 C16 -66 27 -38 21 -18 C19 -8 10 -1 0 0 Z";

function Flames({ heat, y, count = 7, wide = 150, size = 1 }: { heat: number; y: number; count?: number; wide?: number; size?: number }) {
    const reduceMotion = useReducedMotion();
    return <motion.g style={{ originX: 0.5, originY: 1 }} animate={{ scaleY: 0.35 + heat * 0.85, opacity: 0.35 + heat * 0.65 }} transition={{ duration: 0.6 }}>
        {Array.from({ length: count }, (_, index) => {
            const x = 160 - wide / 2 + (index / (count - 1)) * wide;
            const scale = size * (0.7 + ((index * 5) % 4) / 8);
            return <g key={index} transform={`translate(${x} ${y}) scale(${scale})`}>
                {[["#e2490f", 1], ["#ff8a1f", 0.74], ["#ffd86b", 0.42]].map(([color, part], layer) => <motion.path key={layer} d={FLAME} fill={color as string} style={{ originX: 0.5, originY: 1 }}
                    initial={{ scale: part as number }} animate={reduceMotion ? undefined : { scaleY: [part as number, (part as number) * 1.22, (part as number) * 0.86, part as number], skewX: [0, 5, -5, 0] }}
                    transition={{ duration: 0.55 + ((index + layer) % 3) * 0.14, repeat: Infinity, ease: "easeInOut" }} />)}
            </g>;
        })}
    </motion.g>;
}

const BITS = [["#5f9a3a", 96], ["#e8772e", 122], ["#f3e3bd", 147], ["#c8322b", 172], ["#79ac45", 197], ["#d9a860", 222]] as const;

function Wok({ heat, open }: SceneProps) {
    const reduceMotion = useReducedMotion();
    return <>
        <Canvas>
            <defs><linearGradient id="wok-iron" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#6a5d53" /><stop offset="0.35" stopColor="#2f2722" /><stop offset="1" stopColor="#0f0b09" /></linearGradient><linearGradient id="wok-wood" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c98a4c" /><stop offset="1" stopColor="#6f4119" /></linearGradient></defs>
            <Shadow />
            <Flames heat={heat} y={286} />
        </Canvas>
        <motion.div className="absolute inset-0" style={{ transformOrigin: "85% 55%" }}
            animate={open ? { y: [0, 14, -46, 60], rotate: [0, 4, -20, 0], opacity: [1, 1, 1, 0] } : { y: 0, rotate: 0, opacity: 1 }} transition={{ duration: open ? 0.95 : 0.3, ease: "easeInOut" }}>
            <motion.div className="absolute inset-0" style={{ transformOrigin: "85% 55%" }} animate={reduceMotion || open ? undefined : { rotate: [0, -3.5, 1, 0], x: [0, 5, -3, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut", repeatDelay: 0.35 }}>
                <Canvas>
                    <path d="M274 158 L338 128 Q348 124 350 132 Q351 139 342 143 L280 174 Z" fill="url(#wok-wood)" />
                    <ellipse cx="160" cy="164" rx="124" ry="20" fill="#0c0907" />
                    {BITS.map(([color, x], index) => <motion.rect key={x} x={x} y={150 + (index % 2) * 5} width={index % 2 ? 20 : 15} height="10" rx="4" fill={color} style={{ originX: 0.5, originY: 0.5 }}
                        animate={reduceMotion ? undefined : { y: [0, -(44 + (index * 17) % 46), 0], rotate: [0, index % 2 ? 190 : -170] }} transition={{ duration: 0.72, repeat: Infinity, repeatDelay: 0.53, delay: 0.1 + index * 0.035, ease: "easeOut" }} />)}
                    <path d="M36 164 C40 168 90 184 160 184 C230 184 280 168 284 164 C276 226 226 262 160 262 C94 262 44 226 36 164 Z" fill="url(#wok-iron)" />
                    <path d="M54 190 C64 220 92 240 124 247" fill="none" stroke="#b7a592" strokeWidth="6" strokeLinecap="round" opacity="0.4" />
                    <path d="M36 164 C60 180 110 184 160 184 C210 184 260 180 284 164" fill="none" stroke="#8d7d6e" strokeWidth="3" />
                </Canvas>
            </motion.div>
        </motion.div>
        <Steam heat={heat * 0.7} top={46} hidden={open} />
    </>;
}

function Pot({ heat, open, tone }: SceneProps) {
    const reduceMotion = useReducedMotion();
    const shake = level(heat);
    const body = `color-mix(in oklab, ${tone} 78%, #3a1a10)`;
    return <>
        <Canvas>
            <defs><linearGradient id="pot-enamel" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#000" stopOpacity="0.35" /><stop offset="0.2" stopColor="#fff" stopOpacity="0.38" /><stop offset="0.42" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.5" /></linearGradient><Metal id="pot-metal" /></defs>
            <Shadow />
            <path d="M52 186 H30 Q18 186 18 198 Q18 212 32 212 H56 M268 186 H290 Q302 186 302 198 Q302 212 288 212 H264" fill="none" strokeWidth="11" strokeLinecap="round" style={{ stroke: body }} />
            <ellipse cx="160" cy="164" rx="116" ry="13" fill="#2a0f06" />
            <motion.ellipse cx="160" cy="165" rx="106" ry="9" fill="#f0a13a" animate={{ opacity: open ? 1 : heat * 0.6 }} />
        </Canvas>
        <Steam heat={heat} top={48} spread={76} hidden={open} />
        <motion.div className="absolute inset-0" animate={open ? { y: -300, x: -40, rotate: -38, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={{ duration: 0.75, ease: [0.3, 0, 0.5, 1] }}>
            <motion.div key={shake} className="absolute inset-0" style={{ transformOrigin: "50% 50%" }}
                animate={reduceMotion || !shake || open ? undefined : { rotate: [0, -0.8 * shake, 0.7 * shake, -0.4 * shake, 0], y: [0, -1.6 * shake, 0, -shake, 0] }} transition={{ duration: 0.42, repeat: Infinity, repeatDelay: 0.75 - shake * 0.22 }}>
                <Canvas>
                    <path d="M42 164 C52 126 104 110 160 110 C216 110 268 126 278 164 Z" style={{ fill: body }} /><path d="M42 164 C52 126 104 110 160 110 C216 110 268 126 278 164 Z" fill="url(#pot-enamel)" />
                    <rect x="36" y="158" width="248" height="11" rx="5.5" fill="url(#pot-metal)" />
                    <rect x="152" y="96" width="16" height="16" rx="3" fill="#6f6252" /><rect x="136" y="82" width="48" height="17" rx="8.5" fill="url(#pot-metal)" />
                </Canvas>
            </motion.div>
        </motion.div>
        <Canvas>
            <path d="M46 168 H274 V238 Q274 280 232 280 H88 Q46 280 46 238 Z" style={{ fill: body }} /><path d="M46 168 H274 V238 Q274 280 232 280 H88 Q46 280 46 238 Z" fill="url(#pot-enamel)" />
            <path d="M46 186 H274" stroke="#000" strokeWidth="2" opacity="0.2" />
        </Canvas>
    </>;
}

function Shaker({ heat, open }: SceneProps) {
    const reduceMotion = useReducedMotion();
    const wild = 6 + level(heat) * 4;
    const pop = { duration: 0.7, ease: [0.2, 0.6, 0.4, 1] } as const;
    return <>
        <Canvas><Shadow /></Canvas>
        <motion.div key={wild} className="absolute inset-0" style={{ transformOrigin: "50% 60%" }}
            animate={reduceMotion || open ? { rotate: 0, y: 0 } : { rotate: [-wild, wild, -wild], y: [0, -wild * 1.6, 0] }} transition={open ? { duration: 0.15 } : { duration: 0.46, repeat: Infinity, ease: "easeInOut" }}>
            <motion.div className="absolute inset-0" animate={open ? { opacity: [1, 1, 0], y: [0, 10, 40] } : { opacity: 1, y: 0 }} transition={{ duration: 0.9 }}>
                <Canvas>
                    <defs><Metal id="shaker-metal" /></defs>
                    <path d="M98 142 H222 L206 272 Q204 284 190 284 H130 Q116 284 114 272 Z" fill="url(#shaker-metal)" />
                    <path d="M120 162 L131 264" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.6" />
                    {[[146, 188], [184, 206], [158, 238], [190, 250], [142, 224], [174, 170], [196, 182]].map(([x, y], index) => <motion.ellipse key={index} cx={x} cy={y} rx="3" ry="4" fill="#fff" animate={{ opacity: Math.max(0, heat * 1.4 - index * 0.12) * 0.75 }} />)}
                </Canvas>
            </motion.div>
            <motion.div className="absolute inset-0" animate={open ? { y: -270, x: 60, rotate: 60, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={pop}>
                <Canvas><path d="M94 146 C96 108 116 92 136 88 H184 C204 92 224 108 226 146 Z" fill="url(#shaker-metal)" /><rect x="92" y="138" width="136" height="10" rx="5" fill="#857763" /></Canvas>
            </motion.div>
            <motion.div className="absolute inset-0" animate={open ? { y: -320, x: -70, rotate: -120, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={pop}>
                <Canvas><path d="M134 90 V66 Q134 50 150 50 H170 Q186 50 186 66 V90 Z" fill="url(#shaker-metal)" /></Canvas>
            </motion.div>
        </motion.div>
        {open && !reduceMotion && Array.from({ length: 22 }, (_, index) => {
            const angle = -Math.PI / 2 + ((index / 21) - 0.5) * 2.6;
            const reach = 130 + (index * 43) % 110;
            return <motion.span key={index} aria-hidden="true" className="absolute top-[40%] left-1/2 block rounded-full bg-[#fff3cf]" style={{ width: 6 + (index % 4) * 3, height: 6 + (index % 4) * 3 }}
                initial={{ x: 0, y: 0, opacity: 1 }} animate={{ x: Math.cos(angle) * reach, y: [0, Math.sin(angle) * reach, Math.sin(angle) * reach + 190], opacity: [1, 1, 0] }} transition={{ duration: 1.1, ease: "easeOut" }} />;
        })}
    </>;
}

/** Goldene Glocke: dieselbe wie sonst, nur aus Gold und mit Funkeln. */
function Golden(props: SceneProps) {
    const reduceMotion = useReducedMotion();
    return <>
        <Cloche {...props} gold />
        {!reduceMotion && !props.open && [[22, 40], [78, 48], [38, 26], [64, 30], [86, 72], [12, 66]].map(([left, top], index) => <motion.svg key={index} viewBox="-10 -10 20 20" aria-hidden="true" className="absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${left}%`, top: `${top}%` }} animate={{ scale: [0, 1, 0], rotate: [0, 60] }} transition={{ duration: 1.5, repeat: Infinity, delay: index * 0.37, repeatDelay: 0.7 }}>
            <path d="M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10 Z" fill="#fff3b8" />
        </motion.svg>)}
    </>;
}

function Sparks({ count, spread, rise, loop }: { count: number; spread: number; rise: number; loop: boolean }) {
    return <>{Array.from({ length: count }, (_, index) => {
        const x = (((index * 47) % 100) / 100 - 0.5) * spread;
        return <motion.span key={index} aria-hidden="true" className="absolute top-1/2 left-1/2 block h-1.5 w-1.5 rounded-full" style={{ background: index % 3 ? "#ffb13b" : "#ffe9a3", boxShadow: "0 0 8px #ff7a18" }}
            initial={{ x: x * 0.4, y: 0, opacity: 0 }} animate={{ x: [x * 0.4, x, x * 1.25], y: -rise * (0.5 + ((index * 31) % 50) / 100), opacity: [0, 1, 0] }}
            transition={{ duration: 1.1 + (index % 4) * 0.25, delay: (index % 9) * (loop ? 0.3 : 0.03), repeat: loop ? Infinity : 0, ease: "easeOut" }} />;
    })}</>;
}

function Grill({ heat, open, tone }: SceneProps) {
    const reduceMotion = useReducedMotion();
    const enamel = `color-mix(in oklab, ${tone} 40%, #191311)`;
    return <>
        <Canvas>
            <defs><radialGradient id="grill-coal" cx="0.5" cy="1" r="0.8"><stop offset="0" stopColor="#ffd98a" /><stop offset="0.5" stopColor="#ff7a1c" /><stop offset="1" stopColor="#7a1c05" /></radialGradient>
                <linearGradient id="grill-shade" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.4" /><stop offset="0.3" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.55" /></linearGradient><Metal id="grill-metal" /></defs>
            <Shadow />
            <path d="M104 236 L80 288 M216 236 L240 288 M160 244 V286" stroke="#8d7f6c" strokeWidth="7" strokeLinecap="round" />
            <path d="M48 180 H272 C268 228 222 256 160 256 C98 256 52 228 48 180 Z" style={{ fill: enamel }} /><path d="M48 180 H272 C268 228 222 256 160 256 C98 256 52 228 48 180 Z" fill="url(#grill-shade)" />
            <motion.ellipse cx="160" cy="180" rx="106" ry="13" fill="url(#grill-coal)" animate={{ opacity: open ? 1 : 0.35 + heat * 0.65 }} />
            {[-80, -54, -27, 0, 27, 54, 80].map((x) => <path key={x} d={`M${160 + x} ${168 + Math.abs(x) / 16} V${192 - Math.abs(x) / 16}`} stroke="#2b211a" strokeWidth="4" />)}
            <ellipse cx="160" cy="180" rx="112" ry="14" fill="none" stroke="url(#grill-metal)" strokeWidth="6" />
            {/* Glut in den Lüftungsschlitzen */}
            {[136, 160, 184].map((x) => <motion.rect key={x} x={x - 7} y="222" width="14" height="5" rx="2.5" fill="#ff8a24" animate={{ opacity: 0.25 + heat * 0.75 }} />)}
        </Canvas>
        {!reduceMotion && <motion.span aria-hidden="true" className="absolute inset-x-0 top-[6%] h-full" animate={{ opacity: open ? 0 : Math.max(0, heat * 1.3 - 0.3) }}><Sparks count={9} spread={250} rise={190} loop /></motion.span>}
        <Steam heat={heat * 0.8} top={46} spread={74} hidden={open} />
        {/* Der Deckel klappt nach hinten auf */}
        <motion.div className="absolute inset-0" style={{ transformOrigin: "86% 56%" }} animate={open ? { rotate: 112, opacity: [1, 1, 0] } : { rotate: 0, opacity: 1 }} transition={{ duration: 0.85, ease: [0.5, 0, 0.3, 1] }}>
            <motion.div className="absolute inset-0" style={{ transformOrigin: "86% 56%" }} animate={reduceMotion || open ? undefined : { rotate: [0, 1.6, 0] }} transition={{ duration: 0.5, repeat: Infinity, repeatDelay: 1.3 }}>
                <Canvas>
                    <path d="M48 178 C50 112 98 78 160 78 C222 78 270 112 272 178 Z" style={{ fill: enamel }} /><path d="M48 178 C50 112 98 78 160 78 C222 78 270 112 272 178 Z" fill="url(#grill-shade)" />
                    <path d="M76 150 C82 118 106 100 132 94" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.4" />
                    <path d="M134 80 V66 H186 V80" fill="none" stroke="url(#grill-metal)" strokeWidth="6" /><rect x="128" y="56" width="64" height="13" rx="6.5" fill="#b27a42" />
                    <circle cx="222" cy="116" r="11" fill="url(#grill-metal)" /><path d="M222 116 L227 109" stroke="#b3261e" strokeWidth="2.5" strokeLinecap="round" />
                </Canvas>
            </motion.div>
        </motion.div>
        {open && !reduceMotion && <span aria-hidden="true" className="absolute inset-0"><Sparks count={46} spread={420} rise={460} loop={false} /></span>}
    </>;
}

function Steamer({ heat, open }: SceneProps) {
    const reduceMotion = useReducedMotion();
    const wobble = level(heat);
    const basket = (y: number, index: number) => <g key={y}>
        <rect x="62" y={y} width="196" height="52" rx="9" fill="url(#bamboo)" />
        {Array.from({ length: 13 }, (_, slat) => <path key={slat} d={`M${76 + slat * 14} ${y + 9} V${y + 43}`} stroke="#7a4f21" strokeWidth="1.6" opacity="0.4" />)}
        <rect x="58" y={y} width="204" height="10" rx="5" fill="#b98244" /><rect x="58" y={y + 43} width="204" height="10" rx="5" fill="#9c6931" />
        <rect x={index % 2 ? 98 : 196} y={y} width="13" height="53" rx="3" fill="#8a5926" opacity="0.8" />
    </g>;
    return <>
        <Canvas>
            <defs><linearGradient id="bamboo" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#a6702f" /><stop offset="0.25" stopColor="#f0cd8e" /><stop offset="0.6" stopColor="#d3a05a" /><stop offset="1" stopColor="#80521f" /></linearGradient></defs>
            <Shadow />
        </Canvas>
        <Steam heat={heat} top={34} spread={72} hidden={open} />
        {/* Deckel und Körbe heben nacheinander ab */}
        {[{ y: 226, part: 2 }, { y: 172, part: 1 }, { y: 118, part: 0 }, { y: 0, part: -1 }].map(({ y, part }) => {
            const top = part === -1;
            return <motion.div key={part} className="absolute inset-0" animate={open ? { y: -330, x: part % 2 ? 50 : -50, rotate: part % 2 ? 16 : -16, opacity: [1, 1, 0] } : { y: 0, x: 0, rotate: 0, opacity: 1 }} transition={{ duration: 0.62, delay: open ? (part + 1) * 0.11 : 0, ease: [0.4, 0, 0.5, 1] }}>
                <motion.div key={wobble} className="absolute inset-0" animate={reduceMotion || !wobble || open ? undefined : { x: [0, (3 - part) * wobble * 0.45, -(3 - part) * wobble * 0.45, 0], y: top ? [0, -2 * wobble, 0, -wobble, 0] : 0 }} transition={{ duration: top ? 0.4 : 1.1, repeat: Infinity, repeatDelay: top ? 0.4 : 0.1, ease: "easeInOut" }}>
                    <Canvas>{top
                        ? <><path d="M66 118 C82 88 118 78 160 78 C202 78 238 88 254 118 Z" fill="url(#bamboo)" />{[90, 112, 136, 160, 184, 208, 230].map((x) => <path key={x} d={`M${x} 117 Q${160 + (x - 160) * 0.55} 92 ${160 + (x - 160) * 0.2} 80`} fill="none" stroke="#7a4f21" strokeWidth="1.6" opacity="0.45" />)}
                            <rect x="58" y="112" width="204" height="10" rx="5" fill="#b98244" /><path d="M146 79 C146 62 174 62 174 79" fill="none" stroke="#8a5926" strokeWidth="6" strokeLinecap="round" /></>
                        : basket(y, part)}</Canvas>
                </motion.div>
            </motion.div>;
        })}
    </>;
}

function Fridge({ heat, open, tone }: SceneProps) {
    const reduceMotion = useReducedMotion();
    const body = `color-mix(in oklab, ${tone} 45%, #e9f1ee)`;
    return <>
        <Canvas>
            <defs>
                <linearGradient id="fridge-light" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#bfe3f2" /></linearGradient>
                <linearGradient id="fridge-shade" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0.55" /><stop offset="0.25" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#0c2a35" stopOpacity="0.42" /></linearGradient><Metal id="fridge-metal" />
            </defs>
            <Shadow />
            <rect x="88" y="276" width="20" height="12" rx="4" fill="#2a2420" /><rect x="212" y="276" width="20" height="12" rx="4" fill="#2a2420" />
            <rect x="66" y="22" width="188" height="258" rx="30" style={{ fill: body }} /><rect x="66" y="22" width="188" height="258" rx="30" fill="url(#fridge-shade)" />
            <rect x="80" y="36" width="160" height="230" rx="20" fill="url(#fridge-light)" />
            <path d="M80 104 H240 M80 166 H240 M80 222 H240" stroke="#8fb9c9" strokeWidth="4" />
            <rect x="96" y="70" width="16" height="32" rx="4" fill="#7fae57" /><rect x="118" y="62" width="18" height="40" rx="5" fill="#f4f1e6" /><circle cx="206" cy="92" r="11" fill="#e0543f" /><circle cx="184" cy="93" r="10" fill="#f0a63a" />
            <rect x="98" y="138" width="52" height="26" rx="6" fill="#fff" opacity="0.95" /><path d="M170 164 q14 -30 46 0 Z" fill="#8fbf5f" />
        </Canvas>
        {/* Kalter Schein am Türspalt, wird mit der Zeit stärker */}
        <motion.span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 h-[120%] w-[120%] -translate-x-1/2 -translate-y-1/2" style={{ background: "radial-gradient(circle, rgba(190,232,250,0.5), transparent 62%)" }} animate={{ opacity: open ? 1 : heat * 0.6 }} transition={{ duration: 0.5 }} />
        <motion.div className="absolute inset-0" style={{ transformOrigin: "20.6% 50%", transformPerspective: 900 }} animate={open ? { rotateY: -112, opacity: [1, 1, 0.7] } : { rotateY: 0, opacity: 1 }} transition={{ duration: 0.85, ease: [0.5, 0, 0.3, 1] }}>
            <motion.div className="absolute inset-0" animate={reduceMotion || open ? undefined : { x: [0, -1, 1, 0] }} transition={{ duration: 0.14, repeat: Infinity }}>
                <Canvas>
                    <rect x="66" y="22" width="188" height="258" rx="30" style={{ fill: body }} /><rect x="66" y="22" width="188" height="258" rx="30" fill="url(#fridge-shade)" />
                    <path d="M66 104 H254" stroke="#0c2a35" strokeWidth="2.5" opacity="0.25" />
                    <rect x="222" y="56" width="10" height="34" rx="5" fill="url(#fridge-metal)" /><rect x="222" y="122" width="10" height="64" rx="5" fill="url(#fridge-metal)" />
                    <rect x="88" y="52" width="50" height="13" rx="6.5" fill="url(#fridge-metal)" />
                    {/* Eisblumen wachsen aus den Ecken */}
                    {[[80, 268, 0], [240, 268, -90], [240, 34, 180]].map(([x, y, turn], index) => <g key={index} transform={`translate(${x} ${y}) rotate(${turn})`}><motion.g stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" style={{ originX: 0, originY: 1 }} animate={{ scale: 0.25 + heat * 0.9, opacity: heat }}>
                        <path d="M0 0 L58 -58 M18 -18 L18 -44 M18 -18 L44 -18 M34 -34 L34 -58 M34 -34 L58 -34 M0 0 L10 -70 M5 -35 L-4 -50 M5 -35 L16 -50 M0 0 L70 -10 M35 -5 L50 4 M35 -5 L50 -16" />
                    </motion.g></g>)}
                </Canvas>
            </motion.div>
        </motion.div>
    </>;
}

const SCENES: Record<SceneKey, (props: SceneProps) => ReactNode> = { cloche: Cloche, oven: Oven, wok: Wok, pot: Pot, shaker: Shaker, grill: Grill, steamer: Steamer, fridge: Fridge, golden: Golden };

export function RevealObject({ scene, ...props }: SceneProps & { scene: SceneKey }) {
    const Scene = SCENES[scene];
    return <div className="relative h-full w-full"><Scene {...props} /></div>;
}

const CLOUD = {
    pot: "radial-gradient(circle, rgba(255,250,240,0.95), rgba(255,246,230,0.5) 42%, transparent 70%)",
    steamer: "radial-gradient(circle, rgba(255,252,244,0.95), rgba(250,240,220,0.5) 42%, transparent 70%)",
    fridge: "radial-gradient(circle, rgba(240,251,255,0.95), rgba(180,224,244,0.5) 42%, transparent 70%)",
    grill: "radial-gradient(circle, rgba(150,138,128,0.75), rgba(90,80,74,0.45) 42%, transparent 70%)",
} as const;

/** Was beim Öffnen über den ganzen Bildschirm geht: Stichflamme, Dampf, Kälte, Rauch, Goldregen oder Lichtblitz. */
export function RevealWave({ scene }: { scene: SceneKey }) {
    const reduceMotion = useReducedMotion();
    if (reduceMotion) return null;
    if (scene === "wok") return <motion.div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[150%]" initial={{ y: "100%" }} animate={{ y: "-110%" }} transition={{ duration: 1.35, ease: [0.45, 0, 0.5, 1] }}>
        {[["#b92c05", 0, 1], ["#f0641a", 8, -1], ["#ffab38", 17, 1], ["#ffe9a3", 29, -1]].map(([color, top, side], index) => <svg key={index} viewBox="0 0 400 800" preserveAspectRatio="none" className="absolute -left-[15%] h-full w-[130%]"
            style={{ top: `${top}%`, transform: `scaleX(${side})`, maskImage: "linear-gradient(to bottom, black 42%, transparent 74%)", WebkitMaskImage: "linear-gradient(to bottom, black 42%, transparent 74%)" }}>
            <path fill={color as string} d="M0 800 V250 C18 190 40 210 46 130 C74 180 80 230 112 170 C126 120 112 70 138 10 C176 80 168 150 196 190 C222 160 214 100 246 54 C268 120 262 170 292 200 C316 170 312 130 340 100 C350 170 380 190 400 260 V800 Z" />
        </svg>)}
    </motion.div>;
    if (scene === "golden") return <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        <motion.span className="absolute inset-0" style={{ background: "radial-gradient(circle at 50% 42%, #fffbe2, #ffd458 45%, rgba(214,140,16,0.75))" }} initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }} transition={{ duration: 1.2, delay: 0.3, times: [0, 0.22, 1] }} />
        {Array.from({ length: 54 }, (_, index) => <motion.span key={index} className={`absolute -top-6 block ${index % 3 ? "h-3 w-2 rounded-[2px]" : "h-2.5 w-2.5 rounded-full"}`} style={{ left: `${(index * 37) % 100}%`, background: ["#ffd458", "#fff3b8", "#d9960f"][index % 3] }}
            initial={{ y: 0, rotate: 0 }} animate={{ y: "112vh", x: index % 2 ? 34 : -34, rotate: 420, rotateY: 540 }} transition={{ duration: 1.6 + (index % 6) * 0.18, delay: 0.3 + (index % 11) * 0.06, ease: "easeIn" }} />)}
    </span>;
    if (scene === "pot" || scene === "steamer" || scene === "fridge" || scene === "grill") return <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {Array.from({ length: 11 }, (_, index) => <motion.span key={index} className="absolute top-[38%] left-1/2 block h-[85vmin] w-[85vmin] rounded-full" style={{ background: CLOUD[scene] }}
            initial={{ x: "-50%", y: "-50%", scale: 0.1, opacity: 0 }} animate={{ x: `${-50 + (((index * 47) % 100) - 50) * 1.3}%`, y: `${-60 + (((index * 31) % 100) - 60) * 1.2}%`, scale: 1.7, opacity: [0, 0.95, 0] }}
            transition={{ duration: 1.9, delay: (index % 4) * 0.06, times: [0, 0.32, 1], ease: "easeOut" }} />)}
    </span>;
    return <motion.span aria-hidden="true" className="pointer-events-none absolute inset-0 z-20" style={{ background: scene === "oven" ? "radial-gradient(circle at 50% 42%, #fff0c9, #ff9a3c 45%, rgba(190,60,10,0.6))" : "radial-gradient(circle at 50% 42%, #fff, #ffedc2 60%, rgba(255,220,150,0.7))" }}
        initial={{ opacity: 0 }} animate={{ opacity: [0, 0.95, 0] }} transition={{ duration: 1.1, delay: scene === "shaker" ? 0.1 : 0.35, times: [0, 0.22, 1] }} />;
}

/** Ruhig drehender Strahlenkranz hinter dem enthüllten Gericht. */
export function Rays({ tone }: { tone: string }) {
    const reduceMotion = useReducedMotion();
    return <motion.span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 block h-[190vmax] w-[190vmax]" style={{
        x: "-50%", y: "-50%", background: `repeating-conic-gradient(from 0deg, color-mix(in oklab, ${tone} 55%, transparent) 0deg 7deg, transparent 7deg 20deg)`,
        maskImage: "radial-gradient(circle, black 8%, transparent 46%)", WebkitMaskImage: "radial-gradient(circle, black 8%, transparent 46%)",
    }} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 0.55, scale: 1, rotate: reduceMotion ? 0 : 360 }} exit={{ opacity: 0 }}
        transition={{ opacity: { duration: 0.6 }, scale: { duration: 0.8, ease: out }, rotate: { duration: 70, repeat: Infinity, ease: "linear" } }} />;
}
