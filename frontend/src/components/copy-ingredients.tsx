"use client";

import { KeyboardEvent, MouseEvent, PointerEvent, memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue, useReducedMotion } from "framer-motion";
import { Check, ClipboardCopy, LoaderCircle, Send, X } from "lucide-react";

import { useBackDismiss } from "@/lib/back-dismiss";
import { estimateWeight, keepWeight, knownWeight, weightKey, type KnownWeight } from "@/lib/cooked-weight";
import { forgeAvailable, sendToForge } from "@/lib/forge";
import { success, tick, warn } from "@/lib/haptics";
import { useOverlayFocus } from "@/lib/overlay-focus";
import { ingredientLines, scaledAmount, servingsLabel, type TextIngredient } from "@/lib/recipe-text";

type Unit = "portion" | "gram";
/** What is on the plate, in the unit it was last set in; the other number follows from the weight of a portion. */
type Plate = { unit: Unit; amount: number };

type Dish = {
    title: string; ingredients: TextIngredient[]; baseServings: number;
    /** The portions that were cooked, when they differ from the recipe: "Alles" on the ruler. */
    cookedServings?: number;
    /** The steps tell the estimate what boils down and what is poured away. */
    steps?: string[];
    /** A saved recipe: its picture goes along to Forge. */
    recipeId?: string;
    /** false: no grams, because the ingredients do not make one dish (the mixed bowl of an event). */
    weighable?: boolean;
};

const PORTION_STEP = 0.25;
const MAX_PORTIONS = 100;
const whole = (value: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 }).format(value);
const decimal = (value: number) => new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(value);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** "1.240", "0,5" or "0.5" as typed on a German keyboard. */
function parseTyped(text: string): number | null {
    const plain = /,|\.\d{3}$/.test(text) ? text.replace(/\./g, "").replace(",", ".") : text;
    const value = Number(plain.replace(/[^\d.]/g, ""));
    return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * "Zutaten kopieren", the same button for recipes, Reise and events: a sheet asks how much is on the plate, in portions or
 * in grams of the finished dish, scales the ingredients live and copies them one per line (ready for a tracker like Yazio).
 * With a Forge account under the same e-mail they also go to Forge's Home, where the meal is picked.
 */
export function CopyIngredients({ tone = "light", className = "", ...dish }: Dish & { tone?: "light" | "dark"; className?: string }) {
    const [host, setHost] = useState<Element | null>(null);
    const [open, setOpen] = useState(false);
    // Inside the Reise the sheet keeps the colours of the world, but outside moved layers, which would trap "fixed".
    const show = (event: MouseEvent<HTMLButtonElement>) => { tick(); setHost(event.currentTarget.closest(".reise") ?? document.body); setOpen(true); };
    return <>
        <button type="button" onClick={show} aria-haspopup="dialog" className={`relative inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold whitespace-nowrap ring-1 transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-caramel/40 ${tone === "dark" ? "min-h-11 text-r-accent ring-r-line active:bg-r-accent/10" : "min-h-10 text-bark ring-espresso/10 hover:bg-white hover:text-espresso active:bg-white"} ${className} hit`}>
            <ClipboardCopy size={16} strokeWidth={2.25} aria-hidden="true" />Zutaten kopieren
        </button>
        {host && createPortal(<AnimatePresence>{open && <PortionSheet key="sheet" {...dish} tone={tone} onClose={() => setOpen(false)} />}</AnimatePresence>, host)}
    </>;
}

function PortionSheet({ title, ingredients, baseServings, cookedServings, steps, recipeId, weighable = true, tone, onClose }: Dish & { tone: "light" | "dark"; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const controls = useDragControls();
    const shade = useMotionValue(1);
    const panel = useRef<HTMLDivElement>(null);
    useBackDismiss(onClose);
    useOverlayFocus(panel, onClose);
    useEffect(() => {
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = before; };
    }, []);

    const base = Math.max(1, baseServings || 1);
    const cooked = cookedServings ?? base;
    const [plate, setPlate] = useState<Plate>({ unit: "portion", amount: 1 });

    // Without a single amount (hidden by a handicap) there is nothing to weigh.
    const canWeigh = weighable && ingredients.some((item) => item.amount !== null && item.amount > 0);
    const dish = { title, servings: base, ingredients, steps };
    const [key] = useState(() => weightKey(dish));
    const [weight, setWeight] = useState<KnownWeight>(() => canWeigh ? knownWeight(key) : {});
    const [weighing, setWeighing] = useState(canWeigh && !weight.estimate);
    useEffect(() => {
        if (!weighing) return;
        let active = true;
        estimateWeight(dish).then((estimate) => { if (active) setWeight((known) => ({ ...known, estimate })); }).catch(() => undefined)
            .finally(() => { if (active) setWeighing(false); });
        return () => { active = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opened sheet
    }, []);
    const total = weight.own ?? weight.estimate ?? null;
    const perPortion = total === null ? null : total / base;

    const maxPortions = Math.min(MAX_PORTIONS, Math.max(4, 2 * Math.max(base, cooked)));
    const portions = clamp(plate.unit === "gram" && perPortion ? plate.amount / perPortion : plate.amount, 0.01, MAX_PORTIONS);
    const grams = perPortion === null ? null : plate.unit === "gram" ? plate.amount : portions * perPortion;

    const [copied, setCopied] = useState<"idle" | "copied" | "error">("idle");
    const [forge, setForge] = useState(false);
    const [sending, setSending] = useState<"idle" | "busy" | "sent">("idle");
    const [forgeError, setForgeError] = useState<string | null>(null);
    useEffect(() => {
        let active = true;
        void forgeAvailable().then((value) => { if (active) setForge(value); });
        return () => { active = false; };
    }, []);

    const listed = ingredients.filter((item) => item.name.trim());
    const text = ingredientLines(listed, portions / base);
    const change = (next: Plate) => { setPlate(next); setCopied("idle"); setSending("idle"); setForgeError(null); };
    /** The ruler changes its unit, the amount on the plate stays. */
    function switchTo(unit: Unit) {
        if (unit === plate.unit || (unit === "gram" && grams === null)) return;
        tick();
        setPlate({ unit, amount: unit === "gram" ? Math.max(1, Math.round(grams ?? 0)) : Math.max(0.01, Math.round(portions * 100) / 100) });
    }
    function weighOwn(value: number | null) {
        setWeight(keepWeight(key, { own: value === null ? undefined : value * base / cooked }));
        // Grams set by hand cannot outlive the weight they were measured with.
        if (value === null && !weight.estimate) setPlate({ unit: "portion", amount: Math.round(portions * 100) / 100 });
        setCopied("idle"); setSending("idle"); setForgeError(null);
    }

    async function copy() {
        try { await navigator.clipboard.writeText(text); success(); setCopied("copied"); }
        catch { warn(); setCopied("error"); }
    }
    async function toForge() {
        tick(); setSending("busy"); setForgeError(null);
        try { await sendToForge({ title, servings: base, portions, ingredients, recipeId }); success(); setSending("sent"); }
        catch (caught) { warn(); setSending("idle"); setForgeError(caught instanceof Error ? caught.message : "Senden an Forge hat nicht geklappt."); }
    }

    const exact = weight.own !== undefined;
    const action = "flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[15px] font-bold whitespace-nowrap transition active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-r-accent/50";
    const strong = "bg-r-accent text-r-on-accent shadow-[0_14px_30px_-14px_var(--r-accent)]";
    const quiet = "border border-r-line bg-r-surface text-r-ink";
    const notice = forgeError ?? (copied === "error" ? "Kopieren hat nicht geklappt. Markiere die Zutaten oben und kopiere sie von Hand." : null);

    return <motion.div className={`fixed inset-0 z-[90] ${tone === "light" ? "reise-hell" : ""}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.button type="button" aria-label="Schließen" tabIndex={-1} onClick={onClose} style={{ opacity: shade }} className="absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
        <motion.div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Zutaten kopieren"
            className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[92dvh] max-w-xl flex-col overflow-hidden rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised text-r-ink shadow-2xl outline-none"
            initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 36 }}
            drag="y" dragListener={false} dragControls={controls} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDrag={(_, info) => shade.set(1 - clamp(info.offset.y / 400, 0, 1))}
            onDragEnd={(_, info) => { if (info.offset.y > 80 || info.velocity.y > 500) onClose(); else animate(shade, 1, { duration: 0.2 }); }}>
            <div className="shrink-0 cursor-grab touch-none px-5 pt-3 select-none active:cursor-grabbing" onPointerDown={(event) => controls.start(event)}>
                <span className="mx-auto block h-1.5 w-10 rounded-full bg-r-line" aria-hidden="true" />
                <div className="mt-3 flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="font-display text-2xl leading-tight font-semibold">Wie viel isst du?</h2>
                        <p className="mt-0.5 truncate text-sm text-r-muted">{title}</p>
                    </div>
                    <button type="button" onPointerDown={(event) => event.stopPropagation()} onClick={onClose} aria-label="Schließen" className="relative -mr-2 grid h-10 w-10 shrink-0 place-items-center rounded-full text-r-muted transition active:scale-90 active:bg-r-surface hit"><X size={19} aria-hidden="true" /></button>
                </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="mt-5 flex items-start justify-center gap-1 px-5" role="group" aria-label="Menge auf dem Teller">
                    <Reading value={portions} text={decimal(portions)} label={portions === 1 ? "Portion" : "Portionen"} name="Portionen" active={plate.unit === "portion"}
                        onPick={() => switchTo("portion")} onType={(value) => change({ unit: "portion", amount: clamp(value, 0.01, MAX_PORTIONS) })} />
                    {canWeigh && <>
                        <span className="pt-3 font-display text-3xl text-r-muted/70" aria-hidden="true">{exact ? "=" : "≈"}</span>
                        <Reading value={grams} text={grams === null ? "–" : whole(grams)} label="Gramm" name="Gramm" active={plate.unit === "gram"} loading={weighing && grams === null}
                            onPick={() => switchTo("gram")} onType={(value) => change({ unit: "gram", amount: clamp(value, 1, MAX_PORTIONS * (perPortion ?? 1)) })} />
                    </>}
                </div>
                {plate.unit === "gram" && perPortion
                    ? <Ruler key={`gram-${Math.round(perPortion)}`} step={gramStep(perPortion, maxPortions * perPortion)} width={9} major={10} max={maxPortions * perPortion} mark={cooked * perPortion} value={plate.amount}
                        label={whole} spoken={(value) => `${whole(value)} Gramm`} onChange={(amount) => change({ unit: "gram", amount })} />
                    : <Ruler key="portion" step={PORTION_STEP} width={15} major={4} max={maxPortions} mark={cooked} value={portions}
                        label={whole} spoken={servingsLabel} onChange={(amount) => change({ unit: "portion", amount })} />}
                {canWeigh && <Scale weighing={weighing} total={total === null ? null : total * cooked / base} own={exact} onWeigh={weighOwn} />}

                <ul className="mt-5 border-t border-r-line px-5 pb-4" aria-label={`Zutaten für ${servingsLabel(portions)}`}>
                    {listed.map((item, index) => <li key={`${index}-${item.name}`} className="flex gap-4 border-b border-r-line/70 py-2.5 text-[15px] leading-6 last:border-b-0">
                        <span className="w-24 shrink-0 text-right font-semibold break-words text-r-accent tabular-nums">{scaledAmount(item, portions / base)}</span>
                        <span className="min-w-0 break-words">{item.name.trim()}</span>
                    </li>)}
                </ul>
            </div>

            <div className="shrink-0 border-t border-r-line px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                {notice ? <p role="alert" className="mb-2.5 text-center text-sm leading-5 text-balance text-r-exam">{notice}</p>
                    : sending === "sent" && <p role="status" className="mb-2.5 text-center text-sm leading-5 text-balance text-r-muted">Wartet in Forge oben auf Home. Dort wählst du die Mahlzeit.</p>}
                <div className="flex gap-2.5">
                    <button type="button" onClick={copy} disabled={!text} className={`${action} ${forge ? quiet : strong} disabled:opacity-50`}>
                        {copied === "copied" ? <Check size={18} aria-hidden="true" /> : <ClipboardCopy size={17} aria-hidden="true" />}<span aria-live="polite">{copied === "copied" ? "Kopiert" : "Kopieren"}</span>
                    </button>
                    {forge && <button type="button" onClick={toForge} disabled={!text || sending !== "idle"} aria-busy={sending === "busy"} className={`${action} ${sending === "sent" ? "border border-r-accent/50 bg-r-accent/15 text-r-ink" : strong}`}>
                        {sending === "sent" ? <Check size={18} aria-hidden="true" /> : sending === "busy" ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
                        {sending === "sent" ? "In Forge" : sending === "busy" ? "Sende …" : "An Forge"}
                    </button>}
                </div>
            </div>
        </motion.div>
    </motion.div>;
}

/** One of the two big numbers: tapping the number types it, tapping its name puts it on the ruler. */
function Reading({ value, text, label, name, active, loading = false, onPick, onType }: {
    value: number | null; text: string; label: string; name: string; active: boolean; loading?: boolean; onPick: () => void; onType: (value: number) => void;
}) {
    const [draft, setDraft] = useState<string | null>(null);
    const fresh = useRef(false);
    const shown = draft ?? text;
    return <div className="flex w-34 min-w-0 flex-col items-center">
        {loading
            ? <span className="flex h-15 items-center" role="status" aria-label="Das Gewicht wird geschätzt"><span className="block h-9 w-20 rounded-xl bg-r-line motion-safe:animate-shimmer" /></span>
            : <input type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off" aria-label={name} value={shown} disabled={value === null}
                // The first digit replaces the number. The tap that brings the focus sets the caret afterwards, so it selects once more.
                onFocus={(event) => { onPick(); setDraft(text); fresh.current = true; event.currentTarget.select(); }}
                onClick={(event) => { if (fresh.current) event.currentTarget.select(); fresh.current = false; }}
                onChange={(event) => { fresh.current = false; setDraft(event.target.value); const typed = parseTyped(event.target.value); if (typed !== null) onType(typed); }}
                onBlur={() => setDraft(null)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                // Inline, because phones get 16px for every field from globals.css.
                style={{ fontSize: shown.length > 5 ? "2.25rem" : "3.25rem" }}
                className={`h-15 w-full rounded-xl bg-transparent text-center font-display leading-none font-semibold tracking-[-0.02em] tabular-nums caret-r-accent outline-none transition-colors duration-200 focus:bg-r-surface disabled:opacity-60 ${active ? "text-r-ink" : "text-r-muted"}`} />}
        <button type="button" onClick={onPick} disabled={value === null} aria-pressed={active} aria-label={`${name} am Lineal einstellen`}
            className={`relative mt-0.5 px-1 pb-1.5 text-[13px] font-semibold transition-colors ${active ? "text-r-accent" : "text-r-muted"} hit`}>
            {label}{active && <motion.span layoutId="portion-unit" className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-r-accent" transition={{ type: "spring", stiffness: 500, damping: 38 }} aria-hidden="true" />}
        </button>
    </div>;
}

/** Fine enough for one portion, but never more than a few hundred lines for the whole pot. */
const gramStep = (perPortion: number, max: number) => [1, 2, 5, 10, 20, 50, 100, 200, 500].find((step) => step >= perPortion / 50 && max / step <= 500) ?? 1000;

/**
 * A ruler under a fixed needle, moved by scrolling: momentum and snapping come from the phone itself. Only a scroll by hand
 * sets the value; a typed value moves the ruler without being rounded to its lines.
 */
function Ruler({ step, width, major, max, mark, value, label, spoken, onChange }: {
    step: number; width: number; major: number; max: number; mark: number; value: number; label: (value: number) => string; spoken: (value: number) => string; onChange: (value: number) => void;
}) {
    const reduceMotion = useReducedMotion();
    const track = useRef<HTMLDivElement>(null);
    const byHand = useRef(false);
    const emitted = useRef<number | null>(null);
    const placed = useRef(false);
    const lastTick = useRef(0);
    const mouse = useRef<{ x: number; left: number; moved: boolean } | null>(null);
    const count = Math.max(1, Math.round(max / step));
    const valueAt = (index: number) => (clamp(index, 0, count - 1) + 1) * step;

    useLayoutEffect(() => {
        const element = track.current;
        if (!element || emitted.current === value) return;
        emitted.current = null;
        byHand.current = false;
        element.scrollTo({ left: (value / step - 1) * width, behavior: placed.current && !reduceMotion ? "smooth" : "instant" });
        placed.current = true;
    }, [value, step, width, reduceMotion]);

    function onScroll() {
        const element = track.current;
        if (!element || !byHand.current) return;
        const next = valueAt(Math.round(element.scrollLeft / width));
        if (next === (emitted.current ?? value)) return;
        emitted.current = next;
        // A quick swipe passes many lines; a phone cannot buzz for each of them.
        const now = performance.now();
        if (now - lastTick.current > 40) { lastTick.current = now; tick(); }
        onChange(next);
    }
    function jump(to: number) { if (to !== value) { tick(); onChange(to); } }
    function onKeyDown(event: KeyboardEvent) {
        const move = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: major, PageDown: -major }[event.key];
        if (move === undefined) return;
        event.preventDefault();
        jump(valueAt(Math.round(value / step) - 1 + move));
    }
    // A mouse cannot swipe: it drags the ruler, or clicks a line.
    function onPointerDown(event: PointerEvent<HTMLDivElement>) {
        byHand.current = true;
        if (event.pointerType !== "mouse") return;
        mouse.current = { x: event.clientX, left: event.currentTarget.scrollLeft, moved: false };
        event.currentTarget.setPointerCapture(event.pointerId);
    }
    function onPointerMove(event: PointerEvent<HTMLDivElement>) {
        const from = mouse.current;
        if (!from || !(event.buttons & 1)) return;
        if (Math.abs(event.clientX - from.x) > 4) from.moved = true;
        if (from.moved) event.currentTarget.scrollLeft = from.left - (event.clientX - from.x);
    }
    function onClick(event: MouseEvent<HTMLDivElement>) {
        const moved = mouse.current?.moved;
        mouse.current = null;
        if (moved) return;
        const box = event.currentTarget.getBoundingClientRect();
        jump(valueAt(Math.round((event.currentTarget.scrollLeft + event.clientX - box.left - box.width / 2) / width)));
    }

    return <div className="relative mt-4 motion-safe:animate-fade-in">
        <div ref={track} role="slider" tabIndex={0} aria-label="Menge auf dem Teller" aria-valuemin={step} aria-valuemax={count * step} aria-valuenow={value} aria-valuetext={spoken(value)}
            onScroll={onScroll} onWheel={() => { byHand.current = true; }} onTouchStart={() => { byHand.current = true; }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onClick={onClick} onKeyDown={onKeyDown}
            className="relative flex h-19 cursor-grab snap-x snap-mandatory items-start overflow-x-auto overscroll-x-contain outline-none select-none [mask-image:linear-gradient(to_right,transparent,black_22%,black_78%,transparent)] [scrollbar-width:none] focus-visible:bg-r-surface active:cursor-grabbing [&::-webkit-scrollbar]:hidden">
            <Lines count={count} step={step} width={width} major={major} mark={clamp(Math.round(mark / step), 1, count)} label={label} />
        </div>
        <span aria-hidden="true" className="pointer-events-none absolute top-0 left-1/2 h-12 w-[3px] -translate-x-1/2 rounded-full bg-r-accent shadow-[0_0_14px_var(--r-accent)]" />
    </div>;
}

/** The lines of the ruler, drawn once: up to 500 of them, while the numbers change with every step. */
const Lines = memo(function Lines({ count, step, width, major, mark, label }: { count: number; step: number; width: number; major: number; mark: number; label: (value: number) => string }) {
    const side = <span aria-hidden="true" className="shrink-0" style={{ width: `calc(50% - ${width / 2}px)` }} />;
    return <>
        {side}
        {Array.from({ length: count }, (_, position) => {
            const line = position + 1;
            const all = line === mark;
            const big = line % major === 0;
            // "Alles" needs room: a number right beside it gives way.
            const text = all ? "Alles" : big && Math.abs(line - mark) * width > 40 ? label(line * step) : null;
            return <span key={line} aria-hidden="true" className="relative flex h-full shrink-0 snap-center justify-center" style={{ width }}>
                <span className={`mt-1 block w-0.5 rounded-full ${all ? "h-9 bg-r-accent" : big ? "h-8 bg-r-ink/55" : line % (major / 2) === 0 ? "h-6 bg-r-ink/30" : "h-4 bg-r-ink/20"}`} />
                {text && <span className={`absolute top-12 left-1/2 -translate-x-1/2 text-xs whitespace-nowrap tabular-nums ${all ? "font-bold text-r-accent" : "font-medium text-r-muted"}`}>{text}</span>}
            </span>;
        })}
        {side}
    </>;
});

/** What everything weighs together: estimated by Crave, or put on the scale by the user, which makes the grams exact. */
function Scale({ weighing, total, own, onWeigh }: { weighing: boolean; total: number | null; own: boolean; onWeigh: (value: number | null) => void }) {
    const [draft, setDraft] = useState<string | null>(null);
    const typed = draft === null ? null : parseTyped(draft);
    const link = "relative font-semibold text-r-accent underline decoration-r-accent/40 underline-offset-4 transition active:opacity-60 hit";
    if (draft !== null) return <form onSubmit={(event) => { event.preventDefault(); if (typed === null) return; success(); onWeigh(typed); setDraft(null); }} className="mt-1 flex items-center justify-center gap-2 px-5 text-sm">
        <label className="flex items-center gap-2 text-r-muted">Alles zusammen wiegt
            <span className="flex items-baseline gap-1 border-b border-r-accent text-r-ink"><input autoFocus type="text" inputMode="numeric" enterKeyHint="done" autoComplete="off" value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="Gewicht des ganzen Gerichts in Gramm" className="w-16 bg-transparent py-1 text-right text-base font-semibold tabular-nums outline-none" />g</span></label>
        <button type="submit" disabled={typed === null} aria-label="Gewicht übernehmen" className="relative grid h-9 w-9 shrink-0 place-items-center rounded-full bg-r-accent text-r-on-accent transition active:scale-90 disabled:opacity-40 hit"><Check size={17} aria-hidden="true" /></button>
    </form>;
    return <p className="mt-1 px-5 text-center text-sm leading-6 text-balance text-r-muted">
        {total !== null
            ? own ? <>Alles zusammen wiegt {whole(total)} g, von dir gewogen. <button type="button" onClick={() => { tick(); onWeigh(null); }} className={link}>Wieder schätzen</button></>
                : <>Fertig gekocht wiegt alles etwa {whole(total)} g. <button type="button" onClick={() => { tick(); setDraft(""); }} className={link}>Selbst wiegen</button></>
            : weighing ? "Crave schätzt, was das fertige Gericht wiegt …"
                : <>Das Gewicht lässt sich gerade nicht schätzen. <button type="button" onClick={() => { tick(); setDraft(""); }} className={link}>Selbst wiegen</button></>}
    </p>;
}
