"use client";
/* eslint-disable @next/next/no-img-element -- der gemalte Gegenstand ist eine Data-URL */

import { CSSProperties, PointerEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionValue, animate, motion, useAnimationFrame, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "framer-motion";

import { Opener } from "@/lib/events";
import { pop, thud, tick } from "@/lib/haptics";

/**
 * Der Gegenstand eines Events: Die KI denkt ihn sich aus und malt ihn geschlossen, hier geht er auf. Fünf Bewegungen, die mit
 * jedem Bild funktionieren, weil sie nur Ausschnitte desselben Bildes bewegen: zerbrechen, Deckel ab, abheben, aufreißen, platzen.
 */

/** Drei Farbstiche im Wechsel, damit im Regal nicht achtmal dasselbe steht. */
const hue = (index: number): CSSProperties => ({ filter: `hue-rotate(${[0, 26, -26][index % 3]}deg)` });
const percent = (points: number[][]) => `polygon(${points.map(([x, y]) => `${x}% ${y}%`).join(", ")})`;

/** Der Riss: von oben nach unten im Zickzack. */
const CRACK = [[49, -2], [55, 9], [45, 20], [56, 31], [46, 43], [57, 54], [45, 66], [55, 78], [47, 89], [52, 102]];
const LEFT_HALF = percent([[-20, -20], [49, -20], ...CRACK, [52, 120], [-20, 120]]);
const RIGHT_HALF = percent([[120, -20], [49, -20], ...CRACK, [52, 120], [120, 120]]);
const crackLine = `M${CRACK.map(([x, y]) => `${x} ${y}`).join(" L")}`;
const CRACK_TWIGS = ["M55 9 L66 14 L70 22", "M45 20 L33 25 L29 34", "M56 31 L69 35 L74 45", "M46 43 L35 49 L25 49", "M57 54 L68 61 L70 71", "M45 66 L34 73"];

/** Die Fuge des Deckels liegt laut Malauftrag bei einem Drittel; leicht gewölbt wie bei einem runden Gegenstand. */
const SEAM = Array.from({ length: 13 }, (_, index) => { const x = index * (100 / 12); return [x, 34 + Math.sin((x / 100) * Math.PI) * 3]; });
const LID = percent([[-20, -20], [120, -20], [120, 34], ...[...SEAM].reverse(), [-20, 34]]);
const BELOW_LID = percent([[-20, 34], ...SEAM, [120, 34], [120, 120], [-20, 120]]);

const JAGS = Array.from({ length: 21 }, (_, index) => [index * 5, 22 + (index % 2 ? 2.2 : -1.2) + ((index * 7) % 5) * 0.35]);
const STRIP = percent([[-20, -20], [120, -20], [120, 22], ...[...JAGS].reverse(), [-20, 22]]);
const BELOW_STRIP = percent([[-20, 22], ...JAGS, [120, 22], [120, 120], [-20, 120]]);

/** Neun Splitter rund um die Mitte. */
const SHARDS = Array.from({ length: 9 }, (_, index) => {
    const from = (index / 9) * Math.PI * 2;
    const to = ((index + 1) / 9) * Math.PI * 2;
    const middle = (from + to) / 2;
    const at = (angle: number, reach: number) => [50 + Math.cos(angle) * reach, 54 + Math.sin(angle) * reach];
    return { clip: percent([[50, 54], at(from, 90), at(middle, 100), at(to, 90)]), x: Math.cos(middle), y: Math.sin(middle), turn: (index % 2 ? 1 : -1) * (70 + index * 14) };
});

/* ---------------------------------------------------------------- Was herausfliegt */

type Flight = { colors: string[]; size: [number, number]; spread: number; rise: number; fall: number; seconds: number; shape: (color: string, index: number) => ReactNode };
const svg = (path: string, box = "0 0 24 24") => function Shape(color: string) { return <svg viewBox={box} className="block h-full w-full"><path d={path} fill={color} /></svg>; };
const block = (className: string) => function Shape(color: string) { return <span className={`block h-full w-full ${className}`} style={{ background: color }} />; };

const FLIGHTS: Record<Opener["particles"], Flight> = {
    confetti: { colors: ["#ffd458", "#ff7a7a", "#6fd3b2", "#8fb2ff", "#fff3cf"], size: [8, 13], spread: 210, rise: 190, fall: 260, seconds: 2, shape: block("rounded-[2px]") },
    sparks: { colors: ["#fff6d8", "#ffd458", "#ff9d3c"], size: [4, 20], spread: 250, rise: 170, fall: 120, seconds: 1.2, shape: block("rounded-full shadow-[0_0_10px_2px_rgba(255,190,80,0.8)]") },
    feathers: { colors: ["#ffffff", "#fdf1da", "#ffe3ea"], size: [16, 30], spread: 170, rise: 150, fall: 190, seconds: 2.8, shape: svg("M12 0 C20 6 20 17 13 22 L12.5 24 L11.5 24 L11 22 C4 17 4 6 12 0 Z") },
    leaves: { colors: ["#e2902f", "#c9512c", "#e9bf49", "#8a9a3a"], size: [17, 22], spread: 190, rise: 160, fall: 230, seconds: 2.5, shape: svg("M12 0 C22 7 21 18 12 24 C3 18 2 7 12 0 Z") },
    petals: { colors: ["#ffc4d3", "#ff9fb8", "#fff0f3"], size: [13, 16], spread: 180, rise: 150, fall: 220, seconds: 2.6, shape: block("rounded-[60%_10%_60%_40%]") },
    snow: { colors: ["#ffffff", "#e6f1ff"], size: [8, 8], spread: 190, rise: 140, fall: 230, seconds: 2.8, shape: block("rounded-full shadow-[0_0_8px_rgba(255,255,255,0.7)]") },
    steam: { colors: ["rgba(255,255,255,0.2)", "rgba(255,244,226,0.16)"], size: [84, 84], spread: 190, rise: 220, fall: -240, seconds: 2.2, shape: block("rounded-full blur-md") },
    stars: { colors: ["#ffd458", "#fff3cf", "#ffb84a"], size: [17, 17], spread: 220, rise: 180, fall: 170, seconds: 2, shape: svg("M12 0 L14.6 9.4 L24 12 L14.6 14.6 L12 24 L9.4 14.6 L0 12 L9.4 9.4 Z") },
    paper: { colors: ["#fbf2df", "#e9d6b4", "#ffffff"], size: [14, 11], spread: 200, rise: 170, fall: 250, seconds: 2.3, shape: block("rounded-[3px_1px_4px_1px]") },
    coins: { colors: ["#f5c542", "#e0a020"], size: [16, 16], spread: 170, rise: 230, fall: 320, seconds: 1.7, shape: block("rounded-full ring-2 ring-inset ring-[#fff0b0]/70") },
};

export function Flying({ kind }: { kind: Opener["particles"] }) {
    const flight = FLIGHTS[kind];
    return <span className="pointer-events-none absolute top-1/2 left-1/2 z-20" aria-hidden="true">{Array.from({ length: 28 }, (_, index) => {
        const turn = index * 2.399;  // goldener Winkel: gleichmäßig verteilt, ohne Muster
        const reach = 0.35 + ((index * 37) % 65) / 100;
        const x = Math.cos(turn) * flight.spread * reach;
        const top = -flight.rise * (0.35 + ((index * 53) % 65) / 100);
        const size = 0.75 + ((index * 29) % 50) / 100;
        const along = kind === "sparks" ? (Math.atan2(top, x) * 180) / Math.PI + 90 : null;
        return <motion.span key={index} className="absolute block" style={{ width: flight.size[0] * size, height: flight.size[1] * size }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4, rotate: along ?? 0 }}
            animate={{ x: [0, x * 0.75, x], y: [0, top, top + flight.fall], opacity: [1, 1, 0], scale: kind === "steam" ? [0.4, 1.2, 2] : 1, rotate: along ?? [0, index * 50, index * 90 + 120] }}
            transition={{ duration: flight.seconds * (0.8 + (index % 5) * 0.1), times: [0, 0.35, 1], ease: ["easeOut", "easeIn"], opacity: { duration: flight.seconds, times: [0, 0.7, 1] } }}>
            {flight.shape(flight.colors[index % flight.colors.length], index)}
        </motion.span>;
    })}</span>;
}

/* ---------------------------------------------------------------- Geschlossen im Regal und auf der Bühne */

function DateTag({ label, className = "" }: { label: string; className?: string }) {
    return <span className={`absolute grid place-items-center rounded-[0.35em] bg-[#fbf2df] font-display leading-none font-semibold text-[#3b2416] shadow-[0_0.2em_0.5em_rgba(0,0,0,0.45)] ${className}`}>{label}</span>;
}

/** Verschlossen im Regal. fontSize steuert den Anhänger mit. */
export function OpenerStill({ opener, index, label, className = "" }: { opener: Opener; index: number; label: string; className?: string }) {
    return <span className={`relative block aspect-square ${className}`} aria-hidden="true">
        <img src={opener.image_data} alt="" draggable={false} className="absolute inset-x-[7%] bottom-0 h-[86%] w-[86%] object-contain object-bottom" style={hue(index)} />
        <DateTag label={label} className="right-[10%] bottom-[12%] h-[1.7em] min-w-[1.7em] rotate-6 px-[0.3em] text-[0.8em]" />
    </span>;
}

export function Pedestal() {
    return <span aria-hidden="true" className="absolute inset-x-[11%] bottom-0 block h-[13%]">
        <span className="absolute inset-x-[-4%] bottom-[-14%] h-1/2 rounded-[50%] bg-black/50 blur-md" />
        <span className="absolute inset-x-0 top-[38%] bottom-0 bg-linear-to-r from-[#8d775a] via-[#efe0c4] to-[#6d5a42]" style={{ borderRadius: "0 0 50% 50% / 0 0 55% 55%" }} />
        <span className="absolute inset-x-0 top-0 h-[78%] rounded-[50%] bg-[#f8efdc]" /><span className="absolute inset-x-[8%] top-[14%] h-[50%] rounded-[50%] bg-[#6b5236]/30" />
    </span>;
}

/** Ein Ausschnitt desselben Bildes. */
function Piece({ opener, index, clip }: { opener: Opener; index: number; clip?: string }) {
    return <img src={opener.image_data} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain object-bottom select-none" style={{ ...hue(index), clipPath: clip }} />;
}

const HOLD_SECONDS = 1.5;
const TAPS = 4;

/**
 * Der Gegenstand auf dem Podest, bis er offen ist. auto: Er öffnet sich selbst (Knopf, Tastatur). onOpen: der Moment, in dem er aufgeht;
 * danach zeigt die Bühne die Zutaten.
 */
export function OpenerStage({ opener, index, label, auto, onStart, onOpen }: { opener: Opener; index: number; label: string; auto: boolean; onStart: (busy: boolean) => void; onOpen: () => void }) {
    const reduceMotion = useReducedMotion();
    const kind = opener.opening;
    const holds = kind === "launch" || kind === "burst";
    const progress = useMotionValue(0);
    const nudge = useMotionValue(0);
    const [taps, setTaps] = useState(0);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const stage = useRef<HTMLDivElement>(null);
    const grab = useRef<{ x: number; y: number; time: number } | null>(null);
    const notch = useRef(0);
    const done = useRef(false);

    const start = useCallback((value: boolean) => { setBusy(value); onStart(value); }, [onStart]);
    const burst = useCallback(() => {
        if (done.current) return;
        done.current = true;
        grab.current = null;
        thud();
        setOpen(true);
        onOpen();
    }, [onOpen]);
    // Der Widerstand ist zu spüren: beim Wischen in Rasten, beim Halten immer dichter.
    useMotionValueEvent(progress, "change", (value) => {
        if (done.current || kind === "crack") return;
        const next = Math.floor(holds ? value * value * 16 : value * 9);
        if (next !== notch.current) { if (next > notch.current) tick(); notch.current = next; }
        if (value >= 1) burst();
    });
    // Beim Halten zittert der Gegenstand, je länger, desto stärker.
    useAnimationFrame((time) => { if (holds && !open && !reduceMotion) nudge.set(Math.sin(time / 17) * progress.get() * 5); });

    const knock = useCallback(() => {
        if (done.current) return;
        pop();
        setTaps((count) => count + 1);
        if (!reduceMotion) animate(nudge, [0, -7, 6, -4, 2, 0], { duration: 0.32 });
    }, [nudge, reduceMotion]);
    useEffect(() => {
        if (kind !== "crack" || taps < TAPS) return;
        const timer = window.setTimeout(burst, 130);
        return () => window.clearTimeout(timer);
    }, [kind, taps, burst]);
    useEffect(() => {
        if (!auto || done.current) return;
        if (kind === "crack") {
            const timer = window.setInterval(knock, 210);
            return () => window.clearInterval(timer);
        }
        const controls = animate(progress, 1, { duration: reduceMotion ? 0 : holds ? 1.1 : 0.6, ease: "easeIn" });
        return () => controls.stop();
    }, [auto, kind, holds, knock, progress, reduceMotion]);

    function down(event: PointerEvent<HTMLDivElement>) {
        if (open || auto) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        progress.stop();
        start(true);
        if (kind === "crack") { knock(); return; }
        tick();
        grab.current = { x: event.clientX, y: event.clientY, time: event.timeStamp };
        if (holds) animate(progress, 1, { duration: (reduceMotion ? 0.3 : HOLD_SECONDS) * (1 - progress.get()), ease: "linear" });
    }
    function move(event: PointerEvent<HTMLDivElement>) {
        if (!grab.current || holds || kind === "crack") return;
        const size = stage.current?.clientWidth ?? 320;
        const way = kind === "lid" ? (grab.current.y - event.clientY) / (size * 0.42) : Math.abs(event.clientX - grab.current.x) / (size * 0.72);
        progress.set(Math.max(0, Math.min(1, way)));
    }
    function up(event: PointerEvent<HTMLDivElement>) {
        if (done.current || auto) return;
        const grabbed = grab.current;
        grab.current = null;
        start(false);
        if (!grabbed || kind === "crack") return;
        const speed = progress.get() / Math.max(1, event.timeStamp - grabbed.time);
        if (!holds && (progress.get() > 0.55 || (speed > 0.0028 && progress.get() > 0.2))) { animate(progress, 1, { duration: 0.14 }); return; }
        animate(progress, 0, holds ? { duration: 0.5, ease: "easeOut" } : { type: "spring", stiffness: 420, damping: 24 });
    }

    const lidLift = useTransform(progress, (value) => `${value * -13}%`);
    const lidTurn = useTransform(progress, [0, 1], [0, -7]);
    const tearTurn = useTransform(progress, [0, 1], [0, 24]);
    const swell = useTransform(progress, [0, 1], [1, kind === "burst" ? 1.3 : 0.94]);
    const heat = useTransform(progress, [0, 1], [0, 0.9]);
    const whole = useTransform(progress, (value) => value > 0.004 ? 0 : 1);  // unberührt liegt das ganze Bild oben, sonst sähe man die Naht
    const piece = (clip?: string) => <Piece opener={opener} index={index} clip={clip} />;

    return <div ref={stage} className="relative mx-auto aspect-square w-full touch-none select-none [-webkit-touch-callout:none]" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <Pedestal />
        <motion.div className="absolute inset-x-[12%] bottom-[8%] h-[76%]" style={{ rotate: kind === "launch" ? 0 : nudge, x: kind === "launch" ? nudge : 0, transformOrigin: "50% 100%" }}>
            <motion.span aria-hidden="true" className="absolute inset-[4%] rounded-full bg-[radial-gradient(circle,#fff2c4,transparent_68%)] blur-xl" style={{ opacity: open ? 0 : heat }} />
            {open && kind !== "launch" && <Flash className="inset-[-10%]" />}

            {kind === "crack" && <>
                <motion.span className="absolute inset-0 block" style={{ transformOrigin: "20% 100%" }} animate={open ? { x: "-34%", y: "8%", rotate: -34, opacity: [1, 1, 0] } : {}} transition={{ duration: 0.8, ease: [0.3, 0, 0.6, 1] }}>{piece(open ? LEFT_HALF : undefined)}</motion.span>
                {open && <motion.span className="absolute inset-0 block" style={{ transformOrigin: "80% 100%" }} animate={{ x: "34%", y: "8%", rotate: 34, opacity: [1, 1, 0] }} transition={{ duration: 0.8, ease: [0.3, 0, 0.6, 1] }}>{piece(RIGHT_HALF)}</motion.span>}
                {!open && <CrackLines opener={opener} taps={taps} />}
            </>}

            {kind === "lid" && <>
                <span className="absolute inset-0 block">{piece(BELOW_LID)}</span>
                <motion.span key={String(open)} className="absolute inset-0 block" style={open ? { transformOrigin: "80% 30%" } : { y: lidLift, rotate: lidTurn, transformOrigin: "80% 30%" }} initial={open ? { y: "-13%", rotate: -7 } : false} animate={open ? { y: "-150%", x: "26%", rotate: 38, opacity: [1, 1, 0] } : undefined} transition={{ duration: 0.75, ease: [0.3, 0, 0.4, 1] }}>{piece(LID)}</motion.span>
                {!open && <motion.span className="absolute inset-0 block" style={{ opacity: whole }}>{piece()}</motion.span>}
            </>}

            {kind === "tear" && <>
                <span className="absolute inset-0 block">{piece(BELOW_STRIP)}</span>
                <motion.span key={String(open)} className="absolute inset-0 block" style={open ? { transformOrigin: "92% 22%" } : { rotate: tearTurn, transformOrigin: "92% 22%" }} initial={open ? { rotate: 24 } : false} animate={open ? { x: "60%", y: "-70%", rotate: 95, opacity: [1, 1, 0] } : undefined} transition={{ duration: 0.75, ease: [0.3, 0, 0.4, 1] }}>{piece(STRIP)}</motion.span>
                {!open && <motion.span className="absolute inset-0 block" style={{ opacity: whole }}>{piece()}</motion.span>}
            </>}

            {kind === "launch" && <>
                {!open && <Smoke progress={progress} />}
                <motion.span key={String(open)} className="absolute inset-0 block" style={open ? undefined : { scaleY: swell, transformOrigin: "50% 100%" }} animate={open ? { y: reduceMotion ? 0 : "-240%", scale: 0.7, opacity: reduceMotion ? 0 : 1 } : undefined} transition={{ duration: 0.5, ease: [0.6, 0, 0.9, 0.5] }}>{piece()}</motion.span>
            </>}

            {kind === "burst" && (open
                ? SHARDS.map((shard, position) => <motion.span key={position} className="absolute inset-0 block" initial={{ scale: 1.3 }} animate={reduceMotion ? { opacity: 0 } : { x: `${shard.x * 120}%`, y: `${shard.y * 120 + 20}%`, rotate: shard.turn, scale: 0.7, opacity: [1, 1, 0] }} transition={{ duration: 0.75, ease: [0.1, 0.6, 0.4, 1] }}>{piece(shard.clip)}</motion.span>)
                : <motion.span className="absolute inset-0 block" style={{ scale: swell, transformOrigin: "50% 70%" }}>{piece()}</motion.span>)}

            {!open && kind !== "launch" && <DateTag label={label} className="right-[6%] bottom-[5%] h-10 min-w-10 rotate-6 px-2 text-xl" />}
            {!open && !busy && !auto && taps === 0 && <Finger kind={kind} still={Boolean(reduceMotion)} />}
        </motion.div>
        {open && !reduceMotion && <span className="absolute inset-x-0 block h-full" style={{ top: kind === "launch" ? "-70%" : 0 }}><Delayed by={kind === "launch" ? 380 : 0}>{kind === "launch" && <Flash className="inset-[8%]" />}<Flying kind={opener.particles} />{kind === "launch" && <Flying kind="sparks" />}</Delayed></span>}
    </div>;
}

function Flash({ className }: { className: string }) {
    return <motion.span aria-hidden="true" className={`absolute rounded-full bg-[radial-gradient(circle,#fffdf2_0%,#ffe09a_32%,transparent_70%)] ${className}`} initial={{ scale: 0.3, opacity: 1 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 0.75, ease: "easeOut" }} />;
}

function Delayed({ by, children }: { by: number; children: ReactNode }) {
    const [there, setThere] = useState(by === 0);
    useEffect(() => {
        if (there) return;
        const timer = window.setTimeout(() => { thud(); setThere(true); }, by);
        return () => window.clearTimeout(timer);
    }, [there, by]);
    return there ? children : null;
}

/** Risse, die mit jedem Klopfen weiterlaufen. Das Bild selbst ist die Maske, damit sie nur auf dem Gegenstand liegen. */
function CrackLines({ opener, taps }: { opener: Opener; taps: number }) {
    const mask = useMemo((): CSSProperties => {
        const image = `url("${opener.image_data}")`;
        return { maskImage: image, WebkitMaskImage: image, maskSize: "contain", WebkitMaskSize: "contain", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskPosition: "bottom", WebkitMaskPosition: "bottom" };
    }, [opener.image_data]);
    const reach = Math.min(1, taps / (TAPS - 1));
    return <span className="pointer-events-none absolute inset-0 block" style={mask} aria-hidden="true">
        <svg viewBox="0 0 100 100" className="h-full w-full">
            {[{ stroke: "#fff6da", width: 2.6, opacity: 0.5 }, { stroke: "#1d120a", width: 1.2, opacity: 0.95 }].map((line) => <g key={line.stroke} fill="none" stroke={line.stroke} strokeWidth={line.width} strokeLinejoin="round" strokeLinecap="round" opacity={taps ? line.opacity : 0}>
                <motion.path d={crackLine} initial={{ pathLength: 0 }} animate={{ pathLength: reach }} transition={{ duration: 0.16 }} />
                {CRACK_TWIGS.map((twig, index) => index / CRACK_TWIGS.length < reach - 0.15 && <motion.path key={twig} d={twig} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.2 }} />)}
            </g>)}
        </svg>
    </span>;
}

/** Vor dem Abheben: Rauch und Funken unter dem Gegenstand, mit dem Druck des Fingers. */
function Smoke({ progress }: { progress: MotionValue<number> }) {
    const opacity = useTransform(progress, [0, 0.15, 1], [0, 0.7, 1]);
    const scale = useTransform(progress, [0, 1], [0.5, 1.5]);
    return <motion.span aria-hidden="true" className="absolute inset-x-0 -bottom-[8%] block h-1/3" style={{ opacity, scale }}>
        {[18, 34, 50, 66, 82].map((left, index) => <motion.span key={left} className="absolute bottom-0 block h-16 w-16 -translate-x-1/2 rounded-full bg-white/45 blur-lg" style={{ left: `${left}%` }} animate={{ y: [0, 10, 0], scale: [0.8, 1.25, 0.8], x: (index - 2) * 14 }} transition={{ duration: 0.5 + index * 0.07, repeat: Infinity }} />)}
        <motion.span className="absolute bottom-[30%] left-1/2 block h-16 w-10 -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_50%_20%,#fffbe0,#ffb43c_55%,transparent)] blur-[3px]" animate={{ scaleY: [1, 1.5, 0.9, 1.35, 1] }} transition={{ duration: 0.3, repeat: Infinity }} />
    </motion.span>;
}

/** Zeigt, was der Finger tun soll: klopfen, nach oben, zur Seite oder halten. */
function Finger({ kind, still }: { kind: Opener["opening"]; still: boolean }) {
    const way = kind === "lid" ? { y: [0, 0, -90, -90], opacity: [0, 1, 1, 0] } : kind === "tear" ? { x: [-70, -70, 80, 80], opacity: [0, 1, 1, 0] } : kind === "crack" ? { scale: [1.25, 0.85, 1.25, 0.85, 1.25], opacity: 1 } : { scale: [1.3, 0.9, 0.9, 1.3], opacity: 1 };
    const spot = kind === "lid" ? "top-[34%] left-1/2" : kind === "tear" ? "top-[22%] left-1/2" : "top-1/2 left-1/2";
    return <span className={`pointer-events-none absolute z-10 ${spot}`} aria-hidden="true">
        <motion.span className="absolute -mt-5 -ml-5 grid h-10 w-10 place-items-center rounded-full bg-white/25 ring-2 ring-white/90 backdrop-blur-[1px]" animate={still ? undefined : way} transition={{ duration: kind === "crack" ? 1.2 : 1.8, repeat: Infinity, repeatDelay: kind === "crack" ? 0.7 : 0.35, ease: "easeInOut" }}>
            <span className="block h-4 w-4 rounded-full bg-[#fff8e6] shadow-[0_2px_8px_rgba(0,0,0,0.4)]" />
        </motion.span>
    </span>;
}
