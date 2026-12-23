"use client";
/* eslint-disable @next/next/no-img-element -- Fotos und Zutatenbilder sind Data-URLs */

import { ChangeEvent, FormEvent, MouseEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Camera, Check, ChefHat, Clock, LoaderCircle, MessageCircle, SendHorizontal, Star, Users, X } from "lucide-react";

import { DishPicture } from "@/components/event-show";
import { HandicapIcon } from "@/components/handicap-icons";
import { useWakeLock } from "@/components/recipe-cooking";
import { ARCH } from "@/components/reise-reveal";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { BackButton, DiveLayer, MetaLine, Point, ease, tint } from "@/components/reise-ui";
import { useBackDismiss } from "@/lib/back-dismiss";
import { SceneKey } from "@/lib/enthuellung";
import { EventDetail, JudgedDish, formatAmount } from "@/lib/events";
import { pop, success, tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { useOverlayFocus } from "@/lib/overlay-focus";

/** Die Küche am Kochtag: jedes Gericht ein Teller auf dem Weg durchs Menü, antippen taucht hinein (wie eine Station der Reise). */

export type KitchenDish = {
    id: string; category: string; title: string; description: string; image: string | null; minutes: number; servings: number; scene: SceneKey;
    ingredients: { name: string; amount: number | null; unit: string; image: string | null }[];
    judged: JudgedDish;
};
export type DishState = "sealed" | "cooking" | "judging" | "judged";
export type Chat = { role: "user" | "cook"; text: string };

const ROW = 232;

/** Strafpunkte als Wachssiegel auf dem Tellerrand; ohne Strafpunkte golden mit Stern. */
function PenaltySeal({ value }: { value: number }) {
    const good = value <= 0;
    return <motion.span className={`absolute -right-1 -bottom-1 grid h-14 w-14 place-items-center rounded-full font-display text-2xl font-semibold ring-4 ${good ? "bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#c98a12_70%)] text-[#4a2f05] ring-[#c98a12]/35" : "bg-[radial-gradient(circle_at_35%_30%,#e0525a,#8e1a22_72%)] text-white ring-[#8e1a22]/35"}`}
        initial={{ scale: 2.6, opacity: 0, rotate: 30 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ type: "spring", stiffness: 480, damping: 21, delay: 0.35 }} aria-hidden="true">
        {value === 0 ? <Star size={24} fill="currentColor" /> : value < 0 ? `−${Math.abs(value)}` : value}
    </motion.span>;
}

export function KitchenTable({ dishes, states, handedIn, players, tone, onOpen, children }: {
    dishes: KitchenDish[]; states: Record<string, DishState>; handedIn: (id: string) => number; players: number; tone: string; onOpen: (id: string, origin: Point) => void; children?: ReactNode;
}) {
    const reduceMotion = useReducedMotion();
    const x = (index: number) => dishes.length === 1 ? 50 : index % 2 ? 71 : 29;
    const height = dishes.length * ROW + 24;
    const path = dishes.map((_, index) => {
        const y = 96 + index * ROW;
        if (index === 0) return `M${x(0)} ${y}`;
        // Seitlich aus dem Teller heraus und von oben in den nächsten: so läuft der Weg nie durch die Beschriftung.
        return `C${x(index)} ${y - ROW} ${x(index)} ${y - ROW * 0.7} ${x(index)} ${y}`;
    }).join(" ");
    function open(event: MouseEvent<HTMLButtonElement>, id: string) {
        const rect = event.currentTarget.getBoundingClientRect();
        onOpen(id, { x: rect.left + rect.width / 2, y: rect.top + Math.min(rect.height, rect.width) / 2 });
    }
    return <div>
        <div className="relative" style={{ height }}>
            <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <path d={path} fill="none" stroke="var(--r-line)" strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                <motion.path d={path} fill="none" stroke="var(--r-accent)" strokeWidth="3" strokeDasharray="1 11" strokeLinecap="round" vectorEffect="non-scaling-stroke" initial={{ opacity: 0 }} animate={{ opacity: 0.85 }} transition={{ duration: 0.8, delay: 0.3 }} />
            </svg>
            <ul>{dishes.map((dish, index) => {
                const state = states[dish.id];
                const status = state === "sealed" ? "Noch geheim" : state === "judging" ? "Die Jury probiert" : state === "judged" ? "" : handedIn(dish.id) ? `${handedIn(dish.id)} von ${players} abgegeben` : "Wird gekocht";
                return <motion.li key={dish.id} className="absolute w-1/2 -translate-x-1/2" style={{ left: `${x(index)}%`, top: index * ROW + 8 }} initial={reduceMotion ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.12 + index * 0.12, type: "spring", stiffness: 260, damping: 19 }}>
                    <button type="button" onClick={(event) => open(event, dish.id)} className="group block w-full text-center [-webkit-touch-callout:none] outline-none select-none" aria-label={`${dish.category}: ${state === "sealed" ? "noch geheim" : dish.title}${state === "judged" ? `, ${dish.judged.penalty} Strafpunkte` : ""}`}>
                        <span className="relative mx-auto block h-36 w-36 transition-transform duration-200 ease-out group-active:scale-[0.93]">
                            {state === "sealed"
                                ? <>
                                    <span className="absolute inset-0 rounded-full border border-r-line shadow-[0_22px_36px_-16px_rgba(0,0,0,0.95)] group-focus-visible:ring-4 group-focus-visible:ring-r-accent" style={{ background: `radial-gradient(circle at 50% 30%, ${tint(tone, 46)}, var(--r-raised) 78%)` }} />
                                    <span className="absolute inset-[15%] block"><RevealObject scene={dish.scene} heat={0.2} open={false} tone={tone} /></span>
                                </>
                                : <>
                                    {state === "cooking" && !reduceMotion && <motion.span aria-hidden="true" className="absolute inset-0 rounded-full" style={{ boxShadow: "0 0 34px 2px var(--r-accent)" }} animate={{ opacity: [0.25, 0.75, 0.25] }} transition={{ duration: 2.4, repeat: Infinity, delay: index * 0.4 }} />}
                                    <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#f3efe6_60%,#cfc5b0_100%)] shadow-[0_22px_36px_-16px_rgba(0,0,0,0.95)] group-focus-visible:ring-4 group-focus-visible:ring-r-accent" />
                                    <span className="absolute inset-[7px] overflow-hidden rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]"><DishPicture dish={dish} tone={tone} /></span>
                                    {state === "judging" && <span className="absolute inset-[7px] grid place-items-center rounded-full bg-black/45"><LoaderCircle size={28} className="animate-spin text-white" aria-hidden="true" /></span>}
                                    {state === "judged" && <PenaltySeal value={dish.judged.penalty} />}
                                </>}
                        </span>
                        <span className="mt-2.5 block text-sm text-r-muted">{dish.category}</span>
                        {state !== "sealed" && <span lang="de" className={`mt-0.5 line-clamp-3 font-display text-[1.05rem] leading-[1.18] font-semibold text-balance break-words text-r-ink ${dish.title.split(/[\s-]+/).some((word) => word.length > 18) ? "hyphens-auto" : ""}`}>{dish.title}</span>}
                        {status && <span className={`mt-1 block text-sm ${state === "sealed" ? "text-r-ink" : "font-semibold text-r-accent"}`}>{status}</span>}
                    </button>
                </motion.li>;
            })}</ul>
        </div>
        {children}
    </div>;
}

/** Eine eigene Seite pro Gericht: Zutaten zum Abhaken, unten fest die Chat-Blase und „Fertig gekocht“. */
export function DishPage({ dish, number, total, origin, radius, tone, state, photo, taste, handicaps, chat, tips, partner, onAsk, onHandIn, onWatch, onClose }: {
    dish: KitchenDish; number: number; total: number; origin: Point; radius: number; tone: string; state: DishState; photo: string | null; taste: number | null;
    handicaps: EventDetail["handicaps"]; chat: Chat[]; tips: number; partner: string;
    onAsk: (question: string) => void; onHandIn: (photo: string, taste: number) => void; onWatch: () => void; onClose: () => void;
}) {
    const root = useRef<HTMLDivElement>(null);
    const [scrolled, setScrolled] = useState(false);
    const [checked, setChecked] = useState<Set<number>>(new Set());
    const [sheet, setSheet] = useState<"chat" | "submit" | null>(null);
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    useWakeLock(checked.size > 0 && state === "cooking");
    useEffect(() => {
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = before; };
    }, []);
    function toggle(index: number) {
        const next = new Set(checked);
        if (next.has(index)) next.delete(index); else next.add(index);
        if (next.size === dish.ingredients.length) success(); else tick();
        setChecked(next);
    }
    const show = (delay: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.5, ease } });
    return <motion.div ref={root} tabIndex={-1} className="fixed inset-0 z-[60] outline-none" role="dialog" aria-modal="true" aria-label={dish.title}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${tint(tone, 34)}, var(--r-bg) 55%)`} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 12)} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.28, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto w-full max-w-2xl">
                <div className={`sticky top-0 z-10 flex items-center gap-3 border-b px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
                    <BackButton onClose={() => { tick(); onClose(); }} label="Zurück zur Küche" />
                    <span className="min-w-0 flex-1 truncate pr-14 text-center text-sm font-semibold text-r-muted">{scrolled ? dish.title : total > 1 ? `Gericht ${number} von ${total}` : dish.category}</span>
                </div>
                <div className="px-5 pb-40">
                    <motion.div {...show(0.05)} className="relative mt-1 aspect-[4/3] overflow-hidden rounded-[2rem] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]"><DishPicture dish={dish} tone={tone} /></motion.div>
                    <motion.div {...show(0.12)}>
                        <p className="mt-6 text-sm font-semibold text-r-accent">{dish.category}</p>
                        <h1 lang="de" className="mt-1 font-display text-[2.3rem] leading-[1.05] font-semibold tracking-[-0.01em] text-balance break-words hyphens-auto text-r-ink">{dish.title}</h1>
                        {dish.description && <p className="mt-3 text-[15px] leading-7 text-r-muted">{dish.description}</p>}
                        <MetaLine className="mt-3 text-r-ink/85" items={[<><Clock size={14} className="text-r-accent" aria-hidden="true" />{dish.minutes} Min.</>, <><Users size={14} className="text-r-accent" aria-hidden="true" />{dish.servings} {dish.servings === 1 ? "Portion" : "Portionen"}</>]} />
                    </motion.div>

                    {handicaps.length > 0 && <motion.section {...show(0.18)} className="mt-8">
                        <h2 className="font-display text-2xl font-semibold text-r-ink">Das macht es euch schwer</h2>
                        <ul className="mt-2">{handicaps.map((entry) => <li key={entry.handicap} className="flex items-start gap-3.5 border-b border-r-line/70 py-3.5 last:border-b-0">
                            <HandicapIcon id={entry.handicap} tier={entry.tier} title={entry.title} size={20} className="h-12 w-12" />
                            <span className="min-w-0"><span className="block text-[15px] font-semibold text-r-ink">{entry.title}</span>{entry.description && <span className="mt-0.5 block text-sm leading-6 text-r-muted">{entry.description}</span>}</span>
                        </li>)}</ul>
                    </motion.section>}

                    <motion.section {...show(0.22)} className="mt-8">
                        <h2 className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Zutaten<span className="font-sans text-sm font-normal text-r-muted tabular-nums">{checked.size ? `${checked.size} von ${dish.ingredients.length}` : dish.ingredients.length}</span></h2>
                        <ul className="mt-1">{dish.ingredients.map((item, index) => {
                            const done = checked.has(index);
                            return <li key={`${item.name}-${index}`} className="border-b border-r-line/70 last:border-b-0">
                                <button type="button" onClick={() => toggle(index)} role="checkbox" aria-checked={done} className="flex min-h-[4.25rem] w-full items-center gap-3.5 py-2 text-left transition active:opacity-70">
                                    <span className={`relative block h-[3.25rem] w-11 shrink-0 overflow-hidden bg-r-raised transition duration-300 ${ARCH} ${done ? "opacity-45 grayscale" : ""}`}>{item.image ? <img src={item.image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center font-display text-xl text-r-ink/40">{item.name.slice(0, 1)}</span>}</span>
                                    <span className="min-w-0 flex-1 text-[16px] leading-snug"><span className={`strike ${done ? "text-r-muted/60" : "text-r-ink"}`} data-checked={done}>{item.name}</span></span>
                                    <span className={`shrink-0 text-sm font-medium tabular-nums ${done ? "text-r-muted/50" : "text-r-muted"}`}>{formatAmount(item.amount, item.unit)}</span>
                                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ring-2 transition-colors ${done ? "bg-r-accent text-r-on-accent ring-r-accent" : "ring-r-line"}`} aria-hidden="true">{done && <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 22 }}><Check size={14} strokeWidth={3} /></motion.span>}</span>
                                </button>
                            </li>;
                        })}</ul>
                    </motion.section>

                    <motion.section {...show(0.28)} className="mt-9">
                        <h2 className="font-display text-2xl font-semibold text-r-ink">Kein Rezept, keine Schritte</h2>
                        <p className="mt-2 text-[15px] leading-7 text-r-muted">Wie es geht, findet ihr selbst heraus. Wenn ihr feststeckt, fragt die Küche über die Sprechblase unten.</p>
                    </motion.section>
                </div>
            </div>
        </motion.div>
        <motion.div className="fixed inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,var(--r-bg)_60%,transparent)] px-5 pt-8 pb-[calc(1rem+env(safe-area-inset-bottom))]" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: { delay: 0.35, duration: 0.45, ease } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto flex max-w-2xl gap-2">
                <button type="button" onClick={() => { tick(); setSheet("chat"); }} aria-label={tips ? `Die Küche fragen, ${tips} ${tips === 1 ? "Tipp" : "Tipps"} bisher` : "Die Küche fragen"} className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90">
                    <MessageCircle size={20} aria-hidden="true" />{tips > 0 && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#d8443f] px-1 text-[11px] font-bold text-white tabular-nums">{tips}</span>}
                </button>
                <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={state === "judging"} onClick={() => { tick(); if (state === "judged") onWatch(); else setSheet("submit"); }}
                    className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition ${state === "cooking" ? "bg-r-accent text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]" : "border border-r-accent/60 bg-r-raised text-r-ink"}`}>
                    {state === "judged" ? "Urteil ansehen" : state === "judging" ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Die Jury probiert …</> : <><ChefHat size={19} aria-hidden="true" />Fertig gekocht</>}
                </motion.button>
            </div>
        </motion.div>
        <AnimatePresence>
            {sheet === "chat" && <KitchenChat key="chat" dish={dish.title} chat={chat} open={state === "cooking"} onAsk={onAsk} onClose={() => setSheet(null)} />}
            {sheet === "submit" && <HandIn key="submit" dish={dish.title} sample={photo} sampleTaste={taste} partner={partner} onClose={() => setSheet(null)} onDone={(image, value) => { setSheet(null); onHandIn(image, value); }} />}
        </AnimatePresence>
    </motion.div>;
}

const STARTERS = ["Womit fangen wir an?", "Wie heiß muss der Ofen sein?", "Woran sehen wir, dass es fertig ist?"];

/** Fragen zu genau diesem Gericht. Anders als in der Reise kostet hier jede Antwort. */
function KitchenChat({ dish, chat, open, onAsk, onClose }: { dish: string; chat: Chat[]; open: boolean; onAsk: (question: string) => void; onClose: () => void }) {
    const reduceMotion = useReducedMotion();
    const root = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const [text, setText] = useState("");
    const waiting = chat[chat.length - 1]?.role === "user";
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" }); }, [chat.length, reduceMotion]);
    function send(question: string, event?: FormEvent) {
        event?.preventDefault();
        if (!question.trim() || waiting) return;
        tick();
        onAsk(question.trim());
        setText("");
    }
    return <motion.div className="fixed inset-0 z-[66] flex items-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Schließen" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
        <motion.div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Die Küche fragen" className="relative mx-auto flex h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised shadow-2xl outline-none" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <div className="flex items-center gap-3 border-b border-r-line px-4 py-3">
                <span className="relative grid h-12 w-12 shrink-0 place-items-end overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-accent)_70%,white),var(--r-accent))]"><img src="/reise/jury/cut/kuechenchef.webp" alt="" className="h-11 w-11 object-contain object-bottom" /></span>
                <span className="min-w-0 flex-1"><span className="block font-display text-lg leading-tight font-semibold text-r-ink">Die Küche fragen</span><span className="block truncate text-sm text-r-muted">{dish}</span></span>
                <button type="button" onClick={onClose} aria-label="Schließen" className="relative grid h-10 w-10 place-items-center rounded-full text-r-muted hit"><X size={18} aria-hidden="true" /></button>
            </div>
            <div ref={list} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
                {chat.length === 0 && <div className="py-3">
                    <p className="text-center text-[15px] leading-6 text-balance text-r-muted">Jede Antwort kostet euer Team <span className="font-semibold text-[#ff8f86]">einen Strafpunkt</span>.</p>
                    {open && <ul className="mt-4">{STARTERS.map((starter) => <li key={starter}><button type="button" onClick={() => send(starter)} className="flex w-full items-center gap-2.5 border-b border-r-line/60 py-3.5 text-left text-[15px] text-r-ink transition active:opacity-60"><MessageCircle size={16} className="shrink-0 text-r-accent" aria-hidden="true" />{starter}</button></li>)}</ul>}
                </div>}
                {chat.map((entry, index) => <motion.div key={index} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex flex-col ${entry.role === "user" ? "items-end" : "items-start"}`}>
                    <p className={`max-w-[84%] rounded-[1.3rem] px-4 py-2.5 text-[15px] leading-6 whitespace-pre-line ${entry.role === "user" ? "rounded-br-md bg-r-accent text-r-on-accent" : "rounded-bl-md border border-r-line bg-r-surface text-r-ink"}`}>{entry.text}</p>
                    {entry.role === "cook" && <span className="mt-1 ml-2 text-[13px] font-semibold text-[#ff8f86]">+1 Strafpunkt</span>}
                </motion.div>)}
                {waiting && <div className="flex w-fit gap-1.5 rounded-[1.3rem] rounded-bl-md border border-r-line bg-r-surface px-4 py-3.5 text-r-muted" role="status" aria-label="Die Küche antwortet">{[0, 1, 2].map((dot) => <motion.span key={dot} className="h-1.5 w-1.5 rounded-full bg-current" animate={reduceMotion ? undefined : { y: [0, -3, 0] }} transition={{ duration: 0.7, repeat: Infinity, delay: dot * 0.15 }} />)}</div>}
            </div>
            {open && <form onSubmit={(event) => send(text, event)} className="flex items-end gap-2 border-t border-r-line px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                <textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={600} rows={1} placeholder="Deine Frage …" aria-label="Deine Frage" onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); send(text); } }}
                    className="max-h-32 min-h-12 flex-1 resize-none rounded-[1.4rem] border border-r-line bg-r-surface px-4 py-3 text-base leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
                <button type="submit" disabled={!text.trim() || waiting} aria-label="Frage stellen, kostet einen Strafpunkt" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-r-accent text-r-on-accent transition active:scale-90 disabled:opacity-40"><SendHorizontal size={18} aria-hidden="true" /></button>
            </form>}
        </motion.div>
    </motion.div>;
}

const TASTES = ["ungenießbar", "schlecht", "mäßig", "geht so", "okay", "ordentlich", "gut", "sehr gut", "hervorragend", "grandios"];

/** Die Abgabe: ein Foto vom Teller und wie es geschmeckt hat. */
function HandIn({ dish, sample, sampleTaste, partner, onDone, onClose }: { dish: string; sample: string | null; sampleTaste: number | null; partner: string; onDone: (photo: string, taste: number) => void; onClose: () => void }) {
    const root = useRef<HTMLDivElement>(null);
    const [photo, setPhoto] = useState<string | null>(sample);
    const [taste, setTaste] = useState(sampleTaste ?? 0);
    const [error, setError] = useState("");
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    async function pick(event: ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try { setPhoto(await compressImage(file, 1280)); pop(); setError(""); } catch (caught) { warn(); setError(caught instanceof Error ? caught.message : "Das Foto ging nicht."); }
    }
    const missing = !photo ? "Erst ein Foto" : !taste ? "Wie hat es geschmeckt?" : "";
    return <motion.div ref={root} tabIndex={-1} className="fixed inset-0 z-[66] flex flex-col bg-r-bg outline-none" role="dialog" aria-modal="true" aria-label="Abgabe" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.45, ease }}>
        <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
            <button type="button" onClick={onClose} aria-label="Abgabe schließen" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90"><X size={20} aria-hidden="true" /></button>
            <p className="min-w-0 truncate text-sm font-semibold text-r-muted">{dish}</p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className="mx-auto max-w-xl px-5 pb-6">
            <h2 className="mt-2 font-display text-[2rem] leading-tight font-semibold text-r-ink">Zeig der Jury deinen Teller</h2>
            <label className="relative mt-4 flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-r-line bg-r-surface text-sm font-semibold text-r-muted transition focus-within:ring-4 focus-within:ring-r-accent/30 active:scale-[0.99]">
                {photo
                    ? <><img src={photo} alt="Dein Teller" className="absolute inset-0 h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1.5 bg-[linear-gradient(to_top,rgba(0,0,0,0.7),transparent)] px-4 pt-10 pb-3 text-sm text-white"><Camera size={15} aria-hidden="true" />Foto ändern</span></>
                    : <span className="flex flex-col items-center gap-3"><span className="grid h-16 w-16 place-items-center rounded-full bg-r-accent text-r-on-accent"><Camera size={28} aria-hidden="true" /></span>Foto aufnehmen oder auswählen</span>}
                <input type="file" accept="image/*" onChange={pick} className="sr-only" aria-label="Foto vom fertigen Gericht" />
            </label>
            {error && <p role="alert" className="mt-3 text-sm text-r-exam">{error}</p>}
            <h3 className="mt-8 flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Geschmack<span className="font-sans text-[15px] font-semibold text-r-accent" aria-live="polite">{taste ? TASTES[taste - 1] : ""}</span></h3>
            <div className="mt-3 grid grid-cols-5 gap-2" role="group" aria-label="Geschmack von 1 bis 10">{TASTES.map((label, index) => <button key={label} type="button" aria-pressed={taste === index + 1} aria-label={`${index + 1}, ${label}`} onClick={() => { tick(); setTaste(index + 1); }}
                className={`h-13 rounded-2xl font-display text-xl font-semibold tabular-nums transition duration-150 active:scale-[0.93] ${index + 1 === taste ? "bg-r-accent text-r-on-accent" : index + 1 < taste ? "bg-r-accent/25 text-r-ink" : "bg-r-surface text-r-muted"}`}>{index + 1}</button>)}</div>
            <p className="mt-6 text-sm leading-6 text-r-muted">Sobald {partner} auch abgegeben hat, urteilt die Jury über dieses Gericht.</p>
        </div></div>
        <div className="shrink-0 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"><button type="button" disabled={Boolean(missing)} onClick={() => { if (photo && taste) { success(); onDone(photo, taste); } }}
            className="mx-auto flex min-h-14 w-full max-w-xl items-center justify-center gap-2 rounded-full bg-r-accent px-6 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.97] disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none">{missing || "Zur Jury"}</button></div>
    </motion.div>;
}
