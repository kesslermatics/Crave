"use client";
/* eslint-disable @next/next/no-img-element -- statische Freisteller aus public/reise/muskat */

import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { Check, ChevronDown, Hand, RotateCcw } from "lucide-react";

import { pop, purr, success, tick } from "@/lib/haptics";
import { KITCHEN_TIPS, MUSKAT_POSES, MuskatPose, TUTORIALS, Tutorial, TutorialStep, muskatSrc, pick } from "@/lib/muskat";
import { reiseApi } from "@/lib/reise-api";
import { SectionTitle } from "@/components/reise-ui";

/*
 * Muskat, die Küchenkatze (docs/reise.md → Muskat). Der Provider merkt sich, was schon erklärt wurde, und sucht alle
 * paar hundert Millisekunden nach dem Auslöser eines noch nicht gesehenen Tutorials: ein Element mit `data-tut`, das
 * sichtbar ganz oben liegt (nichts verdeckt es) und auch beim nächsten Blick noch da ist. Dann übernimmt die Bühne:
 * alles wird dunkel, ein Loch mit weichem Lichtrand gleitet von Ziel zu Ziel, Muskat sitzt auf der freien Seite und
 * zeigt hinein. Tipp-Schritte lassen nur das Ziel antippen, alle anderen sperren den Bildschirm bis „Weiter“.
 */

const SEEN_KEY = "crave_muskat_seen";
/** "off" schaltet die Tutorials ab (für Screenshots und Tests). */
const OFF_KEY = "crave_muskat";
const SCAN_MS = 650;
const COOLDOWN_MS = 1500;
const SEEK_MS = 5000;
/** Ein optionales Ziel, das fehlt, hält nicht lange auf. */
const SEEK_OPTIONAL_MS = 1200;
const PAD = 8;

type Run = { tutorial: Tutorial; persist: boolean };

type MuskatApi = {
    /** Was schon erklärt wurde. */
    seen: ReadonlySet<string>;
    /** Läuft gerade ein Tutorial? Dann bleiben Auftritte (Feiern, Trösten) aus. */
    active: boolean;
    /** Das gesehene Liste aus dem Profil; erst danach startet etwas. */
    load: (seen: string[]) => void;
    /** Ein Tutorial außer der Reihe (Willkommen zurück); wird nicht als gesehen gemerkt. */
    play: (tutorial: Tutorial) => void;
    /** Aus dem Profil: Muskat erklärt es nochmal, sobald der Auslöser wieder zu sehen ist. */
    replay: (key: string) => void;
    run: Run | null;
    finish: (completed: boolean) => void;
};

const MuskatContext = createContext<MuskatApi>({
    seen: new Set(), active: false, load: () => {}, play: () => {}, replay: () => {}, run: null, finish: () => {},
});

export const useMuskat = () => useContext(MuskatContext);

const readList = (key: string): string[] => {
    if (typeof window === "undefined") return [];
    try {
        const value = JSON.parse(window.localStorage.getItem(key) ?? "[]");
        return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
    } catch { return []; }
};

const selector = (name: string) => `[data-tut="${name}"]`;

/** Die Ebene eines Elements: das nächste Dialogfenster (Station, Verkostung, Straße …), sonst die Seite. */
const layerOf = (element: Element) => element.closest('[role="dialog"]');

/** Liegt die Ebene des Elements ganz oben? Ein Tipp in die Mitte des Bildschirms landet in genau dieser Ebene. */
function layerOnTop(element: Element) {
    const hit = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
    return Boolean(hit && layerOf(hit) === layerOf(element));
}

/** Sichtbar im Bild und ganz oben: In der Mitte des sichtbaren Teils trifft ein Tipp genau dieses Element. */
function onTop(element: Element) {
    const rect = element.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    const top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, window.innerHeight);
    const left = Math.max(rect.left, 0), right = Math.min(rect.right, window.innerWidth);
    if (bottom - top < Math.min(rect.height, 56) * 0.9 || right - left < Math.min(rect.width, 56) * 0.9) return false;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return Boolean(hit && (hit === element || element.contains(hit)));
}

export function MuskatProvider({ children }: { children: ReactNode }) {
    const [server, setServer] = useState<string[] | null>(null);
    const [local, setLocal] = useState<string[]>(() => readList(SEEN_KEY));
    const [replayed, setReplayed] = useState<string[]>([]);
    const [run, setRun] = useState<Run | null>(null);
    const [off] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(OFF_KEY) === "off");
    const queued = useRef<Tutorial | null>(null);
    const cooldown = useRef(0);
    const runRef = useRef<Run | null>(null);
    useEffect(() => { runRef.current = run; }, [run]);

    const seen = useMemo(() => {
        const all = new Set([...(server ?? []), ...local]);
        replayed.forEach((key) => all.delete(key));
        return all;
    }, [server, local, replayed]);
    const seenRef = useRef(seen);
    useEffect(() => { seenRef.current = seen; }, [seen]);

    // Alle Posen vorladen, damit ein Wechsel ohne Flackern geht.
    useEffect(() => { if (server !== null) MUSKAT_POSES.forEach((pose) => { new window.Image().src = muskatSrc(pose); }); }, [server]);

    const markSeen = useCallback((key: string) => {
        setLocal((list) => {
            const next = list.includes(key) ? list : [...list, key];
            window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
            return next;
        });
        setReplayed((list) => list.filter((item) => item !== key));
        reiseApi.seeTutorial(key).catch(() => {});
    }, []);

    const finish = useCallback((completed: boolean) => {
        const current = runRef.current;
        if (current?.persist) markSeen(current.tutorial.key);
        setRun(null);
        if (completed) success();
        cooldown.current = Date.now() + COOLDOWN_MS;
    }, [markSeen]);

    const play = useCallback((tutorial: Tutorial) => {
        if (off) return;
        queued.current = tutorial;
    }, [off]);

    const replay = useCallback((key: string) => {
        setLocal((list) => {
            const next = list.filter((item) => item !== key);
            window.localStorage.setItem(SEEN_KEY, JSON.stringify(next));
            return next;
        });
        setReplayed((list) => list.includes(key) ? list : [...list, key]);
        reiseApi.replayTutorial(key).catch(() => {});
    }, []);

    // Die Suche: erst ein Tutorial außer der Reihe, sonst das erste ungesehene, dessen Auslöser zweimal hintereinander oben liegt.
    const ready = server !== null && !off;
    useEffect(() => {
        if (!ready || run) return;
        let candidate: string | null = null;
        const timer = window.setInterval(() => {
            if (Date.now() < cooldown.current || document.hidden) return;
            if (document.querySelector("[data-tut-busy]")) { candidate = null; return; }
            if (queued.current) {
                const tutorial = queued.current;
                queued.current = null;
                setRun({ tutorial, persist: false });
                return;
            }
            const next = TUTORIALS.find((tutorial) => {
                if (seenRef.current.has(tutorial.key)) return false;
                const element = document.querySelector(selector(tutorial.trigger));
                return element !== null && (tutorial.eager ? layerOnTop(element) : onTop(element));
            });
            if (!next) { candidate = null; return; }
            if (candidate === next.key) setRun({ tutorial: next, persist: true });
            else candidate = next.key;
        }, SCAN_MS);
        return () => window.clearInterval(timer);
    }, [ready, run]);

    const api = useMemo<MuskatApi>(() => ({
        seen, active: run !== null, load: setServer, play, replay, run, finish,
    }), [seen, run, play, replay, finish]);

    return <MuskatContext.Provider value={api}>{children}</MuskatContext.Provider>;
}

/** Die Bühne innerhalb der Reise (dort gelten ihre Farben): das laufende Tutorial. */
export function MuskatStage() {
    const { run, finish } = useMuskat();
    return <AnimatePresence>
        {run && <TutorialRun key={`${run.tutorial.key}-${run.persist}`} tutorial={run.tutorial} onFinish={finish} />}
    </AnimatePresence>;
}

/* ---------------------------------------------------------------- Das Tutorial */

type Dock = { edge: "top" | "bottom" | "center"; side: "left" | "right" };
type Shown = { index: number; element: Element | null };

/** Ein Rechteck mit runden Ecken als Pfad (für das Loch im Clip-Pfad). */
function roundRect(x: number, y: number, w: number, h: number, radius: number) {
    const r = Math.max(0, Math.min(radius, w / 2, h / 2));
    return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}`
        + `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/** Das Loch um ein Ziel: etwas Luft, die Rundung des Elements, höchstens 62 % der Bildschirmhöhe (lange Abschnitte: ihr Anfang). */
function holeOf(element: Element) {
    const rect = element.getBoundingClientRect();
    const radius = parseFloat(getComputedStyle(element).borderTopLeftRadius) || 14;
    const x = Math.max(6, rect.left - PAD), right = Math.min(window.innerWidth - 6, rect.right + PAD);
    const y = rect.top - PAD;
    const h = Math.min(rect.height + PAD * 2, window.innerHeight * 0.62);
    return { x, y, w: Math.max(0, right - x), h, r: Math.min(radius + PAD, 40) };
}

function dockFor(hole: { x: number; y: number; w: number; h: number } | null): Dock {
    if (!hole) return { edge: "center", side: "left" };
    const above = hole.y, below = window.innerHeight - (hole.y + hole.h);
    return { edge: below >= above ? "bottom" : "top", side: hole.x + hole.w / 2 < window.innerWidth / 2 ? "right" : "left" };
}

/** Zeigt die Pose zum Ziel? Die Bilder zeigen: „zeigt“ nach rechts, „oben“ und „unten“ von der linken Seite der Figur. */
function facing(pose: MuskatPose, side: Dock["side"]) {
    if (pose === "zeigt") return side === "right";
    if (pose === "oben" || pose === "unten") return side === "left";
    return false;
}

function TutorialRun({ tutorial, onFinish }: { tutorial: Tutorial; onFinish: (completed: boolean) => void }) {
    const reduceMotion = useReducedMotion();
    const [index, setIndex] = useState(0);
    const [shown, setShown] = useState<Shown | null>(null);
    const [dock, setDock] = useState<Dock>({ edge: "center", side: "left" });
    const step = tutorial.steps[index];
    const showing = shown?.index === index;
    const element = showing ? shown.element : null;
    const last = index === tutorial.steps.length - 1;

    // Das Loch als Federn: Es gleitet von Ziel zu Ziel und folgt dem Ziel, wenn es sich bewegt.
    const spring = reduceMotion ? { duration: 0 } : { stiffness: 230, damping: 30, mass: 0.9 };
    const startX = typeof window === "undefined" ? 0 : window.innerWidth / 2;
    const startY = typeof window === "undefined" ? 0 : window.innerHeight / 2;
    const hx = useSpring(startX, spring), hy = useSpring(startY, spring), hw = useSpring(0, spring), hh = useSpring(0, spring), hr = useSpring(0, spring);
    const vw = useMotionValue(typeof window === "undefined" ? 0 : window.innerWidth);
    const vh = useMotionValue(typeof window === "undefined" ? 0 : window.innerHeight);
    const clip = useTransform(() => `path(evenodd, "M0 0H${vw.get()}V${vh.get()}H0Z${roundRect(hx.get(), hy.get(), hw.get(), hh.get(), hr.get())}")`);
    const ring = useTransform(hw, (value) => value > 2 ? 1 : 0);

    const next = useCallback(() => {
        if (index + 1 < tutorial.steps.length) setIndex(index + 1);
        else onFinish(true);
    }, [index, tutorial.steps.length, onFinish]);

    // Ziel suchen: warten, bis es da ist (ein Blatt fährt vielleicht noch hoch), ins Bild holen, dann zeigen.
    useEffect(() => {
        let cancelled = false;
        let timer = 0;
        const started = Date.now();
        const target = tutorial.steps[index].target;
        const look = () => {
            if (cancelled) return;
            if (!target) { setShown({ index, element: null }); return; }
            const found = document.querySelector(selector(target));
            if (!found) {
                if (Date.now() - started > (tutorial.steps[index].optional ? SEEK_OPTIONAL_MS : SEEK_MS)) {
                    if (tutorial.steps[index].optional) { if (index + 1 < tutorial.steps.length) setIndex(index + 1); else onFinish(true); }
                    else onFinish(false);
                    return;
                }
                timer = window.setTimeout(look, 120);
                return;
            }
            const rect = found.getBoundingClientRect();
            const tall = rect.height > window.innerHeight * 0.55;
            const across = rect.left >= 0 && rect.right <= window.innerWidth;
            const inView = across && rect.top >= 64 && (tall ? rect.top < window.innerHeight * 0.4 : rect.bottom <= window.innerHeight - 48);
            if (!inView) {
                if (found instanceof HTMLElement) found.style.scrollMarginTop = "96px";
                // Auch waagerecht: Die Straße scrollt seitlich, ein freier Platz liegt vielleicht weit rechts.
                found.scrollIntoView({ block: tall ? "start" : "center", inline: "center", behavior: reduceMotion ? "auto" : "smooth" });
            }
            timer = window.setTimeout(() => { if (!cancelled) setShown({ index, element: found }); }, inView ? 60 : 520);
        };
        timer = window.setTimeout(look, 0);
        return () => { cancelled = true; window.clearTimeout(timer); };
    }, [index, tutorial.steps, onFinish, reduceMotion]);

    // Mitlaufen: Jeden Frame das Ziel messen (Blätter federn, Seiten scrollen); ohne Ziel schrumpft das Loch zur Mitte.
    useEffect(() => {
        if (!showing) return;
        let frame = 0;
        let current = element;
        const target = step.target;
        const measure = () => {
            vw.set(window.innerWidth);
            vh.set(window.innerHeight);
            if (current && !current.isConnected && target) current = document.querySelector(selector(target));
            const hole = current ? holeOf(current) : null;
            if (hole) { hx.set(hole.x); hy.set(hole.y); hw.set(hole.w); hh.set(hole.h); hr.set(hole.r); }
            else { hx.set(window.innerWidth / 2); hy.set(window.innerHeight * 0.4); hw.set(0); hh.set(0); hr.set(0); }
            const nextDock = dockFor(hole);
            setDock((dockNow) => dockNow.edge === nextDock.edge && dockNow.side === nextDock.side ? dockNow : nextDock);
            frame = requestAnimationFrame(measure);
        };
        frame = requestAnimationFrame(measure);
        return () => cancelAnimationFrame(frame);
    }, [showing, element, step.target, hx, hy, hw, hh, hr, vw, vh]);

    // Tipp-Schritt: Erst das Antippen des Ziels geht weiter (der Tipp selbst wirkt ganz normal).
    useEffect(() => {
        if (!showing || !step.tap || !element) return;
        const onTap = (event: MouseEvent) => {
            if (event.target instanceof Node && element.contains(event.target)) { pop(); window.setTimeout(next, 80); }
        };
        document.addEventListener("click", onTap, true);
        return () => document.removeEventListener("click", onTap, true);
    }, [showing, step.tap, element, next]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onFinish(false); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onFinish]);

    const pose: MuskatPose = step.pose ?? (dock.edge === "bottom" ? "oben" : dock.edge === "top" ? "unten" : "erklaert");
    const mirror = facing(pose, dock.side);
    const nudge = () => { tick(); };

    return <motion.div className="pointer-events-none fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label={`Muskat erklärt: ${tutorial.title}`}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.25 } }}>
        {/* Das Dunkel mit dem Loch: Der Clip-Pfad nimmt auch die Tipps aus dem Loch heraus. */}
        <motion.div className="pointer-events-auto absolute inset-0 bg-[#0b0806]/[0.78] backdrop-blur-[2px]" style={{ clipPath: clip }} onClick={nudge} />
        {/* Ohne Tipp-Schritt bleibt auch das Loch gesperrt (Antippen dort geht nicht ins Spiel). */}
        {!step.tap && <motion.div className="pointer-events-auto absolute top-0 left-0" style={{ x: hx, y: hy, width: hw, height: hh }} onClick={nudge} />}
        <motion.div aria-hidden="true" className="absolute top-0 left-0" style={{ x: hx, y: hy, width: hw, height: hh, borderRadius: hr, opacity: ring }}>
            <span className="absolute inset-0 rounded-[inherit] shadow-[0_0_0_2px_rgba(246,196,69,0.85),0_0_26px_4px_rgba(246,196,69,0.35)]" />
            {!reduceMotion && <motion.span className="absolute inset-0 rounded-[inherit] shadow-[0_0_0_2px_rgba(246,196,69,0.7)]"
                animate={{ scale: [1, 1.06], opacity: [0.8, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />}
        </motion.div>

        {/* Muskat bleibt sitzen, während das nächste Ziel gesucht wird; nur die Blase wechselt. Wechselt die Seite, hüpft sie hinüber. */}
        <AnimatePresence mode="wait">
            {shown && <Dock key={`${dock.edge}-${dock.side}`} dock={dock}>
                <Cat pose={pose} mirror={mirror} talk={index} size={dock.edge === "center" ? 148 : 124} />
                {showing ? <Bubble key={index} step={step} dock={dock} count={tutorial.steps.length} index={index} last={last}
                    onNext={next} onSkip={() => onFinish(false)} /> : <span className="min-w-0 flex-1" />}
            </Dock>}
        </AnimatePresence>
    </motion.div>;
}

function Dock({ dock, children }: { dock: Dock; children: ReactNode }) {
    const reduceMotion = useReducedMotion();
    const fromBelow = dock.edge !== "top";
    const position = dock.edge === "top" ? "top-[calc(env(safe-area-inset-top)+0.5rem)] items-start" : "bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] items-end";
    return <motion.div className={`pointer-events-auto absolute inset-x-0 mx-auto flex max-w-lg gap-1 px-3 ${position} ${dock.side === "right" ? "flex-row-reverse" : ""}`}
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: fromBelow ? 60 : -60 }} animate={{ opacity: 1, y: 0 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: fromBelow ? 50 : -50, transition: { duration: 0.18 } }}
        transition={{ type: "spring", stiffness: 340, damping: 26 }}>
        {children}
    </motion.div>;
}

/** Muskat in einer Pose: atmet im Stand, hüpft kurz beim Sprechen, staucht sich beim Posenwechsel. */
export function MuskatFigure({ pose, size, mirror = false, talk, className = "" }: { pose: MuskatPose; size: number; mirror?: boolean; talk?: number; className?: string }) {
    const reduceMotion = useReducedMotion();
    return <motion.span className={`relative block shrink-0 ${className}`} style={{ width: size, height: size }}
        animate={reduceMotion || talk === undefined ? undefined : { y: [0, -6, 0, -4, 0, -2, 0] }} transition={{ duration: 1.1, ease: "easeOut" }} key={talk}>
        <motion.span className="absolute inset-0 block origin-bottom" animate={reduceMotion ? undefined : { scaleY: [1, 1.025, 1] }} transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}>
            <AnimatePresence initial={false} mode="popLayout">
                <motion.img key={pose} src={muskatSrc(pose)} alt="" draggable={false}
                    className="absolute inset-0 h-full w-full origin-bottom object-contain drop-shadow-[0_12px_16px_rgba(0,0,0,0.55)] select-none"
                    initial={reduceMotion ? false : { scaleY: 0.84, scaleX: mirror ? -1.12 : 1.12, opacity: 0.5 }}
                    animate={{ scaleY: 1, scaleX: mirror ? -1 : 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.06 } }}
                    transition={{ type: "spring", stiffness: 560, damping: 16 }} />
            </AnimatePresence>
        </motion.span>
    </motion.span>;
}

function Cat({ pose, mirror, talk, size }: { pose: MuskatPose; mirror: boolean; talk: number; size: number }) {
    // Die Freisteller haben Luft am Rand: etwas überlappen, damit Katze und Blase zusammengehören.
    return <span className="-mx-3 -mb-3 shrink-0"><MuskatFigure pose={pose} size={size} mirror={mirror} talk={talk} /></span>;
}

/** **Wort** als hervorgehobenes Stück, mit der Stelle, an der es im getippten Text beginnt. */
function parts(text: string) {
    const pieces = text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => part.startsWith("**") ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false });
    return pieces.map((part, index) => ({ ...part, start: pieces.slice(0, index).reduce((sum, item) => sum + item.text.length, 0) }));
}

/** Die Sprechblase: Der Text tippt sich hinein (Antippen zeigt ihn ganz), darunter Überspringen, Fortschritt, Weiter. */
function Bubble({ step, dock, count, index, last, onNext, onSkip }: {
    step: TutorialStep; dock: Dock; count: number; index: number; last: boolean; onNext: () => void; onSkip: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const pieces = useMemo(() => parts(step.text), [step.text]);
    const total = pieces.reduce((sum, part) => sum + part.text.length, 0);
    const [typed, setTyped] = useState(reduceMotion ? total : 0);
    const done = typed >= total;
    const primary = useRef<HTMLButtonElement>(null);

    useEffect(() => { tick(); }, []);
    useEffect(() => {
        if (done) return;
        const timer = window.setInterval(() => setTyped((value) => Math.min(total, value + 2)), 26);
        return () => window.clearInterval(timer);
    }, [done, total]);
    useEffect(() => { primary.current?.focus({ preventScroll: true }); }, []);

    const visible = pieces.map((part, key) => {
        const shown = part.text.slice(0, Math.max(0, typed - part.start));
        return part.bold ? <strong key={key} className="font-semibold text-[#f6c445]">{shown}</strong> : <span key={key}>{shown}</span>;
    });
    const tail = dock.edge === "top" ? "top-7" : "bottom-7";

    return <motion.div className="relative mb-1 min-w-0 flex-1" initial={reduceMotion ? false : { opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }}
        style={{ transformOrigin: dock.side === "left" ? "left bottom" : "right bottom" }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
        <span aria-hidden="true" className={`absolute ${tail} h-4 w-4 rotate-45 border-r-line bg-[#241b14] ${dock.side === "left" ? "-left-1.5 border-b border-l" : "-right-1.5 border-t border-r"}`} />
        <div className="relative rounded-[1.4rem] border border-r-line bg-[#241b14] px-4 pt-3 pb-3 shadow-[0_24px_50px_-18px_rgba(0,0,0,0.9)]"
            onClick={() => { if (!done) setTyped(total); }}>
            <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-bold tracking-[0.18em] text-[#f6c445]/80 uppercase">Muskat</p>
                {count > 1 && <span className="flex items-center gap-1" aria-label={`Schritt ${index + 1} von ${count}`}>
                    {Array.from({ length: count }, (_, dot) => <span key={dot} className={`h-1.5 rounded-full transition-[width,background-color] ${dot === index ? "w-4 bg-[#f6c445]" : dot < index ? "w-1.5 bg-[#f6c445]/50" : "w-1.5 bg-r-line"}`} />)}
                </span>}
            </div>
            <p className="sr-only" aria-live="polite">{step.text.replaceAll("**", "")}</p>
            <p aria-hidden="true" className="mt-1 min-h-[3rem] text-[15px] leading-6 text-r-ink">{visible}</p>
            <div className="mt-2.5 flex items-center gap-2">
                {!last ? <button type="button" onClick={(event) => { event.stopPropagation(); onSkip(); }} className="-ml-1 min-h-10 px-1 text-xs font-semibold text-r-muted transition active:opacity-60">Überspringen</button> : <span />}
                {step.tap && done
                    ? <motion.span className="ml-auto flex min-h-10 items-center gap-1.5 text-sm font-semibold text-[#f6c445]" animate={reduceMotion ? undefined : { x: [0, 3, 0] }} transition={{ duration: 0.9, repeat: Infinity }}>
                        <Hand size={16} aria-hidden="true" />Tipp drauf
                    </motion.span>
                    : !step.tap && <motion.button ref={primary} type="button" whileTap={{ scale: 0.94 }} onClick={(event) => { event.stopPropagation(); if (!done) { setTyped(total); return; } onNext(); }}
                        className="ml-auto min-h-10 rounded-full bg-[linear-gradient(135deg,#d99a1e,#f6c445)] px-5 text-sm font-bold text-[#2a1a05] shadow-[0_10px_24px_-10px_#f0b429]">
                        {last ? "Alles klar!" : "Weiter"}
                    </motion.button>}
            </div>
        </div>
    </motion.div>;
}

/* ---------------------------------------------------------------- Auftritte außerhalb der Tutorials */

const DAY_KEY = (kind: string) => `crave_muskat_${kind}`;

/** Höchstens einmal am Tag (Trösten, Drei-Sterne-Jubel): true, wenn es heute noch nicht war – und merkt es sich. */
export function oncePerDay(kind: string) {
    const today = new Date().toISOString().slice(0, 10);
    if (window.localStorage.getItem(DAY_KEY(kind)) === today) return false;
    window.localStorage.setItem(DAY_KEY(kind), today);
    return true;
}

/** Muskat lugt vom linken Rand herein, sagt einen Satz und verschwindet nach ein paar Sekunden. Fängt keine Tipps ab. */
export function MuskatCameo({ pose, text, delay = 0.6 }: { pose: MuskatPose; text: string; delay?: number }) {
    const reduceMotion = useReducedMotion();
    const [gone, setGone] = useState(false);
    useEffect(() => {
        const hello = window.setTimeout(pop, delay * 1000 + 250);
        const bye = window.setTimeout(() => setGone(true), (delay + 5.2) * 1000);
        return () => { window.clearTimeout(hello); window.clearTimeout(bye); };
    }, [delay]);
    return <AnimatePresence>
        {!gone && <motion.div className="pointer-events-none fixed bottom-[22%] left-0 z-50 flex items-end" aria-live="polite"
            exit={{ opacity: 0, transition: { duration: 0.3 } }}>
            <motion.span initial={reduceMotion ? { opacity: 0 } : { x: -130, rotate: -14 }} animate={{ x: -26, rotate: 6, opacity: 1 }} exit={{ x: -140 }}
                transition={{ type: "spring", stiffness: 260, damping: 16, delay }}>
                <MuskatFigure pose={pose} size={118} />
            </motion.span>
            <motion.p className="mb-16 -ml-5 max-w-[15rem] rounded-[1.2rem] rounded-bl-md border border-r-line bg-[#241b14] px-3.5 py-2.5 text-sm leading-5 font-semibold text-r-ink shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)]"
                initial={{ opacity: 0, scale: 0.7, x: -10 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ type: "spring", stiffness: 420, damping: 22, delay: delay + 0.35 }}
                style={{ transformOrigin: "left bottom" }}>
                {text}
            </motion.p>
        </motion.div>}
    </AnimatePresence>;
}

/** Muskat schläft am Rand. Antippen: Sie schnurrt, wacht auf und liest einen Küchentipp vor; nach einer Weile schläft sie wieder. */
export function SleepyMuskat({ className = "" }: { className?: string }) {
    const reduceMotion = useReducedMotion();
    const [tip, setTip] = useState<string | null>(null);
    const timer = useRef(0);
    useEffect(() => () => window.clearTimeout(timer.current), []);
    function wake() {
        purr();
        window.clearTimeout(timer.current);
        let next = pick(KITCHEN_TIPS);
        while (next === tip && KITCHEN_TIPS.length > 1) next = pick(KITCHEN_TIPS);
        setTip(next);
        timer.current = window.setTimeout(() => setTip(null), 9000);
    }
    return <div className={className}><div className="relative">
        <motion.button type="button" onClick={wake} whileTap={{ scale: 0.92 }} aria-label={tip ? "Noch ein Tipp von Muskat" : "Muskat schläft – antippen für einen Küchentipp"}
            className="relative block">
            <MuskatFigure pose={tip ? "liest" : "schlaeft"} size={tip ? 84 : 78} />
            {!tip && !reduceMotion && [0, 1, 2].map((z) => <motion.span key={z} aria-hidden="true" className="absolute top-2 right-2 font-display text-sm font-bold text-r-muted"
                initial={{ opacity: 0, x: 0, y: 0, scale: 0.6 }} animate={{ opacity: [0, 0.9, 0], x: [0, 8 + z * 3], y: [0, -26 - z * 4], scale: [0.6, 1 + z * 0.15] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: z * 0.8, ease: "easeOut" }}>z</motion.span>)}
        </motion.button>
        <AnimatePresence>
            {tip && <motion.p key={tip} role="status" className="absolute top-full right-0 z-20 mt-1 w-[min(18rem,78vw)] rounded-[1.2rem] rounded-tr-md border border-r-line bg-[#241b14] px-4 py-3 text-sm leading-6 text-r-ink shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)]"
                initial={{ opacity: 0, y: -6, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.96 }} style={{ transformOrigin: "right top" }}
                onClick={() => { tick(); setTip(null); }}>
                <span className="block text-[11px] font-bold tracking-[0.18em] text-[#f6c445]/80 uppercase">Muskats Tipp</span>
                {tip}
            </motion.p>}
        </AnimatePresence>
    </div></div>;
}

/** Im Profil: alles, was Muskat schon erklärt hat – antippen, und sie erklärt es beim nächsten Mal dort nochmal. */
export function MuskatReplay({ notify }: { notify: (text: string) => void }) {
    const { seen, replay } = useMuskat();
    const [again, setAgain] = useState<string[]>([]);
    const [all, setAll] = useState(false);
    // Die zuletzt freigeschalteten oben (der Katalog folgt grob der Reise); erst fünf, der Rest auf Antippen.
    const items = TUTORIALS.filter((tutorial) => seen.has(tutorial.key) || again.includes(tutorial.key)).reverse();
    const shown = all ? items : items.slice(0, 5);
    return <section className="mt-9" data-tut="muskat-erklaert">
        <SectionTitle icon={<img src={muskatSrc("hallo")} alt="" className="-my-2 h-9 w-9 object-contain" />}>Muskat erklärt</SectionTitle>
        <p className="mt-1.5 text-sm leading-6 text-r-muted">Alles, was ich dir schon gezeigt habe. Tipp auf eins, und ich erkläre es dir nochmal, sobald du wieder dort bist.</p>
        {items.length === 0
            ? <p className="mt-3 text-sm text-r-muted">Noch nichts – aber das kommt.</p>
            : <ul className="mt-2">
                {shown.map((tutorial) => {
                    const queued = again.includes(tutorial.key);
                    return <li key={tutorial.key} className="border-b border-r-line/70 last:border-b-0">
                        <button type="button" disabled={queued} onClick={() => { tick(); replay(tutorial.key); setAgain((list) => [...list, tutorial.key]); notify(`Muskat erklärt „${tutorial.title}“ beim nächsten Mal nochmal.`); }}
                            className="flex min-h-12 w-full items-center justify-between gap-3 text-left transition active:opacity-60">
                            <span className={`text-[15px] font-semibold ${queued ? "text-r-muted" : "text-r-ink"}`}>{tutorial.title}</span>
                            {queued
                                ? <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-[#f6c445]"><Check size={14} aria-hidden="true" />Beim nächsten Mal</span>
                                : <RotateCcw size={16} className="shrink-0 text-r-muted" aria-label="Nochmal erklären" />}
                        </button>
                    </li>;
                })}
            </ul>}
        {items.length > 5 && <button type="button" onClick={() => { tick(); setAll((value) => !value); }} aria-expanded={all}
            className="mt-1 flex min-h-11 items-center gap-1.5 text-sm font-semibold text-r-muted transition active:opacity-60">
            {all ? "Weniger zeigen" : `Alle ${items.length} zeigen`}<ChevronDown size={15} className={`transition-transform ${all ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>}
    </section>;
}

