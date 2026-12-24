"use client";
/* eslint-disable @next/next/no-img-element -- Fotos und Zutatenbilder sind Data-URLs */

import Link from "next/link";
import { ChangeEvent, FormEvent, MouseEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BookmarkPlus, Camera, Check, ChefHat, Clock, LoaderCircle, MessageCircle, RotateCcw, SendHorizontal, Star, Timer, Users, X } from "lucide-react";

import { CopyIngredients } from "@/components/copy-ingredients";
import { HandicapList } from "@/components/event-handicaps";
import { DishPicture, pictureOf } from "@/components/event-show";
import { hyphenate, longestWord, playerName, plural } from "@/components/event-stage";
import { FormattedMessage } from "@/components/formatted-message";
import { useWakeLock } from "@/components/recipe-cooking";
import { ARCH } from "@/components/reise-reveal";
import { RevealObject } from "@/components/reise-reveal-scenes";
import { BackButton, DiveLayer, HoldButton, MetaLine, Point, ease, tint } from "@/components/reise-ui";
import { useBackDismiss } from "@/lib/back-dismiss";
import { EventActions, EventDetail, EventIngredient, EventRecipe, formatAmount } from "@/lib/events";
import { pop, success, tick, warn } from "@/lib/haptics";
import { compressImage } from "@/lib/image";
import { useOverlayFocus } from "@/lib/overlay-focus";

/** Die Küche am Kochtag: jedes Gericht ein Teller auf dem Weg durchs Menü, antippen taucht hinein (wie eine Station der Reise). */

/** sealed: noch nicht enthüllt. covered: Blindverkostung, gekocht wird unter der Haube. verdict: Das Urteil ist da, aber hier noch nicht angesehen. */
export type DishState = "sealed" | "covered" | "cooking" | "judging" | "verdict" | "judged";
export const handedIn = (event: EventDetail, recipe: EventRecipe) => event.submissions.filter((entry) => entry.recipe_id === recipe.id);

const ROW = 232;

/** Strafpunkte als Wachssiegel auf dem Tellerrand; ohne Strafpunkte golden mit Stern. */
function PenaltySeal({ value }: { value: number }) {
    const good = value <= 0;
    return <motion.span className={`absolute -right-1 -bottom-1 grid h-14 w-14 place-items-center rounded-full font-display text-2xl font-semibold ring-4 ${good ? "bg-[radial-gradient(circle_at_35%_30%,#ffe08a,#c98a12_70%)] text-[#4a2f05] ring-[#c98a12]/35" : "bg-[radial-gradient(circle_at_35%_30%,#e0525a,#8e1a22_72%)] text-white ring-[#8e1a22]/35"}`}
        initial={{ scale: 2.6, opacity: 0, rotate: 30 }} animate={{ scale: 1, opacity: 1, rotate: -8 }} transition={{ type: "spring", stiffness: 480, damping: 21, delay: 0.35 }} aria-hidden="true">
        {value === 0 ? <Star size={24} fill="currentColor" /> : value < 0 ? `−${Math.abs(value)}` : value}
    </motion.span>;
}

function statusOf(event: EventDetail, recipe: EventRecipe, state: DishState) {
    if (state === "sealed") return "Noch geheim";
    if (state === "judging") return "Die Jury probiert";
    if (state === "verdict") return "Das Urteil ist da";
    if (state === "judged") return "";
    if (recipe.jury.error) return "Die Jury braucht einen Neustart";
    const count = handedIn(event, recipe).length;
    return count ? `${count} von ${event.participant_count} abgegeben` : "Wird gekocht";
}

export function KitchenTable({ event, states, tone, onOpen, children }: { event: EventDetail; states: Record<string, DishState>; tone: string; onOpen: (id: string, origin: Point) => void; children?: ReactNode }) {
    const dishes = event.recipes;
    const reduceMotion = useReducedMotion();
    const x = (index: number) => dishes.length === 1 ? 50 : index % 2 ? 71 : 29;
    const height = dishes.length * ROW + 24;
    const path = dishes.map((_, index) => {
        const y = 96 + index * ROW;
        if (index === 0) return `M${x(0)} ${y}`;
        // Seitlich aus dem Teller heraus und von oben in den nächsten: so läuft der Weg nie durch die Beschriftung.
        return `C${x(index)} ${y - ROW} ${x(index)} ${y - ROW * 0.7} ${x(index)} ${y}`;
    }).join(" ");
    function open(click: MouseEvent<HTMLButtonElement>, id: string) {
        const rect = click.currentTarget.getBoundingClientRect();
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
                const hidden = state === "sealed" || state === "covered";
                const penalty = dish.jury.verdict?.penalty ?? 0;
                const status = statusOf(event, dish, state);
                return <motion.li key={dish.id} className="absolute w-1/2 -translate-x-1/2" style={{ left: `${x(index)}%`, top: index * ROW + 8 }} initial={reduceMotion ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.12 + index * 0.12, type: "spring", stiffness: 260, damping: 19 }}>
                    <button type="button" onClick={(click) => open(click, dish.id)} className="group block w-full text-center [-webkit-touch-callout:none] outline-none select-none" aria-label={`${dish.category}: ${state === "sealed" ? "noch geheim" : dish.title}${state === "judged" ? `, ${plural(penalty, "Strafpunkt", "Strafpunkte")}` : status ? `, ${status}` : ""}`}>
                        <span className="relative mx-auto block h-36 w-36 transition-transform duration-200 ease-out group-active:scale-[0.93]">
                            {hidden
                                ? <>
                                    <span className="absolute inset-0 rounded-full border border-r-line shadow-[0_22px_36px_-16px_rgba(0,0,0,0.95)] group-focus-visible:ring-4 group-focus-visible:ring-r-accent" style={{ background: `radial-gradient(circle at 50% 30%, ${tint(tone, 46)}, var(--r-raised) 78%)` }} />
                                    <span className="absolute inset-[15%] block"><RevealObject scene={dish.scene ?? "cloche"} heat={0.2} open={false} tone={tone} /></span>
                                </>
                                : <>
                                    {(state === "cooking" || state === "verdict") && !reduceMotion && <motion.span aria-hidden="true" className="absolute inset-0 rounded-full" style={{ boxShadow: state === "verdict" ? "0 0 40px 6px var(--r-gold)" : "0 0 34px 2px var(--r-accent)" }} animate={{ opacity: [0.25, 0.75, 0.25] }} transition={{ duration: 2.4, repeat: Infinity, delay: index * 0.4 }} />}
                                    <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#f3efe6_60%,#cfc5b0_100%)] shadow-[0_22px_36px_-16px_rgba(0,0,0,0.95)] group-focus-visible:ring-4 group-focus-visible:ring-r-accent" />
                                    <span className="absolute inset-[7px] overflow-hidden rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,0.12)]"><DishPicture dish={pictureOf(event, dish)} tone={tone} /></span>
                                    {state === "judging" && <span className="absolute inset-[7px] grid place-items-center rounded-full bg-black/45"><LoaderCircle size={28} className="animate-spin text-white" aria-hidden="true" /></span>}
                                    {state === "judged" && <PenaltySeal value={penalty} />}
                                </>}
                        </span>
                        <span className="mt-2.5 block text-sm text-r-muted">{dish.category}</span>
                        {state !== "sealed" && <span lang="de" className={`mt-0.5 line-clamp-3 font-display text-[1.05rem] leading-[1.18] font-semibold text-balance break-words text-r-ink ${longestWord(dish.title) > 18 ? "hyphens-auto" : ""}`}>{dish.title}</span>}
                        {status && <span className={`mt-1 block text-sm ${state === "sealed" ? "text-r-ink" : state === "verdict" ? "font-semibold text-r-gold" : "font-semibold text-r-accent"}`}>{status}</span>}
                    </button>
                </motion.li>;
            })}</ul>
        </div>
        {children}
    </div>;
}

/** Abgehakte Zutaten bleiben auf dem Gerät. Beim Kategorien-Salat teilen sich alle Gerichte eine Liste. */
const ticksKey = (eventId: string) => `crave_event_ticks_${eventId}`;
function useTicks(eventId: string, list: string) {
    const [checked, setChecked] = useState<Set<number>>(() => {
        try { return new Set((JSON.parse(localStorage.getItem(ticksKey(eventId)) ?? "{}") as Record<string, number[]>)[list] ?? []); } catch { return new Set(); }
    });
    function save(next: Set<number>) {
        setChecked(next);
        try {
            const all = JSON.parse(localStorage.getItem(ticksKey(eventId)) ?? "{}") as Record<string, number[]>;
            localStorage.setItem(ticksKey(eventId), JSON.stringify({ ...all, [list]: [...next] }));
        } catch { /* ohne Speicher gilt es bis zum Schließen */ }
    }
    return [checked, save] as const;
}

const primary = "bg-r-accent text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)]";
const secondary = "border border-r-accent/60 bg-r-raised text-r-ink";

/** Eine eigene Seite pro Gericht: Zutaten zum Abhaken, unten fest die Chat-Blase und „Fertig gekocht“. */
export function DishPage({ event, recipe, state, actions, origin, radius, tone, onWatch, onClose }: {
    event: EventDetail; recipe: EventRecipe; state: DishState; actions: EventActions; origin: Point; radius: number; tone: string; onWatch: () => void; onClose: () => void;
}) {
    const root = useRef<HTMLDivElement>(null);
    const [scrolled, setScrolled] = useState(false);
    const [sheet, setSheet] = useState<"chat" | "submit" | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const mixed = event.mixed_ingredients;
    const ingredients = mixed ?? recipe.ingredients;
    const [checked, setChecked] = useTicks(event.id, mixed ? "alle" : recipe.id);
    const cooking = state === "cooking" || state === "covered";
    const total = event.recipes.length;
    const memory = event.game.memory_phase;
    const handed = handedIn(event, recipe);
    const mine = handed.find((entry) => entry.is_me);
    const me = event.stats.find((player) => player.is_me)?.email;
    const missing = event.stats.filter((player) => !handed.some((entry) => entry.email === player.email));
    const partner = event.stats.filter((player) => !player.is_me).map((player) => playerName(player.email)).join(" und ");
    const tips = event.tips.filter((tip) => !tip.recipe_id || tip.recipe_id === recipe.id);
    const shot = event.effects.includes("ein_schuss") && event.tip_count >= 1;
    const canAsk = cooking && event.phase === "cooking" && event.game.can_ask && !shot;
    const heavy = event.handicaps.filter((entry) => entry.tier !== "light");
    const copyable = ingredients.filter((item) => item.name && item.mask !== "memory");
    const split = event.effects.includes("geteiltes_bewusstsein") && cooking;
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    useWakeLock(cooking && (checked.size > 0 || memory === "visible"));
    useEffect(() => {
        const before = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { document.body.style.overflow = before; };
    }, []);
    function toggle(index: number) {
        const next = new Set(checked);
        if (next.has(index)) next.delete(index); else next.add(index);
        if (next.size === ingredients.length) success(); else tick();
        setChecked(next);
    }
    async function attempt(action: () => Promise<void>) {
        setBusy(true); setError("");
        try { await action(); } catch (caught) { warn(); setError((caught as Error).message); } finally { setBusy(false); }
    }
    const show = (delay: number) => ({ initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.5, ease } });
    const restart = state === "cooking" && Boolean(recipe.jury.error) && missing.length === 0;
    return <motion.div ref={root} tabIndex={-1} className="fixed inset-0 z-[60] outline-none" role="dialog" aria-modal="true" aria-label={recipe.title}>
        <DiveLayer origin={origin} radius={radius} background={`linear-gradient(to bottom, ${tint(tone, 34)}, var(--r-bg) 55%)`} />
        <motion.div className="absolute inset-0 overflow-y-auto overscroll-contain" onScroll={(scroll) => setScrolled(scroll.currentTarget.scrollTop > 12)} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.28, duration: 0.3 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto w-full max-w-2xl">
                <div className={`sticky top-0 z-10 flex items-center gap-3 border-b px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3 transition-[background-color,border-color,backdrop-filter] duration-300 ${scrolled ? "border-r-line bg-r-bg/85 backdrop-blur-xl" : "border-transparent"}`}>
                    <BackButton onClose={() => { tick(); onClose(); }} label="Zurück zur Küche" />
                    {memory === "visible" ? <span className="flex min-w-0 flex-1 justify-center pr-14"><MemoryClock event={event} onExpire={actions.refresh} /></span>
                        : <span className="min-w-0 flex-1 truncate pr-14 text-center text-sm font-semibold text-r-muted">{scrolled ? recipe.title : total > 1 ? `Gericht ${event.recipes.indexOf(recipe) + 1} von ${total}` : recipe.category}</span>}
                </div>
                <div className="px-5 pb-44">
                    <motion.div {...show(0.05)} className="relative mt-1 aspect-[4/3] overflow-hidden rounded-[2rem] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.7)]">{state === "covered"
                        ? <span className="absolute inset-0 grid place-items-center" style={{ background: `radial-gradient(circle at 50% 30%, ${tint(tone, 46)}, var(--r-raised) 78%)` }}><span className="block aspect-square h-[84%]"><RevealObject scene="cloche" heat={0.2} open={false} tone={tone} /></span></span>
                        : <DishPicture dish={pictureOf(event, recipe)} tone={tone} />}</motion.div>
                    <motion.div {...show(0.12)}>
                        <p className="mt-6 text-sm font-semibold text-r-accent">{recipe.category}</p>
                        <h1 lang="de" className={`mt-1 font-display leading-[1.05] font-semibold tracking-[-0.01em] text-balance text-r-ink ${hyphenate} ${longestWord(recipe.title) > 14 ? "text-[1.95rem]" : "text-[2.3rem]"}`}>{recipe.title}</h1>
                        {recipe.description && <p className="mt-3 text-[15px] leading-7 text-r-muted">{recipe.description}</p>}
                        <MetaLine className="mt-3 text-r-ink/85" items={[<><Clock size={14} className="text-r-accent" aria-hidden="true" />{recipe.total_time_minutes} Min.</>, <><Users size={14} className="text-r-accent" aria-hidden="true" />{plural(recipe.servings, "Portion", "Portionen")}</>]} />
                    </motion.div>

                    {state === "judged" && recipe.jury.verdict && <motion.section {...show(0.18)} className="mt-8">
                        <h2 className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Eure Teller<span className={`font-sans text-sm font-semibold tabular-nums ${recipe.jury.verdict.penalty > 0 ? "text-[#ff8f86]" : "text-r-gold"}`}>{recipe.jury.verdict.penalty < 0 ? "−" : ""}{plural(Math.abs(recipe.jury.verdict.penalty), "Strafpunkt", "Strafpunkte")}</span></h2>
                        <ul className={`mt-3 grid gap-3 ${handed.length > 1 ? "grid-cols-2" : ""}`}>{handed.map((entry) => <li key={entry.email} className="rounded-md bg-[#fbf6ea] p-2 pb-2.5 text-[#3b2416]">
                            <span className={`relative block overflow-hidden rounded-[3px] ${handed.length > 1 ? "aspect-square" : "aspect-[4/3]"}`}><DishPicture dish={{ title: recipe.title, image: entry.image_data }} tone={tone} /></span>
                            <span className="mt-1.5 flex items-baseline justify-between gap-2 px-0.5 text-sm"><span className="truncate font-semibold">{playerName(entry.email, entry.is_me)}</span>{entry.taste_rating !== null && <span className="shrink-0 tabular-nums">Geschmack {entry.taste_rating}</span>}</span>
                        </li>)}</ul>
                        {recipe.jury.verdict.verdict && <p className="mt-4 font-display text-[1.2rem] leading-snug text-balance text-r-ink">„{recipe.jury.verdict.verdict}“</p>}
                    </motion.section>}

                    {cooking && heavy.length > 0 && <motion.section {...show(0.18)} className="mt-8">
                        <h2 className="font-display text-2xl font-semibold text-r-ink">Das macht es euch schwer</h2>
                        <HandicapList handicaps={heavy} expanded />
                    </motion.section>}

                    <motion.section {...show(0.22)} className="mt-8">
                        <h2 className="flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">{mixed ? "Alle Zutaten" : "Zutaten"}{ingredients.length > 0 && <span className="font-sans text-sm font-normal text-r-muted tabular-nums">{cooking && checked.size ? `${checked.size} von ${ingredients.length}` : ingredients.length}</span>}</h2>
                        {mixed && <p className="mt-1 text-[15px] leading-6 text-r-muted">Alles in einer Schüssel. Was davon gehört in dieses Gericht?</p>}
                        {split && <p className="mt-1 text-[15px] leading-6 text-r-muted">{event.game.role === "A" ? `Du siehst nur die Namen. Bilder und Mengen sieht ${partner || "die andere Person"}.` : `Du siehst nur Bilder und Mengen. Die Namen sieht ${partner || "die andere Person"}.`}</p>}
                        {memory === "waiting" && cooking ? <MemoryStart event={event} actions={actions} />
                            : <ul className="mt-1">{ingredients.map((item, index) => <IngredientRow key={`${item.name}-${index}`} item={item} done={checked.has(index)} onToggle={cooking && item.mask !== "memory" ? () => toggle(index) : undefined} />)}</ul>}
                        {memory === "expired" && cooking && <p className="mt-3 text-[15px] leading-6 text-r-muted">Die Zeit ist um. Ab jetzt kocht ihr aus dem Gedächtnis.</p>}
                        {copyable.length > 0 && !(event.effects.includes("memory") && event.phase !== "finished") && <CopyIngredients tone="dark" className="mt-4 w-full" title={mixed ? event.title : recipe.title} ingredients={copyable.map((item) => ({ name: item.name, amount: item.amount, unit: item.unit }))} baseServings={recipe.servings} cookedGrams={recipe.cooked_grams} weighable={!mixed} />}
                    </motion.section>

                    {recipe.instructions.length > 0
                        ? <motion.section {...show(0.28)} className="mt-9">
                            <h2 className="font-display text-2xl font-semibold text-r-ink">So geht das Original</h2>
                            <ol className="mt-2">{recipe.instructions.map((step, index) => <li key={index} className="flex gap-4 border-b border-r-line/70 py-4 last:border-b-0"><span className="w-6 shrink-0 text-right font-display text-xl leading-7 font-semibold text-r-accent tabular-nums">{index + 1}</span><span className="min-w-0 text-[16px] leading-7 text-r-ink">{step}</span></li>)}</ol>
                        </motion.section>
                        : cooking && <motion.section {...show(0.28)} className="mt-9">
                            <h2 className="font-display text-2xl font-semibold text-r-ink">Kein Rezept, keine Schritte</h2>
                            <p className="mt-2 text-[15px] leading-7 text-r-muted">Wie es geht, findet ihr selbst heraus. Wenn ihr feststeckt, fragt die Küche über die Sprechblase unten.</p>
                        </motion.section>}
                    {event.phase === "finished" && <SaveRecipe save={() => actions.save(recipe.id)} />}
                </div>
            </div>
        </motion.div>
        <motion.div className="fixed inset-x-0 bottom-0 z-20 bg-[linear-gradient(to_top,var(--r-bg)_76%,transparent)] px-5 pt-9 pb-[calc(1rem+env(safe-area-inset-bottom))]" initial={{ y: 90, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: { delay: 0.35, duration: 0.45, ease } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <div className="mx-auto max-w-2xl">
                {error ? <p role="alert" className="mb-2.5 text-center text-sm leading-5 text-r-exam">{error}</p>
                    : restart ? <p role="alert" className="mb-2.5 text-center text-sm leading-5 text-balance text-r-exam">{recipe.jury.error}</p>
                        : state === "covered" ? <p className="mb-2.5 text-center text-sm leading-5 text-balance text-r-muted">Alles fertig gekocht? Dann wird bei euch allen aufgedeckt, was es sein sollte.</p>
                            : state === "cooking" && mine && missing.length > 0 && <p className="mb-2.5 text-center text-sm text-r-muted">Abgegeben. Es fehlt noch {missing.map((player) => playerName(player.email)).join(" und ")}.</p>}
                <div className="flex gap-2">
                    {(cooking || tips.length > 0) && <button type="button" onClick={() => { tick(); setSheet("chat"); }} aria-label={tips.length ? `Die Küche fragen, ${plural(tips.length, "Tipp", "Tipps")} bisher` : "Die Küche fragen"} className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90">
                        <MessageCircle size={20} aria-hidden="true" />{tips.length > 0 && <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#d8443f] px-1 text-[11px] font-bold text-white tabular-nums">{tips.length}</span>}
                    </button>}
                    {state === "covered"
                        ? <HoldButton key={String(busy)} onComplete={() => { success(); void attempt(() => actions.game("blind-reveal")); }} className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold ${primary}`}>{busy ? <LoaderCircle size={19} className="animate-spin" aria-label="Wird aufgedeckt" /> : "Halten und aufdecken"}</HoldButton>
                        : <motion.button type="button" whileTap={{ scale: 0.97 }} disabled={busy} onClick={() => { tick(); if (restart) void attempt(() => actions.judge(recipe.id)); else if (state === "cooking") setSheet("submit"); else onWatch(); }}
                            className={`flex min-h-14 flex-1 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition ${restart || state === "verdict" || (state === "cooking" && !mine) ? primary : secondary}`}>
                            {busy ? <LoaderCircle size={19} className="animate-spin" aria-label="Einen Moment" />
                                : restart ? <><RotateCcw size={18} aria-hidden="true" />Jury erneut starten</>
                                    : state === "judged" || state === "verdict" ? "Urteil ansehen"
                                        : state === "judging" ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Die Jury probiert …</>
                                            : mine ? "Abgabe ändern" : <><ChefHat size={19} aria-hidden="true" />Fertig gekocht</>}
                        </motion.button>}
                </div>
            </div>
        </motion.div>
        <AnimatePresence>
            {sheet === "chat" && <ChatSheet key="chat" title="Die Küche fragen" subtitle={recipe.title} open={canAsk} starters={STARTERS} placeholder="Deine Frage …" sendLabel="Frage stellen, kostet einen Strafpunkt"
                intro={canAsk ? <>Jede Antwort kostet euer Team <span className="font-semibold text-[#ff8f86]">einen Strafpunkt</span>.</> : cooking ? null : "Hier wurde nichts gefragt."}
                notes={cooking ? [...event.effects.filter((effect) => TIP_NOTES[effect]).map((effect) => TIP_NOTES[effect]), ...(event.effects.includes("stille_post") ? [event.game.can_ask ? "Fragen darfst nur du." : `Fragen darf nur ${playerName(event.game.asker_email)}.`] : [])] : []}
                messages={tips.flatMap((tip): ChatMessage[] => [{ role: "user", text: tip.question, author: tip.email === me ? undefined : playerName(tip.email) }, { role: "cook", text: tip.answer, note: tip.truth ? `Wahr war Antwort ${tip.truth}. +1 Strafpunkt` : "+1 Strafpunkt" }])}
                onAsk={(question) => actions.ask(recipe.id, question)} onClose={() => setSheet(null)} />}
            {sheet === "submit" && <HandIn key="submit" dish={recipe.title} photo={mine?.image_data ?? null} taste={mine?.taste_rating ?? 0} waitingFor={missing.filter((player) => !player.is_me).map((player) => playerName(player.email)).join(" und ")} onClose={() => setSheet(null)} onSend={async (photo, value) => { await actions.handIn(recipe.id, photo, value); setSheet(null); }} />}
        </AnimatePresence>
    </motion.div>;
}

function IngredientRow({ item, done, onToggle }: { item: EventIngredient; done: boolean; onToggle?: () => void }) {
    const gone = item.mask === "memory";
    const name = item.mask === "name" ? "" : item.name;
    const ticked = done && Boolean(onToggle);
    const row = <>
        <span className={`relative block h-[3.25rem] w-11 shrink-0 overflow-hidden bg-r-raised transition duration-300 ${ARCH} ${ticked ? "opacity-45 grayscale" : ""}`}>{item.image_data ? <img src={item.image_data} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center font-display text-xl text-r-ink/40">{gone ? "?" : name.slice(0, 1) || "?"}</span>}</span>
        <span className="min-w-0 flex-1 text-[16px] leading-snug">{gone ? <span className="block h-4 w-2/3 rounded-full bg-r-ink/15 blur-[3px]"><span className="sr-only">Vergessen</span></span> : name ? <span className={`strike ${ticked ? "text-r-muted/60" : "text-r-ink"}`} data-checked={ticked}>{name}</span> : <span className="sr-only">Zutat ohne Namen</span>}</span>
        {!gone && item.mask !== "amount" && <span className={`shrink-0 text-sm font-medium tabular-nums ${ticked ? "text-r-muted/50" : "text-r-muted"}`}>{formatAmount(item.amount, item.unit)}</span>}
    </>;
    return <li className="border-b border-r-line/70 last:border-b-0">{onToggle
        ? <button type="button" onClick={onToggle} role="checkbox" aria-checked={done} className="flex min-h-[4.25rem] w-full items-center gap-3.5 py-2 text-left transition active:opacity-70">{row}
            <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ring-2 transition-colors ${done ? "bg-r-accent text-r-on-accent ring-r-accent" : "ring-r-line"}`} aria-hidden="true">{done && <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 600, damping: 22 }}><Check size={14} strokeWidth={3} /></motion.span>}</span>
        </button>
        : <div className="flex min-h-[4.25rem] items-center gap-3.5 py-2">{row}</div>}</li>;
}

/* ---------------------------------------------------------------- Memory-Modus */

/** Die drei Minuten laufen auf der Uhr des Servers; danach lädt das Event neu und die Zutaten verschwinden. */
export function MemoryClock({ event, onExpire }: { event: EventDetail; onExpire: () => Promise<void> }) {
    const { memory_started_at: startedAt, memory_seconds: seconds } = event.game;
    const offset = event.clock_offset ?? 0;
    const [left, setLeft] = useState(seconds);
    const expire = useRef(onExpire);
    useEffect(() => { expire.current = onExpire; }, [onExpire]);
    useEffect(() => {
        if (!startedAt) return;
        const check = () => {
            const rest = Math.max(0, seconds - (Date.now() + offset - Date.parse(startedAt)) / 1000);
            setLeft(rest);
            if (rest <= 0) { window.clearInterval(timer); warn(); void expire.current(); }
        };
        const timer = window.setInterval(check, 250);
        const first = window.setTimeout(check, 0);
        return () => { window.clearInterval(timer); window.clearTimeout(first); };
    }, [startedAt, seconds, offset]);
    const whole = Math.ceil(left);
    return <span role="timer" className={`inline-flex h-11 items-center gap-2 rounded-full px-5 font-display text-xl font-semibold text-white tabular-nums transition-colors ${whole <= 30 ? "bg-[#d8443f]" : "bg-[#8e1a22]"}`}><Timer size={18} aria-hidden="true" />{Math.floor(whole / 60)}:{String(whole % 60).padStart(2, "0")}</span>;
}

export function MemoryStart({ event, actions }: { event: EventDetail; actions: EventActions }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    async function start() {
        tick(); setBusy(true); setError("");
        try { await actions.game("memory-start"); success(); } catch (caught) { warn(); setError((caught as Error).message); setBusy(false); }
    }
    return <div className="mt-2">
        <p className="text-[15px] leading-6 text-r-muted">Memory: Nach dem Start seht ihr alle Zutaten {event.game.memory_seconds / 60} Minuten lang, bei allen gleichzeitig. Dann verschwinden sie.</p>
        {error && <p role="alert" className="mt-2 text-sm text-r-exam">{error}</p>}
        <button type="button" onClick={start} disabled={busy} className={`mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-[15px] font-bold transition active:scale-[0.97] ${primary}`}>{busy ? <LoaderCircle size={19} className="animate-spin" aria-label="Startet" /> : <><Timer size={18} aria-hidden="true" />Uhr starten</>}</button>
    </div>;
}

function SaveRecipe({ save }: { save: () => ReturnType<EventActions["save"]> }) {
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState<{ id: string; already_saved: boolean } | null>(null);
    const [error, setError] = useState("");
    async function run() {
        tick(); setBusy(true); setError("");
        try { setSaved(await save()); success(); } catch (caught) { warn(); setError((caught as Error).message); } finally { setBusy(false); }
    }
    return <div className="mt-8">{saved
        ? <p className="flex items-center gap-2 text-[15px] text-r-ink"><Check size={18} strokeWidth={3} className="shrink-0 text-emerald-400" aria-hidden="true" />{saved.already_saved ? "Steht schon in deinen Rezepten." : "Liegt jetzt in deinen Rezepten."}<Link href={`/recipes/${saved.id}`} className="ml-auto min-h-11 shrink-0 content-center font-semibold text-r-accent">Ansehen</Link></p>
        : <button type="button" onClick={run} disabled={busy} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full border border-r-line bg-r-surface px-6 text-[15px] font-semibold text-r-ink transition active:scale-[0.97]">{busy ? <LoaderCircle size={19} className="animate-spin" aria-label="Wird gespeichert" /> : <><BookmarkPlus size={18} aria-hidden="true" />In meine Rezepte</>}</button>}
        {error && <p role="alert" className="mt-2 text-sm text-r-exam">{error}</p>}
    </div>;
}

/* ---------------------------------------------------------------- Fragen */

const STARTERS = ["Womit fangen wir an?", "Wie heiß muss der Ofen sein?", "Woran sehen wir, dass es fertig ist?"];
const TIP_NOTES: Record<string, string> = {
    telegramm: "Telegramm-Stil: höchstens drei Wörter pro Antwort.",
    philosoph: "Küchen-Philosoph: Antworten kommen nur als Rätsel.",
    ein_schuss: "Ein-Schuss-Joker: Ihr habt genau eine Frage.",
    good_cop_bad_cop: "Good Cop, Bad Cop: Zwei Antworten, eine davon lügt.",
    stille_post: "Stille Post: Die Antwort sehen nur die anderen.",
};
export type ChatMessage = { role: "user" | "cook"; text: string; author?: string; note?: string };

/** Der Chat von unten: Fragen zu einem Gericht (jede Antwort kostet) und die Nachbesprechung. */
export function ChatSheet({ title, subtitle, messages, open, starters, intro, notes = [], placeholder, sendLabel, onAsk, onClose }: {
    title: string; subtitle: string; messages: ChatMessage[]; open: boolean; starters: string[]; intro: ReactNode; notes?: string[]; placeholder: string; sendLabel: string; onAsk: (question: string) => Promise<void>; onClose: () => void;
}) {
    const reduceMotion = useReducedMotion();
    const root = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLDivElement>(null);
    const [text, setText] = useState("");
    const [pending, setPending] = useState<string | null>(null);
    const [error, setError] = useState("");
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: reduceMotion ? "auto" : "smooth" }); }, [messages.length, pending, error, reduceMotion]);
    async function send(question: string, submit?: FormEvent) {
        submit?.preventDefault();
        const asked = question.trim();
        if (!asked || pending !== null) return;
        tick(); setPending(asked); setText(""); setError("");
        try { await onAsk(asked); success(); } catch (caught) { warn(); setError((caught as Error).message); setText((current) => current || asked); } finally { setPending(null); }
    }
    const bubble = (entry: ChatMessage, key: number | string) => <motion.div key={key} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`flex flex-col ${entry.role === "user" ? "items-end" : "items-start"}`}>
        {entry.author && <span className="mr-2 mb-1 text-[13px] text-r-muted">{entry.author}</span>}
        <div className={`max-w-[84%] rounded-[1.3rem] px-4 py-2.5 text-[15px] leading-6 break-words ${entry.role === "user" ? "rounded-br-md bg-r-accent whitespace-pre-line text-r-on-accent" : "rounded-bl-md border border-r-line bg-r-surface text-r-ink"}`}>{entry.role === "user" ? entry.text : <FormattedMessage text={entry.text} />}</div>
        {entry.note && <span className="mt-1 ml-2 text-[13px] font-semibold text-[#ff8f86]">{entry.note}</span>}
    </motion.div>;
    return <motion.div className="fixed inset-0 z-[66] flex items-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button type="button" aria-label="Schließen" tabIndex={-1} onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
        <motion.div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="relative mx-auto flex h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[2rem] border border-b-0 border-r-line bg-r-raised shadow-2xl outline-none" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 36 }}>
            <div className="flex items-center gap-3 border-b border-r-line px-4 py-3">
                <span className="relative grid h-12 w-12 shrink-0 place-items-end overflow-hidden rounded-full bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--r-accent)_70%,white),var(--r-accent))]"><img src="/reise/jury/cut/kuechenchef.webp" alt="" className="h-11 w-11 object-contain object-bottom" /></span>
                <span className="min-w-0 flex-1"><span className="block font-display text-lg leading-tight font-semibold text-r-ink">{title}</span><span className="block truncate text-sm text-r-muted">{subtitle}</span></span>
                <button type="button" onClick={onClose} aria-label="Schließen" className="relative grid h-10 w-10 place-items-center rounded-full text-r-muted hit"><X size={18} aria-hidden="true" /></button>
            </div>
            <div ref={list} className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
                {notes.map((note) => <p key={note} className="text-center text-[15px] leading-6 font-semibold text-balance text-r-gold">{note}</p>)}
                {messages.length === 0 && pending === null && <div className="py-3">
                    {intro && <p className="text-center text-[15px] leading-6 text-balance text-r-muted">{intro}</p>}
                    {open && <ul className="mt-4">{starters.map((starter) => <li key={starter}><button type="button" onClick={() => void send(starter)} className="flex w-full items-center gap-2.5 border-b border-r-line/60 py-3.5 text-left text-[15px] text-r-ink transition active:opacity-60"><MessageCircle size={16} className="shrink-0 text-r-accent" aria-hidden="true" />{starter}</button></li>)}</ul>}
                </div>}
                {messages.map(bubble)}
                {pending !== null && <>
                    {bubble({ role: "user", text: pending }, "pending")}
                    <div className="flex w-fit gap-1.5 rounded-[1.3rem] rounded-bl-md border border-r-line bg-r-surface px-4 py-3.5 text-r-muted" role="status" aria-label="Die Antwort kommt">{[0, 1, 2].map((dot) => <motion.span key={dot} className="h-1.5 w-1.5 rounded-full bg-current" animate={reduceMotion ? undefined : { y: [0, -3, 0] }} transition={{ duration: 0.7, repeat: Infinity, delay: dot * 0.15 }} />)}</div>
                </>}
                {error && <p role="alert" className="text-center text-sm leading-6 text-balance text-r-exam">{error}</p>}
            </div>
            {open && <form onSubmit={(submit) => void send(text, submit)} className="flex items-end gap-2 border-t border-r-line px-3 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                <textarea value={text} onChange={(change) => setText(change.target.value)} maxLength={600} rows={1} placeholder={placeholder} aria-label="Deine Frage" onKeyDown={(key) => { if (key.key === "Enter" && !key.shiftKey) { key.preventDefault(); void send(text); } }}
                    className="max-h-32 min-h-12 flex-1 resize-none rounded-[1.4rem] border border-r-line bg-r-surface px-4 py-3 text-base leading-6 text-r-ink outline-none placeholder:text-r-muted/60 focus:border-r-accent" />
                <button type="submit" disabled={!text.trim() || pending !== null} aria-label={sendLabel} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-r-accent text-r-on-accent transition active:scale-90 disabled:opacity-40"><SendHorizontal size={18} aria-hidden="true" /></button>
            </form>}
        </motion.div>
    </motion.div>;
}

/* ---------------------------------------------------------------- Abgabe */

const TASTES = ["ungenießbar", "schlecht", "mäßig", "geht so", "okay", "ordentlich", "gut", "sehr gut", "hervorragend", "grandios"];

/** Die Abgabe: ein Foto vom Teller und wie es geschmeckt hat. waitingFor: wer noch fehlt, bevor die Jury loslegt. */
function HandIn({ dish, photo: before, taste: tasteBefore, waitingFor, onSend, onClose }: { dish: string; photo: string | null; taste: number; waitingFor: string; onSend: (photo: string, taste: number) => Promise<void>; onClose: () => void }) {
    const root = useRef<HTMLDivElement>(null);
    const [photo, setPhoto] = useState(before);
    const [taste, setTaste] = useState(tasteBefore);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    useBackDismiss(onClose);
    useOverlayFocus(root, onClose);
    async function pick(change: ChangeEvent<HTMLInputElement>) {
        const file = change.target.files?.[0];
        change.target.value = "";
        if (!file) return;
        try { setPhoto(await compressImage(file, 1280)); pop(); setError(""); } catch (caught) { warn(); setError(caught instanceof Error ? caught.message : "Das Foto ging nicht."); }
    }
    async function send() {
        if (!photo || !taste || busy) return;
        setBusy(true); setError("");
        try { await onSend(photo, taste); success(); } catch (caught) { warn(); setError((caught as Error).message); setBusy(false); }
    }
    const missing = !photo ? "Erst ein Foto" : !taste ? "Wie hat es geschmeckt?" : "";
    return <motion.div ref={root} tabIndex={-1} className="fixed inset-0 z-[66] flex flex-col bg-r-bg outline-none" role="dialog" aria-modal="true" aria-label="Abgabe" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ duration: 0.45, ease }}>
        <div className="mx-auto flex w-full max-w-xl items-center gap-3 px-5 pt-[calc(0.75rem+env(safe-area-inset-top))] pb-3">
            <button type="button" onClick={onClose} aria-label="Abgabe schließen" className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-r-line bg-r-raised text-r-ink transition active:scale-90"><X size={20} aria-hidden="true" /></button>
            <p className="min-w-0 truncate text-sm font-semibold text-r-muted">{dish}</p>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className="mx-auto max-w-xl px-5 pb-6">
            <h2 className="mt-2 font-display text-[2rem] leading-tight font-semibold text-r-ink">Zeig der Jury deinen Teller</h2>
            {/* Ohne capture-Attribut bieten Android und iOS Kamera, Galerie und Dateien zur Auswahl an. */}
            <label className="relative mt-4 flex aspect-[4/3] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[1.75rem] border-2 border-dashed border-r-line bg-r-surface text-sm font-semibold text-r-muted transition focus-within:ring-4 focus-within:ring-r-accent/30 active:scale-[0.99]">
                {photo
                    ? <><img src={photo} alt="Dein Teller" className="absolute inset-0 h-full w-full object-cover" /><span className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1.5 bg-[linear-gradient(to_top,rgba(0,0,0,0.7),transparent)] px-4 pt-10 pb-3 text-sm text-white"><Camera size={15} aria-hidden="true" />Foto ändern</span></>
                    : <span className="flex flex-col items-center gap-3"><span className="grid h-16 w-16 place-items-center rounded-full bg-r-accent text-r-on-accent"><Camera size={28} aria-hidden="true" /></span>Foto aufnehmen oder auswählen</span>}
                <input type="file" accept="image/*" onChange={pick} className="sr-only" aria-label="Foto vom fertigen Gericht" />
            </label>
            <h3 className="mt-8 flex items-baseline justify-between gap-3 font-display text-2xl font-semibold text-r-ink">Geschmack<span className="font-sans text-[15px] font-semibold text-r-accent" aria-live="polite">{taste ? TASTES[taste - 1] : ""}</span></h3>
            <div className="mt-3 grid grid-cols-5 gap-2" role="group" aria-label="Geschmack von 1 bis 10">{TASTES.map((label, index) => <button key={label} type="button" aria-pressed={taste === index + 1} aria-label={`${index + 1}, ${label}`} onClick={() => { tick(); setTaste(index + 1); }}
                className={`h-13 rounded-2xl font-display text-xl font-semibold tabular-nums transition duration-150 active:scale-[0.93] ${index + 1 === taste ? "bg-r-accent text-r-on-accent" : index + 1 < taste ? "bg-r-accent/25 text-r-ink" : "bg-r-surface text-r-muted"}`}>{index + 1}</button>)}</div>
            <p className="mt-6 text-sm leading-6 text-r-muted">{waitingFor ? `Sobald ${waitingFor} auch abgegeben ${waitingFor.includes(" und ") ? "haben" : "hat"}, urteilt die Jury über dieses Gericht.` : "Danach probiert sofort die Jury."}</p>
        </div></div>
        <div className="shrink-0 px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"><div className="mx-auto max-w-xl">
            {error && <p role="alert" className="mb-2.5 text-center text-sm leading-5 text-r-exam">{error}</p>}
            <button type="button" disabled={Boolean(missing) || busy} onClick={() => void send()}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-r-accent px-6 text-[15px] font-bold text-r-on-accent shadow-[0_14px_34px_-12px_var(--r-accent)] transition active:scale-[0.97] disabled:bg-r-raised disabled:text-r-muted disabled:shadow-none">{busy ? <><LoaderCircle size={19} className="animate-spin" aria-hidden="true" />Wird abgegeben …</> : missing || "Zur Jury"}</button>
        </div></div>
    </motion.div>;
}
